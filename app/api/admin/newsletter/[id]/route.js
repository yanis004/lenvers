import { requireAdmin } from "../../../../../lib/supabase/server";

export async function DELETE(_request, { params }) {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const { id } = await params;
    const { data, error } = await auth.supabase
        .from("newsletter_subscribers")
        .delete()
        .eq("id", id)
        .select("id");
    if (error) return Response.json({ error: "Suppression impossible." }, { status: 503 });
    if (!data.length) return Response.json({ error: "Inscrit introuvable." }, { status: 404 });
    return Response.json({ ok: true });
}
