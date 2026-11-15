// Radio en direct : stations par défaut (flux publics officiels de Radio France)
// utilisées tant que la table radio_stations n'existe pas.
export const DEFAULT_STATIONS = [
    { id: "franceinfo", name: "franceinfo", streamUrl: "https://icecast.radiofrance.fr/franceinfo-midfi.mp3", websiteUrl: "https://www.radiofrance.fr/franceinfo" },
    { id: "franceinter", name: "France Inter", streamUrl: "https://icecast.radiofrance.fr/franceinter-midfi.mp3", websiteUrl: "https://www.radiofrance.fr/franceinter" },
    { id: "franceculture", name: "France Culture", streamUrl: "https://icecast.radiofrance.fr/franceculture-midfi.mp3", websiteUrl: "https://www.radiofrance.fr/franceculture" },
    { id: "fip", name: "FIP", streamUrl: "https://icecast.radiofrance.fr/fip-midfi.mp3", websiteUrl: "https://www.radiofrance.fr/fip" },
    { id: "francemusique", name: "France Musique", streamUrl: "https://icecast.radiofrance.fr/francemusique-midfi.mp3", websiteUrl: "https://www.radiofrance.fr/francemusique" },
    { id: "mouv", name: "Mouv'", streamUrl: "https://icecast.radiofrance.fr/mouv-midfi.mp3", websiteUrl: "https://www.radiofrance.fr/mouv" }
];

export function mapStationRow(row) {
    return {
        id: row.id,
        name: row.name,
        streamUrl: row.stream_url,
        websiteUrl: row.website_url,
        isActive: row.is_active,
        sortOrder: row.sort_order
    };
}

export function validateStation(body) {
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    if (!name || name.length > 80) return "Donne un nom à la station (80 caractères maximum).";
    for (const [field, label] of [["streamUrl", "du flux audio"], ["websiteUrl", "du site"]]) {
        const value = body?.[field];
        if (field === "websiteUrl" && !value) continue;
        try {
            if (new URL(value).protocol !== "https:") return `L’adresse ${label} doit être en HTTPS.`;
        } catch {
            return `L’adresse ${label} est invalide.`;
        }
    }
    return null;
}

export const RADIO_MIGRATION_MESSAGE = "La gestion des stations n’est pas encore activée : exécute la migration supabase/migrations/202611150002_radio.sql dans Supabase. En attendant, les stations par défaut sont proposées.";
