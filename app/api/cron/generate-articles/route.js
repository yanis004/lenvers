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

    // « ?mode=articles » : appels suivants d'une génération en série, on ne fait que rédiger.
    const articlesOnly = new URL(request.url).searchParams.get("mode") === "articles";

    // 1. Podcasts : nouveaux épisodes des flux suivis (indépendant d'OpenAI).
    let podcasts = null;
    if (!articlesOnly) try {
        podcasts = await importPodcastEpisodes(createServiceSupabaseClient());
    } catch (error) {
        podcasts = { error: error?.code === "PGRST205" ? "Migration des podcasts non appliquée." : "Import des podcasts impossible." };
        console.error("Import planifié des podcasts impossible.", error);
    }

    // 2. Ménage : vieux brouillons IA et épisodes de podcast au-delà des 20 derniers par flux.
    let cleanup = null;
    if (!articlesOnly) try {
        const supabase = createServiceSupabaseClient();
        cleanup = { drafts: await cleanupDrafts(supabase), episodes: await cleanupPodcastEpisodes(supabase) };
    } catch (error) {
        cleanup = { error: "Ménage automatique impossible." };
        console.error("Ménage automatique impossible.", error);
    }

    // 3. Articles : brouillons générés à partir des flux d'actualité.
    // Un brouillon par appel (la rédaction prend ~30 s, la plateforme coupe à 60 s).
    // Pour en faire plusieurs, la fonction en arrière-plan enchaîne les appels.
    try {
        const report = await generateDraftArticles({
            supabase: createServiceSupabaseClient(),
            limit: 1,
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
