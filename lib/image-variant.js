import sharp from "sharp";
import { createPublicSupabaseClient } from "./supabase/server";

// Versions allégées des photos d'articles (affichage sur le site et aperçus de partage).
// Seule la photo enregistrée pour un article publié est lue : l'appelant ne fournit jamais d'adresse.
const MAX_SOURCE_BYTES = 20 * 1024 * 1024;

export async function publishedArticleImage(slug) {
    if (!slug || slug.length > 200) return null;
    const supabase = createPublicSupabaseClient();
    const { data, error } = await supabase.from("articles")
        .select("image_url")
        .eq("slug", slug)
        .eq("is_published", true)
        .maybeSingle();
    if (error) throw error;
    const url = data?.image_url || "";
    try {
        return new URL(url).protocol === "https:" ? url : null;
    } catch {
        return null;
    }
}

export async function downloadImage(url) {
    const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error(`photo indisponible (${response.status})`);
    if (Number(response.headers.get("content-length") || 0) > MAX_SOURCE_BYTES) throw new Error("photo trop lourde");
    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.length > MAX_SOURCE_BYTES) throw new Error("photo trop lourde");
    return buffer;
}

// Photo du site : largeur demandée (jamais agrandie), WebP.
export function resizeForSite(buffer, width) {
    return sharp(buffer, { failOn: "none" })
        .rotate()
        .resize({ width, withoutEnlargement: true })
        .webp({ quality: 74, effort: 4 })
        .toBuffer();
}

// Aperçu de partage : 1200 × 630, JPEG (format le mieux accepté par les applications).
export function cropForShare(buffer) {
    return sharp(buffer, { failOn: "none" })
        .rotate()
        .resize(1200, 630, { fit: "cover", position: sharp.strategy.attention })
        .jpeg({ quality: 78, mozjpeg: true, progressive: true })
        .toBuffer();
}

// En-têtes de cache : l'adresse contient un numéro de version (v), elle change quand la photo change.
export function imageHeaders(type, length) {
    return {
        "Content-Type": type,
        "Content-Length": String(length),
        "Cache-Control": "public, max-age=2592000, immutable",
        "Netlify-CDN-Cache-Control": "public, max-age=31536000, durable"
    };
}
