import { createPublicSupabaseClient } from "../../../lib/supabase/server";
import { AGENDA_FIELDS, tableMissing } from "../../../lib/agenda";

// « Sortir à Lille » : les sorties publiées, en cours ou à venir (60 prochains jours).
export const dynamic = "force-dynamic";

export async function GET() {
    const now = Date.now();
    const from = new Date(now - 12 * 3600 * 1000).toISOString();
    const until = new Date(now + 60 * 86400 * 1000).toISOString();
    try {
        const supabase = createPublicSupabaseClient();
        const { data, error } = await supabase.from("agenda_events")
            .select(AGENDA_FIELDS)
            .eq("is_published", true)
            .gte("starts_at", from)
            .lte("starts_at", until)
            .order("starts_at", { ascending: true })
            .limit(60);
        if (error) throw error;
        // Une sortie sur plusieurs jours (expo…) reste affichée jusqu'à sa date de fin.
        const { data: ongoing, error: ongoingError } = await supabase.from("agenda_events")
            .select(AGENDA_FIELDS)
            .eq("is_published", true)
            .lt("starts_at", from)
            .gte("ends_at", new Date(now).toISOString())
            .order("starts_at", { ascending: true })
            .limit(20);
        if (ongoingError) throw ongoingError;
        return Response.json({ events: [...ongoing, ...data] }, {
            // Tag « agenda » : purgé par l'administration dès qu'une sortie est ajoutée ou
            // supprimée, pour que la liste visible soit à jour tout de suite (sinon décalage
            // jusqu'à 10 min avec stale-while-revalidate).
            headers: {
                "Cache-Control": "public, max-age=0, must-revalidate",
                "Netlify-CDN-Cache-Control": "public, max-age=60, stale-while-revalidate=600",
                "Netlify-Cache-Tag": "agenda"
            }
        });
    } catch (error) {
        if (tableMissing(error)) return Response.json({ events: [], setup: "missing" });
        console.error("Agenda : lecture impossible.", error);
        return Response.json({ error: "Agenda indisponible pour le moment." }, { status: 503 });
    }
}
