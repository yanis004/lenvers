import { createUserSupabaseClient } from "../../../../lib/supabase/server";

async function getReader() {
    const supabase = await createUserSupabaseClient();
    const { data: { user }, error } = await supabase.auth.getUser();
    if (error || !user) return { error: Response.json({ error: "Connecte-toi pour synchroniser tes préférences." }, { status: 401 }) };
    return { supabase, user };
}

export async function GET() {
    const reader = await getReader();
    // Lecture sans compte connecté : réponse normale (pas d'erreur 401 à chaque page pour les visiteurs).
    if (reader.error) return Response.json({ signedIn: false }, { headers: { "Cache-Control": "private, no-store" } });

    const { data, error } = await reader.supabase
        .from("reader_preferences")
        .select("theme")
        .eq("user_id", reader.user.id)
        .maybeSingle();
    if (error) {
        console.error("Impossible de charger les préférences du lecteur.", error);
        return Response.json({ error: "Impossible de charger tes préférences." }, { status: 503 });
    }
    return Response.json({ theme: data?.theme || null });
}

export async function PATCH(request) {
    const reader = await getReader();
    if (reader.error) return reader.error;

    let body;
    try {
        body = await request.json();
    } catch {
        return Response.json({ error: "Requête invalide." }, { status: 400 });
    }
    if (!body || typeof body !== "object" || Array.isArray(body) ||
        (body.theme !== "light" && body.theme !== "dark")) {
        return Response.json({ error: "Thème invalide." }, { status: 400 });
    }

    const { error } = await reader.supabase
        .from("reader_preferences")
        .upsert(
            { user_id: reader.user.id, theme: body.theme, updated_at: new Date().toISOString() },
            { onConflict: "user_id" }
        );
    if (error) {
        console.error("Impossible d’enregistrer les préférences du lecteur.", error);
        return Response.json({ error: "Impossible d’enregistrer tes préférences." }, { status: 503 });
    }
    return Response.json({ theme: body.theme });
}
