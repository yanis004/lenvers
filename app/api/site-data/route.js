import { createPublicSupabaseClient, mapArticleRow, mapCategoryRow } from "../../../lib/supabase/server";

export async function GET() {
    try {
        const supabase = createPublicSupabaseClient();
        const [{ data: categories, error: categoriesError }, { data: articles, error: articlesError }] =
            await Promise.all([
                supabase.from("categories").select("*").order("sort_order"),
                supabase.from("articles")
                    .select("*")
                    .eq("is_published", true)
                    .order("is_featured", { ascending: false })
                    .order("sort_order")
                    .order("published_at", { ascending: false })
            ]);

        if (categoriesError) throw categoriesError;
        if (articlesError) throw articlesError;
        if (!categories.length) throw new Error("Les rubriques ne sont pas encore initialisées.");

        const categoryBySlug = new Map(categories.map((category) => [category.slug, category]));
        const mappedArticles = articles.map((article) => ({
            ...mapArticleRow(article),
            categoryTitle: categoryBySlug.get(article.category_key)?.title || article.category
        }));
        const mappedCategories = Object.fromEntries(categories.map((category) => [
            category.slug,
            {
                ...mapCategoryRow(category),
                articles: mappedArticles
                    .filter((article) => article.categoryKey === category.slug)
                    .map((article) => ({
                        slug: article.slug,
                        categorie: article.categorie,
                        type: article.type,
                        titre: article.titre,
                        desc: article.desc
                    }))
            }
        ]));

        return Response.json({ categories: mappedCategories, articles: mappedArticles });
    } catch (error) {
        console.error("Impossible de charger le contenu éditorial Supabase.", error);
        return Response.json(
            { error: "Le contenu éditorial Supabase est indisponible. Vérifie la migration SQL et réessaie." },
            { status: 503 }
        );
    }
}
