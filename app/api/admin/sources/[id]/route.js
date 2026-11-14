import { requireAdmin } from "../../../../../lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(request, { params }) {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const { id } = await params;
    if (!UUID.test(id)) return Response.json({ error: "Flux introuvable." }, { status: 404 });

    let body;
    try {
        body = await request.json();
    } catch {
        return Response.json({ error: "Requête invalide." }, { status: 400 });
    }
    if (typeof body?.isActive !== "boolean") return Response.json({ error: "Statut invalide." }, { status: 400 });

    const { data, error } = await auth.supabase
        .from("news_sources")
        .update({ is_active: body.isActive })
        .eq("id", id)
        .select("id,is_active")
        .maybeSingle();
    if (error) {
        console.error("Impossible de modifier le flux.", error);
        return Response.json({ error: "Impossible de modifier le flux." }, { status: 503 });
    }
    if (!data) return Response.json({ error: "Flux introuvable." }, { status: 404 });
    return Response.json(data);
}

export async function DELETE(_request, { params }) {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const { id } = await params;
    if (!UUID.test(id)) return Response.json({ error: "Flux introuvable." }, { status: 404 });

    const { data, error } = await auth.supabase
        .from("news_sources")
        .delete()
        .eq("id", id)
        .select("id")
        .maybeSingle();
    if (error) {
        console.error("Impossible de supprimer le flux.", error);
        return Response.json({ error: "Impossible de supprimer le flux." }, { status: 503 });
    }
    if (!data) return Response.json({ error: "Flux introuvable." }, { status: 404 });
    return Response.json({ deleted: data.id });
}
