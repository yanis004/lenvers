import { requireAdmin, createServiceSupabaseClient } from "../../../../lib/supabase/server";
import { generateDraftArticles } from "../../../../lib/news/generate";

// Bouton « Générer » de l'administration.
// — 1 article : rédigé tout de suite, le résultat est renvoyé (moins d'une minute).
// — 2 à 5 articles : confiés à la fonction Netlify en arrière-plan, qui les rédige un par un
//   (jusqu'à 15 minutes). Les brouillons arrivent au fur et à mesure dans la liste.
export const maxDuration = 60;

function errorMessage(error) {
    return error?.code === "CONFIG" ? error.message
        : error?.code === "PGRST205"
        ? "Tables manquantes : exécute la migration 202611140001_ai_articles.sql dans Supabase."
        : error?.message?.includes("SUPABASE_SERVICE_ROLE_KEY") ? error.message
        : "La génération a échoué. Réessaie dans un instant.";
}

export async function POST(request) {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;

    const body = await request.json().catch(() => ({}));
    const count = Math.min(5, Math.max(1, Number.parseInt(body?.count, 10) || 1));

    if (count === 1) {
        try {
            const report = await generateDraftArticles({
                supabase: createServiceSupabaseClient(),
                limit: 1,
                timeBudgetMs: 55000
            });
            return Response.json(report);
        } catch (error) {
            console.error("La génération manuelle d’article a échoué.", error);
            return Response.json({ error: errorMessage(error) }, { status: 500 });
        }
    }

    const secret = process.env.CRON_SECRET;
    if (!secret) {
        return Response.json({ error: "CRON_SECRET n’est pas configuré sur le serveur : impossible de lancer plusieurs articles." }, { status: 503 });
    }
    if (!process.env.OPENAI_API_KEY) {
        return Response.json({ error: "OPENAI_API_KEY n’est pas configurée sur le serveur." }, { status: 503 });
    }

    const origin = process.env.URL || new URL(request.url).origin;
    let response;
    try {
        response = await fetch(`${origin}/.netlify/functions/generate-batch-background`, {
            method: "POST",
            headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
            body: JSON.stringify({ count }),
            signal: AbortSignal.timeout(15000)
        });
    } catch (error) {
        console.error("Lancement de la génération en série impossible.", error);
        return Response.json({ error: "Impossible de lancer la génération en série. Réessaie dans un instant." }, { status: 502 });
    }
    if (response.status === 404) {
        // En local (next dev), les fonctions Netlify n'existent pas.
        return Response.json({
            error: "La génération de plusieurs articles ne fonctionne que sur le site en ligne (fonction Netlify). En local, choisis « 1 article »."
        }, { status: 501 });
    }
    if (response.status !== 202 && !response.ok) {
        return Response.json({ error: `La fonction de génération a répondu ${response.status}.` }, { status: 502 });
    }
    return Response.json({
        queued: count,
        message: `${count} articles en préparation : ils arrivent un par un dans Articles (environ 30 secondes chacun).`
    }, { status: 202 });
}
