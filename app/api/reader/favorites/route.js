import { createUserSupabaseClient } from "../../../../lib/supabase/server";

async function getReader() {
    const supabase = await createUserSupabaseClient();
    const { data: { user }, error } = await supabase.auth.getUser();
    if (error || !user) return { error: Response.json({ error: "Connecte-toi pour synchroniser tes lectures." }, { status: 401 }) };
    return { supabase, user };
}

export async function GET() {
    const reader = await getReader();
    // Lecture sans compte connecté : réponse normale (pas d'erreur 401 à chaque page pour les visiteurs).
    if (reader.error) return Response.json({ signedIn: false }, { headers: { "Cache-Control": "private, no-store" } });

    const { data, error } = await reader.supabase
        .from("saved_articles")
        .select("article_slug")
        .eq("user_id", reader.user.id)
        .order("created_at", { ascending: false });
    if (error) {
        console.error("Impossible de charger les lectures sauvegardées.", error);
        return Response.json({ error: "Impossible de charger tes lectures." }, { status: 503 });
    }
    return Response.json({ slugs: data.map((item) => item.article_slug) });
}

export async function POST(request) {
    const reader = await getReader();
    if (reader.error) return reader.error;

    let body;
    try {
        body = await request.json();
    } catch {
        return Response.json({ error: "Requête invalide." }, { status: 400 });
    }
    if (!body || typeof body !== "object" || Array.isArray(body) ||
        typeof body.slug !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(body.slug) ||
        typeof body.saved !== "boolean") {
        return Response.json({ error: "Lecture sauvegardée invalide." }, { status: 400 });
    }

    const query = body.saved
        ? reader.supabase.from("saved_articles").upsert(
            { user_id: reader.user.id, article_slug: body.slug },
            { onConflict: "user_id,article_slug", ignoreDuplicates: true }
        )
        : reader.supabase.from("saved_articles").delete()
            .eq("user_id", reader.user.id)
            .eq("article_slug", body.slug);
    const { error } = await query;
    if (error) {
        console.error("Impossible de mettre à jour les lectures sauvegardées.", error);
        return Response.json(
            { error: error.code === "23503" ? "Cet article n’existe plus." : "Impossible de mettre à jour tes lectures." },
            { status: error.code === "23503" ? 404 : 503 }
        );
    }
    return Response.json({ slug: body.slug, saved: body.saved });
}
