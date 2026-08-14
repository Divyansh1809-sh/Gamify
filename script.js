const gameList = document.getElementById("gameList");
const loaderEl = document.getElementById("js-preloader");
const loadMoreGamesBtn = document.getElementById("loadMoreBtn");
const loadMoreLabel = document.getElementById("loadMoreLabel");
const statTotal = document.getElementById("statTotal");
const statGenres = document.getElementById("statGenres");
const statPlatforms = document.getElementById("statPlatforms");
const topbarCount = document.getElementById("topbarCount");
const marqueeTrack = document.getElementById("marqueeTrack");
const assistantForm = document.getElementById("assistantForm");
const assistantInput = document.getElementById("assistantInput");
const assistantLog = document.getElementById("assistantLog");
const cursorDot = document.getElementById("cursorDot");
const soundToggle = document.getElementById("soundToggle");

const PAGE_SIZE = 20;

// Local dataset — see games-data.js. Curated from a Steam games export:
// real titles, real cover art, real review-derived ratings, prices, and
// genres. Loaded straight from a <script> tag (window.GAMES_DATA), so the
// site works instantly and offline, with no network fetch or API key.
let ALL_GAMES = [];
let displayedGames = [];
let currentIndex = 0;

// Every genre gets a deterministic accent color derived from its name, so
// any genre tag in the dataset still gets a consistent, distinct glow
// instead of falling back to one flat default.
const GENRE_COLORS = {
    Action: "#ff5470",
    Adventure: "#4dd9c0",
    RPG: "#a78bfa",
    Strategy: "#60a5fa",
    Shooter: "#fb923c",
    Sports: "#34d399",
    Racing: "#facc15",
    Casual: "#f472b6",
    Indie: "#38bdf8",
    Simulation: "#94a3b8",
    "Massively Multiplayer": "#dc4b4b",
    "Free To Play": "#4ade80",
    "Early Access": "#fca5a5",
    "Design & Illustration": "#c084fc",
    "Animation & Modeling": "#f0abfc",
    "Audio Production": "#fbbf24",
    "Video Production": "#fb7185",
    "Game Development": "#818cf8",
    "Software Training": "#93c5fd",
    Utilities: "#a3e635",
};

function hashColor(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
    const hue = hash % 360;
    return `hsl(${hue}, 70%, 62%)`;
}

const getPrimaryGenre = (game) => game.genre || "Unknown";
const getAccent = (genre) => GENRE_COLORS[genre] || hashColor(genre);

const FALLBACK_IMG = "https://placehold.co/460x300/1b1d20/8a8f98?text=No+Image";

const formatDate = (released) => {
    if (!released) return "TBA";
    const d = new Date(released);
    if (Number.isNaN(d.getTime())) return released;
    return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
};

const formatPrice = (game) => {
    if (game.priceStatus === "free" || !game.price) return "Free";
    return `$${game.price.toFixed(2)}`;
};

// Prefer the review-derived user rating; fall back to Metacritic (out of
// 100, scaled to 5) for the rare game with no user rating at all.
const displayRating = (game) => {
    if (typeof game.rating === "number") return game.rating.toFixed(1);
    if (typeof game.metacritic === "number") return (game.metacritic / 20).toFixed(1);
    return "—";
};

/* -------------------------------------------------------------------- */
/* Sound engine — a couple of synthesized blips via Web Audio, so the    */
/* shelf has a tiny bit of tactile feedback with zero external assets.  */
/* -------------------------------------------------------------------- */
const SoundEngine = (() => {
    let ctx = null;
    let master = null;
    let enabled = localStorage.getItem("gamify-sound") !== "off";
    let lastHoverAt = 0;

    function ensureContext() {
        if (ctx) return ctx;
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        ctx = new AudioCtx();
        master = ctx.createGain();
        master.gain.value = 0.16;
        master.connect(ctx.destination);
        return ctx;
    }

    function blip({ freqFrom, freqTo, duration, type = "sine", gain = 1 }) {
        if (!enabled) return;
        const audioCtx = ensureContext();
        if (!audioCtx) return;
        if (audioCtx.state === "suspended") audioCtx.resume();

        const osc = audioCtx.createOscillator();
        const gainNode = audioCtx.createGain();
        const now = audioCtx.currentTime;

        osc.type = type;
        osc.frequency.setValueAtTime(freqFrom, now);
        osc.frequency.exponentialRampToValueAtTime(Math.max(freqTo, 1), now + duration);

        gainNode.gain.setValueAtTime(0.0001, now);
        gainNode.gain.exponentialRampToValueAtTime(gain, now + 0.008);
        gainNode.gain.exponentialRampToValueAtTime(0.0001, now + duration);

        osc.connect(gainNode);
        gainNode.connect(master);
        osc.start(now);
        osc.stop(now + duration + 0.02);
    }

    return {
        hover() {
            const now = performance.now();
            if (now - lastHoverAt < 55) return; // throttle rapid card-to-card hovers
            lastHoverAt = now;
            blip({ freqFrom: 720, freqTo: 1180, duration: 0.07, type: "sine", gain: 0.5 });
        },
        click() {
            blip({ freqFrom: 260, freqTo: 90, duration: 0.09, type: "triangle", gain: 0.7 });
        },
        toggleOn() {
            blip({ freqFrom: 500, freqTo: 900, duration: 0.09, type: "sine", gain: 0.6 });
        },
        isEnabled() {
            return enabled;
        },
        setEnabled(value) {
            enabled = value;
            localStorage.setItem("gamify-sound", value ? "on" : "off");
            if (value) ensureContext();
        },
        unlock() {
            ensureContext();
            if (ctx && ctx.state === "suspended") ctx.resume();
        },
    };
})();

function initSoundToggle() {
    const setUI = () => {
        const on = SoundEngine.isEnabled();
        soundToggle.setAttribute("aria-pressed", String(on));
        soundToggle.querySelector("span").textContent = on ? "SOUND" : "MUTED";
    };
    setUI();

    soundToggle.addEventListener("click", () => {
        const next = !SoundEngine.isEnabled();
        SoundEngine.setEnabled(next);
        setUI();
        if (next) SoundEngine.toggleOn();
    });

    // Browsers require a user gesture before audio can play — unlock on
    // the very first interaction anywhere on the page.
    const unlock = () => {
        SoundEngine.unlock();
        window.removeEventListener("pointerdown", unlock);
        window.removeEventListener("keydown", unlock);
    };
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
}

/* -------------------------------------------------------------------- */
/* Custom cursor                                                        */
/* -------------------------------------------------------------------- */
function initCursor() {
    if (window.matchMedia("(hover: none), (pointer: coarse)").matches) return;

    let targetX = -100, targetY = -100, x = -100, y = -100;

    window.addEventListener("pointermove", (e) => {
        targetX = e.clientX;
        targetY = e.clientY;
    });

    function raf() {
        x += (targetX - x) * 0.35;
        y += (targetY - y) * 0.35;
        cursorDot.style.transform = `translate(${x}px, ${y}px)`;
        requestAnimationFrame(raf);
    }
    requestAnimationFrame(raf);

    document.addEventListener("mouseover", (e) => {
        const card = e.target.closest(".game-card");
        const control = e.target.closest("button, input, .assistant-form");
        cursorDot.classList.remove("grow", "ring");
        if (card) {
            cursorDot.classList.add("grow");
        } else if (control) {
            cursorDot.classList.add("ring");
        }
    });

    document.addEventListener("mouseout", (e) => {
        const stillOverInteractive = e.relatedTarget && e.relatedTarget.closest &&
            e.relatedTarget.closest(".game-card, button, input, .assistant-form");
        if (!stillOverInteractive) cursorDot.classList.remove("grow", "ring");
    });
}

/* -------------------------------------------------------------------- */
/* Scroll reveal for grid cards                                         */
/* -------------------------------------------------------------------- */
let revealObserver = null;
function initRevealObserver() {
    if (revealObserver) return revealObserver;
    revealObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (entry.isIntersecting) {
                entry.target.classList.add("in-view");
                revealObserver.unobserve(entry.target);
            }
        });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.05 });
    return revealObserver;
}

/* -------------------------------------------------------------------- */
/* Rendering                                                             */
/* -------------------------------------------------------------------- */
function renderGames(games) {
    const html = games.map(game => {
        const primaryGenre = getPrimaryGenre(game);
        const accent = getAccent(primaryGenre);
        const img = game.image || FALLBACK_IMG;
        return `
        <article class="game-card" style="--card-accent:${accent}" tabindex="0">
          <div class="game-media">
            <img
              src="${img}"
              alt="${game.name}"
              loading="lazy"
              onerror="this.onerror=null;this.src='${FALLBACK_IMG}';">
            <div class="card-accent-wash"></div>
            <div class="media-scrim"></div>
            <span class="genre-pill">${primaryGenre}</span>
            <span class="price-badge">${formatPrice(game)}</span>
            <span class="rating-badge"><i class="fa-solid fa-star"></i>${displayRating(game)}</span>
            <div class="game-body">
              <h3 class="game-title">${game.name}</h3>
              <p class="game-platforms">${game.developer ? `${game.developer} · ` : ""}${game.platform}</p>
            </div>
          </div>
        </article>
        `;
    }).join("");
    gameList.insertAdjacentHTML("beforeend", html);

    const observer = initRevealObserver();
    const cards = gameList.querySelectorAll(".game-card:not(.in-view)");
    cards.forEach(card => {
        observer.observe(card);
        card.addEventListener("pointerenter", () => SoundEngine.hover());
    });
}

function renderMessage(title, body) {
    gameList.innerHTML = `
      <div class="empty-state">
        <i class="fa-solid fa-triangle-exclamation"></i>
        <h3>${title}</h3>
        <p>${body}</p>
      </div>
    `;
}

function updateStats() {
    const genres = new Set();
    const platforms = new Set();
    ALL_GAMES.forEach(g => {
        genres.add(getPrimaryGenre(g));
        g.platform.split(",").forEach(p => platforms.add(p.trim()));
    });
    statTotal.textContent = ALL_GAMES.length.toLocaleString();
    statGenres.textContent = genres.size;
    statPlatforms.textContent = platforms.size;
    topbarCount.textContent = `${ALL_GAMES.length.toLocaleString()} titles`;
}

function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

function updateLoadMoreLabel() {
    const remaining = displayedGames.length - currentIndex;
    const nextBatch = Math.min(PAGE_SIZE, remaining);
    loadMoreLabel.textContent = remaining > PAGE_SIZE
        ? `Load ${nextBatch} more — ${(remaining - nextBatch).toLocaleString()} left`
        : `Load ${nextBatch} more`;
}

function renderNextPage() {
    const nextBatch = displayedGames.slice(currentIndex, currentIndex + PAGE_SIZE);
    renderGames(nextBatch);
    currentIndex += nextBatch.length;
    loadMoreGamesBtn.classList.toggle("hidden", currentIndex >= displayedGames.length);
    if (currentIndex < displayedGames.length) updateLoadMoreLabel();
}

/* -------------------------------------------------------------------- */
/* Genre marquee — built from the real dataset, most common genres first */
/* -------------------------------------------------------------------- */
function initMarquee() {
    const counts = new Map();
    ALL_GAMES.forEach(g => {
        const genre = getPrimaryGenre(g);
        counts.set(genre, (counts.get(genre) || 0) + 1);
    });
    const topGenres = [...counts.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 12)
        .map(([genre]) => genre);

    const itemsHtml = topGenres.map(g => `<span>${g}</span>`).join("");
    // duplicate the sequence so the -50% translateX loop is seamless
    marqueeTrack.innerHTML = itemsHtml + itemsHtml;
}

/* -------------------------------------------------------------------- */
/* Ask the shelf: a tiny chat assistant for filtering the library -----
/* -------------------------------------------------------------------- */
// Words that carry no genre/platform/developer meaning on their own — so
// "give me all free action games" boils down to "free action".
const STOPWORDS = new Set([
    "show", "me", "my", "all", "give", "find", "get", "some", "any", "please",
    "want", "need", "list", "games", "game", "gimme", "pull", "up", "with",
    "the", "a", "an", "in", "on", "of", "for", "to", "and", "or",
    "latest", "newest", "recent", "new", "version", "versions",
    "top", "best", "please"
]);

function tokenizeQuery(text) {
    return text
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter(Boolean)
        .filter(tok => !STOPWORDS.has(tok));
}

function gameHaystack(game) {
    return [game.name, game.genres.join(" "), game.platform, game.developer, game.publisher, game.priceStatus]
        .join(" ")
        .toLowerCase();
}

function gameSortTime(game) {
    const d = new Date(game.released);
    return Number.isNaN(d.getTime()) ? -Infinity : d.getTime();
}

function sortByLatest(games) {
    return [...games].sort((a, b) => gameSortTime(b) - gameSortTime(a));
}

function matchGames(tokens) {
    // Require every meaningful token to appear somewhere in name/genre/
    // platform/developer/publisher/price status.
    return ALL_GAMES.filter(game => {
        const haystack = gameHaystack(game);
        return tokens.every(tok => haystack.includes(tok));
    });
}

function addMessage(text, who) {
    const div = document.createElement("div");
    div.className = `msg msg-${who}`;
    div.textContent = text;
    assistantLog.appendChild(div);
    assistantLog.scrollTop = assistantLog.scrollHeight;
}

function applyResults(games, label) {
    displayedGames = games;
    currentIndex = 0;
    gameList.innerHTML = "";
    if (!games.length) {
        renderMessage("No matches", `Nothing in the library matched "${label}". Try a broader term like action, rpg, racing, free, or indie.`);
        loadMoreGamesBtn.classList.add("hidden");
        return;
    }
    renderNextPage();
}

function handleAssistantQuery(raw) {
    const query = raw.trim();
    if (!query) return;
    addMessage(query, "user");
    SoundEngine.click();

    const tokens = tokenizeQuery(query);

    if (!tokens.length || /^(reset|clear|all games|show everything)$/i.test(query)) {
        applyResults(shuffle([...ALL_GAMES]), "all games");
        addMessage(`Showing the full library again — ${ALL_GAMES.length.toLocaleString()} games.`, "bot");
        return;
    }

    let matches = sortByLatest(matchGames(tokens));

    if (!matches.length) {
        addMessage(`I couldn't find anything for "${query}". Try a genre like action, rpg, racing, adventure, or indie — or "free" for free-to-play.`, "bot");
        return;
    }

    applyResults(matches, query);
    addMessage(`Found ${matches.length.toLocaleString()} game${matches.length === 1 ? "" : "s"} for "${query}" — showing the newest releases first.`, "bot");
}

/* -------------------------------------------------------------------- */
/* Init                                                                  */
/* -------------------------------------------------------------------- */
function init() {
    initSoundToggle();
    initCursor();

    const source = typeof GAMES_DATA !== "undefined" ? GAMES_DATA : [];
    ALL_GAMES = shuffle([...source]);
    displayedGames = ALL_GAMES;

    // Tiny delay so the preloader doesn't just flash — the data is already
    // local, so there's no real network wait to cover for.
    setTimeout(() => {
        loaderEl.classList.add("loaded");

        if (!ALL_GAMES.length) {
            renderMessage(
                "Couldn't load the game library",
                "games-data.js didn't provide any games. Make sure it's included before script.js and rebuild the dataset."
            );
            addMessage("The library didn't load, so I've got nothing to search yet.", "bot");
            return;
        }

        updateStats();
        initMarquee();
        renderNextPage();
        addMessage(`Loaded ${ALL_GAMES.length.toLocaleString()} games across ${new Set(ALL_GAMES.map(g => g.genre)).size} genres. Ask me for a genre, developer, or "free" — e.g. "action" or "free indie" — to see the newest matches.`, "bot");
    }, 550);
}

init();

loadMoreGamesBtn.addEventListener("click", () => {
    SoundEngine.click();
    if (currentIndex < displayedGames.length) {
        renderNextPage();
    }
});

assistantForm.addEventListener("submit", (e) => {
    e.preventDefault();
    handleAssistantQuery(assistantInput.value);
    assistantInput.value = "";
});
