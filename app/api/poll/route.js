import { createServiceSupabaseClient } from "../../../lib/supabase/server";
import { pollCounts, tableMissing, voterHash, ANTENNE_MIGRATION_MESSAGE } from "../../../lib/antenne";

// Sondage de la semaine : lecture (GET) et vote (POST). Un vote par personne et par sondage.
export const dynamic = "force-dynamic";

const attempts = new Map();
function tooManyAttempts(key) {
    const now = Date.now();
    const recent = (attempts.get(key) || []).filter((time) => now - time < 10 * 60 * 1000);
    recent.push(now);
    attempts.set(key, recent);
    if (attempts.size > 5000) attempts.clear();
    return recent.length > 15;
}

async function activePoll(supabase) {
    const { data, error } = await supabase.from("polls")
        .select("id,question,options,created_at")
        .eq("is_active", true)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
    if (error) throw error;
    return data;
}

async function snapshot(supabase, poll, request) {
    const { counts, total } = await pollCounts(supabase, poll);
    const { data: mine } = await supabase.from("poll_votes")
        .select("option_index")
        .eq("poll_id", poll.id)
        .eq("voter_hash", voterHash(request, poll.id))
        .maybeSingle();
    return { id: poll.id, question: poll.question, options: poll.options, counts, total, voted: mine ? mine.option_index : null };
}

function failure(error, label) {
    if (tableMissing(error)) {
        console.error(ANTENNE_MIGRATION_MESSAGE);
        return Response.json({ poll: null });
    }
    console.error(label, error);
    return Response.json({ error: "Sondage momentanément indisponible." }, { status: 503 });
}

export async function GET(request) {
    try {
        const supabase = createServiceSupabaseClient();
        const poll = await activePoll(supabase);
        if (!poll) return Response.json({ poll: null });
        return Response.json({ poll: await snapshot(supabase, poll, request) }, { headers: { "Cache-Control": "no-store" } });
    } catch (error) {
        return failure(error, "Sondage : lecture impossible.");
    }
}

export async function POST(request) {
    const body = await request.json().catch(() => ({}));
    const option = Number(body?.option);
    if (typeof body?.pollId !== "string" || !Number.isInteger(option)) {
        return Response.json({ error: "Vote invalide." }, { status: 400 });
    }
    try {
        const supabase = createServiceSupabaseClient();
        const poll = await activePoll(supabase);
        if (!poll || poll.id !== body.pollId) return Response.json({ error: "Ce sondage est terminé." }, { status: 410 });
        if (option < 0 || option >= poll.options.length) return Response.json({ error: "Réponse inconnue." }, { status: 400 });
        const hash = voterHash(request, poll.id);
        if (tooManyAttempts(hash)) return Response.json({ error: "Trop de tentatives. Réessaie plus tard." }, { status: 429 });

        const { error } = await supabase.from("poll_votes").insert({ poll_id: poll.id, option_index: option, voter_hash: hash });
        const already = error?.code === "23505";
        if (error && !already) throw error;
        return Response.json({
            poll: await snapshot(supabase, poll, request),
            message: already ? "Tu as déjà voté à ce sondage." : "Merci pour ton vote !"
        });
    } catch (error) {
        return failure(error, "Sondage : vote impossible.");
    }
}
