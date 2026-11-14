import AdminFrame from "./admin-frame";
import { getSupabasePublicConfig } from "../../lib/env";

// Rendue à chaque visite : la configuration Supabase est lue sur le serveur au moment
// de la requête, et non figée pendant le build.
export const dynamic = "force-dynamic";

export const metadata = {
    title: "Administration — L’envers",
    robots: { index: false, follow: false }
};

export default function AdminPage() {
    const { url, anonKey } = getSupabasePublicConfig();
    return <AdminFrame supabaseUrl={url} supabaseAnonKey={anonKey} />;
}
