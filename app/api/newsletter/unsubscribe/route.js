import { createServiceSupabaseClient } from "../../../../lib/supabase/server";

export const dynamic = "force-dynamic";

const TOKEN_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Lien de désinscription présent dans chaque lettre : /api/newsletter/unsubscribe?token=…
// GET : clic sur le lien ; POST : désinscription en un clic des messageries (RFC 8058).
async function unsubscribe(request) {
    const token = new URL(request.url).searchParams.get("token") || "";
    if (!TOKEN_PATTERN.test(token)) return "invalid";
    try {
        const supabase = createServiceSupabaseClient();
        const { data, error } = await supabase
            .from("newsletter_subscribers")
            .update({ status: "unsubscribed", unsubscribed_at: new Date().toISOString() })
            .eq("unsubscribe_token", token)
            .select("id");
        if (error) throw new Error(error.message);
        return data.length ? "done" : "invalid";
    } catch (error) {
        console.error("Désinscription newsletter impossible :", error.message);
        return "error";
    }
}

function page(state) {
    const texts = {
        done: ["Désinscription confirmée", "Tu ne recevras plus la lettre du soir. Tu peux te réinscrire à tout moment depuis la page d’accueil."],
        invalid: ["Lien invalide", "Ce lien de désinscription n’est pas reconnu. Écris-nous via la page Confidentialité et nous te retirerons de la liste."],
        error: ["Désinscription impossible pour le moment", "Réessaie dans quelques minutes, ou écris-nous via la page Confidentialité."]
    };
    const [title, text] = texts[state];
    return new Response(`<!DOCTYPE html>
<html lang="fr"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>${title} — L’envers</title>
<script src="/legacy/theme.js"></script>
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@500..800&family=Quicksand:wght@400..700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/legacy/style.css"></head>
<body><main class="container legal-page" style="padding-block:clamp(60px,12vw,140px)">
<p class="sur-titre">La lettre du soir</p><h1>${title}</h1><p>${text}</p>
<p style="margin-top:28px"><a class="text-link" href="/legacy/index.html">Retour à l’accueil →</a></p>
</main></body></html>`, {
        status: state === "error" ? 503 : 200,
        headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" }
    });
}

export async function GET(request) {
    return page(await unsubscribe(request));
}

export async function POST(request) {
    const state = await unsubscribe(request);
    return Response.json({ ok: state === "done" }, { status: state === "error" ? 503 : 200 });
}
