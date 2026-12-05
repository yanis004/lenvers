// Configuration Next.js : seulement ce qui s'écarte des réglages par défaut.
module.exports = {
    // La police du titre des aperçus de partage (lib/fonts) est lue sur le disque par la route :
    // elle doit être embarquée avec elle une fois le site déployé.
    outputFileTracingIncludes: {
        "/api/share-image/*": ["./lib/fonts/**/*"],
        "/api/share-image/**/*": ["./lib/fonts/**/*"]
    },
    // « /legacy » seul : la une.
    async redirects() {
        return [{ source: "/legacy", destination: "/legacy/index.html", permanent: false }];
    },
    // Adresse inconnue (ni fichier, ni page, ni route) : page « introuvable » du site, en 404.
    // « fallback » : appliqué en tout dernier, il ne masque jamais une vraie page.
    // Les appels /api/… et les fichiers internes de Next gardent leur réponse habituelle.
    async rewrites() {
        return {
            fallback: [{ source: "/:chemin((?!api/|_next/).+)", destination: "/api/introuvable?chemin=:chemin" }]
        };
    }
};
