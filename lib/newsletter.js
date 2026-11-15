// Newsletter « La lettre du matin » : validation et messages partagés.
export const NEWSLETTER_MIGRATION_MESSAGE =
    "La newsletter n’est pas encore activée : exécute la migration supabase/migrations/202611160001_newsletter.sql dans Supabase.";

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/;

export function normalizeEmail(value) {
    if (typeof value !== "string") return null;
    const email = value.trim().toLowerCase();
    if (email.length < 6 || email.length > 254 || !EMAIL_PATTERN.test(email)) return null;
    return email;
}

export function newsletterTableMissing(error) {
    return error?.code === "PGRST205" || error?.code === "42P01";
}

export function mapSubscriberRow(row) {
    return {
        id: row.id,
        email: row.email,
        status: row.status,
        source: row.source,
        createdAt: row.created_at,
        unsubscribedAt: row.unsubscribed_at
    };
}
