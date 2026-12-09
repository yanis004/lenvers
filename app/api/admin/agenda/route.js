import { requireAdmin } from "../../../../lib/supabase/server";
import { AGENDA_FIELDS, AGENDA_MIGRATION_MESSAGE, cleanAgendaInput, tableMissing } from "../../../../lib/agenda";
import { purgeAgendaCache } from "../../../../lib/purge-cache";

// Administration de « Sortir à Lille » : liste (GET), ajout (POST), suppression (DELETE).
export const dynamic = "force-dynamic";

function failure(error, label) {
    if (tableMissing(error)) return Response.json({ error: AGENDA_MIGRATION_MESSAGE }, { status: 503 });
    console.error(label, error);
    return Response.json({ error: "Opération impossible pour le moment." }, { status: 500 });
}

export async function GET() {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const since = new Date(Date.now() - 2 * 86400 * 1000).toISOString();
    const { data, error } = await auth.supabase.from("agenda_events")
        .select(AGENDA_FIELDS)
        .gte("starts_at", since)
        .order("starts_at", { ascending: true })
        .limit(100);
    if (error) return failure(error, "Agenda : lecture impossible.");
    return Response.json({ events: data });
}

export async function POST(request) {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const input = cleanAgendaInput(await request.json().catch(() => ({})));
    if (input.error) return Response.json({ error: input.error }, { status: 400 });
    const { data, error } = await auth.supabase.from("agenda_events")
        .insert(input.row)
        .select(AGENDA_FIELDS)
        .single();
    if (error) return failure(error, "Agenda : ajout impossible.");
    await purgeAgendaCache();
    return Response.json({ event: data }, { status: 201 });
}

export async function DELETE(request) {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const body = await request.json().catch(() => ({}));
    if (typeof body?.id !== "string") return Response.json({ error: "Sortie inconnue." }, { status: 400 });
    const { data, error } = await auth.supabase.from("agenda_events")
        .delete()
        .eq("id", body.id)
        .select("id")
        .maybeSingle();
    if (error) return failure(error, "Agenda : suppression impossible.");
    if (!data) return Response.json({ error: "Sortie introuvable." }, { status: 404 });
    await purgeAgendaCache();
    return Response.json({ deleted: data.id });
}
