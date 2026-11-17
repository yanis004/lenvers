import LoginForm from "./login-form";
import ForgotPassword from "../components/forgot-password";
import { getSupabasePublicConfig } from "../../lib/env";

// Rendue à chaque visite : la configuration Supabase est lue sur le serveur au moment
// de la requête, et non figée pendant le build.
export const dynamic = "force-dynamic";

export const metadata = {
    title: "Connexion — Administration L’envers",
    robots: { index: false, follow: false }
};

export default function AdminLoginPage() {
    const { url, anonKey } = getSupabasePublicConfig();
    return (
        <div className="admin-page admin-login-page">
            <header className="admin-header">
                <a className="logo" href="/">L’ENVERS</a>
                <a className="text-link" href="/">← Retour au site</a>
            </header>
            <main className="admin-shell container admin-login-shell">
                <section className="admin-login-card" aria-labelledby="login-heading">
                    <p className="sur-titre">Espace éditorial</p>
                    <h1 id="login-heading">Connexion</h1>
                    <p>Connecte-toi avec ton adresse e-mail et ton mot de passe Supabase pour accéder à l’administration.</p>
                    <LoginForm supabaseUrl={url} supabaseAnonKey={anonKey} />
                    <ForgotPassword supabaseUrl={url} supabaseAnonKey={anonKey} />
                    <p className="reader-access-switch">
                        Besoin d’un compte lecteur ? <a className="text-link" href="/reader-access">Créer un compte</a>
                    </p>
                </section>
            </main>
        </div>
    );
}
