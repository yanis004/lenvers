import { timingSafeEqual } from "node:crypto";
import { createServiceSupabaseClient } from "../../../../lib/supabase/server";
import { generateDraftArticles } from "../../../../lib/news/generate";
import { importPodcastEpisodes } from "../../../../lib/news/podcasts";
import { cleanupDrafts, cleanupPodcastEpisodes } from "../../../../lib/news/cleanup";

// Appelée par la tâche planifiée (Netlify Scheduled Function ou Vercel Cron).
// Protégée par CRON_SECRET, envoyé dans l'en-tête « Authorization: Bearer … ».
export const maxDuration = 60;
export const dynamic = "force-dynamic";

function isAuthorized(request) {
    const secret = process.env.CRON_SECRET;
    if (!secret) return false;
    const header = request.headers.get("authorization") || "";
    const provided = Buffer.from(header.replace(/^Bearer\s+/i, ""));
    const expected = Buffer.from(secret);
    return provided.length === expected.length && timingSafeEqual(provided, expected);
}

async function handle(request) {
    if (!process.env.CRON_SECRET) {
        return Response.json({ error: "CRON_SECRET n’est pas configuré sur le serveur." }, { status: 503 });
    }
    if (!isAuthorized(request)) {
        return Response.json({ error: "Accès refusé." }, { status: 401 });
    }

    // 1. Podcasts : nouveaux épisodes des flux suivis (indépendant d'OpenAI).
    let podcasts = null;
    try {
        podcasts = await importPodcastEpisodes(createServiceSupabaseClient());
    } catch (error) {
        podcasts = { error: error?.code === "PGRST205" ? "Migration des podcasts non appliquée." : "Import des podcasts impossible." };
        console.error("Import planifié des podcasts impossible.", error);
    }

    // 2. Ménage : vieux brouillons IA et épisodes de podcast au-delà des 20 derniers par flux.
    let cleanup = null;
    try {
        const supabase = createServiceSupabaseClient();
        cleanup = { drafts: await cleanupDrafts(supabase), episodes: await cleanupPodcastEpisodes(supabase) };
    } catch (error) {
        cleanup = { error: "Ménage automatique impossible." };
        console.error("Ménage automatique impossible.", error);
    }

    // 3. Articles : brouillons générés à partir des flux d'actualité.
    const limit = Math.min(5, Math.max(1, Number.parseInt(process.env.ARTICLES_PER_RUN || "1", 10) || 1));
    try {
        const report = await generateDraftArticles({
            supabase: createServiceSupabaseClient(),
            limit,
            timeBudgetMs: 45000
        });
        return Response.json({ ...report, podcasts, cleanup });
    } catch (error) {
        console.error("La génération planifiée d’articles a échoué.", error);
        if (error?.code === "CONFIG") {
            return Response.json({ error: error.message, podcasts }, { status: 503 });
        }
        if (error?.code === "PGRST205") {
            return Response.json({ error: "Tables manquantes : applique la migration supabase/migrations/202611140001_ai_articles.sql.", podcasts }, { status: 503 });
        }
        return Response.json({ error: "La génération d’articles a échoué.", podcasts }, { status: 500 });
    }
}

export const GET = handle;
export const POST = handle;
