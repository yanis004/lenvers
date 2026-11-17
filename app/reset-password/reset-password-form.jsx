"use client";

import { createBrowserClient } from "@supabase/ssr";
import { useEffect, useState } from "react";

const MIN_LENGTH = 8;

export default function ResetPasswordForm({ supabaseUrl, supabaseAnonKey }) {
    const [state, setState] = useState("checking"); // checking | ready | missing | done
    const [busy, setBusy] = useState(false);
    const [status, setStatus] = useState("");
    const [isAdmin, setIsAdmin] = useState(false);

    function client() {
        const url = supabaseUrl || process.env.NEXT_PUBLIC_SUPABASE_URL;
        const anonKey = supabaseAnonKey || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
        if (!url || !anonKey) throw new Error("Configuration Supabase absente.");
        return createBrowserClient(url, anonKey);
    }

    useEffect(() => {
        let cancelled = false;
        if (new URLSearchParams(window.location.search).get("error")) {
            setState("missing");
            return undefined;
        }
        (async () => {
            try {
                const supabase = client();
                const { data: { user } } = await supabase.auth.getUser();
                if (cancelled) return;
                if (!user) {
                    setState("missing");
                    return;
                }
                const { data: membership } = await supabase.from("admin_users")
                    .select("user_id").eq("user_id", user.id).maybeSingle();
                if (!cancelled) {
                    setIsAdmin(Boolean(membership));
                    setState("ready");
                }
            } catch (error) {
                console.error("Vérification de la session de réinitialisation impossible.", error);
                if (!cancelled) setState("missing");
            }
        })();
        return () => { cancelled = true; };
    }, []);

    async function handleSubmit(event) {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const password = String(form.get("password") || "");
        const confirm = String(form.get("confirm") || "");
        if (password.length < MIN_LENGTH) {
            setStatus(`Choisis un mot de passe d’au moins ${MIN_LENGTH} caractères.`);
            return;
        }
        if (password !== confirm) {
            setStatus("Les deux mots de passe ne sont pas identiques.");
            return;
        }
        setBusy(true);
        setStatus("Enregistrement…");
        try {
            const { error } = await client().auth.updateUser({ password });
            if (error) throw error;
            setState("done");
            setStatus("");
        } catch (error) {
            console.error("Échec de la mise à jour du mot de passe.", error);
            setStatus(error?.code === "same_password"
                ? "Ce mot de passe est identique à l’ancien : choisis-en un nouveau."
                : error?.code === "weak_password"
                    ? "Ce mot de passe est trop faible : allonge-le ou mélange lettres, chiffres et symboles."
                    : "Impossible d’enregistrer le mot de passe. Redemande un lien et réessaie.");
        } finally {
            setBusy(false);
        }
    }

    if (state === "checking") {
        return <p className="admin-status" role="status">Vérification du lien…</p>;
    }

    if (state === "missing") {
        return (
            <div className="reset-message">
                <p>Ce lien a expiré, a déjà servi, ou a été ouvert dans un autre navigateur que celui où tu l’as demandé.</p>
                <p>Redemande un lien depuis la page de connexion, puis ouvre-le sur le même appareil.</p>
                <p className="reset-links">
                    <a className="text-link" href="/adminlogin">Connexion administration</a>
                    <a className="text-link" href="/reader-access">Compte lecteur</a>
                </p>
            </div>
        );
    }

    if (state === "done") {
        return (
            <div className="reset-message" role="status">
                <p><strong>C’est fait : ton nouveau mot de passe est enregistré.</strong> Tu es connecté.</p>
                <p className="reset-links">
                    {isAdmin && <a className="admin-button" href="/admin">Ouvrir l’administration</a>}
                    <a className="text-link" href="/legacy/index.html">Retour au site</a>
                </p>
            </div>
        );
    }

    return (
        <form className="admin-form" onSubmit={handleSubmit}>
            <div className="admin-field">
                <label htmlFor="new-password">Nouveau mot de passe</label>
                <input id="new-password" name="password" type="password" autoComplete="new-password" minLength={MIN_LENGTH} required autoFocus />
                <small>Au moins {MIN_LENGTH} caractères.</small>
            </div>
            <div className="admin-field">
                <label htmlFor="confirm-password">Confirme le mot de passe</label>
                <input id="confirm-password" name="confirm" type="password" autoComplete="new-password" minLength={MIN_LENGTH} required />
            </div>
            <div className="admin-form-actions">
                <button className="admin-button" type="submit" disabled={busy}>
                    {busy ? "Enregistrement…" : "Enregistrer le mot de passe"}
                </button>
            </div>
            <p className="admin-status" role="status" aria-live="polite">{status}</p>
        </form>
    );
}
