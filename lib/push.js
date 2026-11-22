import webpush from "web-push";

export const PUSH_MIGRATION_MESSAGE = "Tables des notifications manquantes : exécute la migration supabase/migrations/202611220001_push_notifications.sql dans Supabase.";

export function pushTableMissing(error) {
    return error?.code === "PGRST205" || error?.code === "42P01";
}

// Clés VAPID : identifient le site auprès des services de notification (Google, Apple, Mozilla).
export function pushConfig() {
    const publicKey = process.env.VAPID_PUBLIC_KEY || "";
    const privateKey = process.env.VAPID_PRIVATE_KEY || "";
    const subject = process.env.VAPID_SUBJECT || "";
    const missing = [
        !publicKey && "VAPID_PUBLIC_KEY",
        !privateKey && "VAPID_PRIVATE_KEY",
        !subject && "VAPID_SUBJECT"
    ].filter(Boolean);
    return { publicKey, privateKey, subject, missing };
}

// Vérifie un abonnement envoyé par le navigateur avant de l'enregistrer.
export function parseSubscription(value) {
    const endpoint = typeof value?.endpoint === "string" ? value.endpoint.trim() : "";
    const p256dh = typeof value?.keys?.p256dh === "string" ? value.keys.p256dh.trim() : "";
    const auth = typeof value?.keys?.auth === "string" ? value.keys.auth.trim() : "";
    let url;
    try {
        url = new URL(endpoint);
    } catch {
        return null;
    }
    if (url.protocol !== "https:" || endpoint.length > 1000) return null;
    if (!/^[A-Za-z0-9_-]{20,200}$/.test(p256dh) || !/^[A-Za-z0-9_-]{8,100}$/.test(auth)) return null;
    return { endpoint, p256dh, auth };
}

// Envoie une alerte à tous les appareils abonnés. Les abonnements expirés (404/410) sont supprimés.
export async function sendPushToAll(supabase, payload) {
    const config = pushConfig();
    if (config.missing.length) {
        throw Object.assign(new Error(`Notifications non configurées : ${config.missing.join(", ")} manquant(s).`), { code: "CONFIG" });
    }
    webpush.setVapidDetails(config.subject, config.publicKey, config.privateKey);

    const subscriptions = [];
    for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase.from("push_subscriptions")
            .select("id,endpoint,p256dh,auth")
            .order("created_at")
            .range(from, from + 999);
        if (error) throw error;
        subscriptions.push(...data);
        if (data.length < 1000) break;
    }

    const body = JSON.stringify(payload);
    const expired = [];
    const delivered = [];
    let failed = 0;
    // Par groupes de 50 : rapide sans saturer la fonction.
    for (let index = 0; index < subscriptions.length; index += 50) {
        const group = subscriptions.slice(index, index + 50);
        await Promise.all(group.map(async (row) => {
            try {
                await webpush.sendNotification(
                    { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } },
                    body,
                    { TTL: 6 * 3600, urgency: "high" }
                );
                delivered.push(row.id);
            } catch (error) {
                if (error?.statusCode === 404 || error?.statusCode === 410) expired.push(row.id);
                else {
                    failed += 1;
                    console.error("Notification non remise :", error?.statusCode || "", String(error?.body || error?.message || error).slice(0, 200));
                }
            }
        }));
    }

    if (expired.length) {
        const { error } = await supabase.from("push_subscriptions").delete().in("id", expired);
        if (error) console.error("Nettoyage des abonnements expirés impossible :", error.message);
    }
    if (delivered.length) {
        for (let index = 0; index < delivered.length; index += 500) {
            await supabase.from("push_subscriptions")
                .update({ last_success_at: new Date().toISOString() })
                .in("id", delivered.slice(index, index + 500));
        }
    }
    return { total: subscriptions.length, sent: delivered.length, failed, removed: expired.length };
}
