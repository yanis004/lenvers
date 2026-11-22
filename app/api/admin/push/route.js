import { requireAdmin, createServiceSupabaseClient } from "../../../../lib/supabase/server";
import { pushConfig, pushTableMissing, sendPushToAll, PUSH_MIGRATION_MESSAGE } from "../../../../lib/push";

// Administration des alertes : état (GET) et envoi d'une alerte pour un article publié (POST).
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const { missing } = pushConfig();
    try {
        const supabase = createServiceSupabaseClient();
        const [count, history] = await Promise.all([
            supabase.from("push_subscriptions").select("id", { count: "exact", head: true }),
            supabase.from("push_notifications").select("article_slug,title,sent_count,failed_count,created_at")
                .order("created_at", { ascending: false }).limit(10)
        ]);
        if (count.error) throw count.error;
        if (history.error) throw history.error;
        return Response.json({ configured: !missing.length, missing, subscribers: count.count || 0, history: history.data });
    } catch (error) {
        if (pushTableMissing(error)) {
            return Response.json({ configured: !missing.length, missing, subscribers: 0, history: [], migrationMissing: true, error: PUSH_MIGRATION_MESSAGE });
        }
        console.error("Alertes : état indisponible.", error);
        return Response.json({ error: "État des alertes indisponible." }, { status: 500 });
    }
}

export async function POST(request) {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const body = await request.json().catch(() => ({}));
    const slug = typeof body?.slug === "string" ? body.slug.trim() : "";
    if (!slug) return Response.json({ error: "Article manquant." }, { status: 400 });

    const supabase = createServiceSupabaseClient();
    const { data: article, error } = await supabase.from("articles")
        .select("slug,title,deck,image_url,category,is_published")
        .eq("slug", slug)
        .maybeSingle();
    if (error) {
        console.error("Alerte : article illisible.", error);
        return Response.json({ error: "Article introuvable." }, { status: 500 });
    }
    if (!article) return Response.json({ error: "Article introuvable." }, { status: 404 });
    if (!article.is_published) {
        return Response.json({ error: "Publie d’abord l’article : une alerte ne peut pas mener vers un brouillon." }, { status: 400 });
    }

    // Garde-fou contre le double clic : une seule alerte par article toutes les 10 minutes.
    const recent = await supabase.from("push_notifications").select("id")
        .eq("article_slug", slug)
        .gte("created_at", new Date(Date.now() - 10 * 60 * 1000).toISOString())
        .limit(1);
    if (recent.error) {
        if (pushTableMissing(recent.error)) return Response.json({ error: PUSH_MIGRATION_MESSAGE }, { status: 503 });
        console.error("Alerte : historique illisible.", recent.error);
        return Response.json({ error: "Envoi impossible pour le moment." }, { status: 500 });
    }
    if (recent.data.length) {
        return Response.json({ error: "Une alerte vient déjà d’être envoyée pour cet article." }, { status: 409 });
    }

    const url = `/legacy/article.html?slug=${encodeURIComponent(slug)}`;
    const payload = {
        title: article.title.slice(0, 120),
        body: (article.deck || article.category || "").slice(0, 200),
        url,
        image: article.image_url || null,
        tag: `article-${slug}`
    };
    try {
        const result = await sendPushToAll(supabase, payload);
        const { error: logError } = await supabase.from("push_notifications").insert({
            article_slug: slug,
            title: payload.title,
            body: payload.body || null,
            url,
            sent_count: result.sent,
            failed_count: result.failed,
            removed_count: result.removed
        });
        if (logError) console.error("Alerte envoyée mais non enregistrée dans l’historique :", logError.message);
        return Response.json(result);
    } catch (sendError) {
        if (sendError?.code === "CONFIG") return Response.json({ error: sendError.message }, { status: 503 });
        if (pushTableMissing(sendError)) return Response.json({ error: PUSH_MIGRATION_MESSAGE }, { status: 503 });
        console.error("Envoi des alertes impossible.", sendError);
        return Response.json({ error: "L’envoi des alertes a échoué." }, { status: 500 });
    }
}
