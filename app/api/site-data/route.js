import { loadSiteData } from "../../../lib/site-data";

// Données du site pour les pages. Mises en cache 30 s sur le réseau Netlify (puis rafraîchies
// en arrière-plan) : une publication apparaît chez les lecteurs en moins d'une minute.
export async function GET() {
    try {
        return Response.json(await loadSiteData(), {
            headers: {
                "Cache-Control": "public, max-age=0, must-revalidate",
                "Netlify-CDN-Cache-Control": "public, durable, max-age=60, stale-while-revalidate=604800"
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
