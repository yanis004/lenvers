// ==========================================================================
// INTRO DU LOGO (mobile) — « L’actualité qui retourne la tête »
// Les lettres « ERS » apparaissent à l'endroit, puis se retournent en « ƎЯS »,
// et le logo rejoint sa place dans l'en-tête. Une fois par session, sur téléphone.
// Script placé juste après <body> : l'écran d'intro est posé avant le premier affichage.
// ==========================================================================
(() => {
    "use strict";

    const KEY = "lenvers.intro.seen";
    let seen = false;
    try { seen = sessionStorage.getItem(KEY) === "1"; } catch { /* stockage indisponible */ }

    const mobile = window.matchMedia("(max-width: 760px)").matches;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Une page préchargée en arrière-plan ne doit pas consommer l'intro.
    const prerendering = document.prerendering === true;
    if (seen || !mobile || calm || prerendering) return;
    try { sessionStorage.setItem(KEY, "1"); } catch { /* idem */ }

    const intro = document.createElement("div");
    intro.className = "logo-intro";
    intro.setAttribute("aria-hidden", "true");
    intro.innerHTML = `
        <div class="logo-intro-mark">
            <span class="logo-intro-part is-left"></span>
            <span class="logo-intro-part is-flip is-e"></span>
            <span class="logo-intro-part is-flip is-r"></span>
            <span class="logo-intro-part is-flip is-s"></span>
        </div>
        <p class="logo-intro-tagline">L’actualité qui retourne la tête</p>`;
    document.body.prepend(intro);
    document.documentElement.classList.add("intro-playing");

    // Retour haptique calé sur l'animation : un « tic » quand chaque lettre Ǝ, Я, S se pose,
    // puis un léger choc quand le logo rejoint l'en-tête. (Les navigateurs n'autorisent la vibration
    // qu'après un premier toucher : si l'intro se joue avant, seul le toucher pour la passer vibre.)
    const haptic = (pattern) => window.lenversHaptic?.(pattern);
    const ticks = [1280, 1400, 1520].map((delay) => window.setTimeout(() => haptic(9), delay));

    let finished = false;
    function finish() {
        if (finished) return;
        finished = true;
        ticks.forEach((timer) => window.clearTimeout(timer));
        window.setTimeout(() => haptic([14, 40, 22]), 520);
        const mark = intro.querySelector(".logo-intro-mark");
        const target = document.querySelector(".main-header .logo .logo-img");
        // Le logo glisse vers sa place exacte dans l'en-tête (technique FLIP).
        if (target) {
            const from = mark.getBoundingClientRect();
            const to = target.getBoundingClientRect();
            if (to.width > 0 && from.width > 0) {
                const scale = to.height / from.height;
                const dx = (to.left + to.width / 2) - (from.left + from.width / 2);
                const dy = (to.top + to.height / 2) - (from.top + from.height / 2);
                mark.style.transform = `translate(${dx}px, ${dy}px) scale(${scale})`;
            }
        }
        intro.classList.add("is-leaving");
        // Le vrai logo de l'en-tête réapparaît quand celui de l'intro s'est posé dessus.
        window.setTimeout(() => {
            document.documentElement.classList.remove("intro-playing");
            intro.remove();
        }, 720);
    }

    intro.addEventListener("click", finish);
    // Toucher pour passer l'intro : le choc part tout de suite (le geste autorise la vibration, iPhone compris).
    intro.addEventListener("touchstart", () => {
        if (!finished) haptic(18);
        finish();
    }, { passive: true });
    window.setTimeout(finish, 1850);
})();
