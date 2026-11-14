import { createServiceSupabaseClient } from "../../../lib/supabase/server";
import { getLiveHeadlines } from "../../../lib/news/live";

// Fil d'info de la page d'accueil : derniers titres des flux actifs.
// Mis en cache 2 minutes (serveur et CDN) pour ne pas solliciter les médias à chaque visite.
export const dynamic = "force-dynamic";

export async function GET() {
    try {
        const items = await getLiveHeadlines(createServiceSupabaseClient(), { limit: 12 });
        return Response.json(
            { items, updatedAt: new Date().toISOString() },
            { headers: { "Cache-Control": "public, s-maxage=120, stale-while-revalidate=600" } }
        );
    } catch (error) {
        console.error("Impossible de construire le fil d’info.", error);
        return Response.json({ items: [], error: "Fil d’info indisponible." }, { status: 503 });
    }
}
