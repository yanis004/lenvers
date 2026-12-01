// Rédaction d'un article par OpenAI à partir d'une actualité source.
// Réponse structurée (JSON Schema strict) pour obtenir un article directement exploitable.

const ARTICLE_TYPES = ["Décryptage", "Enquête", "Reportage", "Analyse", "Brève", "Portrait", "Entretien", "Guide"];

const ARTICLE_SCHEMA = {
    type: "object",
    additionalProperties: false,
    required: ["title", "deck", "type", "sections"],
    properties: {
        title: { type: "string", description: "Titre accrocheur et factuel, 140 caractères maximum." },
        deck: { type: "string", description: "Chapô de 1 à 3 phrases, 400 caractères maximum." },
        type: { type: "string", enum: ARTICLE_TYPES },
        sections: {
            type: "array",
            description: "2 à 4 parties.",
            items: {
                type: "object",
                additionalProperties: false,
                required: ["titre", "paragraphes"],
                properties: {
                    titre: { type: "string", description: "Intertitre court." },
                    paragraphes: { type: "array", items: { type: "string" }, description: "1 à 3 paragraphes." }
                }
            }
        }
    }
};

const SYSTEM_PROMPT = `Tu es journaliste à L’envers, un média indépendant français au ton clair, posé et pédagogique.
À partir d'une actualité source, tu rédiges un article ORIGINAL en français.
Règles impératives :
- N'utilise QUE les faits présents dans la source. N'invente aucun chiffre, nom, date, citation ou détail. Si une information manque, ne la suppose pas.
- Ne recopie aucune phrase de la source : reformule entièrement, avec ta propre structure. Pas de citation entre guillemets sauf si elle figure mot pour mot dans la source, et alors attribue-la.
- Distingue les faits établis de ce qui reste incertain ou annoncé.
- Ton neutre, sans sensationnalisme ni opinion partisane. Pas de formules creuses.
- Longueur proportionnée à la matière : une source courte donne un article court (type « Brève »).
- Ne mentionne pas que tu es une IA et ne parle pas de « la source » dans le texte : la source est créditée séparément.`;

// Erreur qui ne vient pas de l'actualité elle-même (configuration, quota, panne,
// délai dépassé) : l'actualité doit pouvoir être retentée plus tard.
export class RetryableError extends Error {
    constructor(message) {
        super(message);
        this.retryable = true;
    }
}

export async function writeArticleFromSource({ source, categoryTitle, timeoutMs = 45000 }) {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) throw new RetryableError("OPENAI_API_KEY n’est pas configurée sur le serveur.");
    const model = process.env.OPENAI_MODEL || "gpt-4o-mini";

    const userPrompt = [
        `Rubrique : ${categoryTitle}`,
        `Média d'origine : ${source.sourceName}`,
        `Titre d'origine : ${source.title}`,
        source.publishedAt ? `Date de publication : ${source.publishedAt.toISOString().slice(0, 10)}` : "",
        "",
        "Contenu de l'actualité :",
        source.text
    ].filter((line) => line !== "").join("\n");

    let response;
    try {
        response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(timeoutMs),
        body: JSON.stringify({
            model,
            temperature: 0.4,
            max_tokens: 1800,
            messages: [
                { role: "system", content: SYSTEM_PROMPT },
                { role: "user", content: userPrompt }
            ],
            response_format: {
                type: "json_schema",
                json_schema: { name: "article", strict: true, schema: ARTICLE_SCHEMA }
            }
        })
        });
    } catch (error) {
        // Délai dépassé ou réseau indisponible : à retenter plus tard.
        throw new RetryableError(`OpenAI injoignable : ${error?.name === "TimeoutError" ? "délai dépassé" : error?.message || error}`);
    }

    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
        const message = result?.error?.message || `statut ${response.status}`;
        // 400 = requête refusée pour ce contenu précis ; le reste (clé, quota, panne) est temporaire.
        const ErrorType = response.status === 400 ? Error : RetryableError;
        throw new ErrorType(`OpenAI a refusé la requête (${response.status}) : ${message}`);
    }
    const choice = result.choices?.[0];
    if (choice?.message?.refusal) throw new Error(`OpenAI a refusé de rédiger : ${choice.message.refusal}`);
    if (choice?.finish_reason === "length") throw new Error("Réponse OpenAI tronquée (article trop long).");

    let article;
    try {
        article = JSON.parse(choice?.message?.content || "");
    } catch {
        throw new Error("Réponse OpenAI illisible.");
    }

    const clean = (value, max) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
    const sections = (article.sections || [])
        .map((section) => ({
            titre: clean(section.titre, 160),
            paragraphes: (section.paragraphes || []).map((paragraph) => String(paragraph ?? "").trim()).filter(Boolean)
        }))
        .filter((section) => section.titre && section.paragraphes.length);

    return {
        title: clean(article.title, 160),
        deck: clean(article.deck, 500),
        type: ARTICLE_TYPES.includes(article.type) ? article.type : "Décryptage",
        sections,
        model
    };
}

// Mots-clés de recherche d'une photo libre (Wikimedia Commons, Openverse, Pexels) pour un article.
const PHOTO_SCHEMA = {
    type: "object",
    additionalProperties: false,
    required: ["specific", "scene", "broad"],
    properties: {
        specific: { type: "string", description: "Si une personnalité publique est au cœur du sujet (décès, déclaration, transfert…) : son nom complet. Sinon un lieu précis : stade, monument, bâtiment, ville (ex. « Michael Caine », « Stade Pierre-Mauroy », « Roubaix »). Jamais un pays ou une région entière. Chaîne vide si rien de précis." },
        scene: { type: "string", description: "2 ou 3 mots en anglais décrivant un sujet souvent photographié qui illustre l'article sans personne identifiable (ex. « textile recycling bin », « football ball grass », « Kyiv destroyed building »)." },
        broad: { type: "string", description: "1 ou 2 mots en anglais, thème large de repli (ex. « recycling », « football »)." }
    }
};

export async function suggestPhotoQueries({ title, deck = "", categoryTitle = "", timeoutMs = 15000 }) {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) throw new RetryableError("OPENAI_API_KEY n’est pas configurée sur le serveur.");
    let response;
    try {
        response = await fetch("https://api.openai.com/v1/chat/completions", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
            signal: AbortSignal.timeout(timeoutMs),
            body: JSON.stringify({
                model: process.env.OPENAI_MODEL || "gpt-4o-mini",
                temperature: 0.2,
                max_tokens: 120,
                messages: [
                    { role: "system", content: "Tu aides un média à trouver une photo libre de droits pour illustrer un article, sans jamais induire le lecteur en erreur : une photo générique ne doit pas laisser croire qu'elle montre l'événement lui-même." },
                    { role: "user", content: `Rubrique : ${categoryTitle}\nTitre : ${title}\nChapô : ${deck}` }
                ],
                response_format: { type: "json_schema", json_schema: { name: "photo_queries", strict: true, schema: PHOTO_SCHEMA } }
            })
        });
    } catch (error) {
        throw new RetryableError(`OpenAI injoignable : ${error?.name === "TimeoutError" ? "délai dépassé" : error?.message || error}`);
    }
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new RetryableError(`OpenAI a refusé la requête (${response.status}) : ${result?.error?.message || ""}`);
    let queries;
    try {
        queries = JSON.parse(result.choices?.[0]?.message?.content || "");
    } catch {
        throw new Error("Réponse OpenAI illisible.");
    }
    const short = (value) => String(value || "").replace(/\s+/g, " ").trim().slice(0, 80);
    return { specific: short(queries.specific), scene: short(queries.scene), broad: short(queries.broad) };
}

// Choix, parmi des photos libres candidates (titre et description du fichier), de celle qui illustre
// l'article sans tromper le lecteur. Renvoie l'indice choisi, ou -1 si aucune ne convient.
export async function choosePhoto({ title, deck = "", candidates, timeoutMs = 15000 }) {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey || !candidates.length) return candidates.length ? 0 : -1;
    const list = candidates.map((photo, index) => `${index}. [${photo.source}] ${photo.label}`.slice(0, 260)).join("\n");
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(timeoutMs),
        body: JSON.stringify({
            model: process.env.OPENAI_MODEL || "gpt-4o-mini",
            temperature: 0,
            max_tokens: 60,
            messages: [
                { role: "system", content: [
                    "Tu choisis la photo d'illustration d'un article de presse parmi des photos libres, d'après leur nom de fichier et leur description.",
                    "Refuse (ne choisis pas) : une photo montrant une AUTRE personne identifiable que celle dont parle l'article ;",
                    "une photo d'un autre événement qui pourrait être prise pour celui de l'article ; une photo sans rapport clair ; une photo d'un autre pays ou d'une autre ville que ceux de l'article.",
                    "Si l'article parle d'une personne, toute photo d'une autre personne (même anonyme : un joueur, un patient, un manifestant) est trompeuse : refuse-la.",
                    "Préfère : la personne ou le lieu exact dont parle l'article ; sinon une illustration neutre et en rapport, sans personne reconnaissable (objet, lieu, ambiance).",
                    "Pour un fait divers (fusillade, accident, crime, incendie), refuse une rue, une maison ou un bâtiment précis qui pourrait passer pour le lieu des faits : seule une vue générale de la ville convient.",
                    "Réponds index = -1 si aucune ne convient."
                ].join(" ") },
                { role: "user", content: `Article : ${title}\n${deck}\n\nPhotos :\n${list}` }
            ],
            response_format: {
                type: "json_schema",
                json_schema: {
                    name: "photo_choice",
                    strict: true,
                    schema: { type: "object", additionalProperties: false, required: ["index"], properties: { index: { type: "integer" } } }
                }
            }
        })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new RetryableError(`OpenAI a refusé la requête (${response.status}) : ${result?.error?.message || ""}`);
    const index = Number(JSON.parse(result.choices?.[0]?.message?.content || "{}").index);
    return Number.isInteger(index) && index >= 0 && index < candidates.length ? index : -1;
}
