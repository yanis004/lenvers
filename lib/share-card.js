// Aperçu de partage façon médias sociaux (Brut, Konbini…) : photo plein cadre, logo L'envers,
// titre en bandeaux blancs. C'est l'image que montrent WhatsApp, iMessage, X, LinkedIn… quand on partage un lien.
// Rendu par next/og (ImageResponse), puis converti en JPEG léger (WhatsApp ignore les aperçus trop lourds).
import { createElement as h } from "react";
import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";

const W = 1200;
const H = 630;
let fontPromise = null;
const loadFont = () => {
    fontPromise ||= readFile(join(process.cwd(), "lib/fonts/Geist-ExtraBold.ttf"));
    return fontPromise;
};

// Largeur approximative d'un texte en Geist ExtraBold (en « em ») : sert à couper le titre en lignes,
// chaque ligne ayant son propre bandeau blanc.
const charWidth = (char) => {
    if (char === " ") return 0.26;
    if (/[iljI.,;:!'’|]/.test(char)) return 0.3;
    if (/[ftr()\-]/.test(char)) return 0.42;
    if (/[mwMW]/.test(char)) return 0.9;
    if (/[A-ZÀ-Ý]/.test(char)) return 0.7;
    if (/[0-9]/.test(char)) return 0.62;
    return 0.58;
};
const measure = (text, size) => [...text].reduce((sum, char) => sum + charWidth(char), 0) * size;
function wrapTitle(title, size, maxWidth) {
    const words = String(title || "").split(/\s+/).filter(Boolean);
    const lines = [];
    let line = "";
    words.forEach((word) => {
        const attempt = line ? `${line} ${word}` : word;
        if (line && measure(attempt, size) > maxWidth) {
            lines.push(line);
            line = word;
        } else {
            line = attempt;
        }
    });
    if (line) lines.push(line);
    return lines;
}

/**
 * @param {{ title: string, category?: string, photo: Buffer, logo?: Buffer | null }} input
 * @returns {Promise<Buffer>} JPEG 1200 × 630
 */
export async function renderShareCard({ title, category, photo, logo }) {
    const font = await loadFont();
    const background = await sharp(photo, { failOn: "none" }).rotate()
        .resize(W, H, { fit: "cover", position: sharp.strategy.attention })
        .jpeg({ quality: 82 }).toBuffer();

    // Taille du titre : la plus grande qui tient en 4 lignes.
    let size = 66;
    let lines = wrapTitle(title, size, 900);
    while (lines.length > 4 && size > 40) {
        size -= 4;
        lines = wrapTitle(title, size, 940);
    }
    if (lines.length > 4) {
        lines = lines.slice(0, 4);
        lines[3] = `${lines[3].replace(/[\s,.;:]+\S*$/, "")}…`;
    }

    const element = h("div", { style: { width: W, height: H, display: "flex", position: "relative", fontFamily: "Geist" } },
        h("img", { src: `data:image/jpeg;base64,${background.toString("base64")}`, width: W, height: H, style: { position: "absolute", top: 0, left: 0, width: W, height: H, objectFit: "cover" } }),
        // Voiles légers : en haut pour le logo, en bas pour asseoir le titre.
        h("div", { style: { position: "absolute", top: 0, left: 0, width: W, height: 170, display: "flex", backgroundImage: "linear-gradient(180deg, rgba(0,0,0,0.5), rgba(0,0,0,0))" } }),
        h("div", { style: { position: "absolute", bottom: 0, left: 0, width: W, height: 360, display: "flex", backgroundImage: "linear-gradient(180deg, rgba(0,0,0,0), rgba(0,0,0,0.55))" } }),
        logo
            ? h("img", { src: `data:image/png;base64,${logo.toString("base64")}`, height: 50, style: { position: "absolute", top: 40, left: 48, height: 50 } })
            : h("div", { style: { position: "absolute", top: 36, left: 48, display: "flex", color: "#fff", fontSize: 44 } }, "L’ENVERS"),
        h("div", { style: { position: "absolute", left: 0, right: 0, bottom: category ? 78 : 52, display: "flex", flexDirection: "column", alignItems: "center" } },
            ...lines.map((line) => h("div", {
                style: { display: "flex", backgroundColor: "#ffffff", color: "#0b0b0b", fontSize: size, lineHeight: 1.18, padding: `0 ${Math.round(size * 0.28)}px`, marginTop: -1, letterSpacing: "-0.02em" }
            }, line))),
        category
            ? h("div", { style: { position: "absolute", left: 0, right: 0, bottom: 30, display: "flex", justifyContent: "center", color: "#ffffff", fontSize: 26, letterSpacing: "0.02em", textShadow: "0 2px 8px rgba(0,0,0,0.6)" } }, category)
            : null
    );

    const png = Buffer.from(await new ImageResponse(element, {
        width: W,
        height: H,
        fonts: [{ name: "Geist", data: font, weight: 800, style: "normal" }]
    }).arrayBuffer());
    return sharp(png).jpeg({ quality: 80, mozjpeg: true, progressive: true }).toBuffer();
}
