import { injectSiteData, readShell } from "../../../lib/page-shell";

// Adresses inconnues : next.config.js les réécrit ici (réécriture « fallback », appliquée seulement
// quand aucun fichier ni aucune route ne correspond). On sert une vraie page du site, construite comme
// les autres (en-tête, rubriques, derniers articles), avec le statut 404. La page React par défaut
// n'est plus utilisée : son hydratation échoue sur Netlify, qui ajoute un commentaire dans <head>.
export const dynamic = "force-dynamic";

const HTML_HEADERS = {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Robots-Tag": "noindex"
};

// Fichier manquant (photo, script, police…) : réponse courte, jamais une page entière.
const FILE_LIKE = /\.(?!html?$)[a-z0-9]{1,8}$/i;

// Dernier recours si le gabarit est illisible : une page simple, toujours en 404.
const MINIMAL_PAGE = `<!DOCTYPE html>
<html lang="fr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex">
    <title>Page introuvable — L’envers</title>
</head>
<body style="font-family:system-ui,sans-serif;max-width:34rem;margin:15vh auto;padding:0 24px;color:#1d1d1f">
    <p style="color:#73272d;font-weight:700;letter-spacing:.08em;text-transform:uppercase;font-size:.8rem">Erreur 404</p>
    <h1>Cette page est passée à l’envers.</h1>
    <p>L’adresse demandée ne mène nulle part.</p>
    <p><a href="/legacy/index.html" style="color:#73272d;font-weight:700">Retour à la une de L’envers</a></p>
</body>
</html>`;

const escapeAttribute = (value) => String(value).replace(/&/g, "&amp;").replace(/"/g, "&quot;");

export async function GET(request) {
    const url = new URL(request.url);
    // Adresse demandée : selon l'hébergement, la route reçoit l'adresse d'origine telle quelle
    // (/legacy/x.html) ou l'adresse réécrite (/api/introuvable?chemin=legacy/x.html).
    const rewritten = url.pathname.replace(/\/+$/, "") === "/api/introuvable";
    let pathname = url.pathname;
    if (rewritten) pathname = `/${(url.searchParams.get("chemin") || "").replace(/^\/+/, "")}`;
    else {
        try {
            pathname = decodeURIComponent(url.pathname);
        } catch { /* adresse mal encodée : gardée telle quelle */ }
    }
    if (FILE_LIKE.test(pathname)) {
        return new Response("Fichier introuvable.", {
            status: 404,
            headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }
        });
    }

    let shell;
    try {
        shell = await readShell(url.origin, "introuvable.html");
    } catch (error) {
        console.error("Page introuvable : gabarit indisponible.", error?.message || error);
        return new Response(MINIMAL_PAGE, { status: 404, headers: HTML_HEADERS });
    }

    let { html } = await injectSiteData(shell);

    // Adresse hors du dossier des pages (/rien, /legacy/a/b.html…) : les liens relatifs de la page
    // (style.css, index.html…) doivent partir de /legacy/. Le repère d'affichage « #page-ready »
    // garde l'adresse réelle de la page, sinon le navigateur ne le reconnaîtrait plus.
    if (!/^\/legacy\/[^/]*$/.test(pathname)) {
        let documentPath = url.pathname + url.search;
        if (rewritten) {
            const query = new URLSearchParams(url.search);
            query.delete("chemin");
            const search = query.toString();
            documentPath = encodeURI(pathname) + (search ? `?${search}` : "");
        }
        html = html
            .replace('<meta charset="UTF-8">', '<meta charset="UTF-8">\n    <base href="/legacy/">')
            .replace('href="#page-ready"', `href="${escapeAttribute(documentPath)}#page-ready"`);
    }

    return new Response(html, { status: 404, headers: HTML_HEADERS });
}
