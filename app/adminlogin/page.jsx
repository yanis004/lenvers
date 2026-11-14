import LoginForm from "./login-form";

export const metadata = {
    title: "Connexion — Administration L’envers",
    robots: { index: false, follow: false }
};

export default function AdminLoginPage() {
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
                    <LoginForm />
                    <p className="reader-access-switch">
                        Besoin d’un compte lecteur ? <a className="text-link" href="/reader-access">Créer un compte</a>
                    </p>
                </section>
            </main>
        </div>
    );
}
