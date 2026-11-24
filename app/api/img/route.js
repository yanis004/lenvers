import { publishedArticleImage, downloadImage, resizeForSite, imageHeaders } from "../../../lib/image-variant";

// Photo d'article allégée pour l'affichage sur le site : redimensionnée à la largeur utile
// et convertie en WebP (souvent 10 fois plus légère que l'originale).
// En cas de problème, on renvoie vers la photo d'origine : l'image s'affiche quand même.
export const dynamic = "force-dynamic";

const WIDTHS = [400, 800, 1200, 1600];

export async function GET(request) {
    const params = new URL(request.url).searchParams;
    const slug = params.get("slug") || "";
    const asked = Number.parseInt(params.get("w") || "800", 10);
    const width = WIDTHS.find((value) => value >= asked) || WIDTHS.at(-1);

    let imageUrl;
    try {
        imageUrl = await publishedArticleImage(slug);
    } catch (error) {
        console.error("Photo allégée : article illisible.", error);
        return new Response("Photo indisponible.", { status: 503 });
    }
    if (!imageUrl) return new Response("Photo introuvable.", { status: 404 });

    try {
        const output = await resizeForSite(await downloadImage(imageUrl), width);
        return new Response(output, { headers: imageHeaders("image/webp", output.length) });
    } catch (error) {
        console.error(`Photo allégée de « ${slug} » impossible, photo d’origine utilisée.`, error?.message || error);
        return Response.redirect(imageUrl, 302);
    }
}
