import { connection } from "next/server";
import { createPublicSupabaseClient, mapArticleRow } from "../lib/supabase/server";

export const metadata = {
    title: "Page introuvable — L’envers"
};

async function latestArticles() {
    // Rendu à chaque visite : la liste suit les dernières publications (pas figée au déploiement).
    await connection();
    try {
        const supabase = createPublicSupabaseClient();
        const { data, error } = await supabase.from("articles")
            .select("*")
            .eq("is_published", true)
            .order("published_at", { ascending: false, nullsFirst: false })
            .limit(3);
        if (error) throw error;
        return data.map(mapArticleRow);
    } catch (error) {
        // La page 404 reste utilisable sans la liste : l'erreur est journalisée, pas masquée.
        console.error("Page 404 : derniers articles indisponibles.", error);
        return [];
    }
}

export default async function NotFound() {
    const articles = await latestArticles();
    return (
        <main className="not-found-page" id="main">
            <a className="not-found-logo" href="/legacy/index.html" aria-label="L’envers, accueil">
                <span className="logo-img" aria-hidden="true" />
            </a>
            <p className="not-found-code" aria-hidden="true">404</p>
            <h1>Cette page s’est perdue en route.</h1>
            <p className="not-found-text">
                Le lien est peut-être incomplet, ou la page a été déplacée. Les derniers articles sont juste en dessous.
            </p>
            <div className="not-found-actions">
                <a className="end-btn is-solid" href="/legacy/index.html">Revenir à l’accueil</a>
                <a className="end-btn" href="/legacy/recherche.html">Rechercher un article</a>
            </div>
            {articles.length > 0 && (
                <section className="not-found-latest" aria-labelledby="not-found-latest-title">
                    <h2 id="not-found-latest-title">À lire en ce moment</h2>
                    <div className="not-found-grid">
                        {articles.map((article) => (
                            <a className="related-card" key={article.slug} href={`/legacy/article.html?slug=${encodeURIComponent(article.slug)}`}>
                                {article.image ? <img src={article.image} alt={article.alt || ""} loading="lazy" /> : null}
                                <span>{article.categorie}</span>
                                <h3>{article.titre}</h3>
                            </a>
                        ))}
                    </div>
                </section>
            )}
        </main>
    );
}
