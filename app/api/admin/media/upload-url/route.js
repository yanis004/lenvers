import { requireAdmin } from "../../../../../lib/supabase/server";
import { AUDIO_TYPES, MAX_AUDIO_BYTES, VIDEO_TYPES, MAX_VIDEO_BYTES } from "../../../../../lib/media";

// Autorisation d'envoi signée : le navigateur envoie le fichier (audio ou vidéo)
// directement à Supabase Storage (les fonctions Netlify/Vercel refusent les gros fichiers).
const KINDS = {
    podcast: {
        bucket: "podcasts",
        types: AUDIO_TYPES,
        maxBytes: MAX_AUDIO_BYTES,
        formatError: "Format refusé. Utilise un fichier MP3, M4A, AAC, OGG ou WAV.",
        sizeError: "Le fichier audio doit peser au maximum 50 Mo.",
        migration: "202611150001_media_and_credits.sql"
    },
    video: {
        bucket: "videos",
        types: VIDEO_TYPES,
        maxBytes: MAX_VIDEO_BYTES,
        formatError: "Format refusé. Utilise une vidéo MP4, WebM ou MOV.",
        sizeError: "La vidéo doit peser au maximum 50 Mo (limite du plan gratuit Supabase). Exporte-la en 720p ou raccourcis-la.",
        migration: "202611170001_video_uploads.sql"
    }
};

export async function POST(request) {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    let body;
    try {
        body = await request.json();
    } catch {
        return Response.json({ error: "Requête invalide." }, { status: 400 });
    }
    const kind = KINDS[body?.kind === "video" ? "video" : "podcast"];
    const extension = kind.types.get(body?.contentType);
    if (!extension) return Response.json({ error: kind.formatError }, { status: 400 });
    if (!Number.isFinite(body?.size) || body.size < 1 || body.size > kind.maxBytes) {
        return Response.json({ error: kind.sizeError }, { status: 400 });
    }

    const path = `${new Date().toISOString().slice(0, 7)}/${crypto.randomUUID()}.${extension}`;
    const { data, error } = await auth.supabase.storage.from(kind.bucket).createSignedUploadUrl(path);
    if (error) {
        console.error(`Impossible de préparer l’envoi du fichier (${kind.bucket}).`, error);
        const missing = /bucket not found/i.test(error.message || "");
        return Response.json({
            error: missing
                ? `Le stockage « ${kind.bucket} » n’existe pas encore : exécute la migration ${kind.migration} dans Supabase.`
                : "Impossible de préparer l’envoi du fichier."
        }, { status: 503 });
    }
    const { data: publicData } = auth.supabase.storage.from(kind.bucket).getPublicUrl(path);
    return Response.json({ uploadUrl: data.signedUrl, path, publicUrl: publicData.publicUrl });
}
