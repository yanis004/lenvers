import { validateArticle, missingColumnMessage } from "../../../../../lib/articles";
import { requireAdmin, mapArticleRow } from "../../../../../lib/supabase/server";

export async function PATCH(request, { params }) {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const { slug } = await params;

    let body;
    try {
        body = await request.json();
    } catch {
        return Response.json({ error: "Corps de requête JSON invalide." }, { status: 400 });
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
        return Response.json({ error: "Données d’article invalides." }, { status: 400 });
    }
    body.slug = slug;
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

    const { data: existing, error: existingError } = await auth.supabase
        .from("articles")
        .select("*")
        .eq("slug", slug)
        .maybeSingle();
    if (existingError) {
        console.error("Impossible de lire l’article à modifier.", existingError);
        return Response.json({ error: "Impossible d’enregistrer l’article." }, { status: 503 });
    }
    if (!existing) return Response.json({ error: "Article introuvable." }, { status: 404 });

    // Le libellé affiché (ex. « Institutions ») n'est remplacé par le titre de
    // la rubrique que si l'article change réellement de rubrique.
    const categoryChanged = existing.category_key !== body.categoryKey;

    // Publication d'un brouillon : la date de publication devient « maintenant ».
    const publishing = body.isPublished === true && !existing.is_published;
    const publication = body.isPublished === undefined ? {} : {
        is_published: body.isPublished,
        ...(publishing ? { published_at: new Date().toISOString() } : {})
    };

    const { data, error } = await auth.supabase
        .from("articles")
        .update({
            category_key: body.categoryKey,
            ...(categoryChanged ? { category: category.title } : {}),
            ...publication,
            type: body.type.trim(),
            title: body.title.trim(),
            deck: body.deck.trim(),
            image_url: body.image.trim(),
            image_alt: body.alt.trim(),
            // Crédit envoyé seulement s'il est rempli ou explicitement vidé d'un article qui en avait un.
            ...(typeof body.credit === "string" && body.credit.trim() ? { image_credit: body.credit.trim() }
                : body.credit === "" && existing.image_credit ? { image_credit: null } : {}),
            sections: body.sections,
            updated_at: new Date().toISOString()
        })
        .eq("slug", slug)
        .select("*")
        .maybeSingle();
    if (error) {
        console.error("Impossible de modifier l’article Supabase.", error);
        return Response.json({ error: missingColumnMessage(error) || "Impossible d’enregistrer l’article." }, { status: 503 });
    }
    if (!data) return Response.json({ error: "Article introuvable." }, { status: 404 });
    return Response.json(mapArticleRow({ ...data, category_title: category.title }));
}

export async function DELETE(_request, { params }) {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const { slug } = await params;

    const { data, error } = await auth.supabase
        .from("articles")
        .delete()
        .eq("slug", slug)
        .select("slug")
        .maybeSingle();
    if (error) {
        console.error("Impossible de supprimer l’article Supabase.", error);
        return Response.json({ error: "Impossible de supprimer l’article." }, { status: 503 });
    }
    if (!data) return Response.json({ error: "Article introuvable." }, { status: 404 });
    return Response.json({ deleted: data.slug });
}
