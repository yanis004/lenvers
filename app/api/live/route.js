import { createPublicSupabaseClient } from "../../../lib/supabase/server";
import { mapLiveEvent, mapLivePost, tableMissing, ANTENNE_MIGRATION_MESSAGE } from "../../../lib/antenne";

// Direct : un événement et ses messages. Sans « slug », le direct en cours le plus récent.
// « since » (date ISO) : seulement les messages plus récents, pour la mise à jour automatique.
export const dynamic = "force-dynamic";

export async function GET(request) {
    const params = new URL(request.url).searchParams;
    const slug = params.get("slug") || "";
    const sinceRaw = params.get("since") || "";
    const since = Date.parse(sinceRaw);
    // Lectures « simples » (pastille d'accueil, première ouverture d'une page direct) : mises en cache
    // 15 s par la CDN. Les mises à jour « temps réel » (paramètre `since`, polling du direct ouvert)
    // restent sans cache pour que chaque nouveau message apparaisse tout de suite.
    const headers = sinceRaw
        ? { "Cache-Control": "no-store" }
        : { "Cache-Control": "public, max-age=0, must-revalidate", "Netlify-CDN-Cache-Control": "public, max-age=15, stale-while-revalidate=60" };
    try {
        const supabase = createPublicSupabaseClient();
        let query = supabase.from("live_events").select("*");
        query = slug
            ? query.eq("slug", slug)
            : query.eq("status", "live").order("created_at", { ascending: false }).limit(1);
        const { data: event, error } = await query.maybeSingle();
        if (error) throw error;
        if (!event) return Response.json({ event: null, posts: [] }, { status: slug ? 404 : 200, headers });

        let posts = supabase.from("live_posts").select("*").eq("event_id", event.id)
            .order("created_at", { ascending: false }).limit(300);
        if (Number.isFinite(since)) posts = posts.gt("created_at", new Date(since).toISOString());
        const { data: rows, error: postsError } = await posts;
        if (postsError) throw postsError;

        const { data: ids, error: idsError } = await supabase.from("live_posts").select("id").eq("event_id", event.id);
        if (idsError) throw idsError;

        return Response.json({
            event: mapLiveEvent(event),
            posts: rows.map(mapLivePost),
            // Identifiants encore en ligne : permet de retirer chez le lecteur un message supprimé.
            ids: ids.map((row) => row.id)
        }, { headers });
    } catch (error) {
        if (tableMissing(error)) {
            console.error(ANTENNE_MIGRATION_MESSAGE);
            return Response.json({ event: null, posts: [] });
        }
        console.error("Direct : lecture impossible.", error);
        return Response.json({ error: "Direct momentanément indisponible." }, { status: 503 });
    }
}
