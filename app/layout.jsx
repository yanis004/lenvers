import "../public/legacy/style.css";

export const metadata = {
    title: "L’envers",
    description: "L’envers, un média indépendant.",
    icons: { icon: "/legacy/images/favicon.png?v=2", apple: "/legacy/images/icons/apple-touch-icon.png?v=2" }
};

// Même règle que public/legacy/theme.js : thème choisi par le lecteur, sinon
// celui du système. Appliqué avant l'affichage pour éviter un flash clair.
const themeScript = `try{var t=localStorage.getItem("lenvers.theme");if(t!=="light"&&t!=="dark")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";document.documentElement.dataset.theme=t;}catch(e){}`;

export default function RootLayout({ children }) {
    return (
        <html lang="fr" suppressHydrationWarning>
            <head>
                <script dangerouslySetInnerHTML={{ __html: themeScript }} />
                {/* Polices hébergées sur le site : aucune connexion à Google (RGPD). */}
                <link rel="stylesheet" href="/legacy/fonts/fonts.css" precedence="default" />
            </head>
            <body>{children}</body>
        </html>
    );
}
