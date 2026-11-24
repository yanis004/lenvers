import { requireAdmin } from "../../../../lib/supabase/server";
import { cleanPollInput, pollCounts, tableMissing, ANTENNE_MIGRATION_MESSAGE } from "../../../../lib/antenne";

// Administration du sondage de la semaine : liste (GET), nouveau sondage (POST), clôture (PATCH).
export const dynamic = "force-dynamic";

function failure(error, label) {
    if (tableMissing(error)) return Response.json({ error: ANTENNE_MIGRATION_MESSAGE }, { status: 503 });
    console.error(label, error);
    return Response.json({ error: "Opération impossible pour le moment." }, { status: 500 });
}

export async function GET() {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const { data, error } = await auth.supabase.from("polls")
        .select("id,question,options,is_active,created_at,closed_at")
        .order("created_at", { ascending: false })
        .limit(6);
    if (error) return failure(error, "Sondages : lecture impossible.");
    try {
        const polls = await Promise.all(data.map(async (poll) => ({ ...poll, ...(await pollCounts(auth.supabase, poll)) })));
        return Response.json({ polls });
    } catch (countError) {
        return failure(countError, "Sondages : comptage impossible.");
    }
}

export async function POST(request) {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const input = cleanPollInput(await request.json().catch(() => ({})));
    if (input.error) return Response.json({ error: input.error }, { status: 400 });

    // Un seul sondage actif : le précédent est clos.
    const close = await auth.supabase.from("polls")
        .update({ is_active: false, closed_at: new Date().toISOString() })
        .eq("is_active", true);
    if (close.error) return failure(close.error, "Sondages : clôture du précédent impossible.");

    const { data, error } = await auth.supabase.from("polls")
        .insert({ question: input.question, options: input.options, is_active: true })
        .select("id,question,options,is_active,created_at,closed_at")
        .single();
    if (error) return failure(error, "Sondages : création impossible.");
    return Response.json({ poll: { ...data, counts: data.options.map(() => 0), total: 0 } }, { status: 201 });
}

export async function PATCH(request) {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const body = await request.json().catch(() => ({}));
    if (typeof body?.id !== "string") return Response.json({ error: "Sondage inconnu." }, { status: 400 });
    const { data, error } = await auth.supabase.from("polls")
        .update({ is_active: false, closed_at: new Date().toISOString() })
        .eq("id", body.id)
        .select("id")
        .maybeSingle();
    if (error) return failure(error, "Sondages : clôture impossible.");
    if (!data) return Response.json({ error: "Sondage introuvable." }, { status: 404 });
    return Response.json({ closed: data.id });
}
