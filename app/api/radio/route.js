import { createPublicSupabaseClient } from "../../../lib/supabase/server";
import { DEFAULT_STATIONS, mapStationRow } from "../../../lib/radio";
import { mediaTableMissing } from "../../../lib/media";

// Stations de radio proposées dans le mini-lecteur.
export const dynamic = "force-dynamic";

export async function GET() {
    const headers = { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600" };
    try {
        const { data, error } = await createPublicSupabaseClient()
            .from("radio_stations")
            .select("*")
            .eq("is_active", true)
            .order("sort_order")
            .order("created_at");
        if (error) {
            // Migration pas encore appliquée : stations par défaut.
            if (mediaTableMissing(error)) return Response.json({ stations: DEFAULT_STATIONS }, { headers });
            throw error;
        }
        return Response.json({ stations: data.map(mapStationRow) }, { headers });
    } catch (error) {
        console.error("Impossible de charger les stations de radio.", error);
        return Response.json({ stations: DEFAULT_STATIONS }, { headers });
    }
}
