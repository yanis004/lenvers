import { after } from "next/server";
import { requireAdmin, createServiceSupabaseClient } from "../../../../lib/supabase/server";
import { purgeSiteCache } from "../../../../lib/purge-cache";
import { sendPushToAll, pushTableMissing } from "../../../../lib/push";
import { slugify } from "../../../../lib/articles";
import { mapLiveEvent, mapLivePost, tableMissing, ANTENNE_MIGRATION_MESSAGE } from "../../../../lib/antenne";

// Administration des directs : liste (GET) et actions (POST { action, … }).
export const dynamic = "force-dynamic";

function failure(error, label) {
    if (tableMissing(error)) return Response.json({ error: ANTENNE_MIGRATION_MESSAGE }, { status: 503 });
    console.error(label, error);
    return Response.json({ error: "Opération impossible pour le moment." }, { status: 500 });
}

export async function GET(request) {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const eventId = new URL(request.url).searchParams.get("event");
    const { data: events, error } = await auth.supabase.from("live_events")
        .select("*").order("created_at", { ascending: false }).limit(20);
    if (error) return failure(error, "Directs : lecture impossible.");
    let posts = [];
    const selected = events.find((event) => event.id === eventId) || events.find((event) => event.status === "live") || events[0];
    if (selected) {
        const { data, error: postsError } = await auth.supabase.from("live_posts")
            .select("*").eq("event_id", selected.id).order("created_at", { ascending: false }).limit(300);
        if (postsError) return failure(postsError, "Directs : messages illisibles.");
        posts = data.map(mapLivePost);
    }
    return Response.json({ events: events.map(mapLiveEvent), selectedId: selected?.id || null, posts });
}

export async function POST(request) {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const body = await request.json().catch(() => ({}));
    const db = auth.supabase;

    if (body.action === "create") {
        const title = typeof body.title === "string" ? body.title.trim() : "";
        const description = typeof body.description === "string" ? body.description.trim() : "";
        if (title.length < 3 || title.length > 160) return Response.json({ error: "Le titre du direct doit faire entre 3 et 160 caractères." }, { status: 400 });
        if (description.length > 500) return Response.json({ error: "Le chapô fait 500 caractères au maximum." }, { status: 400 });
        const base = slugify(title, 70);
        let slug = base;
        for (let suffix = 2; suffix < 50; suffix += 1) {
            const { data: taken, error } = await db.from("live_events").select("id").eq("slug", slug).maybeSingle();
            if (error) return failure(error, "Directs : vérification impossible.");
            if (!taken) break;
            slug = `${base}-${suffix}`;
        }
        const { data, error } = await db.from("live_events")
            .insert({ slug, title, description: description || null, status: "live" }).select("*").single();
        if (error) return failure(error, "Directs : création impossible.");
        // Notification facultative aux abonnés des alertes (comme pour l'alerte info).
        let push = null;
        if (body.notify === true) {
            try {
                push = await sendPushToAll(createServiceSupabaseClient(), {
                    title: "En direct · L’envers",
                    body: title,
                    url: `/legacy/direct.html?slug=${encodeURIComponent(slug)}`,
                    tag: `direct-${slug}`
                });
            } catch (pushError) {
                push = { error: pushError?.code === "CONFIG" ? pushError.message
                    : pushTableMissing(pushError) ? "Table des notifications manquante (migration 202611220001)."
                    : "Notification non envoyée." };
                if (!push.error.startsWith("Notifications non configurées")) console.error("Direct : notification impossible.", pushError);
            }
        }
        // Le direct en cours fait partie des données du site (bandeau « En direct ») : cache vidé.
        after(() => purgeSiteCache());
        return Response.json({ event: mapLiveEvent(data), push }, { status: 201 });
    }

    if (body.action === "post") {
        const text = typeof body.body === "string" ? body.body.trim() : "";
        if (!text || text.length > 2000) return Response.json({ error: "Le message doit faire entre 1 et 2 000 caractères." }, { status: 400 });
        const author = typeof body.author === "string" && body.author.trim() ? body.author.trim().slice(0, 80) : null;
        const { data: event, error: eventError } = await db.from("live_events").select("id,status").eq("id", body.eventId).maybeSingle();
        if (eventError) return failure(eventError, "Directs : événement illisible.");
        if (!event) return Response.json({ error: "Direct introuvable." }, { status: 404 });
        if (event.status !== "live") return Response.json({ error: "Ce direct est terminé : rouvre-le pour publier." }, { status: 400 });
        const { data, error } = await db.from("live_posts")
            .insert({ event_id: event.id, body: text, is_important: body.important === true, author }).select("*").single();
        if (error) return failure(error, "Directs : publication impossible.");
        return Response.json({ post: mapLivePost(data) }, { status: 201 });
    }

    if (body.action === "delete-post") {
        const { data, error } = await db.from("live_posts").delete().eq("id", body.postId).select("id").maybeSingle();
        if (error) return failure(error, "Directs : suppression impossible.");
        if (!data) return Response.json({ error: "Message introuvable." }, { status: 404 });
        return Response.json({ deleted: data.id });
    }

    if (body.action === "end" || body.action === "reopen") {
        const ending = body.action === "end";
        const { data, error } = await db.from("live_events")
            .update({ status: ending ? "ended" : "live", ended_at: ending ? new Date().toISOString() : null })
            .eq("id", body.eventId).select("*").maybeSingle();
        if (error) return failure(error, "Directs : changement d’état impossible.");
        if (!data) return Response.json({ error: "Direct introuvable." }, { status: 404 });
        after(() => purgeSiteCache());
        return Response.json({ event: mapLiveEvent(data) });
    }

    if (body.action === "delete") {
        const { data, error } = await db.from("live_events").delete().eq("id", body.eventId).select("id").maybeSingle();
        if (error) return failure(error, "Directs : suppression impossible.");
        if (!data) return Response.json({ error: "Direct introuvable." }, { status: 404 });
        after(() => purgeSiteCache());
        return Response.json({ deleted: data.id });
    }

    return Response.json({ error: "Action inconnue." }, { status: 400 });
}
