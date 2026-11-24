// Ménage automatique, lancé à chaque passage de la tâche planifiée (toutes les heures).
// — Brouillons IA jamais publiés : supprimés après 7 jours sans modification,
//   et 60 au maximum (les plus récents sont gardés). Un article publié n'est jamais touché.
// — Épisodes de podcast importés par flux RSS : les 20 plus récents par flux sont gardés.
//   Les épisodes ajoutés à la main ne sont jamais touchés.
const DRAFT_MAX_AGE_DAYS = 7;
const DRAFT_MAX_COUNT = 60;
const EPISODES_PER_FEED = 20;

export async function cleanupDrafts(supabase) {
    const cutoff = new Date(Date.now() - DRAFT_MAX_AGE_DAYS * 86400000).toISOString();
    const report = { tooOld: 0, overLimit: 0 };

    const old = await supabase.from("articles").delete()
        .not("generated_by", "is", null)
        .eq("is_published", false)
        .lt("updated_at", cutoff)
        // Un brouillon programmé n'est jamais supprimé.
        .is("scheduled_at", null)
        .select("slug");
    if (old.error) throw old.error;
    report.tooOld = old.data.length;

    const { data: drafts, error } = await supabase.from("articles").select("slug")
        .not("generated_by", "is", null)
        .eq("is_published", false)
        .is("scheduled_at", null)
        .order("updated_at", { ascending: false })
        .range(DRAFT_MAX_COUNT, DRAFT_MAX_COUNT + 999);
    if (error) throw error;
    if (drafts.length) {
        const extra = await supabase.from("articles").delete()
            .in("slug", drafts.map((draft) => draft.slug))
            .eq("is_published", false)
            .select("slug");
        if (extra.error) throw extra.error;
        report.overLimit = extra.data.length;
    }
    return report;
}

export async function cleanupPodcastEpisodes(supabase) {
    const { data: feeds, error } = await supabase.from("podcast_feeds").select("id");
    if (error) throw error;
    let removed = 0;
    for (const feed of feeds) {
        const { data: older, error: listError } = await supabase.from("media_items").select("id")
            .eq("kind", "podcast")
            .like("external_guid", `${feed.id}:%`)
            .order("published_at", { ascending: false })
            .range(EPISODES_PER_FEED, EPISODES_PER_FEED + 999);
        if (listError) throw listError;
        if (!older.length) continue;
        const { data: deleted, error: deleteError } = await supabase.from("media_items").delete()
            .in("id", older.map((item) => item.id))
            .select("id");
        if (deleteError) throw deleteError;
        removed += deleted.length;
    }
    return { removed };
}
