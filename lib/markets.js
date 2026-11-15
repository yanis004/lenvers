// Bourse : valeurs suivies dans le module de la rubrique Économie (Twelve Data).
// Offre gratuite : 800 crédits par jour et 8 par minute ; une cotation = 1 crédit.
// Avec 6 valeurs et un cache de 15 minutes : au plus 6 × 96 = 576 crédits par jour.
// Une valeur non couverte par l'offre de la clé est simplement retirée de l'affichage.
export const MARKET_SYMBOLS = [
    // Le CAC 40 (FCHI) et Euronext sont réservés aux offres payantes de Twelve Data :
    // EWQ (iShares MSCI France, coté à New York) suit les grandes valeurs françaises.
    { symbol: "EWQ", label: "France", kind: "ETF MSCI France" },
    { symbol: "SPY", label: "S&P 500", kind: "ETF SPY" },
    { symbol: "QQQ", label: "Nasdaq 100", kind: "ETF QQQ" },
    { symbol: "EUR/USD", label: "Euro / Dollar", kind: "Devise" },
    { symbol: "XAU/USD", label: "Or", kind: "Once" },
    { symbol: "BTC/USD", label: "Bitcoin", kind: "Crypto" }
];

export const MARKETS_CACHE_SECONDS = 15 * 60;

function toNumber(value) {
    const number = Number.parseFloat(value);
    return Number.isFinite(number) ? number : null;
}

// Réponse de /quote : un objet si une seule valeur est demandée, sinon un objet indexé par symbole.
export function parseQuotes(payload) {
    if (!payload || typeof payload !== "object") return { quotes: [], unavailable: MARKET_SYMBOLS.map((item) => item.symbol) };
    const bySymbol = MARKET_SYMBOLS.length === 1 ? { [MARKET_SYMBOLS[0].symbol]: payload } : payload;
    const quotes = [];
    const unavailable = [];

    for (const item of MARKET_SYMBOLS) {
        const raw = bySymbol[item.symbol];
        const price = toNumber(raw?.close);
        if (!raw || raw.status === "error" || price === null) {
            unavailable.push({ symbol: item.symbol, reason: raw?.message || "Aucune cotation reçue." });
            continue;
        }
        quotes.push({
            symbol: item.symbol,
            label: item.label,
            kind: item.kind,
            price,
            change: toNumber(raw.change),
            percentChange: toNumber(raw.percent_change),
            // Paires (devises, or, crypto) : la monnaie de cotation est la seconde partie du symbole.
            currency: raw.currency || raw.currency_quote || (item.symbol.includes("/") ? item.symbol.split("/")[1] : null),
            isMarketOpen: raw.is_market_open === true,
            datetime: raw.datetime || null
        });
    }
    return { quotes, unavailable };
}
