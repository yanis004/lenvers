import { requireAdmin } from "../../../../../lib/supabase/server";
import { mapMediaRow } from "../../../../../lib/media";
import { readEnv } from "../../../../../lib/env";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(request, { params }) {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const { id } = await params;
    if (!UUID.test(id)) return Response.json({ error: "Média introuvable." }, { status: 404 });
    let body;
    try {
        body = await request.json();
    } catch {
        return Response.json({ error: "Requête invalide." }, { status: 400 });
    }
    if (typeof body?.isPublished !== "boolean") return Response.json({ error: "Statut invalide." }, { status: 400 });

    const { data, error } = await auth.supabase
        .from("media_items")
        .update({ is_published: body.isPublished, ...(body.isPublished ? { published_at: new Date().toISOString() } : {}) })
        .eq("id", id)
        .select("*")
        .maybeSingle();
    if (error) {
        console.error("Impossible de modifier le média.", error);
        return Response.json({ error: "Impossible de modifier ce média." }, { status: 503 });
    }
    if (!data) return Response.json({ error: "Média introuvable." }, { status: 404 });
    return Response.json(mapMediaRow(data));
}

export async function DELETE(_request, { params }) {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const { id } = await params;
    if (!UUID.test(id)) return Response.json({ error: "Média introuvable." }, { status: 404 });

    const { data, error } = await auth.supabase
        .from("media_items")
        .delete()
        .eq("id", id)
        .select("audio_url,video_url,image_url")
        .maybeSingle();
    if (error) {
        console.error("Impossible de supprimer le média.", error);
        return Response.json({ error: "Impossible de supprimer ce média." }, { status: 503 });
    }
    if (!data) return Response.json({ error: "Média introuvable." }, { status: 404 });

    // Fichiers hébergés chez nous (audio, vidéo) : on les supprime aussi du stockage.
    const storageBase = `${readEnv("NEXT_PUBLIC_SUPABASE_URL")}/storage/v1/object/public/`;
    for (const [bucket, url] of [["podcasts", data.audio_url], ["videos", data.video_url]]) {
        const prefix = `${storageBase}${bucket}/`;
        if (!url?.startsWith(prefix)) continue;
        const path = decodeURIComponent(url.slice(prefix.length));
        const { error: storageError } = await auth.supabase.storage.from(bucket).remove([path]);
        if (storageError) console.error(`Fichier non supprimé du stockage ${bucket}.`, storageError);
    }
    return Response.json({ deleted: id });
}
