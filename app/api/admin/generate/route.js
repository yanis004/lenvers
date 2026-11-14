import { requireAdmin, createServiceSupabaseClient } from "../../../../lib/supabase/server";
import { generateDraftArticles } from "../../../../lib/news/generate";

// Bouton « Générer maintenant » de l'administration : un brouillon à la fois.
export const maxDuration = 60;

export async function POST() {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;

    try {
        const report = await generateDraftArticles({
            supabase: createServiceSupabaseClient(),
            limit: 1,
            timeBudgetMs: 55000
        });
        return Response.json(report);
    } catch (error) {
        console.error("La génération manuelle d’article a échoué.", error);
        const message = error?.code === "CONFIG" ? error.message
            : error?.code === "PGRST205"
            ? "Tables manquantes : exécute la migration 202611140001_ai_articles.sql dans Supabase."
            : error?.message?.includes("SUPABASE_SERVICE_ROLE_KEY") ? error.message
            : "La génération a échoué. Réessaie dans un instant.";
        return Response.json({ error: message }, { status: 500 });
    }
}
