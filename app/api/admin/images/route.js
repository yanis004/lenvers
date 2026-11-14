import { requireAdmin } from "../../../../lib/supabase/server";

const MIME_TYPES = new Map([
    ["image/jpeg", "jpg"],
    ["image/png", "png"],
    ["image/webp", "webp"],
    ["image/avif", "avif"]
]);

export async function POST(request) {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;

    let formData;
    try {
        formData = await request.formData();
    } catch {
        return Response.json({ error: "Fichier image manquant." }, { status: 400 });
    }

    const file = formData.get("file");
    if (!file || typeof file.arrayBuffer !== "function") {
        return Response.json({ error: "Sélectionne une image à envoyer." }, { status: 400 });
    }
    const extension = MIME_TYPES.get(file.type);
    if (!extension) {
        return Response.json({ error: "Format refusé. Utilise JPG, PNG, WebP ou AVIF." }, { status: 400 });
    }
    // Vercel plafonne le corps des requêtes à 4,5 Mo : au-delà, la requête
    // n'atteint jamais cette route. On aligne la limite sur 4 Mo.
    if (file.size < 1 || file.size > 4 * 1024 * 1024) {
        return Response.json({ error: "L’image doit peser au maximum 4 Mo." }, { status: 400 });
    }

    const path = `${auth.user.id}/${crypto.randomUUID()}.${extension}`;
    const { error } = await auth.supabase.storage
        .from("article-images")
        .upload(path, file, { contentType: file.type, upsert: false });
    if (error) {
        console.error("Impossible d’envoyer l’image dans Supabase Storage.", error);
        return Response.json({ error: "Impossible d’envoyer l’image." }, { status: 503 });
    }

    const { data } = auth.supabase.storage.from("article-images").getPublicUrl(path);
    return Response.json({ path, url: data.publicUrl }, { status: 201 });
}
