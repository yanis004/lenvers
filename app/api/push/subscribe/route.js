import { createServiceSupabaseClient } from "../../../../lib/supabase/server";
import { parseSubscription, pushTableMissing, PUSH_MIGRATION_MESSAGE, cleanTopics, topicsColumnMissing, TOPICS_MIGRATION_MESSAGE } from "../../../../lib/push";

// Abonnement (POST) et désabonnement (DELETE) d'un appareil aux alertes.
export const dynamic = "force-dynamic";

const attempts = new Map();
function tooManyAttempts(ip) {
    const now = Date.now();
    const recent = (attempts.get(ip) || []).filter((time) => now - time < 10 * 60 * 1000);
    recent.push(now);
    attempts.set(ip, recent);
    if (attempts.size > 5000) attempts.clear();
    return recent.length > 20;
}

function clientIp(request) {
    return (request.headers.get("x-nf-client-connection-ip")
        || request.headers.get("x-forwarded-for")?.split(",")[0]
        || "inconnue").trim();
}

function unavailable(error) {
    if (pushTableMissing(error)) {
        console.error(PUSH_MIGRATION_MESSAGE);
        return Response.json({ error: "Les alertes ne sont pas encore disponibles." }, { status: 503 });
    }
    console.error("Alertes :", error?.message || error);
    return Response.json({ error: "Les alertes sont momentanément indisponibles." }, { status: 503 });
}

export async function POST(request) {
    if (tooManyAttempts(clientIp(request))) {
        return Response.json({ error: "Trop de tentatives. Réessaie dans quelques minutes." }, { status: 429 });
    }
    const body = await request.json().catch(() => null);
    const subscription = parseSubscription(body?.subscription);
    if (!subscription) return Response.json({ error: "Abonnement invalide." }, { status: 400 });

    // Rubriques suivies sur cet appareil : alerte à chaque nouvel article de ces rubriques.
    const topics = cleanTopics(body?.topics);
    const row = { ...subscription, user_agent: (request.headers.get("user-agent") || "").slice(0, 300) || null };
    try {
        const supabase = createServiceSupabaseClient();
        let { error } = await supabase.from("push_subscriptions").upsert({ ...row, topics }, { onConflict: "endpoint" });
        if (error && topicsColumnMissing(error)) {
            // Migration des rubriques pas encore appliquée : les alertes générales fonctionnent quand même.
            console.error(TOPICS_MIGRATION_MESSAGE);
            ({ error } = await supabase.from("push_subscriptions").upsert(row, { onConflict: "endpoint" }));
        }
        if (error) return unavailable(error);
    } catch (error) {
        return unavailable(error);
    }
    return Response.json({ message: body?.sync ? "Rubriques suivies mises à jour." : "C’est noté : tu recevras les alertes de L’envers.", topics });
}

export async function DELETE(request) {
    const body = await request.json().catch(() => null);
    const endpoint = typeof body?.endpoint === "string" ? body.endpoint.trim() : "";
    if (!endpoint.startsWith("https://")) return Response.json({ error: "Requête invalide." }, { status: 400 });
    try {
        const supabase = createServiceSupabaseClient();
        const { error } = await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
        if (error) return unavailable(error);
    } catch (error) {
        return unavailable(error);
    }
    return Response.json({ message: "Alertes désactivées sur cet appareil." });
}
