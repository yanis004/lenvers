// Page « Jeux » : sudoku, mot du jour, mots mêlés, quiz de l'actu.
// Une nouvelle partie chaque jour (la même pour tout le monde), progression gardée sur l'appareil.
(() => {
    const app = document.getElementById("jeux-app");
    if (!app) return;
    const WORDS = window.LENVERS_JEUX_MOTS || { motDuJour: [], themes: [] };

    // ── Outils communs ──
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());
    const todayLabel = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Paris" }).format(new Date());
    const dayNumber = Math.floor(Date.parse(`${today}T12:00:00Z`) / 86400000);

    function hashString(text) {
        let hash = 2166136261;
        for (let index = 0; index < text.length; index += 1) {
            hash ^= text.charCodeAt(index);
            hash = Math.imul(hash, 16777619);
        }
        return hash >>> 0;
    }
    // Générateur pseudo-aléatoire reproductible : même jour = même partie pour tout le monde.
    function seededRandom(seedText) {
        let seed = hashString(seedText);
        return () => {
            seed |= 0;
            seed = (seed + 0x6d2b79f5) | 0;
            let value = Math.imul(seed ^ (seed >>> 15), 1 | seed);
            value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
            return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
        };
    }
    const shuffle = (list, random) => {
        const copy = list.slice();
        for (let index = copy.length - 1; index > 0; index -= 1) {
            const other = Math.floor(random() * (index + 1));
            [copy[index], copy[other]] = [copy[other], copy[index]];
        }
        return copy;
    };
    const store = {
        get(key, fallback = null) {
            try {
                const raw = localStorage.getItem(`lenvers-jeux-${key}`);
                return raw === null ? fallback : JSON.parse(raw);
            } catch {
                return fallback;
            }
        },
        set(key, value) {
            try { localStorage.setItem(`lenvers-jeux-${key}`, JSON.stringify(value)); } catch { /* stockage indisponible */ }
        }
    };
    const el = (tag, className = "", text = "") => {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text) node.textContent = text;
        return node;
    };
    const formatTime = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
    const toast = (message, kind = "") => (window.lenversToast ? window.lenversToast(message, kind) : null);
    const fold = (text) => String(text).normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();

    // Série de jours joués (par jeu).
    function recordWin(game) {
        const stats = store.get(`${game}-stats`, { played: 0, won: 0, streak: 0, best: 0, lastDay: null });
        if (stats.lastDay === today) return stats;
        window.lenversConfetti?.();
        stats.played += 1;
        stats.won += 1;
        stats.streak = stats.lastDayNumber === dayNumber - 1 ? stats.streak + 1 : 1;
        stats.best = Math.max(stats.best, stats.streak);
        stats.lastDay = today;
        stats.lastDayNumber = dayNumber;
        store.set(`${game}-stats`, stats);
        return stats;
    }
    function recordLoss(game) {
        const stats = store.get(`${game}-stats`, { played: 0, won: 0, streak: 0, best: 0, lastDay: null });
        if (stats.lastDay === today) return stats;
        stats.played += 1;
        stats.streak = 0;
        stats.lastDay = today;
        stats.lastDayNumber = dayNumber;
        store.set(`${game}-stats`, stats);
        return stats;
    }

    // ── Accueil des jeux ──
    const GAMES = [
        { id: "mot", titre: "Le mot du jour", texte: "Trouvez le mot de 5 lettres en 6 essais.", icone: "Aa" },
        { id: "sudoku", titre: "Sudoku", texte: "Une grille par jour, en trois niveaux.", icone: "9" },
        { id: "meles", titre: "Mots mêlés", texte: "Douze mots cachés autour d’un thème.", icone: "≋" },
        { id: "quiz", titre: "Le quiz de l’actu", texte: "Dix questions sur l’actualité de la semaine. (Prenez du plaisir !)", icone: "?" }
    ];

    // Titre « JƎUX » : le E retourné, comme dans le logo L'ENVƎЯS.
    function flippedTitle(className) {
        const title = el("h1", className);
        title.setAttribute("aria-label", "Jeux");
        [["J", false], ["E", true], ["U", false], ["X", false]].forEach(([letter, flipped]) => {
            const span = el("span", flipped ? "is-flipped" : "", letter);
            span.setAttribute("aria-hidden", "true");
            title.append(span);
        });
        return title;
    }

    // Aperçu miniature de chaque jeu (décoratif), qui se retourne au survol.
    function preview(id) {
        const box = el("span", `jeux-preview is-${id}`);
        box.setAttribute("aria-hidden", "true");
        if (id === "mot") {
            [["P", "good"], ["L", "absent"], ["U", "near"], ["M", "absent"], ["E", "good"]]
                .forEach(([letter, state]) => box.append(el("span", `is-${state}`, letter)));
        } else if (id === "sudoku") {
            ["5", "", "3", "", "7", "", "9", "", "1"].forEach((digit) => box.append(el("span", digit ? "" : "is-empty", digit)));
        } else if (id === "meles") {
            // Grille 6 × 5 : « ENVERS » caché sur la rangée du milieu (clin d'œil au nom du journal).
            const letters = "TRAMIKOPHLUSENVERSUZDGNEXWBFMJ".split("");
            const hitIndexes = new Set([12, 13, 14, 15, 16, 17]);
            letters.forEach((letter, index) => box.append(el("span", hitIndexes.has(index) ? "is-hit" : "", letter)));
        } else {
            // Mini questionnaire : quatre réponses A B C D, une cochée.
            [["A", false], ["B", false], ["C", true], ["D", false]].forEach(([letter, picked]) => {
                box.append(el("span", `jeux-preview-choice${picked ? " is-picked" : ""}`, letter));
            });
        }
        return box;
    }

    function renderHub() {
        document.title = "Jeux — L’envers";
        const totalStreak = Math.max(0, ...GAMES.map((game) => store.get(`${game.id}-stats`)?.streak || 0));
        const doneCount = GAMES.filter((game) => store.get(`${game.id}-done-${today}`)).length;

        // Hero épuré : un grand « JƎUX » (Ǝ inversé en bleu), la date, la progression du jour.
        const hero = el("header", "jeux-hero2");
        hero.append(
            el("p", "jeux-hero2-kicker", "Les jeux du jour"),
            flippedTitle("jeux-hero2-title"),
            el("p", "jeux-hero2-lead", "Quatre défis pour retourner l’actualité en tête. Nouvelles parties chaque jour à minuit.")
        );
        const meta = el("div", "jeux-hero2-meta");
        meta.append(
            Object.assign(el("time", "jeux-hero2-date"), { dateTime: today, textContent: todayLabel }),
            (() => { const p = el("p", "jeux-hero2-score"); p.append(el("strong", "", `${doneCount}/${GAMES.length}`), el("span", "", " joués aujourd’hui")); return p; })()
        );
        if (totalStreak > 1) meta.append(el("p", "jeux-hero2-streak", `${totalStreak} jours d’affilée`));
        hero.append(meta);

        // Grille de cartes pastel : visuel coloré à gauche, titre + bouton à droite.
        const grid = el("div", "jeux-cards");
        GAMES.forEach((game, index) => {
            const card = el("a", `jeux-card is-${game.id}`);
            card.href = `#${game.id}`;
            card.style.setProperty("--i", String(index));
            const done = store.get(`${game.id}-done-${today}`);
            const stats = store.get(`${game.id}-stats`);
            const visual = el("div", "jeux-card-visual");
            visual.append(preview(game.id));
            const body = el("div", "jeux-card-body");
            const topRow = el("div", "jeux-card-top");
            topRow.append(el("span", "jeux-card-number", `0${index + 1}`));
            if (done) topRow.append(el("span", "jeux-card-done", "Joué ✓"));
            else if (stats?.streak > 1) topRow.append(el("span", "jeux-card-streak", `Série ${stats.streak} j`));
            body.append(topRow, el("h2", "jeux-card-title", game.titre), el("p", "jeux-card-text", game.texte));
            const cta = el("span", "jeux-card-cta", done ? "Revoir" : "Je joue");
            body.append(cta);
            card.append(visual, body);
            grid.append(card);
        });
        app.replaceChildren(hero, grid);
    }

    function gameShell(game, ...content) {
        document.title = `${game.titre} — Jeux — L’envers`;
        const back = el("a", "jeux-back", "← Tous les jeux");
        back.href = "#";
        const head = el("header", `jeux-game-head is-${game.id}`);
        const titles = el("div", "jeux-game-titles");
        titles.append(el("p", "jeux-hero-kicker", "Jeux · L’envers"), el("h1", "", game.titre), el("p", "jeux-game-date", todayLabel));
        head.append(back, titles);
        app.replaceChildren(head, ...content);
        window.scrollTo({ top: 0 });
    }

    // ═══ LE MOT DU JOUR ═══
    function renderMot() {
        const list = WORDS.motDuJour;
        const answer = list[Math.abs(dayNumber) % list.length];
        const saved = store.get(`mot-${today}`, { guesses: [], over: false });
        let current = "";
        const board = el("div", "mot-board");
        board.setAttribute("role", "grid");
        board.setAttribute("aria-label", "Grille du mot du jour");
        const message = el("p", "jeux-message");
        message.setAttribute("role", "status");
        const keyboard = el("div", "mot-keyboard");
        const keyState = {};

        const evaluate = (guess) => {
            const result = Array(5).fill("absent");
            const remaining = {};
            for (let index = 0; index < 5; index += 1) {
                if (guess[index] === answer[index]) result[index] = "good";
                else remaining[answer[index]] = (remaining[answer[index]] || 0) + 1;
            }
            for (let index = 0; index < 5; index += 1) {
                if (result[index] !== "good" && remaining[guess[index]]) {
                    result[index] = "near";
                    remaining[guess[index]] -= 1;
                }
            }
            return result;
        };

        function draw() {
            board.replaceChildren();
            for (let row = 0; row < 6; row += 1) {
                const line = el("div", "mot-row");
                line.setAttribute("role", "row");
                const guess = saved.guesses[row];
                const states = guess ? evaluate(guess) : null;
                const letters = guess || (row === saved.guesses.length && !saved.over ? current : "");
                for (let col = 0; col < 5; col += 1) {
                    const cell = el("span", "mot-cell", letters[col] || "");
                    cell.setAttribute("role", "gridcell");
                    if (states) {
                        cell.classList.add(`is-${states[col]}`);
                        cell.style.setProperty("--delay", `${col * 90}ms`);
                        cell.setAttribute("aria-label", `${letters[col]} : ${states[col] === "good" ? "bien placée" : states[col] === "near" ? "mal placée" : "absente"}`);
                    } else if (letters[col]) cell.classList.add("is-typed");
                    line.append(cell);
                }
                board.append(line);
            }
            Object.keys(keyState).forEach((key) => delete keyState[key]);
            saved.guesses.forEach((guess) => evaluate(guess).forEach((state, index) => {
                const letter = guess[index];
                const rank = { good: 3, near: 2, absent: 1 };
                if (!keyState[letter] || rank[state] > rank[keyState[letter]]) keyState[letter] = state;
            }));
            keyboard.querySelectorAll("[data-key]").forEach((key) => {
                key.classList.remove("is-good", "is-near", "is-absent");
                if (keyState[key.dataset.key]) key.classList.add(`is-${keyState[key.dataset.key]}`);
            });
        }

        function finish(won) {
            saved.over = true;
            saved.won = won;
            store.set(`mot-${today}`, saved);
            store.set(`mot-done-${today}`, true);
            window.lenversHaptic?.(won ? [20, 60, 20, 60, 40] : 40);
            const stats = won ? recordWin("mot") : recordLoss("mot");
            showEnd(won, stats);
        }

        function showEnd(won, stats) {
            message.textContent = won
                ? `Bravo ! Trouvé en ${saved.guesses.length} essai${saved.guesses.length > 1 ? "s" : ""}.`
                : `Perdu… Le mot était ${answer}.`;
            const share = el("button", "end-btn is-solid", "Partager mon résultat");
            share.type = "button";
            share.addEventListener("click", async () => {
                const lines = saved.guesses.map((guess) => evaluate(guess).map((state) => (state === "good" ? "🟥" : state === "near" ? "🟦" : "⬜")).join(""));
                const text = `L’envers · Le mot du jour · ${new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "numeric", timeZone: "Europe/Paris" }).format(new Date())} · ${won ? saved.guesses.length : "X"}/6\n${lines.join("\n")}\n${location.origin}/legacy/jeux.html#mot`;
                try {
                    if (navigator.share && window.matchMedia("(pointer: coarse)").matches) await navigator.share({ text });
                    else {
                        await navigator.clipboard.writeText(text);
                        toast("Résultat copié : colle-le où tu veux.", "success");
                    }
                } catch { /* partage annulé */ }
            });
            const statsLine = el("p", "jeux-stats", `Série : ${stats.streak} jour${stats.streak > 1 ? "s" : ""} · Record : ${stats.best} · Parties : ${stats.played}`);
            const end = el("div", "jeux-end");
            end.append(statsLine, share, el("p", "jeux-next", "Nouveau mot demain à minuit."));
            app.querySelector(".jeux-end")?.remove();
            keyboard.after(end);
        }

        function submit() {
            if (saved.over) return;
            if (current.length < 5) {
                message.textContent = "Il faut 5 lettres.";
                board.children[saved.guesses.length]?.classList.add("is-shaking");
                window.setTimeout(() => board.children[saved.guesses.length]?.classList.remove("is-shaking"), 500);
                return;
            }
            saved.guesses.push(current);
            window.lenversHaptic?.(12);
            current = "";
            message.textContent = "";
            store.set(`mot-${today}`, saved);
            draw();
            if (saved.guesses[saved.guesses.length - 1] === answer) finish(true);
            else if (saved.guesses.length >= 6) finish(false);
        }

        function press(key) {
            if (saved.over) return;
            if (key === "ENTER") submit();
            else if (key === "BACK") current = current.slice(0, -1);
            else if (/^[A-Z]$/.test(key) && current.length < 5) current += key;
            draw();
        }

        [["A", "Z", "E", "R", "T", "Y", "U", "I", "O", "P"], ["Q", "S", "D", "F", "G", "H", "J", "K", "L", "M"], ["ENTER", "W", "X", "C", "V", "B", "N", "BACK"]].forEach((row) => {
            const line = el("div", "mot-key-row");
            row.forEach((key) => {
                const button = el("button", `mot-key${key.length > 1 ? " is-wide" : ""}`, key === "ENTER" ? "Valider" : key === "BACK" ? "⌫" : key);
                button.type = "button";
                button.dataset.key = key;
                if (key === "BACK") button.setAttribute("aria-label", "Effacer");
                button.addEventListener("click", () => press(key));
                line.append(button);
            });
            keyboard.append(line);
        });

        const onKey = (event) => {
            if (location.hash !== "#mot" || event.ctrlKey || event.metaKey || event.altKey) return;
            if (event.target.closest?.("input, textarea")) return;
            if (event.key === "Enter") { event.preventDefault(); press("ENTER"); }
            else if (event.key === "Backspace") { event.preventDefault(); press("BACK"); }
            else {
                const letter = fold(event.key);
                if (/^[A-Z]$/.test(letter)) press(letter);
            }
        };
        document.addEventListener("keydown", onKey);
        cleanup = () => document.removeEventListener("keydown", onKey);

        const rules = el("details", "jeux-rules");
        rules.append(el("summary", "", "Comment jouer ?"),
            el("p", "", "Trouvez le mot de 5 lettres en 6 essais. Après chaque essai, les couleurs indiquent : bordeaux = lettre bien placée, bleu = lettre présente mais mal placée, gris = lettre absente. Les accents ne comptent pas."));
        gameShell(GAMES[0], rules, board, message, keyboard);
        draw();
        if (saved.over) showEnd(saved.won, store.get("mot-stats", { streak: 0, best: 0, played: 0 }));
    }

    // ═══ SUDOKU ═══
    function sudokuCandidates(grid, index) {
        const row = Math.floor(index / 9);
        const col = index % 9;
        const used = new Set();
        for (let k = 0; k < 9; k += 1) {
            used.add(grid[row * 9 + k]);
            used.add(grid[k * 9 + col]);
        }
        const boxRow = row - (row % 3);
        const boxCol = col - (col % 3);
        for (let r = 0; r < 3; r += 1) for (let c = 0; c < 3; c += 1) used.add(grid[(boxRow + r) * 9 + boxCol + c]);
        const result = [];
        for (let digit = 1; digit <= 9; digit += 1) if (!used.has(digit)) result.push(digit);
        return result;
    }

    // Compte les solutions (s'arrête à « limit ») : sert à garantir une solution unique.
    function countSolutions(grid, limit = 2) {
        let best = -1;
        let bestOptions = null;
        for (let index = 0; index < 81; index += 1) {
            if (grid[index]) continue;
            const options = sudokuCandidates(grid, index);
            if (!options.length) return 0;
            if (!bestOptions || options.length < bestOptions.length) {
                best = index;
                bestOptions = options;
                if (options.length === 1) break;
            }
        }
        if (best === -1) return 1;
        let total = 0;
        for (const digit of bestOptions) {
            grid[best] = digit;
            total += countSolutions(grid, limit - total);
            grid[best] = 0;
            if (total >= limit) break;
        }
        return total;
    }

    function fillGrid(grid, random) {
        const index = grid.indexOf(0);
        if (index === -1) return true;
        for (const digit of shuffle(sudokuCandidates(grid, index), random)) {
            grid[index] = digit;
            if (fillGrid(grid, random)) return true;
        }
        grid[index] = 0;
        return false;
    }

    function makeSudoku(level) {
        const random = seededRandom(`sudoku-${today}-${level}`);
        const solution = Array(81).fill(0);
        fillGrid(solution, random);
        const puzzle = solution.slice();
        const holes = { facile: 38, moyen: 47, difficile: 54 }[level];
        let removed = 0;
        for (const index of shuffle([...Array(81).keys()], random)) {
            if (removed >= holes) break;
            const backup = puzzle[index];
            puzzle[index] = 0;
            if (countSolutions(puzzle.slice(), 2) !== 1) puzzle[index] = backup;
            else removed += 1;
        }
        return { puzzle, solution };
    }

    function renderSudoku(level = store.get("sudoku-level", "facile")) {
        store.set("sudoku-level", level);
        const key = `sudoku-${today}-${level}`;
        const { puzzle, solution } = makeSudoku(level);
        const saved = store.get(key, { values: puzzle.slice(), notes: {}, seconds: 0, done: false });
        let selected = saved.values.indexOf(0);
        let notesMode = false;

        const levels = el("div", "jeux-levels");
        levels.setAttribute("role", "group");
        levels.setAttribute("aria-label", "Niveau");
        ["facile", "moyen", "difficile"].forEach((name) => {
            const button = el("button", "search-chip", name.charAt(0).toUpperCase() + name.slice(1));
            button.type = "button";
            button.setAttribute("aria-pressed", String(name === level));
            const done = store.get(`sudoku-${today}-${name}`)?.done;
            if (done) button.append(el("span", "", "✓"));
            button.addEventListener("click", () => { if (name !== level) { cleanup(); renderSudoku(name); } });
            levels.append(button);
        });

        const timer = el("p", "jeux-timer", formatTime(saved.seconds));
        const board = el("div", "sudoku-board");
        board.setAttribute("role", "grid");
        board.setAttribute("aria-label", `Sudoku ${level}`);
        const message = el("p", "jeux-message");
        message.setAttribute("role", "status");
        const pad = el("div", "sudoku-pad");

        const cells = [];
        for (let index = 0; index < 81; index += 1) {
            const cell = el("button", "sudoku-cell");
            cell.type = "button";
            const row = Math.floor(index / 9);
            const col = index % 9;
            if (col % 3 === 2 && col !== 8) cell.classList.add("edge-right");
            if (row % 3 === 2 && row !== 8) cell.classList.add("edge-bottom");
            if (puzzle[index]) cell.classList.add("is-given");
            cell.addEventListener("click", () => { selected = index; draw(); });
            cells.push(cell);
            board.append(cell);
        }

        function conflicts(index) {
            const value = saved.values[index];
            if (!value) return false;
            const row = Math.floor(index / 9);
            const col = index % 9;
            for (let other = 0; other < 81; other += 1) {
                if (other === index || saved.values[other] !== value) continue;
                const otherRow = Math.floor(other / 9);
                const otherCol = other % 9;
                const sameBox = Math.floor(row / 3) === Math.floor(otherRow / 3) && Math.floor(col / 3) === Math.floor(otherCol / 3);
                if (otherRow === row || otherCol === col || sameBox) return true;
            }
            return false;
        }

        function draw() {
            const selectedValue = selected >= 0 ? saved.values[selected] : 0;
            cells.forEach((cell, index) => {
                const value = saved.values[index];
                cell.replaceChildren();
                if (value) cell.textContent = String(value);
                else if (saved.notes[index]?.length) {
                    const notes = el("span", "sudoku-notes");
                    for (let digit = 1; digit <= 9; digit += 1) notes.append(el("span", "", saved.notes[index].includes(digit) ? String(digit) : ""));
                    cell.append(notes);
                }
                const row = Math.floor(index / 9);
                const col = index % 9;
                const selRow = Math.floor(selected / 9);
                const selCol = selected % 9;
                const sameBox = Math.floor(row / 3) === Math.floor(selRow / 3) && Math.floor(col / 3) === Math.floor(selCol / 3);
                cell.classList.toggle("is-selected", index === selected);
                cell.classList.toggle("is-related", selected >= 0 && index !== selected && (row === selRow || col === selCol || sameBox));
                cell.classList.toggle("is-same", Boolean(selectedValue) && value === selectedValue && index !== selected);
                cell.classList.toggle("is-error", !puzzle[index] && conflicts(index));
                cell.setAttribute("aria-label", `Ligne ${row + 1}, colonne ${col + 1}${value ? ` : ${value}` : " : vide"}`);
            });
            pad.querySelector(".is-notes")?.setAttribute("aria-pressed", String(notesMode));
        }

        function place(digit) {
            if (saved.done || selected < 0 || puzzle[selected]) return;
            if (notesMode && digit) {
                const notes = new Set(saved.notes[selected] || []);
                if (notes.has(digit)) notes.delete(digit); else notes.add(digit);
                saved.notes[selected] = [...notes].sort();
                saved.values[selected] = 0;
            } else {
                saved.values[selected] = saved.values[selected] === digit ? 0 : digit;
                delete saved.notes[selected];
                // Le chiffre posé efface les annotations correspondantes autour.
                if (digit) {
                    const row = Math.floor(selected / 9);
                    const col = selected % 9;
                    Object.keys(saved.notes).forEach((key) => {
                        const index = Number(key);
                        const r = Math.floor(index / 9);
                        const c = index % 9;
                        const box = Math.floor(r / 3) === Math.floor(row / 3) && Math.floor(c / 3) === Math.floor(col / 3);
                        if (r === row || c === col || box) saved.notes[key] = saved.notes[key].filter((n) => n !== digit);
                    });
                }
            }
            store.set(key, saved);
            draw();
            if (saved.values.every((value, index) => value === solution[index])) {
                saved.done = true;
                store.set(key, saved);
                store.set(`sudoku-done-${today}`, true);
                const stats = recordWin("sudoku");
                window.clearInterval(tick);
                message.textContent = `Grille terminée en ${formatTime(saved.seconds)} ! Série : ${stats.streak} jour${stats.streak > 1 ? "s" : ""}.`;
                board.classList.add("is-solved");
                window.lenversHaptic?.([20, 60, 20, 60, 40]);
                toast("Bravo, grille terminée !", "success");
            } else if (saved.values.every(Boolean)) {
                message.textContent = "La grille est pleine, mais il reste des erreurs (en rouge).";
            }
        }

        for (let digit = 1; digit <= 9; digit += 1) {
            const button = el("button", "sudoku-key", String(digit));
            button.type = "button";
            button.addEventListener("click", () => place(digit));
            pad.append(button);
        }
        const erase = el("button", "sudoku-key is-tool", "Effacer");
        erase.type = "button";
        erase.addEventListener("click", () => place(0));
        const notes = el("button", "sudoku-key is-tool is-notes", "Notes");
        notes.type = "button";
        notes.setAttribute("aria-pressed", "false");
        notes.title = "Mode annotations : noter plusieurs chiffres possibles dans une case";
        notes.addEventListener("click", () => { notesMode = !notesMode; draw(); });
        pad.append(erase, notes);

        const onKey = (event) => {
            if (location.hash !== "#sudoku" || event.ctrlKey || event.metaKey || event.altKey) return;
            const moves = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 };
            if (moves[event.key] !== undefined) {
                event.preventDefault();
                selected = Math.min(80, Math.max(0, (selected < 0 ? 0 : selected) + moves[event.key]));
                draw();
            } else if (/^[1-9]$/.test(event.key)) place(Number(event.key));
            else if (event.key === "Backspace" || event.key === "Delete" || event.key === "0") place(0);
            else if (event.key.toLowerCase() === "n") { notesMode = !notesMode; draw(); }
        };
        document.addEventListener("keydown", onKey);
        const tick = window.setInterval(() => {
            if (saved.done || document.hidden) return;
            saved.seconds += 1;
            timer.textContent = formatTime(saved.seconds);
            if (saved.seconds % 5 === 0) store.set(key, saved);
        }, 1000);
        cleanup = () => {
            document.removeEventListener("keydown", onKey);
            window.clearInterval(tick);
            store.set(key, saved);
        };

        const bar = el("div", "jeux-bar");
        bar.append(levels, timer);
        gameShell(GAMES[1], bar, board, message, pad);
        draw();
        if (saved.done) {
            window.clearInterval(tick);
            board.classList.add("is-solved");
            message.textContent = `Grille terminée en ${formatTime(saved.seconds)}. Revenez demain pour une nouvelle grille !`;
        }
    }

    // ═══ MOTS MÊLÉS ═══
    function makeWordSearch() {
        const random = seededRandom(`meles-${today}`);
        const theme = WORDS.themes[Math.abs(dayNumber) % WORDS.themes.length];
        const size = 12;
        const directions = [[0, 1], [1, 0], [1, 1], [-1, 1], [0, -1], [-1, 0], [-1, -1], [1, -1]];
        for (let attempt = 0; attempt < 30; attempt += 1) {
            const grid = Array(size * size).fill("");
            const placed = [];
            let ok = true;
            for (const word of shuffle(theme.mots, random).sort((a, b) => b.length - a.length)) {
                let done = false;
                for (let tries = 0; tries < 300 && !done; tries += 1) {
                    const [dr, dc] = directions[Math.floor(random() * directions.length)];
                    const row = Math.floor(random() * size);
                    const col = Math.floor(random() * size);
                    const endRow = row + dr * (word.length - 1);
                    const endCol = col + dc * (word.length - 1);
                    if (endRow < 0 || endRow >= size || endCol < 0 || endCol >= size) continue;
                    let fits = true;
                    for (let k = 0; k < word.length; k += 1) {
                        const cell = grid[(row + dr * k) * size + col + dc * k];
                        if (cell && cell !== word[k]) { fits = false; break; }
                    }
                    if (!fits) continue;
                    const cellsUsed = [];
                    for (let k = 0; k < word.length; k += 1) {
                        const index = (row + dr * k) * size + col + dc * k;
                        grid[index] = word[k];
                        cellsUsed.push(index);
                    }
                    placed.push({ word, cells: cellsUsed });
                    done = true;
                }
                if (!done) { ok = false; break; }
            }
            if (!ok) continue;
            const alphabet = "AAABCDEEEEFGHIIIJLLMNNOOPQRRSSSTTTUUVXYZ";
            for (let index = 0; index < grid.length; index += 1) if (!grid[index]) grid[index] = alphabet[Math.floor(random() * alphabet.length)];
            return { theme, grid, placed, size };
        }
        return null;
    }

    function renderMeles() {
        const puzzle = makeWordSearch();
        if (!puzzle) {
            gameShell(GAMES[2], el("p", "jeux-message", "Grille indisponible aujourd’hui."));
            return;
        }
        const { theme, grid, placed, size } = puzzle;
        const key = `meles-${today}`;
        const saved = store.get(key, { found: [], seconds: 0 });
        saved.cells = saved.cells || {};
        const board = el("div", "meles-board");
        board.style.setProperty("--size", String(size));
        const list = el("ul", "meles-words");
        const message = el("p", "jeux-message");
        message.setAttribute("role", "status");
        const timer = el("p", "jeux-timer", formatTime(saved.seconds));
        const cells = grid.map((letter, index) => {
            const cell = el("span", "meles-cell", letter);
            cell.dataset.index = String(index);
            board.append(cell);
            return cell;
        });

        function drawFound() {
            cells.forEach((cell) => cell.classList.remove("is-found"));
            placed.forEach((item) => {
                if (!saved.found.includes(item.word)) return;
                (saved.cells[item.word] || item.cells).forEach((index) => cells[index].classList.add("is-found"));
            });
            list.replaceChildren(...theme.mots.map((word) => {
                const item = el("li", saved.found.includes(word) ? "is-found" : "", word);
                return item;
            }));
            message.textContent = `${saved.found.length} / ${theme.mots.length} mots trouvés`;
        }

        // Sélection : appuyer sur la première lettre, glisser jusqu'à la dernière (doigt ou souris).
        let start = null;
        let path = [];
        const lineBetween = (from, to) => {
            const r1 = Math.floor(from / size);
            const c1 = from % size;
            const r2 = Math.floor(to / size);
            const c2 = to % size;
            const dr = Math.sign(r2 - r1);
            const dc = Math.sign(c2 - c1);
            const length = Math.max(Math.abs(r2 - r1), Math.abs(c2 - c1));
            if (r1 !== r2 && c1 !== c2 && Math.abs(r2 - r1) !== Math.abs(c2 - c1)) return [from];
            return Array.from({ length: length + 1 }, (_, k) => (r1 + dr * k) * size + c1 + dc * k);
        };
        const cellAt = (event) => {
            const target = document.elementFromPoint(event.clientX, event.clientY);
            return target?.classList?.contains("meles-cell") ? Number(target.dataset.index) : null;
        };
        const paint = () => cells.forEach((cell, index) => cell.classList.toggle("is-selecting", path.includes(index)));
        board.addEventListener("pointerdown", (event) => {
            const index = cellAt(event);
            if (index === null) return;
            event.preventDefault();
            board.setPointerCapture?.(event.pointerId);
            start = index;
            path = [index];
            paint();
        });
        board.addEventListener("pointermove", (event) => {
            if (start === null) return;
            const index = cellAt(event);
            if (index === null) return;
            path = lineBetween(start, index);
            paint();
        });
        const release = () => {
            if (start === null) return;
            const letters = path.map((index) => grid[index]).join("");
            // Le mot est accepté où qu'il soit écrit dans la grille (même par hasard ailleurs).
            const match = path.length > 1 && placed.find((item) => !saved.found.includes(item.word)
                && (item.word === letters || item.word === [...letters].reverse().join("")));
            if (match) {
                saved.found.push(match.word);
                saved.cells[match.word] = path.slice();
                window.lenversHaptic?.(15);
                store.set(key, saved);
                if (saved.found.length === theme.mots.length) {
                    store.set(`meles-done-${today}`, true);
                    const stats = recordWin("meles");
                    window.clearInterval(tick);
                    toast(`Bravo, tous les mots trouvés en ${formatTime(saved.seconds)} !`, "success");
                    message.after(el("p", "jeux-next", `Série : ${stats.streak} jour${stats.streak > 1 ? "s" : ""}. Nouvelle grille demain.`));
                }
            }
            start = null;
            path = [];
            paint();
            drawFound();
        };
        board.addEventListener("pointerup", release);
        board.addEventListener("pointercancel", release);

        const tick = window.setInterval(() => {
            if (document.hidden || saved.found.length === theme.mots.length) return;
            saved.seconds += 1;
            timer.textContent = formatTime(saved.seconds);
            if (saved.seconds % 5 === 0) store.set(key, saved);
        }, 1000);
        cleanup = () => {
            window.clearInterval(tick);
            store.set(key, saved);
        };

        const bar = el("div", "jeux-bar");
        bar.append(el("p", "jeux-theme", `Thème du jour : ${theme.titre}`), timer);
        const layout = el("div", "meles-layout");
        layout.append(board, list);
        const rules = el("p", "jeux-help", "Appuyez sur la première lettre d’un mot puis glissez jusqu’à la dernière. Les mots peuvent être écrits dans tous les sens, même en diagonale ou à l’envers.");
        gameShell(GAMES[2], bar, rules, layout, message);
        drawFound();
    }

    // ═══ QUIZ DE L'ACTU ═══
    const STOP = new Set(["LE", "LA", "LES", "UN", "UNE", "DES", "DU", "DE", "ET", "EN", "AU", "AUX", "CE", "CES", "IL", "ELLE", "ILS", "ON", "QUI", "QUE", "QUOI", "POUR", "PAR", "SUR", "DANS", "AVEC", "SANS", "APRES", "AVANT", "COMMENT", "POURQUOI", "QUAND", "OU", "MAIS", "PLUS", "TOUT", "TOUS", "CETTE", "LEUR", "LEURS", "NOTRE", "VOTRE"]);
    function quizCandidates(title) {
        const tokens = title.split(/\s+/);
        return tokens
            .map((token, index) => ({ index, word: token.replace(/^[«"“(]+|[»"”),.:;!?…]+$/g, "") }))
            .filter(({ index, word }) => index > 0 && /^[A-ZÀÂÉÈÊÎÔÛÇ][\p{L}'’-]{3,}$/u.test(word) && !STOP.has(fold(word)) && !/[’']/.test(word.slice(0, 2)));
    }

    function makeQuiz() {
        const random = seededRandom(`quiz-${today}`);
        const since = Date.now() - 10 * 86400000;
        const pool = (typeof homeArticles !== "undefined" ? homeArticles : [])
            .filter((article) => article.titre && article.slug && (Date.parse(article.dateISO || article.date) || 0) >= since);
        const usable = pool.map((article) => ({ article, candidates: quizCandidates(article.titre) })).filter((item) => item.candidates.length);
        const allWords = [...new Set(usable.flatMap((item) => item.candidates.map((candidate) => candidate.word)))];
        const questions = [];
        for (const item of shuffle(usable, random)) {
            if (questions.length >= 5) break;
            const pick = item.candidates[Math.floor(random() * item.candidates.length)];
            const distractors = shuffle(allWords.filter((word) => fold(word) !== fold(pick.word) && !item.article.titre.includes(word)), random).slice(0, 2);
            if (distractors.length < 2) continue;
            const tokens = item.article.titre.split(/\s+/);
            const raw = tokens[pick.index];
            tokens[pick.index] = raw.replace(pick.word, "______");
            questions.push({ article: item.article, prompt: tokens.join(" "), answer: pick.word, options: shuffle([pick.word, ...distractors], random) });
        }
        return questions;
    }

    function renderQuiz() {
        const questions = makeQuiz();
        if (questions.length < 3) {
            gameShell(GAMES[3], el("p", "jeux-message", "Pas assez d’articles cette semaine pour composer le quiz. Revenez bientôt !"));
            return;
        }
        const key = `quiz-${today}`;
        const saved = store.get(key, { answers: [] });
        const box = el("div", "quiz-box");
        const progress = el("p", "jeux-timer");

        function draw() {
            const step = saved.answers.length;
            if (step >= questions.length) {
                const score = saved.answers.filter((answer, index) => answer === questions[index].answer).length;
                store.set(`quiz-done-${today}`, true);
                const stats = recordWin("quiz");
                const end = el("div", "quiz-end");
                end.append(el("p", "quiz-score", `${score} / ${questions.length}`),
                    el("p", "jeux-message", score === questions.length ? "Sans faute, vous suivez l’actu de près !" : score >= 3 ? "Bien joué ! Rattrapez les sujets manqués :" : "L’actu de la semaine vous a échappé ? Session de rattrapage :"));
                const list = el("ul", "quiz-review");
                questions.forEach((question, index) => {
                    const item = el("li", saved.answers[index] === question.answer ? "is-right" : "is-wrong");
                    const link = el("a", "", question.article.titre);
                    link.href = `article.html?slug=${encodeURIComponent(question.article.slug)}`;
                    item.append(el("span", "quiz-mark", saved.answers[index] === question.answer ? "✓" : "✗"), link);
                    list.append(item);
                });
                end.append(list, el("p", "jeux-next", `Série : ${stats.streak} jour${stats.streak > 1 ? "s" : ""}. Nouveau quiz demain.`));
                box.replaceChildren(end);
                progress.textContent = "Terminé";
                return;
            }
            const question = questions[step];
            progress.textContent = `Question ${step + 1} / ${questions.length}`;
            const card = el("div", "quiz-card");
            card.append(el("p", "quiz-label", `Quel mot manque dans ce titre (${question.article.categoryTitle || question.article.categorie || "actualité"}) ?`),
                el("p", "quiz-prompt", question.prompt));
            const options = el("div", "quiz-options");
            question.options.forEach((option) => {
                const button = el("button", "poll-option", option);
                button.type = "button";
                button.addEventListener("click", () => {
                    options.querySelectorAll("button").forEach((item) => {
                        item.disabled = true;
                        if (item.textContent === question.answer) item.classList.add("is-right");
                    });
                    if (option !== question.answer) button.classList.add("is-wrong");
                    window.lenversHaptic?.(option === question.answer ? 15 : [30, 50, 30]);
                    saved.answers.push(option);
                    store.set(key, saved);
                    const next = el("button", "end-btn is-solid", step + 1 < questions.length ? "Question suivante →" : "Voir mon score");
                    next.type = "button";
                    next.addEventListener("click", draw);
                    const read = el("a", "end-btn", "Lire l’article");
                    read.href = `article.html?slug=${encodeURIComponent(question.article.slug)}`;
                    const actions = el("div", "quiz-actions");
                    actions.append(next, read);
                    card.append(actions);
                    next.focus();
                });
                options.append(button);
            });
            card.append(options);
            box.replaceChildren(card);
        }
        cleanup = () => {};
        gameShell(GAMES[3], progress, box);
        draw();
    }

    // ── Navigation entre les jeux (#mot, #sudoku…) ──
    let cleanup = () => {};
    async function route() {
        cleanup();
        cleanup = () => {};
        const id = location.hash.slice(1);
        if (id === "quiz") await window.siteDataReady;
        if (id === "mot") renderMot();
        else if (id === "sudoku") renderSudoku();
        else if (id === "meles") renderMeles();
        else if (id === "quiz") renderQuiz();
        else renderHub();
    }
    window.addEventListener("hashchange", route);
    route();
})();
