import { siteImageResponse } from "../../../../../../lib/image-variant";

// Photo d'article allégée : /api/img/<article>/<largeur>/<version>.
// Tout est dans le chemin (pas de « ?… ») : le cache Netlify distingue ainsi chaque photo.
export const dynamic = "force-dynamic";

export async function GET(_request, { params }) {
    const { slug, width, version } = await params;
    return siteImageResponse(decodeURIComponent(slug), width, version);
}
