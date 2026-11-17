// Podcasts et vidéos : validation et mise en forme communes aux routes API.

export const AUDIO_TYPES = new Map([
    ["audio/mpeg", "mp3"], ["audio/mp4", "m4a"], ["audio/x-m4a", "m4a"], ["audio/aac", "aac"],
    ["audio/ogg", "ogg"], ["audio/wav", "wav"], ["audio/webm", "webm"]
]);
export const MAX_AUDIO_BYTES = 50 * 1024 * 1024;

// Vidéos tournées par la rédaction, téléversées dans le stockage « videos ».
export const VIDEO_TYPES = new Map([
    ["video/mp4", "mp4"], ["video/webm", "webm"], ["video/quicktime", "mov"]
]);
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;

// Fichier vidéo direct (MP4, WebM, MOV) en HTTPS : lu par le lecteur du site.
export function parseVideoFile(value) {
    let url;
    try {
        url = new URL(String(value || "").trim());
    } catch {
        return null;
    }
    if (url.protocol !== "https:" || !/.(mp4|webm|mov)$/i.test(url.pathname)) return null;
    return { provider: "file", fileUrl: url.href };
}

// Identifie une vidéo YouTube ou Vimeo à partir de son lien.
export function parseVideoUrl(value) {
    let url;
    try {
        url = new URL(String(value || "").trim());
    } catch {
        return null;
    }
    if (url.protocol !== "https:") return null;
    const host = url.hostname.replace(/^www\.|^m\./, "");
    let id = null;
    if (host === "youtu.be") id = url.pathname.slice(1).split("/")[0];
    else if (host === "youtube.com" || host === "youtube-nocookie.com") {
        id = url.searchParams.get("v") || url.pathname.match(/^\/(?:embed|shorts|live)\/([^/?#]+)/)?.[1] || null;
    }
    if (id && /^[A-Za-z0-9_-]{6,20}$/.test(id)) {
        return { provider: "youtube", id, embedUrl: `https://www.youtube-nocookie.com/embed/${id}`, thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` };
    }
    if (host === "vimeo.com" || host === "player.vimeo.com") {
        const vimeoId = url.pathname.match(/(\d{6,12})/)?.[1];
        if (vimeoId) return { provider: "vimeo", id: vimeoId, embedUrl: `https://player.vimeo.com/video/${vimeoId}`, thumbnail: null };
    }
    return null;
}

export function validateMedia(body) {
    if (!body || typeof body !== "object" || Array.isArray(body)) return "Données invalides.";
    if (body.kind !== "podcast" && body.kind !== "video") return "Type de média invalide.";
    const title = typeof body.title === "string" ? body.title.trim() : "";
    if (!title || title.length > 160) return "Le titre est obligatoire (160 caractères maximum).";
    if (typeof body.description === "string" && body.description.length > 600) return "La description est trop longue (600 caractères maximum).";
    if (typeof body.durationLabel === "string" && body.durationLabel.length > 20) return "La durée est trop longue (ex. « 18 min »).";
    if (body.kind === "podcast") {
        try {
            if (new URL(body.audioUrl).protocol !== "https:") return "Le fichier audio doit être en HTTPS.";
        } catch {
            return "Ajoute le fichier audio (téléversement ou lien HTTPS vers un MP3).";
        }
    } else if (!parseVideoUrl(body.videoUrl) && !parseVideoFile(body.videoUrl)) {
        return "Dépose un fichier vidéo (MP4, WebM ou MOV) ou colle un lien YouTube ou Vimeo valide.";
    }
    if (body.imageUrl) {
        try {
            if (new URL(body.imageUrl).protocol !== "https:") return "L’image de couverture doit être en HTTPS.";
        } catch {
            return "L’image de couverture est invalide.";
        }
    }
    return null;
}

export function toMediaRow(body) {
    return {
        kind: body.kind,
        title: body.title.trim(),
        description: typeof body.description === "string" ? body.description.trim() : "",
        duration_label: typeof body.durationLabel === "string" ? body.durationLabel.trim() : "",
        audio_url: body.kind === "podcast" ? body.audioUrl.trim() : null,
        video_url: body.kind === "video" ? body.videoUrl.trim() : null,
        image_url: typeof body.imageUrl === "string" && body.imageUrl.trim() ? body.imageUrl.trim() : null,
        is_published: body.isPublished ?? true
    };
}

export function mapMediaRow(row) {
    const video = row.kind === "video" ? (parseVideoUrl(row.video_url) || parseVideoFile(row.video_url)) : null;
    return {
        id: row.id,
        kind: row.kind,
        title: row.title,
        description: row.description,
        durationLabel: row.duration_label,
        audioUrl: row.audio_url,
        videoUrl: row.video_url,
        embedUrl: video?.embedUrl || null,
        thumbnail: video?.thumbnail || row.image_url || null,
        fileUrl: video?.fileUrl || null,
        provider: video?.provider || null,
        imageUrl: row.image_url || null,
        imported: Boolean(row.external_guid),
        isPublished: row.is_published,
        publishedAt: row.published_at
    };
}

export function mediaTableMissing(error) {
    return error?.code === "PGRST205" || error?.code === "42P01";
}

export const MEDIA_MIGRATION_MESSAGE = "Les podcasts et vidéos ne sont pas encore activés : exécute la migration supabase/migrations/202611150001_media_and_credits.sql dans Supabase.";
