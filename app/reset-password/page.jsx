import ResetPasswordForm from "./reset-password-form";
import { getSupabasePublicConfig } from "../../lib/env";

export const dynamic = "force-dynamic";

export const metadata = {
    title: "Nouveau mot de passe — L’envers",
    robots: { index: false, follow: false }
};

export default function ResetPasswordPage() {
    const { url, anonKey } = getSupabasePublicConfig();
    return (
        <div className="admin-page admin-login-page">
            <header className="admin-header">
                <a className="logo" href="/">L’ENVERS</a>
                <a className="text-link" href="/">← Retour au site</a>
            </header>
            <main className="admin-shell container admin-login-shell">
                <section className="admin-login-card" aria-labelledby="reset-heading">
                    <p className="sur-titre">Ton compte</p>
                    <h1 id="reset-heading">Nouveau mot de passe</h1>
                    <ResetPasswordForm supabaseUrl={url} supabaseAnonKey={anonKey} />
                </section>
            </main>
        </div>
    );
}
