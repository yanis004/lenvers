import { createPublicSupabaseClient } from "../../../lib/supabase/server";
import { mapMediaRow, mediaTableMissing } from "../../../lib/media";

// Podcasts et vidéos publiés, pour la page d'accueil.
export const dynamic = "force-dynamic";

export async function GET() {
    try {
        const supabase = createPublicSupabaseClient();
        // Une requête par type : sinon les nombreux épisodes importés par flux RSS
        // occupent toute la liste et les vidéos n'apparaissent plus.
        const latest = (kind) => supabase
            .from("media_items")
            .select("*")
            .eq("is_published", true)
            .eq("kind", kind)
            .order("published_at", { ascending: false })
            .limit(6);
        const [podcasts, videos] = await Promise.all([latest("podcast"), latest("video")]);
        const error = podcasts.error || videos.error;
        if (error) {
            // Migration pas encore appliquée : pas de média, sans erreur pour le visiteur.
            if (mediaTableMissing(error)) return Response.json({ podcasts: [], videos: [] });
            throw error;
        }
        return Response.json(
            {
                podcasts: podcasts.data.map(mapMediaRow),
                videos: videos.data.map(mapMediaRow)
            },
            { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } }
        );
    } catch (error) {
        console.error("Impossible de charger les podcasts et vidéos.", error);
        return Response.json({ podcasts: [], videos: [], error: "Médias indisponibles." }, { status: 503 });
    }
}
