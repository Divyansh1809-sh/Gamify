# Gamify — Game Database Website

A dark, grid-driven website (in the spirit of phantom.land) that browses a
curated library of real Steam games — real cover art, prices,
review-derived ratings, and genres — entirely from a local dataset.
Games sit in a dense hairline grid; hovering a card brings it from
grayscale to full color, slides its title up, and plays a tiny
synthesized "tick" sound. A custom cursor and a genre marquee ride along
with it. A "Load More" button paginates the grid, and a terminal-styled
"Ask the shelf" assistant filters by genre, developer, or price.

Sound is on by default (muteable via the speaker icon top-right) and is
generated entirely with the Web Audio API — no audio files, so it works
offline like everything else. Browsers require a user gesture before
audio can play, so the first click/tap on the page unlocks it.

## Files

- `index.html` — page structure
- `style.css` — theme (dark, teal/pink accents, genre-colored card glow)
- `games-data.js` — the dataset: 18,000 Steam games, curated and trimmed
  from a full Steam export (`steam_games.csv`, ~137k titles). Loaded via a
  `<script>` tag before `script.js`, so `window.GAMES_DATA` is ready
  immediately — no fetch, no API key, works offline.
- `script.js` — reads `GAMES_DATA`, renders game cards, and runs the "Ask
  the shelf" assistant that filters the library by whatever you type
- `env.js` / `prod_env.js` — leftover from an earlier RAWG API version, no
  longer used

## Setup

Just open `index.html` in a browser, or serve the folder with any static
server (e.g. `npx serve .`). No API key, no build step, no network calls —
`games-data.js` is loaded straight from disk.

## About the dataset

`games-data.js` was built from a Steam games export (`steam_games.csv`,
~137,000 titles with metadata like reviews, price, genres, and cover art).
It was filtered down to 18,000 games that:

- have a name, cover image, and at least one genre tag
- have 10+ total reviews (cuts out asset-flip noise and empty listings)
- don't carry adult-content tags (kept the library general-audience)

and sorted by total review count, so the most-reviewed (generally most
recognizable) games are first before the initial shuffle. Each entry has:
`name`, `released`, `rating` (0–5, derived from the positive/negative review
split), `metacritic` (when available), `genre` (primary) and `genres` (up
to 4), `platform` (Windows/Mac/Linux), `price` and `priceStatus`,
`reviewCount`, `developer`, `publisher`, `description`, and `image`.

To regenerate it from a fresh Steam export, see `build_dataset.py` (not
included in the deployed site) — it streams the CSV, filters, and writes
the JSON literal that `games-data.js` assigns to `GAMES_DATA`.

## Ideas if you want to extend it

- Add a dedicated platform filter (checkboxes for Windows/Mac/Linux).
- Surface each game's `description` field in a modal or expandable card.
- Add a price range or "under $10" filter to the assistant.
- Sort toggle (top-rated vs. newest vs. most-reviewed) for the main grid.

Let me know if you'd like any of these added — happy to build them in.
