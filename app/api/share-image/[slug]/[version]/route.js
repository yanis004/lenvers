import { shareImageResponse } from "../../../../../lib/image-variant";

// Aperçu de partage : /api/share-image/<article>/<version> (chemin unique par article pour le cache Netlify).
export const dynamic = "force-dynamic";

export async function GET(request, { params }) {
    const { slug } = await params;
    return shareImageResponse(decodeURIComponent(slug), request);
}
