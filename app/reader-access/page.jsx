import ReaderAccessForm from "./reader-access-form";

export const metadata = {
    title: "Compte lecteur — L’envers",
    robots: { index: false, follow: false }
};

export default function ReaderAccessPage() {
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
                    <ReaderAccessForm />
                </section>
            </main>
        </div>
    );
}
