import { NextResponse } from "next/server";
import { createUserSupabaseClient } from "../../../lib/supabase/server";

// Retour des liens envoyés par e-mail (confirmation d'inscription, etc.).
// Supabase renvoie soit un `code` (flux PKCE), soit un `token_hash` + `type`
// selon le modèle d'e-mail : on gère les deux puis on ouvre la session.
function safeDestination(candidate) {
    // Réinitialisation du mot de passe : page dédiée pour choisir le nouveau.
    if (candidate === "/reset-password") return candidate;
    if (typeof candidate === "string" && candidate.startsWith("/legacy/") &&
        !candidate.startsWith("/legacy/admin")) {
        return candidate;
    }
    return "/legacy/lectures.html";
}

export async function GET(request) {
    const { searchParams, origin } = new URL(request.url);
    const destination = safeDestination(searchParams.get("next"));
    const code = searchParams.get("code");
    const tokenHash = searchParams.get("token_hash");
    const type = searchParams.get("type");

    try {
        const supabase = await createUserSupabaseClient();
        let error = null;
        if (code) {
            ({ error } = await supabase.auth.exchangeCodeForSession(code));
        } else if (tokenHash && type) {
            ({ error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type }));
        } else {
            error = new Error("Lien de confirmation incomplet.");
        }
        if (!error) return NextResponse.redirect(new URL(destination, origin));
        console.error("Échec de la confirmation du lien e-mail Supabase.", error);
    } catch (error) {
        console.error("Erreur lors de la confirmation du lien e-mail.", error);
    }

    // Lien expiré ou ouvert dans un autre navigateur : message adapté selon le parcours.
    const isRecovery = destination === "/reset-password" || type === "recovery";
    const failure = new URL(isRecovery ? "/reset-password" : "/reader-access", origin);
    failure.searchParams.set("error", isRecovery ? "lien" : "confirmation");
    return NextResponse.redirect(failure);
}
