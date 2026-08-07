const gameList = document.getElementById("gameList");
const loaderEl = document.getElementById("js-preloader");
const loadMoreGamesBtn = document.getElementById("loadMoreBtn");
const statTotal = document.getElementById("statTotal");
const statGenres = document.getElementById("statGenres");
const statPlatforms = document.getElementById("statPlatforms");
const assistantForm = document.getElementById("assistantForm");
const assistantInput = document.getElementById("assistantInput");
const assistantLog = document.getElementById("assistantLog");

const PAGE_SIZE = 20;

// OpenGameDB (https://github.com/karlforshaw/opengamedb) — a CSV database of
// real games with real cover art. Each file is one platform. We skip
// pc.csv and steam.csv since they're 40MB+ and would be far too slow to
// fetch and parse in a browser; everything else is fair game.
const RAW_BASE = "https://raw.githubusercontent.com/karlforshaw/opengamedb/master";
const PLATFORM_FILES = [
    ["nintendo_entertainment_system.csv", "NES"],
    ["super_nintendo_entertainment_system.csv", "SNES"],
    ["nintendo_64.csv", "Nintendo 64"],
    ["gamecube.csv", "GameCube"],
    ["wii.csv", "Wii"],
    ["wii_u.csv", "Wii U"],
    ["nintendo_switch.csv", "Nintendo Switch"],
    ["nintendo_3ds.csv", "Nintendo 3DS"],
    ["nintendo_ds.csv", "Nintendo DS"],
    ["game_boy.csv", "Game Boy"],
    ["game_boy_color.csv", "Game Boy Color"],
    ["game_boy_advance.csv", "Game Boy Advance"],
    ["playstation.csv", "PlayStation"],
    ["playstation_2.csv", "PlayStation 2"],
    ["playstation_3.csv", "PlayStation 3"],
    ["playstation_portable.csv", "PSP"],
    ["playstation_vita.csv", "PS Vita"],
    ["xbox.csv", "Xbox"],
    ["dreamcast.csv", "Dreamcast"],
    ["sega_cd.csv", "Sega CD"],
    ["sega_saturn.csv", "Sega Saturn"],
    ["mega_drive.csv", "Mega Drive"],
    ["master_system.csv", "Master System"],
    ["game_gear.csv", "Game Gear"],
    ["arcade.csv", "Arcade"],
    ["atari_2600.csv", "Atari 2600"],
    ["atari_5200.csv", "Atari 5200"],
    ["atari_7800.csv", "Atari 7800"],
    ["atari_8-bit_family.csv", "Atari 8-bit"],
    ["32x.csv", "32X"],
    ["turbografx-16.csv", "TurboGrafx-16"],
];

let ALL_GAMES = [];
let displayedGames = [];
let currentIndex = 0;

// --- CSV parsing -----------------------------------------------------
// Minimal RFC4180-ish parser: handles quoted fields, embedded commas,
// escaped quotes (""), and quoted multi-line fields (descriptions wrap).
function parseCSV(text) {
    const rows = [];
    let field = "", row = [], inQuotes = false;
    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (inQuotes) {
            if (c === '"') {
                if (text[i + 1] === '"') { field += '"'; i++; }
                else { inQuotes = false; }
            } else {
                field += c;
            }
        } else if (c === '"') {
            inQuotes = true;
        } else if (c === ",") {
            row.push(field); field = "";
        } else if (c === "\n") {
            row.push(field); field = "";
            rows.push(row); row = [];
        } else if (c === "\r") {
            // ignore, \n handles the line break
        } else {
            field += c;
        }
    }
    if (field.length || row.length) { row.push(field); rows.push(row); }
    return rows.filter(r => r.length >= 5 && r[0].trim().length);
}

// Columns per OpenGameDB row: name, released, rating(0-5), metascore, genre, description, image_url
function rowToGame(row, platformName) {
    const [name, released, rating, , genre, , image] = row;
    return {
        name: (name || "Untitled").trim(),
        released: (released || "").trim(),
        rating: parseFloat(rating),
        genre: (genre || "").trim(),
        image: (image || "").trim(),
        platform: platformName,
    };
}

async function fetchPlatform([file, platformName]) {
    try {
        const res = await fetch(`${RAW_BASE}/${file}`);
        if (!res.ok) throw new Error(`${file}: ${res.status}`);
        const text = await res.text();
        return parseCSV(text).map(row => rowToGame(row, platformName));
    } catch (err) {
        console.warn(`Gamify: skipping ${file}`, err);
        return [];
    }
}

// Every genre gets a deterministic accent color derived from its name, so
// unfamiliar genre strings (this dataset has hundreds of them) still get a
// consistent, distinct glow instead of falling back to one flat default.
const GENRE_COLORS = {
    Action: "#ff5470",
    Adventure: "#4dd9c0",
    "Role-Playing": "#a78bfa",
    RPG: "#a78bfa",
    Strategy: "#60a5fa",
    Shooter: "#fb923c",
    Sports: "#34d399",
    Racing: "#facc15",
    Puzzle: "#f472b6",
    Platformer: "#38bdf8",
    Simulation: "#94a3b8",
    Horror: "#dc4b4b",
    Fighting: "#f87171",
    Survival: "#a3e635",
    Sandbox: "#c084fc",
};

function hashColor(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
    const hue = hash % 360;
    return `hsl(${hue}, 70%, 62%)`;
}

const getPrimaryGenre = (genreStr) => {
    if (!genreStr) return "Unknown";
    // OpenGameDB separates sub-genres with " - " or " » "
    const parts = genreStr.split(/\s[-»]\s/).map(s => s.trim()).filter(Boolean);
    return parts[0] || "Unknown";
};

const getAccent = (genre) => GENRE_COLORS[genre] || hashColor(genre);

const FALLBACK_IMG = "https://placehold.co/460x300/1b1d20/8a8f98?text=No+Image";

const formatDate = (released) => {
    if (!released) return "TBA";
    const d = new Date(released);
    if (Number.isNaN(d.getTime())) return released;
    return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
};

function renderGames(games) {
    const html = games.map(game => {
        const primaryGenre = getPrimaryGenre(game.genre);
        const accent = getAccent(primaryGenre);
        const ratingDisplay = Number.isFinite(game.rating) ? game.rating.toFixed(1) : "—";
        const img = game.image || FALLBACK_IMG;
        return `
        <article class="game-card" style="--card-accent:${accent}">
          <div class="game-media">
            <img
              src="${img}"
              alt="${game.name}"
              loading="lazy"
              onerror="this.onerror=null;this.src='${FALLBACK_IMG}';">
            <div class="media-scrim"></div>
            <span class="genre-pill">${primaryGenre}</span>
            <span class="rating-badge"><i class="fa-solid fa-star"></i>${ratingDisplay}</span>
          </div>
          <div class="game-body">
            <h3 class="game-title">${game.name}</h3>
            <p class="game-platforms">${game.platform}</p>
            <p class="game-date"><i class="fa-regular fa-calendar"></i> ${formatDate(game.released)}</p>
          </div>
        </article>
        `;
    }).join("");
    gameList.insertAdjacentHTML("beforeend", html);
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
        genres.add(getPrimaryGenre(g.genre));
        platforms.add(g.platform);
    });
    statTotal.textContent = ALL_GAMES.length.toLocaleString();
    statGenres.textContent = genres.size;
    statPlatforms.textContent = platforms.size;
}

function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

function renderNextPage() {
    const nextBatch = displayedGames.slice(currentIndex, currentIndex + PAGE_SIZE);
    renderGames(nextBatch);
    currentIndex += nextBatch.length;
    loadMoreGamesBtn.classList.toggle("hidden", currentIndex >= displayedGames.length);
}

// --- Ask the shelf: a tiny chat assistant for filtering by genre --------
// Words that carry no genre/platform meaning on their own — stripped so
// "give me all action games in the latest version" boils down to "action".
const STOPWORDS = new Set([
    "show", "me", "my", "all", "give", "find", "get", "some", "any", "please",
    "want", "need", "list", "games", "game", "gimme", "pull", "up", "with",
    "the", "a", "an", "in", "on", "of", "for", "to", "and", "or",
    "latest", "newest", "recent", "new", "version", "versions",
    "top", "best", "some", "please"
]);

function tokenizeQuery(text) {
    return text
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter(Boolean)
        .filter(tok => !STOPWORDS.has(tok));
}

function gameHaystack(game) {
    return `${game.genre} ${game.platform} ${game.name}`.toLowerCase();
}

function gameSortTime(game) {
    const d = new Date(game.released);
    return Number.isNaN(d.getTime()) ? -Infinity : d.getTime();
}

function sortByLatest(games) {
    return [...games].sort((a, b) => gameSortTime(b) - gameSortTime(a));
}

function matchGames(tokens) {
    // Require every meaningful token to appear somewhere in genre/platform/name.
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
        renderMessage("No matches", `Nothing in the library matched "${label}". Try a broader term like action, rpg, racing, or platformer.`);
        loadMoreGamesBtn.classList.add("hidden");
        return;
    }
    renderNextPage();
}

function handleAssistantQuery(raw) {
    const query = raw.trim();
    if (!query) return;
    addMessage(query, "user");

    const tokens = tokenizeQuery(query);

    if (!tokens.length || /^(reset|clear|all games|show everything)$/i.test(query)) {
        applyResults(shuffle([...ALL_GAMES]), "all games");
        addMessage(`Showing the full library again — ${ALL_GAMES.length.toLocaleString()} games.`, "bot");
        return;
    }

    let matches = sortByLatest(matchGames(tokens));

    if (!matches.length) {
        addMessage(`I couldn't find anything for "${query}". Try a genre like action, rpg, racing, adventure, or platformer.`, "bot");
        return;
    }

    applyResults(matches, query);
    addMessage(`Found ${matches.length.toLocaleString()} game${matches.length === 1 ? "" : "s"} for "${query}" — showing the newest releases first.`, "bot");
}

async function init() {
    loaderEl.classList.remove("loaded");
    const results = await Promise.all(PLATFORM_FILES.map(fetchPlatform));
    ALL_GAMES = shuffle(results.flat().filter(g => g.name && g.name !== "Untitled"));
    displayedGames = ALL_GAMES;

    loaderEl.classList.add("loaded");

    if (!ALL_GAMES.length) {
        renderMessage(
            "Couldn't load the game library",
            "OpenGameDB on GitHub might be unreachable right now. Check your connection and refresh to try again."
        );
        addMessage("The library didn't load, so I've got nothing to search yet. Refresh the page to try again.", "bot");
        return;
    }

    updateStats();
    renderNextPage();
    addMessage(`Loaded ${ALL_GAMES.length.toLocaleString()} games across ${new Set(ALL_GAMES.map(g => g.platform)).size} platforms. Ask me for a genre — e.g. "action" or "racing" — to see the newest matches.`, "bot");
}

init();

loadMoreGamesBtn.addEventListener("click", () => {
    if (currentIndex < displayedGames.length) {
        renderNextPage();
    }
});

assistantForm.addEventListener("submit", (e) => {
    e.preventDefault();
    handleAssistantQuery(assistantInput.value);
    assistantInput.value = "";
});
