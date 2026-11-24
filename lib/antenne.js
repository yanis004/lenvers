// Antenne : alerte info, sondage de la semaine et directs (fonctions partagées par les routes).
import { createHash } from "node:crypto";

export const ANTENNE_MIGRATION_MESSAGE = "Tables manquantes : exécute la migration supabase/migrations/202611240001_redaction_plus.sql dans Supabase (SQL Editor).";

export function tableMissing(error) {
    return error?.code === "PGRST205" || error?.code === "42P01";
}

// ── Alerte info ──
// Valeur stockée dans site_settings (clé breaking_news) : { id, text, url, until }.
export function activeBreaking(value) {
    if (!value || typeof value !== "object") return null;
    const until = Date.parse(value.until || "");
    if (!value.text || !Number.isFinite(until) || until <= Date.now()) return null;
    return { id: String(value.id || ""), text: String(value.text), url: value.url || null, until: value.until };
}

// Lien interne seulement (article, direct, rubrique) : jamais d'adresse externe.
export function safeInternalUrl(value) {
    if (typeof value !== "string" || !value) return null;
    return /^\/legacy\/(article|direct|rubrique)\.html\?[a-z]+=[a-z0-9-]{1,200}$/.test(value) ? value : null;
}

// ── Sondage ──
export function cleanPollInput(body) {
    const question = typeof body?.question === "string" ? body.question.trim() : "";
    const options = Array.isArray(body?.options)
        ? body.options.map((option) => (typeof option === "string" ? option.trim() : "")).filter(Boolean)
        : [];
    if (question.length < 5 || question.length > 200) return { error: "La question doit faire entre 5 et 200 caractères." };
    if (options.length < 2 || options.length > 4) return { error: "Il faut entre 2 et 4 réponses." };
    if (options.some((option) => option.length > 80)) return { error: "Chaque réponse fait 80 caractères au maximum." };
    if (new Set(options.map((option) => option.toLowerCase())).size !== options.length) return { error: "Deux réponses sont identiques." };
    return { question, options };
}

export async function pollCounts(supabase, poll) {
    const counts = await Promise.all(poll.options.map(async (_option, index) => {
        const { count, error } = await supabase.from("poll_votes")
            .select("id", { count: "exact", head: true })
            .eq("poll_id", poll.id)
            .eq("option_index", index);
        if (error) throw error;
        return count || 0;
    }));
    return { counts, total: counts.reduce((sum, value) => sum + value, 0) };
}

// Empreinte anonyme d'un votant : jamais l'adresse IP en clair, propre à chaque sondage.
export function voterHash(request, pollId) {
    const ip = (request.headers.get("x-nf-client-connection-ip")
        || request.headers.get("x-forwarded-for")?.split(",")[0]
        || "inconnue").trim();
    const agent = (request.headers.get("user-agent") || "").slice(0, 200);
    const salt = process.env.POLL_SALT || process.env.CRON_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || "";
    return createHash("sha256").update(`${pollId}|${ip}|${agent}|${salt}`).digest("hex");
}

// ── Directs ──
export function mapLiveEvent(row) {
    return {
        id: row.id,
        slug: row.slug,
        title: row.title,
        description: row.description || "",
        status: row.status,
        createdAt: row.created_at,
        endedAt: row.ended_at || null
    };
}

export function mapLivePost(row) {
    return {
        id: row.id,
        body: row.body,
        important: row.is_important,
        author: row.author || null,
        createdAt: row.created_at
    };
}
