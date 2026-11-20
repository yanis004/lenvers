// Tâche planifiée Netlify : toutes les heures (à la 2e minute), demande au site d'envoyer
// la lettre du jour. Le site ne l'envoie qu'à 18h (heure de Paris), une fois par jour,
// et seulement si l'envoi automatique est activé dans l'admin.
export default async () => {
    const siteUrl = process.env.URL;
    const secret = process.env.CRON_SECRET;
    if (!siteUrl || !secret) {
        console.error("Newsletter planifiée ignorée : URL ou CRON_SECRET manquant.");
        return;
    }
    try {
        const response = await fetch(`${siteUrl}/api/cron/newsletter`, {
            method: "POST",
            headers: { Authorization: `Bearer ${secret}` },
            signal: AbortSignal.timeout(25000)
        });
        const report = await response.json().catch(() => ({}));
        console.log(`Newsletter planifiée : statut ${response.status}`, JSON.stringify(report));
    } catch (error) {
        console.error("Newsletter planifiée impossible.", error);
    }
};

export const config = {
    schedule: "2 * * * *"
};
