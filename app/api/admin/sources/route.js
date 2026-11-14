import { requireAdmin } from "../../../../lib/supabase/server";
import { assertPublicHttpsUrl, readFeed } from "../../../../lib/news/feed";

const COLUMNS = "id,name,feed_url,category_key,is_active,last_checked_at,last_error,created_at";

export async function GET() {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;

    const { data, error } = await auth.supabase
        .from("news_sources")
        .select(COLUMNS)
        .order("created_at", { ascending: true });
    if (error) {
        console.error("Impossible de charger les flux d’actualité.", error);
        return Response.json({ error: "Impossible de charger les flux. Vérifie que la migration 202611140001 a été appliquée." }, { status: 503 });
    }
    return Response.json(data);
}

export async function POST(request) {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;

    let body;
    try {
        body = await request.json();
    } catch {
        return Response.json({ error: "Requête invalide." }, { status: 400 });
    }
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const feedUrl = typeof body?.feedUrl === "string" ? body.feedUrl.trim() : "";
    const categoryKey = typeof body?.categoryKey === "string" ? body.categoryKey : "";
    if (!name || name.length > 120) return Response.json({ error: "Donne un nom au flux (120 caractères maximum)." }, { status: 400 });
    if (!/^[a-z0-9-]+$/.test(categoryKey)) return Response.json({ error: "Choisis une rubrique." }, { status: 400 });
    try {
        assertPublicHttpsUrl(feedUrl);
    } catch (error) {
        return Response.json({ error: `Adresse du flux refusée : ${error.message}` }, { status: 400 });
    }

    // On vérifie tout de suite que l'adresse est bien un flux lisible.
    let itemCount;
    try {
        itemCount = (await readFeed(feedUrl, { timeoutMs: 8000 })).length;
    } catch (error) {
        return Response.json({ error: `Flux illisible : ${error.message}` }, { status: 400 });
    }
    if (!itemCount) return Response.json({ error: "Ce flux ne contient aucun article pour le moment." }, { status: 400 });

    const { data, error } = await auth.supabase
        .from("news_sources")
        .insert({ name, feed_url: feedUrl, category_key: categoryKey })
        .select(COLUMNS)
        .single();
    if (error) {
        console.error("Impossible d’ajouter le flux.", error);
        const message = error.code === "23505" ? "Ce flux est déjà suivi."
            : error.code === "23503" ? "Cette rubrique n’existe pas."
            : "Impossible d’ajouter le flux.";
        return Response.json({ error: message }, { status: error.code === "23505" ? 409 : 400 });
    }
    return Response.json({ ...data, itemCount }, { status: 201 });
}
