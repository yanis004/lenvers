import { requireAdmin } from "../../../../../lib/supabase/server";
import { AUDIO_TYPES, MAX_AUDIO_BYTES } from "../../../../../lib/media";

// Autorisation d'envoi signée : le navigateur envoie le fichier audio directement
// à Supabase Storage (les fonctions Netlify/Vercel refusent les gros fichiers).
export async function POST(request) {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    let body;
    try {
        body = await request.json();
    } catch {
        return Response.json({ error: "Requête invalide." }, { status: 400 });
    }
    const extension = AUDIO_TYPES.get(body?.contentType);
    if (!extension) return Response.json({ error: "Format refusé. Utilise un fichier MP3, M4A, AAC, OGG ou WAV." }, { status: 400 });
    if (!Number.isFinite(body?.size) || body.size < 1 || body.size > MAX_AUDIO_BYTES) {
        return Response.json({ error: "Le fichier audio doit peser au maximum 50 Mo." }, { status: 400 });
    }

    const path = `${new Date().toISOString().slice(0, 7)}/${crypto.randomUUID()}.${extension}`;
    const { data, error } = await auth.supabase.storage.from("podcasts").createSignedUploadUrl(path);
    if (error) {
        console.error("Impossible de préparer l’envoi du fichier audio.", error);
        const missing = /bucket not found/i.test(error.message || "");
        return Response.json({
            error: missing
                ? "Le stockage des podcasts n’existe pas encore : exécute la migration 202611150001_media_and_credits.sql dans Supabase."
                : "Impossible de préparer l’envoi du fichier audio."
        }, { status: 503 });
    }
    const { data: publicData } = auth.supabase.storage.from("podcasts").getPublicUrl(path);
    return Response.json({ uploadUrl: data.signedUrl, path, publicUrl: publicData.publicUrl });
}
