import { validateArticle, missingColumnMessage, scheduledDate } from "../../../../../lib/articles";
import { after } from "next/server";
import { requireAdmin, mapArticleRow, createServiceSupabaseClient } from "../../../../../lib/supabase/server";
import { notifyNewArticle } from "../../../../../lib/push";
import { purgeSiteCache } from "../../../../../lib/purge-cache";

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

    // Travail à plusieurs : l'éditeur envoie la date de la version qu'il a ouverte (« baseUpdatedAt »).
    // Si quelqu'un a enregistré entre-temps, on refuse plutôt que d'écraser son travail, et on renvoie
    // la dernière version pour que l'éditeur fusionne les deux.
    const baseTime = typeof body.baseUpdatedAt === "string" ? Date.parse(body.baseUpdatedAt) : NaN;
    const currentTime = existing.updated_at ? Date.parse(existing.updated_at) : NaN;
    const guarded = !Number.isNaN(baseTime) && !Number.isNaN(currentTime);
    const conflict = (latest) => Response.json({
        error: "Cet article a été modifié par quelqu’un d’autre pendant que tu l’éditais.",
        conflict: true,
        latest: mapArticleRow(latest)
    }, { status: 409 });
    if (guarded && baseTime !== currentTime) return conflict(existing);

    // Le libellé affiché (ex. « Institutions ») n'est remplacé par le titre de
    // la rubrique que si l'article change réellement de rubrique.
    const categoryChanged = existing.category_key !== body.categoryKey;

    // Publication d'un brouillon : la date de publication devient « maintenant ».
    const publishing = body.isPublished === true && !existing.is_published;
    const publication = body.isPublished === undefined ? {} : {
        is_published: body.isPublished,
        ...(publishing ? { published_at: new Date().toISOString() } : {})
    };

    // Programmation : une date future met l'article en attente (non publié) jusqu'à l'heure choisie.
    // « Publier » à la main ou une date vidée annule la programmation.
    const hasScheduleColumn = "scheduled_at" in existing;
    const scheduled = scheduledDate(body);
    const schedule = !hasScheduleColumn ? {}
        : scheduled && !publishing ? { scheduled_at: scheduled, is_published: false }
        : (publishing || body.scheduledAt === "" || body.scheduledAt === null) && existing.scheduled_at ? { scheduled_at: null }
        : {};
    if (scheduled && !hasScheduleColumn) {
        return Response.json({ error: missingColumnMessage({ code: "PGRST204" }) }, { status: 503 });
    }

    // Signature : modifiable, vidée si on efface le champ.
    const hasAuthorColumn = "author" in existing;
    const author = typeof body.author === "string" && body.author.trim() ? body.author.trim() : null;
    const authorFields = !hasAuthorColumn || body.author === undefined ? {} : { author };
    if (author && !hasAuthorColumn) {
        return Response.json({ error: missingColumnMessage({ code: "PGRST204" }) }, { status: 503 });
    }

    // « Mis à jour à… » : seulement quand le contenu d'un article déjà en ligne change vraiment.
    const contentChanged = existing.title !== body.title.trim()
        || existing.deck !== body.deck.trim()
        || existing.image_url !== body.image.trim()
        || JSON.stringify(existing.sections) !== JSON.stringify(body.sections);
    const edited = "edited_at" in existing && existing.is_published && !publishing && contentChanged
        ? { edited_at: new Date().toISOString() } : {};

    const headline = body.headline === true ? { is_featured: true, sort_order: -1 }
        : body.headline === false && existing.sort_order < 0 ? { sort_order: 0 }
        : {};

    let update = auth.supabase
        .from("articles")
        .update({
            ...headline,
            category_key: body.categoryKey,
            ...(categoryChanged ? { category: category.title } : {}),
            ...publication,
            ...schedule,
            ...authorFields,
            ...edited,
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
        .eq("slug", slug);
    // Verrou : l'écriture ne passe que si personne n'a enregistré depuis la lecture ci-dessus.
    if (guarded) update = update.eq("updated_at", existing.updated_at);
    const { data, error } = await update.select("*").maybeSingle();
    if (error) {
        console.error("Impossible de modifier l’article Supabase.", error);
        return Response.json({ error: missingColumnMessage(error) || "Impossible d’enregistrer l’article." }, { status: 503 });
    }
    if (!data) {
        if (guarded) {
            // Enregistrement concurrent pendant cette requête : on renvoie la version qui a gagné.
            const { data: latest } = await auth.supabase.from("articles").select("*").eq("slug", slug).maybeSingle();
            if (latest) return conflict(latest);
        }
        return Response.json({ error: "Article introuvable." }, { status: 404 });
    }
    // Cache vidé tout de suite après la réponse : la mise à jour apparaît immédiatement (directs compris).
    after(() => purgeSiteCache());
    // Brouillon qui passe en ligne : alerte aux abonnés de la rubrique, après la réponse (l'enregistrement ne ralentit pas).
    if (publishing && data.is_published) after(() => notifyNewArticle(createServiceSupabaseClient, data, category.title));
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
    after(() => purgeSiteCache());
    return Response.json({ deleted: data.slug });
}
