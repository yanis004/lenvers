// Lecture des variables d'environnement AU MOMENT DE LA REQUÊTE.
// Next.js remplace `process.env.NEXT_PUBLIC_…` par sa valeur au moment du build :
// si la variable manquait pendant le build (cas fréquent sur Netlify), elle resterait
// vide pour toujours. Une lecture « dynamique » (process.env[nom]) n'est pas remplacée
// et lit la valeur réellement disponible sur le serveur.
export function readEnv(name) {
    const value = process.env[name];
    return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

export function getSupabasePublicConfig() {
    return {
        url: readEnv("NEXT_PUBLIC_SUPABASE_URL"),
        anonKey: readEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY")
    };
}
