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
                <link rel="preconnect" href="https://fonts.googleapis.com" />
                <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
                <link href="https://fonts.googleapis.com/css2?family=Geist:wght@500..800&family=Quicksand:wght@400..700&display=swap" rel="stylesheet" />
            </head>
            <body>{children}</body>
        </html>
    );
}
