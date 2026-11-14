// Tâche planifiée Netlify : toutes les heures, demande au site de générer
// des brouillons d'articles à partir des flux d'actualité suivis.
// Netlify ne l'exécute que sur le déploiement publié (pas en local).
export default async () => {
    const siteUrl = process.env.URL;
    const secret = process.env.CRON_SECRET;
    if (!siteUrl || !secret) {
        console.error("Génération planifiée ignorée : URL ou CRON_SECRET manquant.");
        return;
    }

    // Les fonctions planifiées sont limitées à 30 s : au-delà de 25 s on rend la main,
    // la génération continue côté site et le brouillon apparaîtra dans l'admin.
    try {
        const response = await fetch(`${siteUrl}/api/cron/generate-articles`, {
            method: "POST",
            headers: { Authorization: `Bearer ${secret}` },
            signal: AbortSignal.timeout(25000)
        });
        const report = await response.json().catch(() => ({}));
        console.log(`Génération planifiée : statut ${response.status}`, JSON.stringify(report));
    } catch (error) {
        if (error?.name === "TimeoutError") {
            console.log("Génération planifiée lancée (toujours en cours après 25 s).");
            return;
        }
        console.error("Génération planifiée impossible.", error);
    }
};

export const config = {
    schedule: "@hourly"
};
