import { timingSafeEqual } from "node:crypto";
import { createServiceSupabaseClient } from "../../../../lib/supabase/server";
import { notifyNewArticle } from "../../../../lib/push";
import { purgeSiteCache } from "../../../../lib/purge-cache";

// Publication programmée : appelée toutes les 5 minutes par la tâche planifiée Netlify.
// Les articles dont l'heure est arrivée passent en ligne, avec cette heure comme date de publication.
export const dynamic = "force-dynamic";

function isAuthorized(request) {
    const secret = process.env.CRON_SECRET;
    if (!secret) return false;
    const provided = Buffer.from((request.headers.get("authorization") || "").replace(/^Bearer\s+/i, ""));
    const expected = Buffer.from(secret);
    return provided.length === expected.length && timingSafeEqual(provided, expected);
}

async function handle(request) {
    if (!process.env.CRON_SECRET) {
        return Response.json({ error: "CRON_SECRET n’est pas configuré sur le serveur." }, { status: 503 });
    }
    if (!isAuthorized(request)) return Response.json({ error: "Accès refusé." }, { status: 401 });

    const supabase = createServiceSupabaseClient();
    const now = new Date().toISOString();
    const { data: due, error } = await supabase.from("articles")
        .select("slug,title,scheduled_at,category_key")
        .eq("is_published", false)
        .not("scheduled_at", "is", null)
        .lte("scheduled_at", now)
        .limit(50);
    if (error) {
        if (error.code === "42703" || error.code === "PGRST204") {
            return Response.json({ error: "Migration 202611240001_redaction_plus.sql non appliquée." }, { status: 503 });
        }
        console.error("Publication programmée : lecture impossible.", error);
        return Response.json({ error: "Lecture des articles programmés impossible." }, { status: 500 });
    }

    const published = [];
    for (const article of due) {
        const { error: updateError } = await supabase.from("articles")
            .update({ is_published: true, published_at: article.scheduled_at, scheduled_at: null, updated_at: now })
            .eq("slug", article.slug)
            .eq("is_published", false);
        if (updateError) console.error(`Publication programmée de « ${article.slug} » impossible.`, updateError);
        else {
            published.push(article.title);
            // Alerte aux abonnés de la rubrique (l'heure de publication programmée sert de date).
            const { data: category } = await supabase.from("categories").select("title").eq("slug", article.category_key).maybeSingle();
            await notifyNewArticle(createServiceSupabaseClient, { ...article, published_at: article.scheduled_at }, category?.title || "");
        }
    }
    // Au moins un article programmé publié : on vide le cache pour qu'il apparaisse tout de suite.
    if (published.length) await purgeSiteCache();
    return Response.json({ published });
}

export const GET = handle;
export const POST = handle;
