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
    // Deux modifications possibles : publier / masquer, et changer la vignette.
    const update = {};
    if (body?.isPublished !== undefined) {
        if (typeof body.isPublished !== "boolean") return Response.json({ error: "Statut invalide." }, { status: 400 });
        update.is_published = body.isPublished;
        if (body.isPublished) update.published_at = new Date().toISOString();
    }
    if (body?.imageUrl !== undefined) {
        let image;
        try {
            image = new URL(String(body.imageUrl));
        } catch {
            return Response.json({ error: "Adresse de la vignette invalide." }, { status: 400 });
        }
        if (image.protocol !== "https:") return Response.json({ error: "La vignette doit être en HTTPS." }, { status: 400 });
        update.image_url = image.href;
    }
    // Textes modifiables après publication : titre, description, durée.
    if (body?.title !== undefined) {
        const title = typeof body.title === "string" ? body.title.trim() : "";
        if (!title || title.length > 160) return Response.json({ error: "Le titre est obligatoire (160 caractères maximum)." }, { status: 400 });
        update.title = title;
    }
    if (body?.description !== undefined) {
        if (typeof body.description !== "string" || body.description.length > 600) return Response.json({ error: "La description est trop longue (600 caractères maximum)." }, { status: 400 });
        update.description = body.description.trim();
    }
    if (body?.durationLabel !== undefined) {
        if (typeof body.durationLabel !== "string" || body.durationLabel.length > 20) return Response.json({ error: "La durée est trop longue (ex. « 18 min »)." }, { status: 400 });
        update.duration_label = body.durationLabel.trim();
    }
    if (!Object.keys(update).length) return Response.json({ error: "Aucune modification demandée." }, { status: 400 });

    const { data, error } = await auth.supabase
        .from("media_items")
        .update(update)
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
