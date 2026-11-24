import { shareImageResponse } from "../../../lib/image-variant";

// Ancienne adresse (/api/share-image?slug=…), gardée pour les aperçus déjà partagés.
export const dynamic = "force-dynamic";

export async function GET(request) {
    const response = await shareImageResponse(new URL(request.url).searchParams.get("slug") || "", request);
    response.headers.set("Netlify-Vary", "query");
    return response;
}
