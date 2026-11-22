// Tâche planifiée Netlify : toutes les heures, lance la génération de brouillons d'articles
// à partir des flux d'actualité suivis. Le travail est confié à la fonction en arrière-plan
// (jusqu'à 15 minutes) pour pouvoir rédiger plusieurs articles (ARTICLES_PER_RUN, 1 à 5).
// Netlify ne l'exécute que sur le déploiement publié (pas en local).
export default async () => {
    const siteUrl = process.env.URL;
    const secret = process.env.CRON_SECRET;
    if (!siteUrl || !secret) {
        console.error("Génération planifiée ignorée : URL ou CRON_SECRET manquant.");
        return;
    }
    const count = Math.min(5, Math.max(1, Number.parseInt(process.env.ARTICLES_PER_RUN || "1", 10) || 1));

    try {
        const response = await fetch(`${siteUrl}/.netlify/functions/generate-batch-background`, {
            method: "POST",
            headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
            body: JSON.stringify({ count, full: true }),
            signal: AbortSignal.timeout(20000)
        });
        if (response.status !== 202) {
            console.error(`Génération planifiée : la fonction en arrière-plan a répondu ${response.status}.`);
            return;
        }
        console.log(`Génération planifiée lancée : ${count} article(s) au maximum.`);
    } catch (error) {
        console.error("Génération planifiée impossible.", error);
    }
};

export const config = {
    schedule: "@hourly"
};
