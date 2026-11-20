import { timingSafeEqual } from "node:crypto";
import { createServiceSupabaseClient } from "../../../../lib/supabase/server";
import { parisDay, runNewsletter } from "../../../../lib/newsletter-mail";

// Appelée toutes les heures par la tâche planifiée Netlify (CRON_SECRET requis).
// La lettre ne part qu'à 18h, heure de Paris (été comme hiver), une seule fois par jour.
export const maxDuration = 60;
export const dynamic = "force-dynamic";

const SEND_HOUR = 18;

function isAuthorized(request) {
    const secret = process.env.CRON_SECRET;
    if (!secret) return false;
    const provided = Buffer.from((request.headers.get("authorization") || "").replace(/^Bearer\s+/i, ""));
    const expected = Buffer.from(secret);
    return provided.length === expected.length && timingSafeEqual(provided, expected);
}

async function handle(request) {
    if (!process.env.CRON_SECRET) return Response.json({ error: "CRON_SECRET n’est pas configuré sur le serveur." }, { status: 503 });
    if (!isAuthorized(request)) return Response.json({ error: "Accès refusé." }, { status: 401 });

    const day = parisDay();
    if (day.hour !== SEND_HOUR) {
        return Response.json({ status: "waiting", message: `Il est ${day.hour}h à Paris : la lettre part à ${SEND_HOUR}h.` });
    }
    try {
        const result = await runNewsletter({
            supabase: createServiceSupabaseClient(),
            siteUrl: new URL(request.url).origin,
            kind: "auto"
        });
        console.log("Newsletter planifiée :", JSON.stringify(result));
        return Response.json(result, { status: result.status === "failed" ? 502 : 200 });
    } catch (error) {
        console.error("Newsletter planifiée impossible.", error);
        return Response.json({ status: "error", message: error.message }, { status: 500 });
    }
}

export const GET = handle;
export const POST = handle;
