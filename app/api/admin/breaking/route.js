import { randomUUID } from "node:crypto";
import { after } from "next/server";
import { purgeSiteCache } from "../../../../lib/purge-cache";
import { requireAdmin, createServiceSupabaseClient } from "../../../../lib/supabase/server";
import { activeBreaking, safeInternalUrl, tableMissing } from "../../../../lib/antenne";
import { sendPushToAll, pushTableMissing } from "../../../../lib/push";

// Alerte info : bandeau rouge en haut de toutes les pages, pour une durée choisie.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const SETTINGS_MISSING = "La table des réglages manque : exécute la migration 202611200001_newsletter_sending.sql dans Supabase.";

export async function GET() {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const { data, error } = await auth.supabase.from("site_settings").select("value").eq("key", "breaking_news").maybeSingle();
    if (error) {
        if (tableMissing(error)) return Response.json({ error: SETTINGS_MISSING }, { status: 503 });
        console.error("Alerte info : lecture impossible.", error);
        return Response.json({ error: "Lecture de l’alerte impossible." }, { status: 500 });
    }
    return Response.json({ breaking: activeBreaking(data?.value) });
}

export async function PUT(request) {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const body = await request.json().catch(() => ({}));
    const text = typeof body?.text === "string" ? body.text.trim().replace(/\s+/g, " ") : "";
    if (text.length < 5 || text.length > 140) {
        return Response.json({ error: "Le texte de l’alerte doit faire entre 5 et 140 caractères." }, { status: 400 });
    }
    const hours = Number(body?.hours);
    if (![1, 3, 6, 12, 24].includes(hours)) return Response.json({ error: "Durée invalide." }, { status: 400 });
    const url = body?.url ? safeInternalUrl(body.url) : null;
    if (body?.url && !url) return Response.json({ error: "Lien de l’alerte invalide." }, { status: 400 });

    const value = { id: randomUUID(), text, url, until: new Date(Date.now() + hours * 3600000).toISOString() };
    const { error } = await auth.supabase.from("site_settings")
        .upsert({ key: "breaking_news", value, updated_at: new Date().toISOString() }, { onConflict: "key" });
    if (error) {
        if (tableMissing(error)) return Response.json({ error: SETTINGS_MISSING }, { status: 503 });
        console.error("Alerte info : enregistrement impossible.", error);
        return Response.json({ error: "Enregistrement de l’alerte impossible." }, { status: 500 });
    }

    // Notification facultative, envoyée en même temps que le bandeau.
    let push = null;
    if (body?.notify === true) {
        try {
            push = await sendPushToAll(createServiceSupabaseClient(), {
                title: "Alerte info · L’envers",
                body: text,
                url: url || "/legacy/index.html",
                tag: `alerte-${value.id}`
            });
        } catch (pushError) {
            push = { error: pushError?.code === "CONFIG" ? pushError.message
                : pushTableMissing(pushError) ? "Table des notifications manquante (migration 202611220001)."
                : "Notification non envoyée." };
            if (!push.error.startsWith("Notifications non configurées")) console.error("Alerte info : notification impossible.", pushError);
        }
    }
    // Le bandeau fait partie des données du site : cache vidé pour qu'il s'affiche tout de suite.
    after(() => purgeSiteCache());
    return Response.json({ breaking: value, push });
}

export async function DELETE() {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const { error } = await auth.supabase.from("site_settings")
        .upsert({ key: "breaking_news", value: {}, updated_at: new Date().toISOString() }, { onConflict: "key" });
    if (error) {
        if (tableMissing(error)) return Response.json({ error: SETTINGS_MISSING }, { status: 503 });
        console.error("Alerte info : retrait impossible.", error);
        return Response.json({ error: "Retrait de l’alerte impossible." }, { status: 500 });
    }
    after(() => purgeSiteCache());
    return Response.json({ breaking: null });
}
