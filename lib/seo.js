// Référencement et aperçus de partage (WhatsApp, X, Facebook, LinkedIn, Google…).
// Les robots de partage ne lancent pas le JavaScript : les balises doivent être dans le HTML envoyé.

export const SITE_NAME = "L’envers";
export const DEFAULT_DESCRIPTION = "L’envers, média indépendant : l’actualité qui retourne la tête. Politique, international, société, économie, culture, région, sports et planète.";

// Adresse publique du site : fournie par Netlify (URL), sinon celle de la requête, sinon le site en ligne.
export function siteUrl(request) {
    const fromEnv = process.env.URL || process.env.SITE_URL;
    if (fromEnv) return fromEnv.replace(/\/$/, "");
    if (request) return new URL(request.url).origin;
    return "https://lenvers.netlify.app";
}

export function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function absolute(url, base) {
    try {
        return new URL(url, base).href;
    } catch {
        return "";
    }
}

function clip(text, max) {
    const clean = String(text || "").replace(/\s+/g, " ").trim();
    if (clean.length <= max) return clean;
    const cut = clean.slice(0, max - 1);
    return `${cut.slice(0, cut.lastIndexOf(" ") > max * 0.6 ? cut.lastIndexOf(" ") : cut.length)}…`;
}

// Balises de la page d'un article : titre, description, Open Graph, carte X et données structurées Google.
export function articleHeadTags(article, base) {
    const url = `${base}/legacy/article.html?slug=${encodeURIComponent(article.slug)}`;
    const title = `${article.titre} — ${SITE_NAME}`;
    const description = clip(article.desc || article.sections?.[0]?.paragraphes?.[0] || DEFAULT_DESCRIPTION, 200);
    // Aperçu de partage : visuel 1200 × 630 façon Brut (photo, logo, titre en bandeaux ; voir /api/share-image).
    // La version change quand l'article est modifié ; le suffixe « -b » marque le design actuel de l'aperçu
    // (le changer force les applications et le cache à reprendre tous les aperçus).
    const version = Date.parse(article.updatedAt || article.dateISO || "") || 0;
    const shareImage = article.image
        ? `${base}/api/share-image/${encodeURIComponent(article.slug)}/${version.toString(36)}-b`
        : `${base}/legacy/images/og-default.png`;
    const image = absolute(article.image, base) || `${base}/legacy/images/og-default.png`;
    const published = article.dateISO || null;
    const section = article.categoryTitle || article.categorie || "";

    const jsonLd = {
        "@context": "https://schema.org",
        "@type": "NewsArticle",
        headline: clip(article.titre, 110),
        description,
        image: [image, shareImage],
        datePublished: published,
        dateModified: article.editedAt || published,
        articleSection: section || undefined,
        inLanguage: "fr-FR",
        mainEntityOfPage: { "@type": "WebPage", "@id": url },
        author: article.author
            ? { "@type": "Person", name: article.author }
            : { "@type": "Organization", name: `La rédaction de ${SITE_NAME}`, url: `${base}/legacy/index.html` },
        publisher: {
            "@type": "NewsMediaOrganization",
            name: SITE_NAME,
            url: `${base}/legacy/index.html`,
            logo: { "@type": "ImageObject", url: `${base}/legacy/images/icons/icon-512.png` }
        }
    };

    const tags = [
        `<link rel="canonical" href="${escapeHtml(url)}">`,
        `<meta property="og:type" content="article">`,
        `<meta property="og:site_name" content="${escapeHtml(SITE_NAME)}">`,
        `<meta property="og:locale" content="fr_FR">`,
        `<meta property="og:title" content="${escapeHtml(article.titre)}">`,
        `<meta property="og:description" content="${escapeHtml(description)}">`,
        `<meta property="og:url" content="${escapeHtml(url)}">`,
        `<meta property="og:image" content="${escapeHtml(shareImage)}">`,
        `<meta property="og:image:secure_url" content="${escapeHtml(shareImage)}">`,
        `<meta property="og:image:type" content="image/jpeg">`,
        `<meta property="og:image:width" content="1200">`,
        `<meta property="og:image:height" content="630">`,
        article.alt ? `<meta property="og:image:alt" content="${escapeHtml(clip(article.alt, 200))}">` : "",
        published ? `<meta property="article:published_time" content="${escapeHtml(published)}">` : "",
        section ? `<meta property="article:section" content="${escapeHtml(section)}">` : "",
        article.author ? `<meta name="author" content="${escapeHtml(article.author)}">` : "",
        `<meta name="twitter:card" content="summary_large_image">`,
        `<meta name="twitter:title" content="${escapeHtml(article.titre)}">`,
        `<meta name="twitter:description" content="${escapeHtml(description)}">`,
        `<meta name="twitter:image" content="${escapeHtml(shareImage)}">`,
        // « < » échappé : le texte ne peut pas fermer la balise script.
        `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, "\\u003c")}</script>`
    ].filter(Boolean);

    return { title, description, tags };
}
