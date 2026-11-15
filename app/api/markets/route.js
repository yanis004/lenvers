import { readEnv } from "../../../lib/env";
import { MARKET_SYMBOLS, MARKETS_CACHE_SECONDS, parseQuotes } from "../../../lib/markets";

export const dynamic = "force-dynamic";

const CACHE_HEADERS = {
    "Cache-Control": `public, s-maxage=${MARKETS_CACHE_SECONDS}, stale-while-revalidate=300`
};

// Cache en mémoire de l'instance : épargne les crédits Twelve Data entre deux visites.
let memory = null;

export async function GET() {
    if (memory && Date.now() - memory.at < MARKETS_CACHE_SECONDS * 1000) {
        return Response.json(memory.body, { headers: CACHE_HEADERS });
    }

    const apiKey = readEnv("TWELVE_DATA_API_KEY");
    if (!apiKey) {
        return Response.json(
            { error: "Les cours de bourse ne sont pas encore activés : la clé TWELVE_DATA_API_KEY n’est pas configurée sur le serveur." },
            { status: 503 }
        );
    }

    const url = new URL("https://api.twelvedata.com/quote");
    url.searchParams.set("symbol", MARKET_SYMBOLS.map((item) => item.symbol).join(","));
    url.searchParams.set("apikey", apiKey);

    let payload;
    try {
        const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10000) });
        payload = await response.json().catch(() => null);
        if (!response.ok) {
            throw new Error(payload?.message || `Twelve Data a répondu ${response.status}.`);
        }
    } catch (error) {
        console.error("Cours de bourse indisponibles :", error.message);
        if (memory) return Response.json(memory.body, { headers: CACHE_HEADERS });
        return Response.json({ error: "Les cours de bourse sont momentanément indisponibles." }, { status: 502 });
    }

    // Erreur globale (clé invalide, quota atteint…) : renvoyée telle quelle par Twelve Data.
    if (payload?.status === "error" && payload?.code) {
        console.error(`Twelve Data (${payload.code}) : ${payload.message}`);
        if (memory) return Response.json(memory.body, { headers: CACHE_HEADERS });
        const message = payload.code === 401 || payload.code === 403
            ? "La clé TWELVE_DATA_API_KEY est refusée par Twelve Data."
            : payload.code === 429
                ? "Quota Twelve Data atteint : les cours reviendront à la prochaine minute."
                : "Les cours de bourse sont momentanément indisponibles.";
        return Response.json({ error: message }, { status: 502 });
    }

    const { quotes, unavailable } = parseQuotes(payload);
    if (unavailable.length) {
        console.warn("Valeurs non disponibles avec cette clé Twelve Data :",
            unavailable.map((item) => `${item.symbol} (${item.reason})`).join(" · "));
    }
    if (!quotes.length) {
        return Response.json({ error: "Aucune cotation disponible avec l’offre Twelve Data actuelle." }, { status: 502 });
    }

    const body = { quotes, updatedAt: new Date().toISOString(), source: "Twelve Data" };
    memory = { at: Date.now(), body };
    return Response.json(body, { headers: CACHE_HEADERS });
}
