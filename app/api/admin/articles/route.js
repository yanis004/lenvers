import { requireAdmin, mapArticleRow } from "../../../../lib/supabase/server";

function mapCategoryTitle(rows) {
    const titles = new Map(rows.map((row) => [row.slug, row.title]));
    return (article) => ({
        ...mapArticleRow(article),
        categoryTitle: titles.get(article.category_key) || article.category
    });
}

export function validateArticle(body) {
    if (!body || typeof body !== "object" || Array.isArray(body)) return "Données d’article invalides.";
    if (typeof body.slug !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(body.slug)) return "Identifiant d’article invalide.";
    if (typeof body.categoryKey !== "string" || !/^[a-z0-9-]+$/.test(body.categoryKey)) return "Rubrique invalide.";
    for (const [field, max] of [["title", 160], ["deck", 500], ["type", 80], ["image", 2048], ["alt", 180]]) {
        if (typeof body[field] !== "string" || !body[field].trim() || body[field].length > max) {
            return `Le champ ${field} est manquant ou trop long.`;
        }
    }
    let image;
    try {
        image = new URL(body.image);
    } catch {
        return "L’adresse de l’image est invalide.";
    }
    if (image.protocol !== "https:") return "L’image doit utiliser HTTPS.";
    if (!Array.isArray(body.sections) || !body.sections.length ||
        body.sections.some((section) => !section || typeof section.titre !== "string" ||
            !section.titre.trim() || !Array.isArray(section.paragraphes) ||
            !section.paragraphes.length ||
            section.paragraphes.some((paragraph) => typeof paragraph !== "string" || !paragraph.trim()))) {
        return "Ajoute au moins une partie et un paragraphe valide.";
    }
    return null;
}

export function toDatabaseRow(body, categoryTitle) {
    return {
        slug: body.slug,
        category_key: body.categoryKey,
        category: categoryTitle,
        type: body.type.trim(),
        title: body.title.trim(),
        deck: body.deck.trim(),
        image_url: body.image.trim(),
        image_alt: body.alt.trim(),
        sections: body.sections,
        is_published: true,
        is_featured: body.isFeatured ?? true,
        sort_order: body.sortOrder ?? 0,
        published_at: body.dateISO || new Date().toISOString(),
        updated_at: new Date().toISOString()
    };
}

export async function GET() {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;

    const [{ data: articles, error: articleError }, { data: categories, error: categoryError }] =
        await Promise.all([
            auth.supabase.from("articles").select("*")
                .order("is_featured", { ascending: false })
                .order("sort_order")
                .order("published_at", { ascending: false }),
            auth.supabase.from("categories").select("slug,title")
        ]);
    if (articleError || categoryError) {
        console.error("Impossible de charger les articles d’administration.", articleError || categoryError);
        return Response.json({ error: "Impossible de charger les articles." }, { status: 503 });
    }
    return Response.json(articles.map(mapCategoryTitle(categories)));
}

export async function POST(request) {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;

    let body;
    try {
        body = await request.json();
    } catch {
        return Response.json({ error: "Corps de requête JSON invalide." }, { status: 400 });
    }
    const validationError = validateArticle(body);
    if (validationError) return Response.json({ error: validationError }, { status: 400 });

    const { data: category, error: categoryError } = await auth.supabase
        .from("categories")
        .select("title")
        .eq("slug", body.categoryKey)
        .maybeSingle();
    if (categoryError) {
        console.error("Impossible de vérifier la rubrique de l’article.", categoryError);
        return Response.json({ error: "Impossible de vérifier la rubrique." }, { status: 503 });
    }
    if (!category) return Response.json({ error: "Cette rubrique n’existe pas." }, { status: 400 });

    const { data, error } = await auth.supabase
        .from("articles")
        .insert(toDatabaseRow(body, category.title))
        .select("*")
        .single();
    if (error) {
        console.error("Impossible de créer l’article Supabase.", error);
        return Response.json(
            { error: error.code === "23505" ? "Un article utilise déjà cet identifiant." : "Impossible d’enregistrer l’article." },
            { status: error.code === "23505" ? 409 : 503 }
        );
    }
    return Response.json(mapArticleRow({ ...data, category_title: category.title }), { status: 201 });
}
