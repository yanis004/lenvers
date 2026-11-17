import ReaderAccessForm from "./reader-access-form";
import ForgotPassword from "../components/forgot-password";
import { getSupabasePublicConfig } from "../../lib/env";

// Rendue à chaque visite : la configuration Supabase est lue sur le serveur au moment
// de la requête, et non figée pendant le build.
export const dynamic = "force-dynamic";

export const metadata = {
    title: "Compte lecteur — L’envers",
    robots: { index: false, follow: false }
};

export default function ReaderAccessPage() {
    const { url, anonKey } = getSupabasePublicConfig();
    return (
        <div className="admin-page admin-login-page">
            <header className="admin-header">
                <a className="logo" href="/">L’ENVERS</a>
                <a className="text-link" href="/legacy/index.html">← Retour au site</a>
            </header>
            <main className="admin-shell container admin-login-shell">
                <section className="admin-login-card" aria-labelledby="reader-heading">
                    <p className="sur-titre">Votre espace de lecture</p>
                    <h1 id="reader-heading">Compte lecteur</h1>
                    <p>Crée un compte ou connecte-toi pour retrouver tes articles sauvegardés et tes préférences sur tes appareils.</p>
                    <ReaderAccessForm supabaseUrl={url} supabaseAnonKey={anonKey} />
                    <ForgotPassword supabaseUrl={url} supabaseAnonKey={anonKey} />
                </section>
            </main>
        </div>
    );
}
