// Fil d'info en continu : derniers titres publiés par les flux actifs.
// Les titres renvoient vers l'article d'origine (crédit au média).
import { readFeed } from "./feed";

const MAX_AGE_MS = 48 * 60 * 60 * 1000;
const CACHE_MS = 2 * 60 * 1000;
let cache = { at: 0, items: null };

function normalizeTitle(title) {
    return title.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function absoluteLink(link, base) {
    try {
        const url = new URL(link, base);
        return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
    } catch {
        return null;
    }
}

export async function getLiveHeadlines(supabase, { limit = 12 } = {}) {
    if (cache.items && Date.now() - cache.at < CACHE_MS) return cache.items.slice(0, limit);

    const { data: sources, error } = await supabase
        .from("news_sources")
        .select("name,feed_url,category_key")
        .eq("is_active", true);
    if (error) throw error;

    const results = await Promise.allSettled(sources.map(async (source) => {
        const items = await readFeed(source.feed_url, { timeoutMs: 6000, maxItems: 12 });
        return items.map((item) => ({
            title: item.title,
            link: absoluteLink(item.link, source.feed_url),
            source: source.name,
            categoryKey: source.category_key,
            publishedAt: item.publishedAt ? item.publishedAt.toISOString() : null
        }));
    }));

    const seen = new Set();
    const items = results
        .filter((result) => result.status === "fulfilled")
        .flatMap((result) => result.value)
        .filter((item) => item.link && item.title)
        .filter((item) => !item.publishedAt || Date.now() - Date.parse(item.publishedAt) < MAX_AGE_MS)
        .sort((a, b) => (b.publishedAt ? Date.parse(b.publishedAt) : 0) - (a.publishedAt ? Date.parse(a.publishedAt) : 0))
        .filter((item) => {
            const key = normalizeTitle(item.title);
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        })
        .slice(0, 30);

    cache = { at: Date.now(), items };
    return items.slice(0, limit);
}
