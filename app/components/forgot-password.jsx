"use client";

import { createBrowserClient } from "@supabase/ssr";
import { useState } from "react";

// « Mot de passe oublié ? » : envoie l'e-mail de réinitialisation Supabase.
// Le lien de l'e-mail ramène sur /auth/callback, qui ouvre la session puis
// redirige vers /reset-password pour choisir le nouveau mot de passe.
export default function ForgotPassword({ supabaseUrl, supabaseAnonKey }) {
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [status, setStatus] = useState("");

    async function handleSubmit(event) {
        event.preventDefault();
        const email = String(new FormData(event.currentTarget).get("email") || "").trim();
        if (!email) return;
        setBusy(true);
        setStatus("Envoi en cours…");
        try {
            const url = supabaseUrl || process.env.NEXT_PUBLIC_SUPABASE_URL;
            const anonKey = supabaseAnonKey || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
            if (!url || !anonKey) throw new Error("Configuration Supabase absente.");
            const supabase = createBrowserClient(url, anonKey);
            const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent("/reset-password")}`;
            const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
            if (error) throw error;
            // Message identique que l'adresse existe ou non, pour ne rien révéler.
            setStatus("Si un compte existe avec cette adresse, un e-mail vient d’être envoyé. Ouvre le lien sur cet appareil, dans ce navigateur.");
        } catch (error) {
            console.error("Échec de l’envoi de l’e-mail de réinitialisation.", error);
            setStatus(error?.status === 429
                ? "Trop de demandes. Patiente quelques minutes avant de réessayer."
                : "Impossible d’envoyer l’e-mail pour le moment. Réessaie dans un instant.");
        } finally {
            setBusy(false);
        }
    }

    if (!open) {
        return (
            <button className="text-link forgot-password-toggle" type="button" onClick={() => setOpen(true)}>
                Mot de passe oublié ?
            </button>
        );
    }

    return (
        <form className="admin-form forgot-password" onSubmit={handleSubmit}>
            <p className="forgot-password-intro">Saisis ton adresse : tu recevras un lien pour choisir un nouveau mot de passe.</p>
            <div className="admin-field">
                <label htmlFor="forgot-email">Adresse e-mail</label>
                <input id="forgot-email" name="email" type="email" autoComplete="email" required autoFocus />
            </div>
            <div className="admin-form-actions">
                <button className="admin-button" type="submit" disabled={busy}>
                    {busy ? "Envoi…" : "Recevoir le lien"}
                </button>
                <button className="admin-button is-secondary" type="button" onClick={() => { setOpen(false); setStatus(""); }}>
                    Annuler
                </button>
            </div>
            <p className="admin-status" role="status" aria-live="polite">{status}</p>
        </form>
    );
}
