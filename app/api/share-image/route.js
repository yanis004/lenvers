import { publishedArticleImage, downloadImage, cropForShare, imageHeaders } from "../../../lib/image-variant";

// Image de partage d'un article : sa photo d'illustration recadrée en 1200 × 630 (format attendu
// par Instagram, WhatsApp, Facebook, X, LinkedIn) et allégée (~100 Ko). Les photos d'origine
// pèsent souvent plus d'1 Mo : au-delà de quelques centaines de Ko, les applications
// n'affichent pas d'aperçu.
export const dynamic = "force-dynamic";

function fallback(request) {
    return Response.redirect(new URL("/legacy/images/og-default.png", request.url), 302);
}

export async function GET(request) {
    const slug = new URL(request.url).searchParams.get("slug") || "";
    let imageUrl;
    try {
        imageUrl = await publishedArticleImage(slug);
    } catch (error) {
        console.error("Image de partage : article illisible.", error);
        return fallback(request);
    }
    if (!imageUrl) return fallback(request);

    try {
        const output = await cropForShare(await downloadImage(imageUrl));
        return new Response(output, { headers: imageHeaders("image/jpeg", output.length) });
    } catch (error) {
        console.error(`Image de partage : photo de « ${slug} » inutilisable.`, error?.message || error);
        return fallback(request);
    }
}
