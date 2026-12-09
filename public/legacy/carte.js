// Carte de la région (page rubrique « Région ») : les villes du Nord et du Pas-de-Calais citées dans les articles.
// Les articles n'ont pas de coordonnées : on repère les noms de villes dans leur titre et leur résumé
// (position au centre de la ville). Le fond de carte (OpenStreetMap) ne se charge que sur demande.
(() => {
    "use strict";
    if (new URLSearchParams(location.search).get("cat") !== "region") return;
    const header = document.querySelector(".rubrique-header");
    if (!header) return;

    // [nom affiché, latitude, longitude, autres écritures]
    const TOWNS = [
        ["Lille", 50.6292, 3.0573], ["Roubaix", 50.6942, 3.1746], ["Tourcoing", 50.7239, 3.1612],
        ["Villeneuve-d’Ascq", 50.6233, 3.1450, ["villeneuve d ascq"]], ["Wattrelos", 50.7012, 3.2170],
        ["Marcq-en-Barœul", 50.6711, 3.0972, ["marcq en baroeul"]], ["Mons-en-Barœul", 50.6417, 3.1094, ["mons en baroeul"]],
        ["Lambersart", 50.6500, 3.0250], ["La Madeleine", 50.6553, 3.0711], ["Wasquehal", 50.6703, 3.1308],
        ["Lomme", 50.6436, 2.9878], ["Loos", 50.6110, 3.0140], ["Ronchin", 50.6047, 3.0889],
        ["Faches-Thumesnil", 50.5867, 3.0736, ["faches thumesnil"]], ["Haubourdin", 50.6086, 2.9867], ["Seclin", 50.5486, 3.0297],
        ["Armentières", 50.6880, 2.8806], ["Halluin", 50.7836, 3.1256], ["Comines", 50.7611, 3.0083], ["Bailleul", 50.7392, 2.7353],
        ["Hazebrouck", 50.7246, 2.5390], ["Dunkerque", 51.0343, 2.3768], ["Gravelines", 50.9867, 2.1281], ["Calais", 50.9513, 1.8587],
        ["Boulogne-sur-Mer", 50.7264, 1.6147, ["boulogne sur mer"]], ["Étaples", 50.5139, 1.6406], ["Le Touquet", 50.5211, 1.5856, ["le touquet"]],
        ["Berck", 50.4083, 1.5928], ["Saint-Omer", 50.7500, 2.2520, ["saint omer"]], ["Béthune", 50.5303, 2.6408],
        ["Lens", 50.4320, 2.8333], ["Liévin", 50.4228, 2.7786], ["Hénin-Beaumont", 50.4214, 2.9506, ["henin beaumont"]],
        ["Arras", 50.2910, 2.7775], ["Douai", 50.3714, 3.0800], ["Valenciennes", 50.3570, 3.5235], ["Denain", 50.3290, 3.3961],
        ["Saint-Amand-les-Eaux", 50.4479, 3.4269, ["saint amand les eaux"]], ["Cambrai", 50.1760, 3.2346],
        ["Maubeuge", 50.2775, 3.9727], ["Avesnes-sur-Helpe", 50.1236, 3.9275, ["avesnes sur helpe"]]
    ];
    const normalize = (text) => ` ${String(text || "").toLowerCase().replace(/œ/g, "oe").normalize("NFD").replace(/[̀-ͯ]/g, "")
        .replace(/[^a-z0-9]+/g, " ").trim()} `;
    const patterns = TOWNS.map(([name, lat, lng, aliases = []]) => ({ name, lat, lng, keys: [normalize(name), ...aliases.map(normalize)] }));

    const section = document.createElement("section");
    section.className = "region-map";
    section.setAttribute("aria-labelledby", "region-map-title");
    section.hidden = true;
    section.innerHTML = `
        <div class="region-map-head">
            <div>
                <h2 id="region-map-title">La carte de la région</h2>
                <p class="region-map-intro" id="region-map-intro"></p>
            </div>
            <button class="region-map-open" type="button">Afficher la carte</button>
        </div>
        <div class="region-map-chips" role="group" aria-label="Villes citées"></div>
        <div class="region-map-canvas" hidden></div>
        <p class="region-map-credit" hidden>Fond de carte © contributeurs OpenStreetMap · position au centre de chaque ville.</p>`;
    // L'actualité d'abord : la carte et l'agenda viennent après les articles de la rubrique.
    (document.getElementById("rub-collection") || header).after(section);

    // « Sortir à Lille » a sa place dans la rubrique Région : bloc des 7 prochains jours (agenda.js)
    // et lien vers l'agenda complet, toujours visible.
    const outings = document.createElement("section");
    outings.className = "agenda-home is-region";
    outings.id = "agenda-home";
    outings.dataset.always = "1";
    outings.setAttribute("aria-labelledby", "agenda-home-title");
    outings.innerHTML = `
        <div class="section-heading">
            <div>
                <span class="sur-titre">L’agenda de la rédaction</span>
                <h2 id="agenda-home-title">Sortir à Lille</h2>
            </div>
            <a class="text-link" href="sortir.html">Tout l’agenda <span aria-hidden="true">→</span></a>
        </div>
        <div class="agenda-home-track"></div>`;
    section.after(outings);

    const chips = section.querySelector(".region-map-chips");
    const canvas = section.querySelector(".region-map-canvas");
    const openButton = section.querySelector(".region-map-open");
    let places = [];
    let map = null;
    let markers = new Map();
    let tiles = null;

    // Fond OpenStreetMap (libre, avec attribution). En mode sombre, il est assombri en CSS.
    const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

    const loadLeaflet = () => new Promise((resolve, reject) => {
        if (window.L) { resolve(window.L); return; }
        const css = document.createElement("link");
        css.rel = "stylesheet";
        css.href = "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css";
        css.crossOrigin = "anonymous";
        document.head.append(css);
        const script = document.createElement("script");
        script.src = "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js";
        script.crossOrigin = "anonymous";
        script.onload = () => (window.L ? resolve(window.L) : reject(new Error("Carte indisponible.")));
        script.onerror = () => reject(new Error("La carte n’a pas pu être chargée (connexion ?)."));
        document.head.append(script);
    });

    const popupFor = (place) => {
        const box = document.createElement("div");
        box.className = "map-popup";
        const title = document.createElement("strong");
        title.textContent = place.name;
        box.append(title);
        const list = document.createElement("div");
        list.className = "map-popup-list";
        place.articles.forEach((article) => {
            const link = document.createElement("a");
            link.href = `article.html?slug=${encodeURIComponent(article.slug)}`;
            link.textContent = article.titre;
            list.append(link);
        });
        box.append(list);
        return box;
    };

    async function showMap(focus) {
        canvas.hidden = false;
        section.querySelector(".region-map-credit").hidden = false;
        openButton.hidden = true;
        if (!map) {
            canvas.classList.add("is-loading");
            let L;
            try {
                L = await loadLeaflet();
            } catch (error) {
                canvas.classList.remove("is-loading");
                canvas.textContent = error.message;
                openButton.hidden = false;
                return;
            }
            canvas.classList.remove("is-loading");
            map = L.map(canvas, { scrollWheelZoom: false, zoomControl: true, attributionControl: true });
            tiles = L.tileLayer(TILE_URL, {
                maxZoom: 17,
                attribution: "© <a href=\"https://www.openstreetmap.org/copyright\">contributeurs OpenStreetMap</a>"
            }).addTo(map);
            const bounds = [];
            places.forEach((place) => {
                const size = Math.min(48, 28 + place.articles.length * 4);
                const icon = L.divIcon({
                    className: "map-pin-wrap",
                    html: `<span class="map-pin" style="--size:${size}px"><b>${place.articles.length}</b></span>`,
                    iconSize: [size, size],
                    iconAnchor: [size / 2, size / 2]
                });
                const marker = L.marker([place.lat, place.lng], { icon, title: place.name, keyboard: true })
                    .addTo(map)
                    .bindPopup(() => popupFor(place), { maxWidth: 280 });
                marker.on("click", () => window.lenversHaptic?.(8));
                markers.set(place.name, marker);
                bounds.push([place.lat, place.lng]);
            });
            if (bounds.length > 1) map.fitBounds(bounds, { padding: [40, 40], maxZoom: 11 });
            else map.setView(bounds[0] || [50.6292, 3.0573], 11);
        }
        if (focus) {
            const marker = markers.get(focus);
            if (marker) {
                map.flyTo(marker.getLatLng(), 12, { duration: 0.8 });
                window.setTimeout(() => marker.openPopup(), 850);
            }
        }
        window.setTimeout(() => map.invalidateSize(), 50);
    }

    Promise.resolve(window.siteDataReady).then(() => {
        const list = typeof homeArticles !== "undefined" ? homeArticles : [];
        const found = new Map();
        list.forEach((article) => {
            const text = normalize(`${article.titre} ${article.desc || ""}`);
            patterns.forEach((town) => {
                if (!town.keys.some((key) => text.includes(key))) return;
                if (!found.has(town.name)) found.set(town.name, { ...town, articles: [] });
                const entry = found.get(town.name);
                if (!entry.articles.includes(article)) entry.articles.push(article);
            });
        });
        places = [...found.values()].sort((a, b) => b.articles.length - a.articles.length);
        if (!places.length) return;
        const total = places.reduce((sum, place) => sum + place.articles.length, 0);
        section.querySelector("#region-map-intro").textContent =
            `${places.length} ville${places.length > 1 ? "s" : ""} citée${places.length > 1 ? "s" : ""} dans ${total} article${total > 1 ? "s" : ""} récent${total > 1 ? "s" : ""}.`;
        chips.replaceChildren(...places.slice(0, 12).map((place) => {
            const chip = document.createElement("button");
            chip.type = "button";
            chip.className = "search-chip";
            chip.append(place.name, Object.assign(document.createElement("span"), { textContent: String(place.articles.length) }));
            chip.addEventListener("click", () => showMap(place.name));
            return chip;
        }));
        openButton.addEventListener("click", () => showMap());
        section.hidden = false;
    });
})();
