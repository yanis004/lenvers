import { createServiceSupabaseClient } from "../../../lib/supabase/server";
import { normalizeEmail, newsletterTableMissing, NEWSLETTER_MIGRATION_MESSAGE } from "../../../lib/newsletter";

export const dynamic = "force-dynamic";

const SUCCESS = "Merci ! Ton inscription à la lettre du matin est bien enregistrée.";

// Limite simple par adresse IP (par instance du serveur) contre les envois en rafale.
const attempts = new Map();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;

function tooManyAttempts(ip) {
    const now = Date.now();
    const recent = (attempts.get(ip) || []).filter((time) => now - time < WINDOW_MS);
    recent.push(now);
    attempts.set(ip, recent);
    if (attempts.size > 5000) attempts.clear();
    return recent.length > MAX_ATTEMPTS;
}

export async function POST(request) {
    let body;
    try {
        body = await request.json();
    } catch {
        return Response.json({ error: "Requête invalide." }, { status: 400 });
    }

    // Champ piège invisible pour les humains : un robot qui le remplit reçoit une réponse neutre.
    if (typeof body?.website === "string" && body.website.trim()) {
        return Response.json({ message: SUCCESS });
    }

    const email = normalizeEmail(body?.email);
    if (!email) {
        return Response.json({ error: "Saisis une adresse e-mail valide." }, { status: 400 });
    }

    const ip = (request.headers.get("x-nf-client-connection-ip")
        || request.headers.get("x-forwarded-for")?.split(",")[0]
        || "inconnue").trim();
    if (tooManyAttempts(ip)) {
        return Response.json({ error: "Trop de tentatives. Réessaie dans quelques minutes." }, { status: 429 });
    }

    let supabase;
    try {
        supabase = createServiceSupabaseClient();
    } catch (error) {
        console.error("Newsletter :", error.message);
        return Response.json({ error: "L’inscription est momentanément indisponible." }, { status: 503 });
    }

    const { data: existing, error: readError } = await supabase
        .from("newsletter_subscribers")
        .select("id,status")
        .eq("email", email)
        .maybeSingle();
    if (readError) {
        if (newsletterTableMissing(readError)) {
            console.error(NEWSLETTER_MIGRATION_MESSAGE);
            return Response.json({ error: "L’inscription à la newsletter n’est pas encore ouverte." }, { status: 503 });
        }
        console.error("Newsletter, lecture impossible :", readError.message);
        return Response.json({ error: "L’inscription est momentanément indisponible." }, { status: 503 });
    }

    // Déjà inscrit : même réponse, pour ne pas révéler quelles adresses figurent dans la liste.
    if (existing?.status === "subscribed") return Response.json({ message: SUCCESS });

    const { error } = existing
        ? await supabase.from("newsletter_subscribers")
            .update({ status: "subscribed", unsubscribed_at: null })
            .eq("id", existing.id)
        : await supabase.from("newsletter_subscribers")
            .insert({ email, source: typeof body?.source === "string" ? body.source.slice(0, 60) : null });

    if (error && error.code !== "23505") {
        console.error("Newsletter, enregistrement impossible :", error.message);
        return Response.json({ error: "L’inscription est momentanément indisponible." }, { status: 503 });
    }
    return Response.json({ message: SUCCESS });
}
