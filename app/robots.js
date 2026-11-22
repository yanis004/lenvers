import { siteUrl } from "../lib/seo";

// robots.txt : tout le site est ouvert aux moteurs de recherche, sauf l'administration et les API.
export default function robots() {
    const base = siteUrl();
    return {
        rules: {
            userAgent: "*",
            allow: "/",
            disallow: ["/admin", "/adminlogin", "/legacy/admin-content.html", "/legacy/adminlogin.html", "/api/", "/auth/", "/reader-access", "/reset-password"]
        },
        sitemap: `${base}/sitemap.xml`
    };
}
