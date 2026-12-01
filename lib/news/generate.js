// Génération d'articles en brouillon à partir des flux d'actualité suivis.
import { createHash } from "node:crypto";
import { readFeed, readArticlePage } from "./feed";
import { writeArticleFromSource, suggestPhotoQueries, choosePhoto } from "./openai";
import { pickFreePhoto } from "../free-photos";
import { slugify, validateArticle, toDatabaseRow, findFreeSlug } from "../articles";

const MAX_ITEM_AGE_MS = 3 * 24 * 60 * 60 * 1000; // on ignore les actualités de plus de 3 jours
const MIN_SOURCE_CHARS = 280; // en dessous, trop peu de matière : risque d'invention

function itemKey(item) {
    return createHash("sha256").update(item.guid || item.link).digest("hex");
}

// Lien source absolu (http/https) ou null : il est affiché aux lecteurs.
function absoluteLink(link, base) {
    try {
        const url = new URL(link, base);
        return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
    } catch {
        return null;
    }
}

function shortError(error) {
    return String(error?.message || error).slice(0, 500);
}

/**
 * @param {object} options
 * @param {import("@supabase/supabase-js").SupabaseClient} options.supabase client service_role
 * @param {number} [options.limit] nombre maximum d'articles à générer
 * @param {number} [options.timeBudgetMs] temps total disponible
 */
export async function generateDraftArticles({ supabase, limit = 1, timeBudgetMs = 50000 }) {
    const startedAt = Date.now();
    const remaining = () => timeBudgetMs - (Date.now() - startedAt);
    const report = { generated: [], skipped: [], failed: [], checkedSources: 0, message: "" };

    // Sans clé OpenAI, on s'arrête avant de réserver la moindre actualité.
    if (!process.env.OPENAI_API_KEY) {
        throw Object.assign(new Error("OPENAI_API_KEY n’est pas configurée sur le serveur."), { code: "CONFIG" });
    }

    // Une exécution interrompue (délai de la plateforme) laisse des actualités
    // « pending » : passé 15 minutes, on les libère pour qu'elles soient retentées.
    const { error: staleError } = await supabase
        .from("news_items")
        .delete()
        .eq("status", "pending")
        .lt("updated_at", new Date(Date.now() - 15 * 60 * 1000).toISOString());
    if (staleError) throw staleError;

    const { data: sources, error: sourcesError } = await supabase
        .from("news_sources")
        .select("id,name,feed_url,category_key,last_checked_at")
        .eq("is_active", true)
        .order("last_checked_at", { ascending: true, nullsFirst: true });
    if (sourcesError) throw sourcesError;
    if (!sources.length) {
        report.message = "Aucun flux actif. Ajoute un flux RSS dans l’administration.";
        return report;
    }

    const { data: categories, error: categoriesError } = await supabase
        .from("categories")
        .select("slug,title,image_url");
    if (categoriesError) throw categoriesError;
    const categoryBySlug = new Map(categories.map((category) => [category.slug, category]));

    // Sujets déjà rédigés ces 3 derniers jours : un même événement repris par plusieurs médias
    // ne donne qu'un seul brouillon.
    const { data: recentItems } = await supabase.from("news_items")
        .select("title")
        .eq("status", "generated")
        .gte("created_at", new Date(Date.now() - 3 * 86400000).toISOString())
        .limit(500);
    const recentTopics = (recentItems || []).map((row) => topicWords(row.title)).filter((words) => words.size >= 3);

    let stopRun = false;
    for (const source of sources) {
        if (stopRun || report.generated.length >= limit) break;
        // Il faut garder de quoi lire la page et faire rédiger l'article (~35 s).
        if (remaining() < 35000) break;

        let items;
        try {
            items = await readFeed(source.feed_url, { timeoutMs: 8000 });
            await supabase.from("news_sources")
                .update({ last_checked_at: new Date().toISOString(), last_error: null })
                .eq("id", source.id);
        } catch (error) {
            await supabase.from("news_sources")
                .update({ last_checked_at: new Date().toISOString(), last_error: shortError(error) })
                .eq("id", source.id);
            report.failed.push({ source: source.name, error: shortError(error) });
            continue;
        }
        report.checkedSources += 1;

        const fresh = items
            .map((item) => ({ ...item, link: absoluteLink(item.link, source.feed_url) }))
            .filter((item) => item.link)
            .filter((item) => !item.publishedAt || Date.now() - item.publishedAt.getTime() < MAX_ITEM_AGE_MS);
        if (!fresh.length) continue;
        const keyed = fresh.map((item) => ({ ...item, key: itemKey(item) }));
        const { data: seen, error: seenError } = await supabase
            .from("news_items")
            .select("item_key")
            .in("item_key", keyed.map((item) => item.key));
        if (seenError) throw seenError;
        const seenKeys = new Set(seen.map((row) => row.item_key));

        for (const item of keyed) {
            if (report.generated.length >= limit || remaining() < 35000) break;
            if (seenKeys.has(item.key)) continue;

            // Réservation : la clé unique empêche deux exécutions de traiter la même actualité.
            const { data: claimed, error: claimError } = await supabase
                .from("news_items")
                .upsert(
                    { source_id: source.id, item_key: item.key, link: item.link, title: item.title.slice(0, 300) },
                    { onConflict: "item_key", ignoreDuplicates: true }
                )
                .select("id");
            if (claimError) throw claimError;
            if (!claimed?.length) continue;
            const newsItemId = claimed[0].id;
            const finish = (fields) => supabase.from("news_items")
                .update({ ...fields, updated_at: new Date().toISOString() })
                .eq("id", newsItemId);

            const topic = topicWords(item.title);
            if (recentTopics.some((words) => sameTopic(topic, words))) {
                const reason = "sujet déjà traité récemment par un autre flux (doublon probable)";
                await finish({ status: "skipped", error: reason });
                report.skipped.push({ title: item.title, reason });
                continue;
            }

            try {
                let text = "";
                let pageProblem = "";
                try {
                    ({ text } = await readArticlePage(item.link, { timeoutMs: 8000 }));
                    if (!text) pageProblem = "texte de l’article introuvable sur la page (réservé aux abonnés ou mise en page non reconnue)";
                } catch (error) {
                    // Page illisible (paywall, blocage) : on se rabat sur le résumé du flux.
                    pageProblem = `page de l’article illisible : ${shortError(error)}`;
                }
                if (text.length < item.summary.length) text = item.summary;
                if (text.length < MIN_SOURCE_CHARS) {
                    const reason = `${pageProblem || "article trop court"} ; résumé du flux trop court (${item.summary.length} caractères) pour rédiger un article fiable.`;
                    await finish({ status: "skipped", error: reason.slice(0, 500) });
                    report.skipped.push({ title: item.title, reason });
                    continue;
                }

                const category = categoryBySlug.get(source.category_key);
                if (!category) throw new Error(`Rubrique « ${source.category_key} » introuvable.`);
                const written = await writeArticleFromSource({
                    source: { ...item, text, sourceName: source.name },
                    categoryTitle: category.title,
                    timeoutMs: Math.max(10000, remaining() - 5000)
                });

                const slug = await findFreeSlug(supabase, slugify(written.title));
                // Photo libre de droits (Commons, Openverse, Pexels) : jamais celle du média d'origine,
                // qui appartient à son auteur ou à une agence. À défaut, l'image de la rubrique.
                const photo = remaining() > 12000
                    ? await freePhotoFor({ supabase, title: written.title, deck: written.deck, categoryTitle: category.title })
                    : null;
                const body = {
                    slug,
                    categoryKey: source.category_key,
                    type: written.type,
                    title: written.title,
                    deck: written.deck,
                    image: photo?.url || category.image_url,
                    // « Photo d'illustration » : le site n'affiche pas ce texte générique sous la photo, seul le crédit.
                    alt: (photo
                        ? `Photo d’illustration${photo.description ? ` : ${photo.description}` : ""}`
                        : `Illustration de la rubrique ${category.title}`).slice(0, 180),
                    credit: photo?.credit || "",
                    sections: written.sections,
                    isPublished: false,
                    isFeatured: false
                };
                const invalid = validateArticle(body);
                if (invalid) throw new Error(`Article généré invalide : ${invalid}`);

                const { error: insertError } = await supabase.from("articles").insert({
                    ...toDatabaseRow(body, category.title),
                    source_url: item.link,
                    source_name: source.name,
                    generated_by: written.model
                });
                if (insertError) throw insertError;

                await finish({ status: "generated", article_slug: slug, error: null });
                if (topic.size >= 3) recentTopics.push(topic);
                report.generated.push({ slug, title: written.title, source: source.name });
            } catch (error) {
                report.failed.push({ title: item.title, error: shortError(error) });
                // Erreur de configuration, de quota, de réseau ou de base : l'actualité
                // n'y est pour rien. On la libère pour la retenter et on arrête ce passage
                // pour ne pas épuiser les actualités suivantes.
                if (error?.retryable || error?.code) {
                    await supabase.from("news_items").delete().eq("id", newsItemId);
                    stopRun = true;
                    break;
                }
                await finish({ status: "failed", error: shortError(error) });
            }
        }
    }

    if (!report.message) {
        report.message = report.generated.length
            ? `${report.generated.length} brouillon(s) créé(s).`
            : stopRun
                ? "Génération interrompue par une erreur temporaire ; l’actualité sera retentée au prochain passage."
                : report.skipped.length
                    ? `Aucun brouillon : ${report.skipped.length} actualité(s) écartée(s). Motif : ${report.skipped[0].reason} Essaie un flux d’un média en accès libre (ex. Franceinfo).`
                    : report.checkedSources
                        ? "Aucune nouvelle actualité : toutes les actualités récentes (moins de 3 jours) de tes flux ont déjà été traitées. Réessaie plus tard ou ajoute un autre flux."
                        : "Aucun flux n’a pu être lu.";
    }
    return report;
}

// Photo libre pour un article : mots-clés proposés par l'IA, puis recherche dans les banques libres.
// Une photo déjà utilisée par un article récent est écartée. Aucune trouvée : null (image de la rubrique).
export async function freePhotoFor({ supabase, title, deck, categoryTitle, exclude }) {
    let used = exclude;
    if (!used) {
        const { data } = await supabase.from("articles").select("image_url").order("published_at", { ascending: false }).limit(300);
        used = new Set((data || []).map((row) => row.image_url));
    }
    let queries;
    try {
        queries = await suggestPhotoQueries({ title, deck, categoryTitle });
    } catch (error) {
        console.error("Photo libre : mots-clés indisponibles.", error?.message || error);
        return null;
    }
    // L'IA écarte les photos trompeuses (autre personne, autre événement) ; si son avis est
    // indisponible, aucune photo plutôt qu'une photo hasardeuse : l'image de la rubrique prend le relais.
    const judge = (candidates) => choosePhoto({ title, deck, candidates }).catch((error) => {
        console.error("Photo libre : choix indisponible.", error?.message || error);
        return -1;
    });
    return pickFreePhoto(queries, used, judge);
}

// Mots significatifs d'un titre (sans accents, 4 lettres et plus, hors mots courants), réduits à leur racine.
const STOP_WORDS = new Set(["avec", "dans", "pour", "plus", "sans", "sous", "entre", "apres", "avant", "contre", "leur", "leurs",
    "cette", "selon", "comme", "mais", "tout", "tous", "toute", "toutes", "deux", "trois", "fait", "faire", "veut", "peut", "sont",
    "etre", "avoir", "elle", "elles", "nous", "vous", "ils", "quoi", "quel", "quelle", "pourquoi", "comment", "encore", "depuis",
    "chez", "vers", "lors", "face", "nouveau", "nouvelle", "premier", "premiere", "direct", "video", "photos",
    // vocabulaire générique du sport et des directs : ne suffit pas à dire que c'est le même sujet
    "suivez", "suivre", "match", "matchs", "journee", "saison", "ligue", "heure", "quelle", "chaine", "regarder", "resultat",
    "score", "live", "minute", "minutes", "aujourd", "hier", "demain", "semaine",
    // rubriques de revues de presse (« les informations de la nuit »…)
    "informations", "infos", "actualite", "actualites", "nuit", "matin", "soir", "retenir", "essentiel"]);

export function topicWords(title) {
    return new Set(String(title || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
        .split(/[^a-z0-9]+/).filter((word) => word.length >= 4 && !STOP_WORDS.has(word))
        // racine (6 premières lettres) : « ukrainiens » et « Ukraine » comptent comme le même mot
        .map((word) => word.slice(0, 6)));
}

// Même sujet : au moins 3 mots significatifs en commun et 60 % du titre le plus court.
export function sameTopic(a, b) {
    if (a.size < 3 || b.size < 3) return false;
    let common = 0;
    for (const word of a) if (b.has(word)) common += 1;
    return common >= 3 && common / Math.min(a.size, b.size) >= 0.6;
}
