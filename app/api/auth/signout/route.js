import { createUserSupabaseClient } from "../../../../lib/supabase/server";

// Déconnexion des lecteurs depuis les pages legacy : supprime les cookies de session.
export async function POST() {
    try {
        const supabase = await createUserSupabaseClient();
        const { error } = await supabase.auth.signOut();
        if (error) throw error;
        return Response.json({ signedOut: true });
    } catch (error) {
        console.error("Impossible de déconnecter le lecteur.", error);
        return Response.json({ error: "Impossible de te déconnecter. Réessaie." }, { status: 503 });
    }
}
