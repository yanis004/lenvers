import { requireAdmin, createServiceSupabaseClient } from "../../../../lib/supabase/server";
import { assertPublicHttpsUrl, readPodcastFeed } from "../../../../lib/news/feed";
import { importPodcastEpisodes } from "../../../../lib/news/podcasts";
import { mediaTableMissing, MEDIA_MIGRATION_MESSAGE } from "../../../../lib/media";

const COLUMNS = "id,name,feed_url,is_active,last_checked_at,last_error,created_at";
export const maxDuration = 60;

export async function GET() {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const { data, error } = await auth.supabase.from("podcast_feeds").select(COLUMNS).order("created_at");
    if (error) {
        if (mediaTableMissing(error)) return Response.json({ error: MEDIA_MIGRATION_MESSAGE }, { status: 503 });
        console.error("Impossible de charger les flux podcast.", error);
        return Response.json({ error: "Impossible de charger les flux podcast." }, { status: 503 });
    }
    return Response.json(data);
}

export async function POST(request) {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    let body;
    try {
        body = await request.json();
    } catch {
        return Response.json({ error: "Requête invalide." }, { status: 400 });
    }
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const feedUrl = typeof body?.feedUrl === "string" ? body.feedUrl.trim() : "";
    if (!name || name.length > 120) return Response.json({ error: "Donne un nom au podcast (120 caractères maximum)." }, { status: 400 });
    try {
        assertPublicHttpsUrl(feedUrl);
        await readPodcastFeed(feedUrl);
    } catch (error) {
        return Response.json({ error: `Flux podcast refusé : ${error.message}` }, { status: 400 });
    }

    const { data, error } = await auth.supabase
        .from("podcast_feeds")
        .insert({ name, feed_url: feedUrl })
        .select(COLUMNS)
        .single();
    if (error) {
        if (mediaTableMissing(error)) return Response.json({ error: MEDIA_MIGRATION_MESSAGE }, { status: 503 });
        const message = error.code === "23505" ? "Ce flux podcast est déjà suivi." : "Impossible d’ajouter ce flux podcast.";
        return Response.json({ error: message }, { status: error.code === "23505" ? 409 : 400 });
    }

    // Import immédiat des épisodes du nouveau flux.
    let report = { imported: 0, failed: [] };
    try {
        report = await importPodcastEpisodes(createServiceSupabaseClient(), { feedId: data.id });
    } catch (importError) {
        console.error("Import initial des épisodes impossible.", importError);
    }
    return Response.json({ ...data, imported: report.imported, failed: report.failed }, { status: 201 });
}
