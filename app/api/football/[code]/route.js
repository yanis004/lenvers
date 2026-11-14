import { createFootballCacheClient } from "../../../../lib/supabase/server";

const ALLOWED_COMPETITIONS = new Set(["FL1", "PD", "PL", "BL1", "SA", "CL"]);
const CACHE_SECONDS = 30 * 60;
const CACHE_HEADERS = { "Cache-Control": `public, s-maxage=${CACHE_SECONDS}, stale-while-revalidate=300` };

// Le cache Supabase est facultatif : s'il est indisponible (table absente,
// clé service non configurée…), on interroge directement football-data.org,
// dont la réponse est de toute façon mise en cache par Next.js.
function getCacheClient() {
    try {
        return createFootballCacheClient();
    } catch {
        return null;
    }
}

async function readCache(supabase, code) {
    if (!supabase) return null;
    const { data, error } = await supabase
        .from("football_standings")
        .select("payload,fetched_at")
        .eq("competition_code", code)
        .maybeSingle();
    if (error) {
        console.warn("Cache football Supabase illisible, appel direct de l’API.", error.message);
        return null;
    }
    return data;
}

async function writeCache(supabase, code, payload) {
    if (!supabase) return;
    const { error } = await supabase
        .from("football_standings")
        .upsert(
            { competition_code: code, payload, fetched_at: new Date().toISOString() },
            { onConflict: "competition_code" }
        );
    if (error) console.warn("Impossible d’écrire le cache football Supabase.", error.message);
}

export async function GET(_request, { params }) {
    const { code } = await params;
    if (!ALLOWED_COMPETITIONS.has(code)) {
        return Response.json({ error: "Compétition non prise en charge." }, { status: 404 });
    }

    const supabase = getCacheClient();
    const cached = await readCache(supabase, code);
    if (cached && Date.now() - Date.parse(cached.fetched_at) < CACHE_SECONDS * 1000) {
        return Response.json(cached.payload, { headers: CACHE_HEADERS });
    }

    const apiKey = process.env.FOOTBALL_DATA_API_KEY;
    if (!apiKey) {
        if (cached) return Response.json(cached.payload, { headers: CACHE_HEADERS });
        return Response.json(
            { error: "La clé du service football n’est pas configurée sur le serveur." },
            { status: 503 }
        );
    }

    try {
        const response = await fetch(
            `https://api.football-data.org/v4/competitions/${code}/standings`,
            { headers: { "X-Auth-Token": apiKey }, next: { revalidate: CACHE_SECONDS } }
        );

        if (!response.ok) {
            // En cas d'erreur distante, un classement un peu ancien vaut mieux que rien.
            if (cached) return Response.json(cached.payload, { headers: CACHE_HEADERS });
            if (response.status === 429) {
                return Response.json(
                    { error: "Trop de requêtes — réessaie dans une minute." },
                    { status: 429, headers: { "Retry-After": response.headers.get("Retry-After") || "60" } }
                );
            }
            console.error(`football-data.org a répondu avec le statut ${response.status}.`);
            return Response.json(
                { error: "Impossible de charger le classement pour le moment." },
                { status: 502 }
            );
        }

        const payload = await response.json();
        await writeCache(supabase, code, payload);
        return Response.json(payload, { headers: CACHE_HEADERS });
    } catch (error) {
        console.error("La requête football-data.org a échoué.", error);
        if (cached) return Response.json(cached.payload, { headers: CACHE_HEADERS });
        return Response.json(
            { error: "Le service des classements est temporairement indisponible." },
            { status: 503 }
        );
    }
}
