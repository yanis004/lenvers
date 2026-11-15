import { requireAdmin } from "../../../../../lib/supabase/server";
import { mapStationRow } from "../../../../../lib/radio";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(request, { params }) {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const { id } = await params;
    if (!UUID.test(id)) return Response.json({ error: "Station introuvable." }, { status: 404 });
    let body;
    try {
        body = await request.json();
    } catch {
        return Response.json({ error: "Requête invalide." }, { status: 400 });
    }
    if (typeof body?.isActive !== "boolean") return Response.json({ error: "Statut invalide." }, { status: 400 });
    const { data, error } = await auth.supabase
        .from("radio_stations").update({ is_active: body.isActive }).eq("id", id).select("*").maybeSingle();
    if (error) return Response.json({ error: "Impossible de modifier la station." }, { status: 503 });
    if (!data) return Response.json({ error: "Station introuvable." }, { status: 404 });
    return Response.json(mapStationRow(data));
}

export async function DELETE(_request, { params }) {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const { id } = await params;
    if (!UUID.test(id)) return Response.json({ error: "Station introuvable." }, { status: 404 });
    const { data, error } = await auth.supabase.from("radio_stations").delete().eq("id", id).select("id").maybeSingle();
    if (error) return Response.json({ error: "Impossible de supprimer la station." }, { status: 503 });
    if (!data) return Response.json({ error: "Station introuvable." }, { status: 404 });
    return Response.json({ deleted: data.id });
}
