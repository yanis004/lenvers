// Newsletter « La lettre de L’envers » : composition de la lettre du jour et envoi via Brevo.
// Variables d'environnement : BREVO_API_KEY, NEWSLETTER_SENDER_EMAIL (adresse validée dans Brevo),
// NEWSLETTER_SENDER_NAME (facultatif, « L’envers » par défaut).
import { readEnv } from "./env";

const BREVO_URL = "https://api.brevo.com/v3/smtp/email";
const MAX_VERSIONS_PER_CALL = 1000;   // limite Brevo : 1000 messages par requête
const MAX_ARTICLES = 8;

export function newsletterConfig() {
    const apiKey = readEnv("BREVO_API_KEY");
    const senderEmail = readEnv("NEWSLETTER_SENDER_EMAIL");
    const senderName = readEnv("NEWSLETTER_SENDER_NAME") || "L’envers";
    const missing = [];
    if (!apiKey) missing.push("BREVO_API_KEY");
    if (!senderEmail) missing.push("NEWSLETTER_SENDER_EMAIL");
    return { apiKey, senderEmail, senderName, ready: missing.length === 0, missing };
}

// Date du jour à Paris (AAAA-MM-JJ) et bornes UTC de cette journée.
export function parisDay(now = new Date()) {
    const dateKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
    const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", hour: "2-digit", hourCycle: "h23" }).format(now));
    const [y, m, d] = dateKey.split("-").map(Number);
    // Décalage Paris/UTC à cet instant (heure d'hiver ou d'été).
    const parisAsUtc = Date.UTC(y, m - 1, d, hour, now.getUTCMinutes(), now.getUTCSeconds());
    const offsetMs = parisAsUtc - Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), now.getUTCHours(), now.getUTCMinutes(), now.getUTCSeconds());
    const start = new Date(Date.UTC(y, m - 1, d) - offsetMs);
    const end = new Date(start.getTime() + 24 * 3600 * 1000);
    const label = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(now);
    return { dateKey, hour, start, end, label: label.charAt(0).toUpperCase() + label.slice(1) };
}

// Articles publiés aujourd'hui ; pour un aperçu ou un test, les derniers publiés à défaut.
export async function pickArticles(supabase, day, { fallbackToLatest = false } = {}) {
    const columns = "slug,title,deck,image_url,image_alt,category,published_at";
    const { data, error } = await supabase.from("articles").select(columns)
        .eq("is_published", true)
        .gte("published_at", day.start.toISOString())
        .lt("published_at", day.end.toISOString())
        .order("published_at", { ascending: false })
        .limit(MAX_ARTICLES);
    if (error) throw new Error(`Lecture des articles impossible : ${error.message}`);
    if (data.length || !fallbackToLatest) return { articles: data, fromToday: true };
    const latest = await supabase.from("articles").select(columns)
        .eq("is_published", true).order("published_at", { ascending: false }).limit(5);
    if (latest.error) throw new Error(`Lecture des articles impossible : ${latest.error.message}`);
    return { articles: latest.data, fromToday: false };
}

function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]));
}

function httpsUrl(value) {
    try {
        const url = new URL(String(value));
        return url.protocol === "https:" ? url.href : null;
    } catch {
        return null;
    }
}

// Lettre au format e-mail (tableaux et styles en ligne : compatible Gmail, Outlook, Apple Mail).
// {{params.unsubscribe}} est remplacé par Brevo par le lien de désinscription de chaque abonné.
export function buildNewsletterEmail({ articles, siteUrl, dayLabel }) {
    const site = siteUrl.replace(/\/$/, "");
    const subject = articles.length
        ? `${articles[0].title}${articles.length > 1 ? ` · et ${articles.length - 1} autre${articles.length > 2 ? "s" : ""} sujet${articles.length > 2 ? "s" : ""}` : ""}`
        : "La lettre de L’envers";
    const link = (slug) => `${site}/legacy/article.html?slug=${encodeURIComponent(slug)}`;
    const font = "-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";
    const [lead, ...others] = articles;

    const leadHtml = lead ? `
        <tr><td style="padding:0 32px 8px">
            ${httpsUrl(lead.image_url) ? `<a href="${link(lead.slug)}"><img src="${escapeHtml(httpsUrl(lead.image_url))}" alt="${escapeHtml(lead.image_alt || "")}" width="536" style="display:block;width:100%;max-width:536px;height:auto;border:0;border-radius:14px"></a>` : ""}
        </td></tr>
        <tr><td style="padding:14px 32px 0;font:700 11px/1.4 ${font};letter-spacing:.12em;text-transform:uppercase;color:#73272d">${escapeHtml(lead.category || "")}</td></tr>
        <tr><td style="padding:6px 32px 0"><a href="${link(lead.slug)}" style="font:800 26px/1.15 ${font};color:#16181b;text-decoration:none;letter-spacing:-.01em">${escapeHtml(lead.title)}</a></td></tr>
        <tr><td style="padding:10px 32px 0;font:400 16px/1.6 ${font};color:#4a525a">${escapeHtml(lead.deck || "")}</td></tr>
        <tr><td style="padding:16px 32px 28px"><a href="${link(lead.slug)}" style="display:inline-block;padding:11px 20px;border-radius:999px;background:#73272d;color:#ffffff;font:700 13px/1 ${font};text-decoration:none">Lire l’article</a></td></tr>` : "";

    const othersHtml = others.map((article) => `
        <tr><td style="padding:0 32px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #e6eaee">
            <tr>
                ${httpsUrl(article.image_url) ? `<td width="112" valign="top" style="padding:18px 16px 18px 0"><a href="${link(article.slug)}"><img src="${escapeHtml(httpsUrl(article.image_url))}" alt="" width="112" height="84" style="display:block;width:112px;height:84px;object-fit:cover;border:0;border-radius:10px"></a></td>` : ""}
                <td valign="top" style="padding:18px 0">
                    <div style="font:700 10px/1.4 ${font};letter-spacing:.12em;text-transform:uppercase;color:#73272d">${escapeHtml(article.category || "")}</div>
                    <a href="${link(article.slug)}" style="display:block;margin-top:4px;font:700 17px/1.3 ${font};color:#16181b;text-decoration:none">${escapeHtml(article.title)}</a>
                </td>
            </tr>
        </table></td></tr>`).join("");

    const html = `<!DOCTYPE html>
<html lang="fr"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background:#eef2f6">
<div style="display:none;max-height:0;overflow:hidden">${escapeHtml(lead ? lead.deck || lead.title : "")}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef2f6"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:20px;overflow:hidden">
    <tr><td style="padding:28px 32px 6px"><a href="${site}/legacy/index.html"><img src="${site}/legacy/images/email-logo.png" alt="L’envers" width="150" style="display:block;width:150px;height:auto;border:0"></a></td></tr>
    <tr><td style="padding:0 32px 22px;font:600 12px/1.5 ${font};color:#7a838c">${escapeHtml(dayLabel)} · La lettre de L’envers</td></tr>
    <tr><td style="padding:0 32px 22px;font:400 16px/1.6 ${font};color:#16181b">Bonsoir, voici l’essentiel de la journée, des quatre coins du monde (et à deux pas de chez vous).</td></tr>
    ${leadHtml}
    ${othersHtml}
    <tr><td style="padding:24px 32px 30px;border-top:1px solid #e6eaee;font:400 12px/1.6 ${font};color:#7a838c">
        Vous recevez cette lettre car vous vous êtes inscrit·e sur <a href="${site}/legacy/index.html" style="color:#73272d">L’envers</a>.<br>
        <a href="{{params.unsubscribe}}" style="color:#73272d">Se désinscrire en un clic</a> · <a href="${site}/legacy/confidentialite.html#newsletter" style="color:#73272d">Vos données</a>
    </td></tr>
</table>
</td></tr></table>
</body></html>`;
    return { subject: subject.slice(0, 200), html };
}

async function brevoSend({ config, subject, html, versions }) {
    for (let index = 0; index < versions.length; index += MAX_VERSIONS_PER_CALL) {
        const response = await fetch(BREVO_URL, {
            method: "POST",
            headers: { "api-key": config.apiKey, "content-type": "application/json", accept: "application/json" },
            body: JSON.stringify({
                sender: { email: config.senderEmail, name: config.senderName },
                subject,
                htmlContent: html,
                messageVersions: versions.slice(index, index + MAX_VERSIONS_PER_CALL)
            }),
            signal: AbortSignal.timeout(20000)
        });
        if (!response.ok) {
            const body = await response.json().catch(() => ({}));
            const detail = body.message || `statut ${response.status}`;
            const hint = response.status === 401 ? " (clé BREVO_API_KEY refusée)"
                : /sender/i.test(detail) ? " (adresse d’expédition non validée dans Brevo)" : "";
            throw new Error(`Brevo a refusé l’envoi : ${detail}${hint}`);
        }
    }
}

async function recordIssue(supabase, row) {
    const { error } = await supabase.from("newsletter_issues").insert(row);
    if (error) console.error("Historique de la newsletter non enregistré.", error.message);
    return !error || error.code !== "23505";
}

// Envoi : « auto » (tâche de 18h), « manual » (bouton de l'admin) ou « test » (à une seule adresse).
export async function runNewsletter({ supabase, siteUrl, kind, testEmail = null, now = new Date() }) {
    const config = newsletterConfig();
    if (!config.ready) {
        return { status: "not-configured", message: `Envoi impossible : variable(s) manquante(s) sur le serveur : ${config.missing.join(", ")}.` };
    }
    const day = parisDay(now);

    if (kind === "auto") {
        const { data: setting } = await supabase.from("site_settings").select("value").eq("key", "newsletter_auto").maybeSingle();
        if (setting?.value !== true) return { status: "disabled", message: "Envoi automatique désactivé." };
        // Déjà envoyée aujourd'hui, automatiquement ou à la main depuis l'admin : pas de doublon.
        const { data: already } = await supabase.from("newsletter_issues").select("id")
            .eq("issue_date", day.dateKey).in("kind", ["auto", "manual"]).eq("status", "sent").limit(1);
        if (already?.length) return { status: "already-sent", message: "La lettre du jour est déjà partie." };
    }

    const { articles, fromToday } = await pickArticles(supabase, day, { fallbackToLatest: kind === "test" });
    if (!articles.length) {
        return { status: "no-articles", message: kind === "test" ? "Aucun article publié pour composer la lettre." : "Aucun article publié aujourd’hui : pas de lettre ce soir." };
    }
    const { subject, html } = buildNewsletterEmail({ articles, siteUrl, dayLabel: day.label });
    const site = siteUrl.replace(/\/$/, "");

    let versions;
    if (kind === "test") {
        versions = [{ to: [{ email: testEmail }], params: { unsubscribe: `${site}/legacy/confidentialite.html#newsletter` }, subject: `[Test] ${subject}` }];
    } else {
        const { data: subscribers, error } = await supabase.from("newsletter_subscribers")
            .select("email,unsubscribe_token").eq("status", "subscribed").limit(5000);
        if (error) throw new Error(`Lecture des abonnés impossible : ${error.message}`);
        if (!subscribers.length) return { status: "no-subscribers", message: "Aucun abonné pour le moment." };
        versions = subscribers.map((subscriber) => ({
            to: [{ email: subscriber.email }],
            params: { unsubscribe: `${site}/api/newsletter/unsubscribe?token=${subscriber.unsubscribe_token}` }
        }));
    }

    try {
        await brevoSend({ config, subject, html, versions });
    } catch (error) {
        await recordIssue(supabase, { issue_date: day.dateKey, kind, subject, article_count: articles.length, recipient_count: versions.length, status: "failed", error: error.message.slice(0, 500) });
        return { status: "failed", message: error.message };
    }
    await recordIssue(supabase, { issue_date: day.dateKey, kind, subject, article_count: articles.length, recipient_count: versions.length, status: "sent" });
    return {
        status: "sent",
        message: kind === "test"
            ? `Lettre de test envoyée à ${testEmail}${fromToday ? "" : " (avec les derniers articles, aucun n’ayant été publié aujourd’hui)"}.`
            : `Lettre envoyée à ${versions.length} abonné${versions.length > 1 ? "s" : ""} (${articles.length} article${articles.length > 1 ? "s" : ""}).`,
        recipients: versions.length,
        articles: articles.length
    };
}
