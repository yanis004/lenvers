import { createPublicSupabaseClient } from "../lib/supabase/server";
import { siteUrl } from "../lib/seo";

// sitemap.xml : liste des pages et des articles publiés, pour que Google les découvre vite.
// Régénéré au plus toutes les heures.
export const revalidate = 3600;

export default async function sitemap() {
    const base = siteUrl();
    const entries = [
        { url: `${base}/legacy/index.html`, changeFrequency: "hourly", priority: 1 },
        { url: `${base}/legacy/jeux.html`, changeFrequency: "daily", priority: 0.6 },
        { url: `${base}/legacy/sortir.html`, changeFrequency: "daily", priority: 0.6 },
        { url: `${base}/legacy/qui-sommes-nous.html`, changeFrequency: "monthly", priority: 0.4 },
        { url: `${base}/legacy/mentions-legales.html`, changeFrequency: "yearly", priority: 0.1 },
        { url: `${base}/legacy/confidentialite.html`, changeFrequency: "yearly", priority: 0.1 }
    ];
    try {
        const supabase = createPublicSupabaseClient();
        const [categories, articles] = await Promise.all([
            supabase.from("categories").select("slug").order("sort_order"),
            supabase.from("articles").select("slug,updated_at,published_at")
                .eq("is_published", true)
                .order("published_at", { ascending: false, nullsFirst: false })
                .limit(5000)
        ]);
        if (categories.error) throw categories.error;
        if (articles.error) throw articles.error;
        categories.data.forEach((category) => entries.push({
            url: `${base}/legacy/rubrique.html?cat=${encodeURIComponent(category.slug)}`,
            changeFrequency: "daily",
            priority: 0.7
        }));
        articles.data.forEach((article) => entries.push({
            url: `${base}/legacy/article.html?slug=${encodeURIComponent(article.slug)}`,
            lastModified: article.updated_at || article.published_at || undefined,
            changeFrequency: "weekly",
            priority: 0.6
        }));
    } catch (error) {
        // Le plan du site reste valide avec les pages fixes ; l'erreur est journalisée.
        console.error("sitemap.xml : articles indisponibles.", error);
    }
    return entries;
}
