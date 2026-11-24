// Tâche planifiée Netlify : toutes les 5 minutes, publie les articles programmés dont l'heure est arrivée.
export default async () => {
    const siteUrl = process.env.URL;
    const secret = process.env.CRON_SECRET;
    if (!siteUrl || !secret) {
        console.error("Publication programmée ignorée : URL ou CRON_SECRET manquant.");
        return;
    }
    try {
        const response = await fetch(`${siteUrl}/api/cron/publish-scheduled`, {
            method: "POST",
            headers: { Authorization: `Bearer ${secret}` },
            signal: AbortSignal.timeout(25000)
        });
        const report = await response.json().catch(() => ({}));
        if (!response.ok) console.error(`Publication programmée : statut ${response.status}`, JSON.stringify(report));
        else if (report.published?.length) console.log("Articles publiés :", report.published.join(" · "));
    } catch (error) {
        console.error("Publication programmée impossible.", error);
    }
};

export const config = {
    schedule: "*/5 * * * *"
};
