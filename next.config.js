// Configuration Next.js : seulement ce qui s'écarte des réglages par défaut.
module.exports = {
    // La police du titre des aperçus de partage (lib/fonts) est lue sur le disque par la route :
    // elle doit être embarquée avec elle une fois le site déployé.
    outputFileTracingIncludes: {
        "/api/share-image/*": ["./lib/fonts/**/*"],
        "/api/share-image/**/*": ["./lib/fonts/**/*"]
    }
};
