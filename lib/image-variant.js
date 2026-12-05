import sharp from "sharp";
import { createPublicSupabaseClient } from "./supabase/server";
import { renderShareCard } from "./share-card";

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

// Une seconde tentative si la première échoue (lenteur passagère du site d'origine).
export async function downloadImage(url) {
    try {
        return await downloadOnce(url, 8000);
    } catch (error) {
        if (/trop lourde/.test(error?.message || "")) throw error;
        return downloadOnce(url, 10000);
    }
}

async function downloadOnce(url, timeout) {
    // Agent identifié : exigé par Wikimedia et Flickr pour les téléchargements automatiques.
    const response = await fetch(url, { headers: { "User-Agent": process.env.IMAGE_FETCH_USER_AGENT || "Mozilla/5.0 (compatible; MediaFreePhotoSearch/1.0)" }, signal: AbortSignal.timeout(timeout) });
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

// 32 px : aperçu flou affiché pendant le chargement de la vraie photo (quelques centaines d'octets).
const SITE_WIDTHS = [32, 400, 800, 1200, 1600];

// Réponse « photo du site » ; en cas d'échec, renvoi vers la photo d'origine.
export async function siteImageResponse(slug, askedWidth) {
    const asked = Number.parseInt(askedWidth || "800", 10);
    const width = SITE_WIDTHS.find((value) => value >= asked) || SITE_WIDTHS.at(-1);
    let imageUrl;
    try {
        imageUrl = await publishedArticleImage(slug);
    } catch (error) {
        console.error("Photo allégée : article illisible.", error);
        return new Response("Photo indisponible.", { status: 503, headers: { "Cache-Control": "no-store" } });
    }
    if (!imageUrl) return new Response("Photo introuvable.", { status: 404, headers: { "Cache-Control": "no-store" } });
    try {
        const output = await resizeForSite(await downloadImage(imageUrl), width);
        return new Response(output, { headers: imageHeaders("image/webp", output.length) });
    } catch (error) {
        console.error(`Photo allégée de « ${slug} » impossible, photo d’origine utilisée.`, error?.message || error);
        return new Response(null, { status: 302, headers: { Location: imageUrl, "Cache-Control": "no-store" } });
    }
}

// Réponse « aperçu de partage » ; en cas d'échec, l'image L'envers par défaut.
export async function shareImageResponse(slug, request) {
    const fallback = () => new Response(null, {
        status: 302,
        headers: { Location: new URL("/legacy/images/og-default.png", request.url).href, "Cache-Control": "no-store" }
    });
    let imageUrl;
    try {
        imageUrl = await publishedArticleImage(slug);
    } catch (error) {
        console.error("Image de partage : article illisible.", error);
        return fallback();
    }
    if (!imageUrl) return fallback();
    let photo;
    try {
        photo = await downloadImage(imageUrl);
    } catch (error) {
        console.error(`Image de partage : photo de « ${slug} » inutilisable.`, error?.message || error);
        return fallback();
    }
    // Visuel façon Brut (photo, logo, titre en bandeaux blancs) ; s'il échoue, la photo seule, recadrée.
    try {
        const { data: article } = await createPublicSupabaseClient().from("articles")
            .select("title,category").eq("slug", slug).eq("is_published", true).maybeSingle();
        if (article?.title) {
            let logo = null;
            try {
                const response = await fetch(new URL("/legacy/images/logo-blanc.png", request.url), { signal: AbortSignal.timeout(4000) });
                if (response.ok) logo = Buffer.from(await response.arrayBuffer());
            } catch { /* sans logo : « L'ENVERS » écrit à la place */ }
            const card = await renderShareCard({ title: article.title, category: article.category || "", photo, logo });
            return new Response(card, { headers: imageHeaders("image/jpeg", card.length) });
        }
    } catch (error) {
        console.error(`Image de partage : visuel de « ${slug} » impossible, photo seule.`, error?.message || error);
    }
    try {
        const output = await cropForShare(photo);
        return new Response(output, { headers: imageHeaders("image/jpeg", output.length) });
    } catch (error) {
        console.error(`Image de partage : photo de « ${slug} » inutilisable.`, error?.message || error);
        return fallback();
    }
}
