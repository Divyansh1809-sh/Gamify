# Gamify — Game Database Website

A dark-themed website that pulls real games — real cover art, ratings, and
genres — from [OpenGameDB](https://github.com/karlforshaw/opengamedb), a
CSV-based, no-API-key-required game database on GitHub. Displayed in a
responsive grid with a "Load More" button for pagination.

## Files

- `index.html` — page structure
- `style.css` — theme (dark, teal/pink accents, genre-colored card glow)
- `script.js` — fetches & parses OpenGameDB CSVs, renders game cards
- `games-data.js` — an old local/offline dataset of ~12,500 synthetic games,
  kept in the repo but no longer loaded by `index.html`
- `env.js` / `prod_env.js` — leftover from an earlier RAWG API version, no
  longer used (see "Why OpenGameDB" below)

## Setup

Just open `index.html` in a browser, or serve the folder with any static
server (e.g. `npx serve .`). No API key, no build step — `script.js` fetches
CSV files straight from GitHub at `raw.githubusercontent.com` in the
browser.

## Why OpenGameDB (and not RAWG)

The site briefly used the RAWG API for real game data, but RAWG's API has
been intermittently unreachable. OpenGameDB is a community-maintained set of
plain CSV files on GitHub — one file per platform — with no key, rate limit,
or backend required. `script.js` fetches a curated list of platform CSVs
(skipping `pc.csv` and `steam.csv`, which are 40MB+ and would be far too
slow to pull into a browser), parses them client-side, and renders whatever
loads successfully.

Each CSV row is: `name, released, rating (0–5), metascore, genre,
description, image_url`. `image_url` is real box art/wallpaper, mostly
hosted on LaunchBox or Amazon.

## Ideas if you want to extend it

- Add a search bar that filters the loaded games by name.
- Add a platform filter (checkbox per `PLATFORM_FILES` entry in `script.js`).
- Surface each game's `description` field — currently parsed but unused —
  in a modal or expandable card.
- Cache the fetched CSVs in `localStorage`/IndexedDB so repeat visits don't
  re-download ~29 files.

Let me know if you'd like any of these added — happy to build them in.
