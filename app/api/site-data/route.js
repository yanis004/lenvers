import { loadSiteData } from "../../../lib/site-data";

// Données du site pour les pages. Cache court (10 s) sur le réseau Netlify, puis rafraîchi en
// arrière-plan pendant 30 s : pensé pour les directs, une publication apparaît en ~10-15 s.
export async function GET() {
    try {
        return Response.json(await loadSiteData(), {
            headers: {
                "Cache-Control": "public, max-age=0, must-revalidate",
                // Étiqueté « site-data » : vidé instantanément à chaque publication (voir lib/purge-cache).
                "Netlify-Cache-Tag": "site-data",
                "Netlify-CDN-Cache-Control": "public, durable, max-age=10, stale-while-revalidate=30"
            }
        });
    } catch (error) {
        console.error("Impossible de charger le contenu éditorial Supabase.", error);
        return Response.json(
            { error: "Le contenu éditorial Supabase est indisponible. Vérifie la migration SQL et réessaie." },
            { status: 503, headers: { "Cache-Control": "no-store" } }
        );
    }
}
