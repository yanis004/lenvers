import { siteImageResponse } from "../../../lib/image-variant";

// Ancienne adresse (/api/img?slug=…&w=…), gardée pour les pages déjà en cache.
// Les nouvelles pages utilisent /api/img/<article>/<largeur>/<version>.
export const dynamic = "force-dynamic";

export async function GET(request) {
    const params = new URL(request.url).searchParams;
    const response = await siteImageResponse(params.get("slug") || "", params.get("w"));
    response.headers.set("Netlify-Vary", "query");
    return response;
}
