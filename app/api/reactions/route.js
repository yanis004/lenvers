import { createPublicSupabaseClient, createServiceSupabaseClient } from "../../../lib/supabase/server";

// Réactions aux articles (😮 👏 😡 🤔) : compteurs anonymes, sans compte ni donnée personnelle.
// GET ?slug=… → compteurs ; POST { slug, kind, previous } → +1 sur « kind », -1 sur « previous ».
// Le choix du lecteur est mémorisé sur son appareil (pas sur le serveur).
export const dynamic = "force-dynamic";

const KINDS = ["wow", "bravo", "colere", "question"];
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MIGRATION = "Réactions : exécute la migration supabase/migrations/202612050001_engagement.sql dans Supabase.";

const emptyCounts = () => Object.fromEntries(KINDS.map((kind) => [kind, 0]));
const toCounts = (rows) => {
    const counts = emptyCounts();
    (rows || []).forEach((row) => { if (KINDS.includes(row.kind)) counts[row.kind] = Math.max(0, row.count || 0); });
    return counts;
};
// Table ou fonction absente : migration pas encore appliquée.
const notReady = (error) => ["42P01", "PGRST205", "PGRST202", "42883"].includes(error?.code);

function unavailable(error) {
    if (notReady(error)) {
        console.error(MIGRATION);
        return Response.json({ unavailable: true }, { status: 503, headers: { "Cache-Control": "no-store" } });
    }
    console.error("Réactions :", error?.message || error);
    return Response.json({ error: "Réactions momentanément indisponibles." }, { status: 503, headers: { "Cache-Control": "no-store" } });
}

// Garde-fou simple contre les clics en rafale (par adresse, en mémoire du serveur).
const attempts = new Map();
function tooManyAttempts(request) {
    const ip = (request.headers.get("x-nf-client-connection-ip") || request.headers.get("x-forwarded-for")?.split(",")[0] || "inconnue").trim();
    const now = Date.now();
    const recent = (attempts.get(ip) || []).filter((time) => now - time < 60 * 1000);
    recent.push(now);
    attempts.set(ip, recent);
    if (attempts.size > 5000) attempts.clear();
    return recent.length > 30;
}

export async function GET(request) {
    const slug = new URL(request.url).searchParams.get("slug") || "";
    if (!SLUG.test(slug) || slug.length > 200) return Response.json({ error: "Article invalide." }, { status: 400 });
    try {
        const { data, error } = await createPublicSupabaseClient().from("article_reactions").select("kind,count").eq("article_slug", slug);
        if (error) return unavailable(error);
        return Response.json({ counts: toCounts(data) }, { headers: { "Cache-Control": "public, max-age=0, s-maxage=15" } });
    } catch (error) {
        return unavailable(error);
    }
}

export async function POST(request) {
    if (tooManyAttempts(request)) return Response.json({ error: "Doucement ! Réessaie dans une minute." }, { status: 429 });
    const body = await request.json().catch(() => null);
    const slug = typeof body?.slug === "string" ? body.slug : "";
    const kind = KINDS.includes(body?.kind) ? body.kind : null;
    const previous = KINDS.includes(body?.previous) ? body.previous : null;
    if (!SLUG.test(slug) || slug.length > 200 || (!kind && !previous) || kind === previous) {
        return Response.json({ error: "Réaction invalide." }, { status: 400 });
    }
    try {
        const supabase = createServiceSupabaseClient();
        // Seulement sur un article publié.
        const { data: article, error: articleError } = await supabase.from("articles").select("slug").eq("slug", slug).eq("is_published", true).maybeSingle();
        if (articleError) return unavailable(articleError);
        if (!article) return Response.json({ error: "Article introuvable." }, { status: 404 });
        const { data, error } = await supabase.rpc("react_to_article", { p_slug: slug, p_kind: kind, p_previous: previous });
        if (error) return unavailable(error);
        return Response.json({ counts: toCounts(data) }, { headers: { "Cache-Control": "no-store" } });
    } catch (error) {
        return unavailable(error);
    }
}
