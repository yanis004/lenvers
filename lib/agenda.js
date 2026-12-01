// « Sortir à Lille » : vérification des sorties saisies dans l'administration.
export const AGENDA_MIGRATION_MESSAGE = "Table manquante : exécute la migration supabase/migrations/202612010001_agenda.sql dans Supabase (SQL Editor).";
export const AGENDA_CATEGORIES = ["Concert", "Expo", "Spectacle", "Cinéma", "Sport", "Marché", "Festival", "Sortie"];
export const AGENDA_FIELDS = "id,title,category,starts_at,ends_at,place,city,description,price,url,image_url,is_published,created_at";

const text = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const httpsOrNull = (value) => {
    const clean = text(value, 500);
    if (!clean) return null;
    try {
        return new URL(clean).protocol === "https:" ? clean : undefined;
    } catch {
        return undefined;
    }
};
const dateOrNull = (value) => {
    if (!value) return null;
    const time = Date.parse(value);
    return Number.isFinite(time) ? new Date(time).toISOString() : undefined;
};

export function cleanAgendaInput(body) {
    const title = text(body?.title, 140);
    const place = text(body?.place, 140);
    const city = text(body?.city, 80) || "Lille";
    const category = AGENDA_CATEGORIES.includes(body?.category) ? body.category : "Sortie";
    const startsAt = dateOrNull(body?.startsAt);
    const endsAt = dateOrNull(body?.endsAt);
    const url = httpsOrNull(body?.url);
    const imageUrl = httpsOrNull(body?.imageUrl);
    if (title.length < 3) return { error: "Indique un titre (3 caractères minimum)." };
    if (place.length < 2) return { error: "Indique le lieu." };
    if (!startsAt) return { error: "Indique une date et une heure de début valides." };
    if (endsAt === undefined) return { error: "Date de fin invalide." };
    if (endsAt && Date.parse(endsAt) < Date.parse(startsAt)) return { error: "La fin doit être après le début." };
    if (url === undefined) return { error: "Le lien doit commencer par https://." };
    if (imageUrl === undefined) return { error: "L’image doit être une adresse https://." };
    return {
        row: {
            title, category, place, city,
            starts_at: startsAt,
            ends_at: endsAt,
            description: text(body?.description, 600) || null,
            price: text(body?.price, 60) || null,
            url,
            image_url: imageUrl
        }
    };
}

export function tableMissing(error) {
    return error?.code === "PGRST205" || error?.code === "42P01";
}
