import { after } from "next/server";
import { requireAdmin, mapArticleRow, createServiceSupabaseClient } from "../../../../lib/supabase/server";
import { notifyNewArticle } from "../../../../lib/push";
import { validateArticle, toDatabaseRow, missingColumnMessage } from "../../../../lib/articles";
import { purgeSiteCache } from "../../../../lib/purge-cache";

function mapCategoryTitle(rows) {
    const titles = new Map(rows.map((row) => [row.slug, row.title]));
    return (article) => ({
        ...mapArticleRow(article),
        categoryTitle: titles.get(article.category_key) || article.category
    });
}

export async function GET() {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;

    const [{ data: articles, error: articleError }, { data: categories, error: categoryError }] =
        await Promise.all([
            auth.supabase.from("articles").select("*")
                .order("is_published", { ascending: true })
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
            { error: error.code === "23505" ? "Un article utilise déjà cet identifiant." : missingColumnMessage(error) || "Impossible d’enregistrer l’article." },
            { status: error.code === "23505" ? 409 : 503 }
        );
    }
    // Cache vidé tout de suite après la réponse : l'article apparaît immédiatement chez les lecteurs.
    after(() => purgeSiteCache());
    // Article créé directement « en ligne » : alerte aux abonnés de la rubrique, après la réponse.
    if (data.is_published) after(() => notifyNewArticle(createServiceSupabaseClient, data, category.title));
    return Response.json(mapArticleRow({ ...data, category_title: category.title }), { status: 201 });
}
