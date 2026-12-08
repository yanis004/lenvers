// Règles communes aux articles : validation, conversion vers la base, slug.
// Utilisé par l'administration et par la génération automatique.

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const FIELD_LIMITS = { title: 160, deck: 500, type: 80, image: 2048, alt: 180 };

export function slugify(value, maxLength = 80) {
    const slug = String(value ?? "")
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, maxLength)
        .replace(/-+$/g, "");
    return slug || "article";
}

export function validateArticle(body) {
    if (!body || typeof body !== "object" || Array.isArray(body)) return "Données d’article invalides.";
    if (typeof body.slug !== "string" || !SLUG_PATTERN.test(body.slug)) return "Identifiant d’article invalide.";
    if (typeof body.categoryKey !== "string" || !/^[a-z0-9-]+$/.test(body.categoryKey)) return "Rubrique invalide.";
    for (const [field, max] of Object.entries(FIELD_LIMITS)) {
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
    // Seule la première partie peut être sans intertitre (introduction) ; un encadré peut aussi
    // être sans titre. Les encadrés sont marqués `encadre: true` et affichés en bas de l'article.
    if (!Array.isArray(body.sections) || !body.sections.length ||
        body.sections.every((section) => section?.encadre === true) ||
        body.sections.some((section, index) => !section || typeof section.titre !== "string" ||
            (section.encadre !== undefined && typeof section.encadre !== "boolean") ||
            (index > 0 && !section.encadre && !section.titre.trim()) || section.titre.length > 160 || !Array.isArray(section.paragraphes) ||
            !section.paragraphes.length ||
            section.paragraphes.some((paragraph) => typeof paragraph !== "string" || !paragraph.trim()))) {
        return "Ajoute au moins une partie et un paragraphe valide.";
    }
    if (body.isPublished !== undefined && typeof body.isPublished !== "boolean") return "Statut de publication invalide.";
    if (body.credit !== undefined && body.credit !== null &&
        (typeof body.credit !== "string" || body.credit.length > 120)) return "Le crédit photo est trop long (120 caractères maximum).";
    if (body.author !== undefined && body.author !== null &&
        (typeof body.author !== "string" || body.author.trim().length > 80)) return "Le nom de l’auteur est trop long (80 caractères maximum).";
    if (body.scheduledAt !== undefined && body.scheduledAt !== null && body.scheduledAt !== "") {
        const when = Date.parse(body.scheduledAt);
        if (typeof body.scheduledAt !== "string" || !Number.isFinite(when)) return "Date de publication programmée invalide.";
        if (when < Date.now() - 60000) return "La date de publication programmée est déjà passée.";
        if (when > Date.now() + 366 * 86400000) return "La publication ne peut pas être programmée à plus d’un an.";
    }
    return null;
}

// Date de programmation valide et future, sinon null.
export function scheduledDate(body) {
    if (typeof body?.scheduledAt !== "string" || !body.scheduledAt) return null;
    const when = Date.parse(body.scheduledAt);
    return Number.isFinite(when) && when > Date.now() ? new Date(when).toISOString() : null;
}

export function toDatabaseRow(body, categoryTitle) {
    const scheduled = scheduledDate(body);
    return {
        slug: body.slug,
        category_key: body.categoryKey,
        category: categoryTitle,
        type: body.type.trim(),
        title: body.title.trim(),
        deck: body.deck.trim(),
        image_url: body.image.trim(),
        image_alt: body.alt.trim(),
        ...(typeof body.credit === "string" && body.credit.trim() ? { image_credit: body.credit.trim() } : {}),
        sections: body.sections,
        // Signature et programmation : envoyées seulement si remplies (colonnes ajoutées par une migration).
        ...(typeof body.author === "string" && body.author.trim() ? { author: body.author.trim() } : {}),
        ...(scheduled ? { scheduled_at: scheduled } : {}),
        is_published: scheduled ? false : body.isPublished ?? true,
        // « Mettre à la une » : un ordre négatif place l'article avant tous les autres.
        is_featured: body.headline === true ? true : body.isFeatured ?? true,
        sort_order: body.headline === true ? -1 : body.sortOrder ?? 0,
        published_at: body.dateISO || new Date().toISOString(),
        updated_at: new Date().toISOString()
    };
}

// Message lisible quand une colonne manque (migration Supabase pas encore appliquée).
export function missingColumnMessage(error) {
    if (error?.code !== "PGRST204" && error?.code !== "42703") return null;
    return "La base Supabase n’est pas à jour : exécute les migrations du dossier supabase/migrations (la plus récente : 202611240001_redaction_plus.sql) dans le SQL Editor.";
}

// Trouve un slug libre en ajoutant -2, -3… si nécessaire.
export async function findFreeSlug(supabase, base) {
    const { data, error } = await supabase
        .from("articles")
        .select("slug")
        .like("slug", `${base}%`);
    if (error) throw error;
    const taken = new Set((data || []).map((row) => row.slug));
    if (!taken.has(base)) return base;
    let suffix = 2;
    while (taken.has(`${base}-${suffix}`)) suffix += 1;
    return `${base}-${suffix}`;
}
