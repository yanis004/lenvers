// Import automatique des épisodes depuis les flux RSS de podcast suivis.
// Chaque épisode est créé une seule fois (clé external_guid) ; un épisode déjà
// importé n'est jamais modifié, pour respecter les choix de l'administration
// (ex. épisode masqué).
import { createHash } from "node:crypto";
import { readPodcastFeed } from "./feed";

const MAX_EPISODES_PER_FEED = 20;

function shortError(error) {
    return String(error?.message || error).slice(0, 500);
}

export async function importPodcastEpisodes(supabase, { feedId } = {}) {
    let query = supabase.from("podcast_feeds").select("id,name,feed_url").eq("is_active", true);
    if (feedId) query = supabase.from("podcast_feeds").select("id,name,feed_url").eq("id", feedId);
    const { data: feeds, error } = await query;
    if (error) throw error;

    const report = { feeds: feeds.length, imported: 0, failed: [] };
    for (const feed of feeds) {
        try {
            const episodes = (await readPodcastFeed(feed.feed_url)).slice(0, MAX_EPISODES_PER_FEED);
            const rows = episodes.map((episode) => ({
                kind: "podcast",
                external_guid: `${feed.id}:${createHash("sha256").update(episode.guid).digest("hex").slice(0, 40)}`,
                title: episode.title,
                description: episode.description,
                duration_label: episode.durationLabel,
                audio_url: episode.audioUrl,
                image_url: episode.imageUrl,
                is_published: true,
                published_at: (episode.publishedAt || new Date()).toISOString()
            }));
            const { data: inserted, error: insertError } = await supabase
                .from("media_items")
                .upsert(rows, { onConflict: "external_guid", ignoreDuplicates: true })
                .select("id");
            if (insertError) throw insertError;
            report.imported += inserted?.length || 0;
            await supabase.from("podcast_feeds")
                .update({ last_checked_at: new Date().toISOString(), last_error: null })
                .eq("id", feed.id);
        } catch (feedError) {
            report.failed.push({ feed: feed.name, error: shortError(feedError) });
            await supabase.from("podcast_feeds")
                .update({ last_checked_at: new Date().toISOString(), last_error: shortError(feedError) })
                .eq("id", feed.id);
        }
    }
    return report;
}
