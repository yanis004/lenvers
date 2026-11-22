// Fonction Netlify « en arrière-plan » (suffixe -background) : elle peut tourner jusqu'à 15 minutes,
// au lieu de 60 secondes pour une fonction classique. Elle enchaîne plusieurs générations,
// chacune étant un appel séparé à la route du site (un brouillon par appel, sous la limite de 60 s).
// Netlify répond tout de suite 202 à l'appelant ; les brouillons arrivent un par un dans l'admin.
import { timingSafeEqual } from "node:crypto";

const MAX_COUNT = 5;

function isAuthorized(request, secret) {
    const provided = Buffer.from((request.headers.get("authorization") || "").replace(/^Bearer\s+/i, ""));
    const expected = Buffer.from(secret);
    return provided.length === expected.length && timingSafeEqual(provided, expected);
}

export default async (request) => {
    const secret = process.env.CRON_SECRET;
    if (!secret) {
        console.error("Génération en série ignorée : CRON_SECRET manquant.");
        return;
    }
    if (!isAuthorized(request, secret)) {
        console.warn("Génération en série refusée : secret invalide.");
        return;
    }

    const body = await request.json().catch(() => ({}));
    const count = Math.min(MAX_COUNT, Math.max(1, Number.parseInt(body.count, 10) || 1));
    // Le site appelant est celui qui a déclenché la fonction (production ou aperçu).
    const siteUrl = process.env.URL || new URL(request.url).origin;
    const results = [];

    for (let index = 0; index < count; index += 1) {
        // Le premier passage planifié fait aussi l'import des podcasts et le ménage ; les suivants
        // ne font que rédiger.
        const mode = body.full && index === 0 ? "" : "?mode=articles";
        try {
            const response = await fetch(`${siteUrl}/api/cron/generate-articles${mode}`, {
                method: "POST",
                headers: { Authorization: `Bearer ${secret}` },
                signal: AbortSignal.timeout(70000)
            });
            const report = await response.json().catch(() => ({}));
            if (!response.ok) {
                results.push({ error: report.error || `statut ${response.status}` });
                break;
            }
            const generated = report.generated || [];
            results.push({ generated: generated.map((item) => item.title), skipped: report.skipped?.length || 0 });
            // Plus aucune actualité exploitable dans les flux : inutile d'insister.
            if (!generated.length) break;
        } catch (error) {
            results.push({ error: error?.name === "TimeoutError" ? "délai dépassé" : String(error?.message || error) });
            // Un délai dépassé n'empêche pas les suivants : la route a pu finir son brouillon.
            if (error?.name !== "TimeoutError") break;
        }
    }

    const total = results.reduce((sum, item) => sum + (item.generated?.length || 0), 0);
    console.log(`Génération en série : ${total}/${count} brouillon(s).`, JSON.stringify(results));
};
