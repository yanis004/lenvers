import { requireAdmin } from "../../../../lib/supabase/server";
import { mapSubscriberRow, newsletterTableMissing, NEWSLETTER_MIGRATION_MESSAGE } from "../../../../lib/newsletter";

export const dynamic = "force-dynamic";

export async function GET() {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const { data, error } = await auth.supabase
        .from("newsletter_subscribers")
        .select("id,email,status,source,created_at,unsubscribed_at")
        .order("created_at", { ascending: false })
        .limit(5000);
    if (error) {
        if (newsletterTableMissing(error)) return Response.json({ error: NEWSLETTER_MIGRATION_MESSAGE }, { status: 503 });
        return Response.json({ error: "Impossible de charger les inscrits." }, { status: 503 });
    }
    return Response.json(data.map(mapSubscriberRow));
}
