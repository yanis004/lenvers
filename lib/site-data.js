// Données éditoriales du site (rubriques, articles publiés, alerte info, direct en cours).
// Utilisé par /api/site-data et par les pages servies déjà remplies (accueil, rubriques, articles).
// Petit cache en mémoire (3 s) : plusieurs visites simultanées ne relisent pas la base à chaque fois.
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
// Court : regroupe seulement les visites quasi simultanées. Le cache Netlify (vidé à chaque
// publication) fait l'essentiel ; une mémoire longue y remettrait d'anciennes données.
export const MEMORY_MS = 3000;

// Lecture en cours, partagée : beaucoup de lecteurs au même instant (ex. juste après une
// publication pendant un direct) ne lancent qu'une seule lecture de la base, pas une chacun.
let pending = null;
let generation = 0;

// Oublie les données en mémoire (appelé à chaque publication, avant de vider le cache Netlify).
export function forgetSiteData() {
    memory = { data: null, at: 0 };
    pending = null;
    generation += 1;
}

export async function loadSiteData() {
    if (memory.data && Date.now() - memory.at < MEMORY_MS) return memory.data;
    if (pending) return pending;
    const started = generation;
    pending = readSiteData().then((data) => {
        // Une publication arrivée pendant la lecture : on ne garde pas ce résultat peut-être périmé.
        if (started === generation) memory = { data, at: Date.now() };
        return data;
    }).finally(() => {
        if (started === generation) pending = null;
    });
    return pending;
}

async function readSiteData() {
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
    return { categories: mappedCategories, articles: mappedArticles, ...antenne };
}
