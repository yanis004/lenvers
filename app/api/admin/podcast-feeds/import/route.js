import { requireAdmin, createServiceSupabaseClient } from "../../../../../lib/supabase/server";
import { importPodcastEpisodes } from "../../../../../lib/news/podcasts";
import { mediaTableMissing, MEDIA_MIGRATION_MESSAGE } from "../../../../../lib/media";

// Bouton « Importer les nouveaux épisodes » de l'administration.
export const maxDuration = 60;

export async function POST() {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    try {
        const report = await importPodcastEpisodes(createServiceSupabaseClient());
        return Response.json(report);
    } catch (error) {
        if (mediaTableMissing(error)) return Response.json({ error: MEDIA_MIGRATION_MESSAGE }, { status: 503 });
        console.error("Import des épisodes impossible.", error);
        return Response.json({ error: "Import des épisodes impossible." }, { status: 503 });
    }
}
