// Vide le cache Netlify du contenu éditorial (tag « site-data ») après une publication,
// pour que les mises à jour (directs compris) apparaissent instantanément chez les lecteurs.
//
// L'import est volontairement « ignoré » par le bundler (webpackIgnore) : si le paquet
// @netlify/functions n'est pas installé, ou qu'on n'est pas sur Netlify (local), on n'échoue pas —
// le cache court (10 s) de /api/site-data prend simplement le relais.
export async function purgeSiteCache() {
    try {
        const mod = await import(/* webpackIgnore: true */ "@netlify/functions");
        if (typeof mod.purgeCache === "function") {
            await mod.purgeCache({ tags: ["site-data"] });
        }
    } catch (error) {
        console.warn("Purge du cache Netlify ignorée (cache court pris en relais) :", error?.message || error);
    }
}
