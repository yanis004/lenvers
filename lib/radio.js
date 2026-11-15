// Radio en direct : stations par défaut (flux officiels publics, vérifiés),
// utilisées tant que la table radio_stations n'existe pas.
export const DEFAULT_STATIONS = [
    { id: "franceinter", name: "France Inter", streamUrl: "https://icecast.radiofrance.fr/franceinter-midfi.mp3", websiteUrl: "https://www.radiofrance.fr/franceinter" },
    { id: "franceinfo", name: "franceinfo", streamUrl: "https://icecast.radiofrance.fr/franceinfo-midfi.mp3", websiteUrl: "https://www.radiofrance.fr/franceinfo" },
    { id: "nrj", name: "NRJ", streamUrl: "https://streaming.nrjaudio.fm/oumvmk8fnozc", websiteUrl: "https://www.nrj.fr" },
    { id: "skyrock", name: "Skyrock", streamUrl: "https://icecast.skyrock.net/s/natio_mp3_128k", websiteUrl: "https://www.skyrock.com" },
    { id: "rtl", name: "RTL", streamUrl: "https://icecast.rtl.fr/rtl-1-44-128", websiteUrl: "https://www.rtl.fr" },
    { id: "rmc", name: "RMC", streamUrl: "https://audio.bfmtv.com/rmcradio_128.mp3", websiteUrl: "https://rmc.bfmtv.com" }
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
