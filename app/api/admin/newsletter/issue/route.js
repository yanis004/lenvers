import { requireAdmin, createServiceSupabaseClient } from "../../../../../lib/supabase/server";
import { buildNewsletterEmail, newsletterConfig, parisDay, pickArticles, runNewsletter } from "../../../../../lib/newsletter-mail";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MIGRATION = "L’envoi de la newsletter n’est pas encore activé : exécute la migration supabase/migrations/202611200001_newsletter_sending.sql dans Supabase.";
const tableMissing = (error) => error?.code === "PGRST205" || error?.code === "42P01";

// État de l'envoi : configuration, interrupteur automatique, aperçu de la lettre du jour, historique.
export async function GET(request) {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const config = newsletterConfig();
    const day = parisDay();

    const [setting, history] = await Promise.all([
        auth.supabase.from("site_settings").select("value").eq("key", "newsletter_auto").maybeSingle(),
        auth.supabase.from("newsletter_issues").select("issue_date,kind,subject,article_count,recipient_count,status,error,created_at")
            .order("created_at", { ascending: false }).limit(15)
    ]);
    if (tableMissing(setting.error) || tableMissing(history.error)) {
        return Response.json({ error: MIGRATION, migrationMissing: true }, { status: 503 });
    }

    let preview = null;
    try {
        const { articles, fromToday } = await pickArticles(auth.supabase, day, { fallbackToLatest: true });
        if (articles.length) {
            const email = buildNewsletterEmail({ articles, siteUrl: new URL(request.url).origin, dayLabel: day.label });
            preview = { subject: email.subject, html: email.html, articleCount: articles.length, fromToday };
        }
    } catch (error) {
        console.error("Aperçu de la newsletter impossible.", error);
    }

    return Response.json({
        configured: config.ready,
        missing: config.missing,
        sender: config.senderEmail ? `${config.senderName} <${config.senderEmail}>` : null,
        autoEnabled: setting.data?.value === true,
        today: day.dateKey,
        preview,
        history: history.data || []
    });
}

// Actions : { action: "test" } → à l'adresse de l'admin connecté ; { action: "send" } → à tous les abonnés.
export async function POST(request) {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    let body;
    try {
        body = await request.json();
    } catch {
        return Response.json({ error: "Requête invalide." }, { status: 400 });
    }
    if (body?.action !== "test" && body?.action !== "send") return Response.json({ error: "Action inconnue." }, { status: 400 });
    if (body.action === "test" && !auth.user.email) return Response.json({ error: "Ton compte n’a pas d’adresse e-mail." }, { status: 400 });

    try {
        // Clé service : lecture de la liste des abonnés et écriture de l'historique.
        const result = await runNewsletter({
            supabase: createServiceSupabaseClient(),
            siteUrl: new URL(request.url).origin,
            kind: body.action === "test" ? "test" : "manual",
            testEmail: auth.user.email
        });
        const status = result.status === "sent" ? 200 : result.status === "failed" ? 502 : result.status === "not-configured" ? 503 : 409;
        return Response.json(result, { status });
    } catch (error) {
        console.error("Envoi de la newsletter impossible.", error);
        return Response.json({ error: tableMissing(error) ? MIGRATION : error.message }, { status: 500 });
    }
}

// Réglage : { autoEnabled: true|false }.
export async function PATCH(request) {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    let body;
    try {
        body = await request.json();
    } catch {
        return Response.json({ error: "Requête invalide." }, { status: 400 });
    }
    if (typeof body?.autoEnabled !== "boolean") return Response.json({ error: "Réglage invalide." }, { status: 400 });
    const { error } = await auth.supabase.from("site_settings")
        .upsert({ key: "newsletter_auto", value: body.autoEnabled, updated_at: new Date().toISOString() });
    if (error) {
        if (tableMissing(error)) return Response.json({ error: MIGRATION }, { status: 503 });
        return Response.json({ error: "Réglage non enregistré." }, { status: 503 });
    }
    return Response.json({ autoEnabled: body.autoEnabled });
}
