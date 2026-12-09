// Vide le cache Netlify du contenu éditorial (tag « site-data ») après une publication,
// pour que les mises à jour (directs compris) apparaissent instantanément chez les lecteurs.
//
// L'import est volontairement « ignoré » par le bundler (webpackIgnore) : si le paquet
// @netlify/functions n'est pas installé, ou qu'on n'est pas sur Netlify (local), on n'échoue pas —
// le cache court (10 s) de /api/site-data prend simplement le relais.
import { forgetSiteData, MEMORY_MS } from "./site-data";

async function purgeOnce(tags = ["site-data"]) {
    try {
        const mod = await import(/* webpackIgnore: true */ "@netlify/functions");
        if (typeof mod.purgeCache === "function") {
            await mod.purgeCache({ tags });
        }
    } catch (error) {
        console.warn("Purge du cache Netlify ignorée (cache court pris en relais) :", error?.message || error);
    }
}

// Purge le cache CDN de /api/agenda (tag « agenda ») — appelé par l'administration
// après un ajout ou une suppression de sortie.
export async function purgeAgendaCache() {
    await purgeOnce(["agenda"]);
}

export async function purgeSiteCache() {
    forgetSiteData();
    await purgeOnce();
    // Plusieurs serveurs tournent en parallèle : l'un d'eux a pu garder les anciennes données en
    // mémoire (3 s au plus) et les remettre en cache juste après la purge. On revide une fois ce
    // délai écoulé : la dernière version est alors garantie partout.
    await new Promise((resolve) => setTimeout(resolve, MEMORY_MS + 1000));
    forgetSiteData();
    await purgeOnce();
}
