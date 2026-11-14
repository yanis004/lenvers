import { requireAdmin } from "../../../../lib/supabase/server";
import { validateMedia, toMediaRow, mapMediaRow, mediaTableMissing, MEDIA_MIGRATION_MESSAGE } from "../../../../lib/media";

export async function GET() {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const { data, error } = await auth.supabase
        .from("media_items")
        .select("*")
        .order("published_at", { ascending: false });
    if (error) {
        if (mediaTableMissing(error)) return Response.json({ error: MEDIA_MIGRATION_MESSAGE }, { status: 503 });
        console.error("Impossible de charger les médias.", error);
        return Response.json({ error: "Impossible de charger les podcasts et vidéos." }, { status: 503 });
    }
    return Response.json(data.map(mapMediaRow));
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
    const invalid = validateMedia(body);
    if (invalid) return Response.json({ error: invalid }, { status: 400 });

    const { data, error } = await auth.supabase
        .from("media_items")
        .insert(toMediaRow(body))
        .select("*")
        .single();
    if (error) {
        if (mediaTableMissing(error)) return Response.json({ error: MEDIA_MIGRATION_MESSAGE }, { status: 503 });
        console.error("Impossible d’ajouter le média.", error);
        return Response.json({ error: "Impossible d’enregistrer ce média." }, { status: 503 });
    }
    return Response.json(mapMediaRow(data), { status: 201 });
}
