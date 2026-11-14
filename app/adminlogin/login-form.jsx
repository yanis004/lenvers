"use client";

import { createBrowserClient } from "@supabase/ssr";
import { useEffect, useState } from "react";

export default function LoginForm({ supabaseUrl, supabaseAnonKey }) {
    const [status, setStatus] = useState("");
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        let cancelled = false;
        const url = supabaseUrl || process.env.NEXT_PUBLIC_SUPABASE_URL;
        const anonKey = supabaseAnonKey || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

        if (!url || !anonKey) {
            setStatus("La configuration Supabase est absente. Vérifie les variables NEXT_PUBLIC_SUPABASE_URL et NEXT_PUBLIC_SUPABASE_ANON_KEY.");
            return () => { cancelled = true; };
        }

        const supabase = createBrowserClient(url, anonKey);
        supabase.auth.getSession().then(({ data, error }) => {
            if (error) throw error;
            if (!data.session) return;
            return supabase.from("admin_users").select("user_id").eq("user_id", data.session.user.id).maybeSingle()
                .then(({ data: membership, error: roleError }) => {
                    if (roleError) throw roleError;
                    if (cancelled) return;
                    if (membership) window.location.replace("/admin");
                    else setStatus("Ce compte n’a pas les droits d’administration. Demande à un administrateur de l’ajouter dans Supabase.");
                });
        }).catch((error) => {
            if (!cancelled) setStatus("Impossible de vérifier la session Supabase. Réessaie.");
            console.error("Échec de vérification de la session Supabase.", error);
        });

        return () => { cancelled = true; };
    }, []);

    async function handleSubmit(event) {
        event.preventDefault();
        const formElement = event.currentTarget;
        setBusy(true);
        setStatus("Vérification…");

        try {
            const url = supabaseUrl || process.env.NEXT_PUBLIC_SUPABASE_URL;
            const anonKey = supabaseAnonKey || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
            if (!url || !anonKey) throw new Error("Configuration Supabase absente.");

            const supabase = createBrowserClient(url, anonKey);
            const formData = new FormData(event.currentTarget);
            const { error } = await supabase.auth.signInWithPassword({
                email: String(formData.get("email")).trim(),
                password: String(formData.get("password"))
            });
            if (error) {
                setStatus("Connexion refusée. Vérifie ton adresse e-mail et ton mot de passe.");
                console.error("Échec de connexion Supabase.", error);
                formElement.reset();
                return;
            }

            const { data: { user }, error: userError } = await supabase.auth.getUser();
            if (userError || !user) throw userError || new Error("Utilisateur Supabase introuvable.");
            const { data: membership, error: roleError } = await supabase
                .from("admin_users")
                .select("user_id")
                .eq("user_id", user.id)
                .maybeSingle();
            if (roleError) throw roleError;
            if (!membership) {
                await supabase.auth.signOut();
                setStatus("Ce compte n’a pas les droits d’administration. Demande à un administrateur de l’ajouter dans Supabase.");
                return;
            }
            window.location.replace("/admin");
        } catch (error) {
            setStatus(error instanceof Error ? error.message : "Impossible de contacter Supabase.");
            console.error("Erreur pendant la connexion Supabase.", error);
        } finally {
            setBusy(false);
        }
    }

    return (
        <form className="admin-form" onSubmit={handleSubmit}>
            <div className="admin-field">
                <label htmlFor="login-email">Adresse e-mail</label>
                <input id="login-email" name="email" type="email" autoComplete="username" required autoFocus />
            </div>
            <div className="admin-field">
                <label htmlFor="login-password">Mot de passe</label>
                <input id="login-password" name="password" type="password" autoComplete="current-password" required />
            </div>
            <div className="admin-form-actions">
                <button className="admin-button" type="submit" disabled={busy}>
                    {busy ? "Connexion…" : "Se connecter"}
                </button>
            </div>
            <p className="admin-status" role="status" aria-live="polite">{status}</p>
        </form>
    );
}
