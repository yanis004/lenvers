import { injectSiteData, lightImagePath, readShell, PAGE_HEADERS } from "../../../../lib/page-shell";

// Accueil et rubriques servis déjà remplis (voir lib/page-shell.js).
// Le middleware (proxy.js) réécrit /legacy/index.html et /legacy/rubrique.html vers cette route.
export const dynamic = "force-dynamic";

const PAGES = { index: "index.html", rubrique: "rubrique.html" };

export async function GET(request, { params }) {
    const url = new URL(request.url);
    const { name } = await params;
    const file = PAGES[name];
    if (!file) return new Response("Page inconnue.", { status: 404 });

    let shell;
    try {
        shell = await readShell(url.origin, file);
    } catch (error) {
        console.error("Page pré-remplie : gabarit introuvable.", error);
        const fallback = new URL(`/legacy/${file}`, url.origin);
        url.searchParams.forEach((value, key) => fallback.searchParams.set(key, value));
        fallback.searchParams.set("shell", "1");
        return Response.redirect(fallback, 302);
    }

    // Photo principale à précharger : la une (accueil) ou l'article mis en avant (rubrique).
    let preloadImage = "";
    const { html, data } = await injectSiteData(shell);
    if (data) {
        if (name === "index") {
            preloadImage = lightImagePath(data.articles[0], 1200);
        } else {
            const cat = url.searchParams.get("cat");
            const category = data.categories[cat] ? cat : "politique";
            const first = data.categories[category]?.articles?.[0];
            const article = first && data.articles.find((item) => item.slug === first.slug);
            preloadImage = lightImagePath(article, 1200);
        }
    }
    const page = preloadImage
        ? html.replace("</head>", `    <link rel="preload" as="image" href="${preloadImage.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}" fetchpriority="high">\n</head>`)
        : html;
    return new Response(page, { headers: PAGE_HEADERS });
}
