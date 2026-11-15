import { requireAdmin } from "../../../../lib/supabase/server";
import { mapStationRow, validateStation, RADIO_MIGRATION_MESSAGE } from "../../../../lib/radio";
import { mediaTableMissing } from "../../../../lib/media";

export async function GET() {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const { data, error } = await auth.supabase.from("radio_stations").select("*").order("sort_order").order("created_at");
    if (error) {
        if (mediaTableMissing(error)) return Response.json({ error: RADIO_MIGRATION_MESSAGE }, { status: 503 });
        return Response.json({ error: "Impossible de charger les stations." }, { status: 503 });
    }
    return Response.json(data.map(mapStationRow));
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
    const invalid = validateStation(body);
    if (invalid) return Response.json({ error: invalid }, { status: 400 });

    const { data: last } = await auth.supabase.from("radio_stations").select("sort_order").order("sort_order", { ascending: false }).limit(1);
    const { data, error } = await auth.supabase
        .from("radio_stations")
        .insert({
            name: body.name.trim(),
            stream_url: body.streamUrl.trim(),
            website_url: body.websiteUrl ? body.websiteUrl.trim() : null,
            sort_order: (last?.[0]?.sort_order ?? -1) + 1
        })
        .select("*")
        .single();
    if (error) {
        if (mediaTableMissing(error)) return Response.json({ error: RADIO_MIGRATION_MESSAGE }, { status: 503 });
        return Response.json({ error: error.code === "23505" ? "Cette station est déjà dans la liste." : "Impossible d’ajouter la station." }, { status: 400 });
    }
    return Response.json(mapStationRow(data), { status: 201 });
}
