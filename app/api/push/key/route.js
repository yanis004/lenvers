import { pushConfig } from "../../../../lib/push";

// Clé publique VAPID : le navigateur en a besoin pour s'abonner aux alertes.
export const dynamic = "force-dynamic";

export function GET() {
    const { publicKey, missing } = pushConfig();
    if (missing.length) {
        return Response.json({ error: "Les alertes ne sont pas encore disponibles." }, { status: 503 });
    }
    return Response.json({ publicKey });
}
