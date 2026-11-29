// Données éditoriales du site (rubriques, articles publiés, alerte info, direct en cours).
// Utilisé par /api/site-data et par les pages servies déjà remplies (accueil, rubriques, articles).
// Petit cache en mémoire (20 s) : plusieurs visites rapprochées ne relisent pas la base à chaque fois.
import { createPublicSupabaseClient, createServiceSupabaseClient, mapArticleRow, mapCategoryRow } from "./supabase/server";
import { activeBreaking, mapLiveEvent, tableMissing } from "./antenne";

// Alerte info en cours (réglage lu par le serveur) et direct en cours. Facultatifs :
// une erreur ici n'empêche jamais l'affichage des articles.
async function readAntenne(supabase) {
    const antenne = { breaking: null, live: null };
    try {
        const { data, error } = await createServiceSupabaseClient().from("site_settings")
            .select("value").eq("key", "breaking_news").maybeSingle();
        if (error && !tableMissing(error)) throw error;
        antenne.breaking = activeBreaking(data?.value);
    } catch (error) {
        console.error("Alerte info illisible.", error?.message || error);
    }
    try {
        const { data, error } = await supabase.from("live_events").select("*")
            .eq("status", "live").order("created_at", { ascending: false }).limit(1).maybeSingle();
        if (error && !tableMissing(error)) throw error;
        antenne.live = data ? mapLiveEvent(data) : null;
    } catch (error) {
        console.error("Direct en cours illisible.", error?.message || error);
    }
    return antenne;
}

let memory = { data: null, at: 0 };
const MEMORY_MS = 20000;

export async function loadSiteData() {
    if (memory.data && Date.now() - memory.at < MEMORY_MS) return memory.data;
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

    const antenne = await readAntenne(supabase);
    const data = { categories: mappedCategories, articles: mappedArticles, ...antenne };
    memory = { data, at: Date.now() };
    return data;
}
