import { createPublicSupabaseClient } from "../../../lib/supabase/server";
import { mapMediaRow, mediaTableMissing } from "../../../lib/media";

// Podcasts et vidéos publiés, pour la page d'accueil.
export const dynamic = "force-dynamic";

export async function GET() {
    try {
        const supabase = createPublicSupabaseClient();
        const { data, error } = await supabase
            .from("media_items")
            .select("*")
            .eq("is_published", true)
            .order("published_at", { ascending: false })
            .limit(30);
        if (error) {
            // Migration pas encore appliquée : pas de média, sans erreur pour le visiteur.
            if (mediaTableMissing(error)) return Response.json({ podcasts: [], videos: [] });
            throw error;
        }
        const items = data.map(mapMediaRow);
        return Response.json(
            {
                podcasts: items.filter((item) => item.kind === "podcast").slice(0, 6),
                videos: items.filter((item) => item.kind === "video").slice(0, 6)
            },
            { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } }
        );
    } catch (error) {
        console.error("Impossible de charger les podcasts et vidéos.", error);
        return Response.json({ podcasts: [], videos: [], error: "Médias indisponibles." }, { status: 503 });
    }
}
