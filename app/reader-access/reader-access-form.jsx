"use client";

import { createBrowserClient } from "@supabase/ssr";
import { useEffect, useState } from "react";

function getDestination() {
    const candidate = new URLSearchParams(window.location.search).get("next");
    if (candidate?.startsWith("/legacy/") && !candidate.startsWith("/legacy/admin")) return candidate;
    return "/legacy/lectures.html";
}

export default function ReaderAccessForm({ supabaseUrl, supabaseAnonKey }) {
    const [mode, setMode] = useState("signin");
    const [status, setStatus] = useState("");
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        const url = supabaseUrl || process.env.NEXT_PUBLIC_SUPABASE_URL;
        const anonKey = supabaseAnonKey || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
        if (!url || !anonKey) {
            setStatus("La configuration Supabase est absente. Vérifie les variables NEXT_PUBLIC_SUPABASE_URL et NEXT_PUBLIC_SUPABASE_ANON_KEY.");
            return;
        }
        if (new URLSearchParams(window.location.search).get("error") === "confirmation") {
            setStatus("Ce lien de confirmation est invalide ou a expiré. Connecte-toi, ou recrée ton compte pour recevoir un nouveau lien.");
        }
        const supabase = createBrowserClient(url, anonKey);
        supabase.auth.getSession().then(({ data, error }) => {
            if (error) throw error;
            if (data.session) window.location.replace(getDestination());
        }).catch((error) => {
            console.error("Impossible de vérifier la session lecteur Supabase.", error);
            setStatus("Impossible de vérifier ta session. Réessaie.");
        });
    }, []);

    async function handleSubmit(event) {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        const email = String(formData.get("email")).trim();
        const password = String(formData.get("password"));
        setBusy(true);
        setStatus(mode === "signin" ? "Connexion…" : "Création du compte…");

        try {
            const url = supabaseUrl || process.env.NEXT_PUBLIC_SUPABASE_URL;
            const anonKey = supabaseAnonKey || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
            if (!url || !anonKey) throw new Error("Configuration Supabase absente.");

            const supabase = createBrowserClient(url, anonKey);
            const result = mode === "signin"
                ? await supabase.auth.signInWithPassword({ email, password })
                : await supabase.auth.signUp({
                    email,
                    password,
                    options: {
                        // Le lien du mail de confirmation revient sur ce site (local ou Vercel)
                        // et ouvre la session via /auth/callback.
                        emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(getDestination())}`
                    }
                });
            if (result.error) {
                console.error("Échec de l’authentification lecteur Supabase.", result.error);
                setStatus(mode === "signin"
                    ? "Connexion refusée. Vérifie ton adresse e-mail et ton mot de passe."
                    : "Impossible de créer le compte. Vérifie l’adresse e-mail et réessaie.");
                return;
            }

            if (mode === "signup" && !result.data.session) {
                setStatus("Compte créé. Consulte ta boîte mail pour confirmer l’adresse avant de te connecter.");
                setMode("signin");
                return;
            }
            window.location.replace(getDestination());
        } catch (error) {
            console.error("Erreur d’authentification lecteur.", error);
            setStatus(error instanceof Error ? error.message : "Impossible de contacter Supabase.");
        } finally {
            setBusy(false);
        }
    }

    return (
        <>
            <form className="admin-form" onSubmit={handleSubmit}>
                <div className="admin-field">
                    <label htmlFor="reader-email">Adresse e-mail</label>
                    <input id="reader-email" name="email" type="email" autoComplete="email" required autoFocus />
                </div>
                <div className="admin-field">
                    <label htmlFor="reader-password">Mot de passe</label>
                    <input id="reader-password" name="password" type="password" autoComplete={mode === "signin" ? "current-password" : "new-password"} minLength={8} required />
                    {mode === "signup" && <small>8 caractères minimum.</small>}
                </div>
                <div className="admin-form-actions">
                    <button className="admin-button" type="submit" disabled={busy}>
                        {busy ? "Patiente…" : mode === "signin" ? "Se connecter" : "Créer mon compte"}
                    </button>
                </div>
                <p className="admin-status" role="status" aria-live="polite">{status}</p>
            </form>
            <p className="reader-access-switch">
                {mode === "signin" ? "Pas encore de compte ?" : "Tu as déjà un compte ?"}{" "}
                <button className="text-link" type="button" onClick={() => {
                    setMode(mode === "signin" ? "signup" : "signin");
                    setStatus("");
                }}>
                    {mode === "signin" ? "Créer un compte" : "Se connecter"}
                </button>
            </p>
        </>
    );
}
