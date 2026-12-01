import { createPublicSupabaseClient, mapArticleRow } from "../../../lib/supabase/server";
import { articleHeadTags, escapeHtml, siteUrl } from "../../../lib/seo";
import { injectSiteData, lightImagePath, PAGE_HEADERS } from "../../../lib/page-shell";

// Page article servie avec son titre, sa description et son aperçu de partage déjà dans le HTML.
// Le middleware (proxy.js) y redirige en interne /legacy/article.html?slug=… : l'adresse ne change pas.
// Le contenu reste affiché par article.js, comme avant ; seules les balises de l'en-tête changent.
export const dynamic = "force-dynamic";

let shellCache = { html: "", at: 0 };

async function readShell(origin) {
    if (shellCache.html && Date.now() - shellCache.at < 5 * 60 * 1000) return shellCache.html;
    // « shell=1 » : le middleware laisse passer la page statique d'origine (pas de boucle).
    const response = await fetch(`${origin}/legacy/article.html?shell=1`, { cache: "no-store" });
    if (!response.ok) throw new Error(`Gabarit article indisponible (${response.status}).`);
    const html = await response.text();
    shellCache = { html, at: Date.now() };
    return html;
}

export async function GET(request) {
    const requestUrl = new URL(request.url);
    const origin = requestUrl.origin;
    const slug = requestUrl.searchParams.get("slug") || "";

    let shell;
    try {
        shell = await readShell(origin);
    } catch (error) {
        console.error("Page article : gabarit introuvable.", error);
        return Response.redirect(`${origin}/legacy/article.html?shell=1&slug=${encodeURIComponent(slug)}`, 302);
    }

    let article = null;
    if (slug) {
        try {
            const supabase = createPublicSupabaseClient();
            const { data, error } = await supabase.from("articles")
                .select("*")
                .eq("slug", slug)
                .eq("is_published", true)
                .maybeSingle();
            if (error) throw error;
            if (data) article = { ...mapArticleRow(data), updatedAt: data.updated_at || null };
        } catch (error) {
            // Sans les balises, la page fonctionne quand même : article.js charge le contenu.
            console.error("Page article : lecture Supabase impossible.", error);
        }
    }

    let html = shell;
    if (article) {
        const { title, description, tags } = articleHeadTags(article, siteUrl(request));
        html = html
            .replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(title)}</title>`)
            .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${escapeHtml(description)}">`)
            .replace("</head>", `    ${tags.join("\n    ")}\n</head>`);
    } else if (slug) {
        html = html.replace("</head>", `    <meta name="robots" content="noindex">\n</head>`);
    }

    // Données du site et photo de l'article dans la page : affichage immédiat, sans attendre l'API.
    // Seul le texte de cet article voyage avec la page (les autres articles : titres et résumés).
    const filled = await injectSiteData(html, { keepBodyFor: article?.slug || "" });
    const hero = article ? lightImagePath(article, 1600) : "";
    const page = hero
        ? filled.html.replace("</head>", `    <link rel="preload" as="image" href="${escapeHtml(hero)}" fetchpriority="high">
</head>`)
        : filled.html;
    // Netlify-Vary : chaque ?slug=… a sa propre copie en cache (sinon un article pourrait en afficher un autre).
    return new Response(page, { status: 200, headers: PAGE_HEADERS });
}
