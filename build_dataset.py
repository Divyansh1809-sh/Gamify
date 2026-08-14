import zipfile, csv, io, ast, json, re
from datetime import datetime

SRC = "/mnt/user-data/uploads/archive__2_.zip"
BAD_GENRE_KEYWORDS = {"sexual content", "nudity", "hentai", "nsfw"}

def safe_list(s):
    if not s:
        return []
    try:
        v = ast.literal_eval(s)
    except Exception:
        return []
    if not isinstance(v, list):
        return []
    out = []
    for x in v:
        if isinstance(x, dict):
            val = str(x.get("description") or x.get("name") or "").strip()
        else:
            val = str(x).strip()
        if val:
            out.append(val)
    return out

def clean_text(s, limit=180):
    if not s:
        return ""
    s = re.sub(r"\s+", " ", s).strip()
    if len(s) > limit:
        s = s[:limit].rsplit(" ", 1)[0] + "…"
    return s

def parse_num(s, cast=float, default=0):
    try:
        return cast(s)
    except (ValueError, TypeError):
        return default

z = zipfile.ZipFile(SRC)
rows_out = []

with z.open("steam_games.csv") as f:
    reader = csv.reader(io.TextIOWrapper(f, encoding="utf-8", errors="replace"))
    header = next(reader)
    idx = {h: i for i, h in enumerate(header)}

    for row in reader:
        try:
            name = row[idx["name"]].strip()
            image = row[idx["header_image"]].strip()
            genres = safe_list(row[idx["genres"]])
            if not name or not image or not genres:
                continue

            genre_lower = {g.lower() for g in genres}
            if genre_lower & BAD_GENRE_KEYWORDS:
                continue

            positive = parse_num(row[idx["positive"]], int, 0)
            negative = parse_num(row[idx["negative"]], int, 0)
            total_reviews = positive + negative
            if total_reviews < 10:
                continue

            metacritic = parse_num(row[idx["metacritic_score"]], int, 0)
            price = parse_num(row[idx["price"]], float, 0.0)
            price_status = row[idx["price_status"]].strip() or ("free" if price == 0 else "paid")
            release_date = row[idx["release_date"]].strip()

            plats = []
            if row[idx["windows"]].strip().lower() == "true":
                plats.append("Windows")
            if row[idx["mac"]].strip().lower() == "true":
                plats.append("Mac")
            if row[idx["linux"]].strip().lower() == "true":
                plats.append("Linux")
            if not plats:
                plats = ["Windows"]

            rating = round((positive / total_reviews) * 5, 1) if total_reviews else None
            developers = safe_list(row[idx["developers"]])
            publishers = safe_list(row[idx["publishers"]])

            rows_out.append({
                "name": name,
                "released": release_date,
                "rating": rating,
                "metacritic": metacritic if metacritic > 0 else None,
                "genre": genres[0],
                "genres": genres[:4],
                "platform": ", ".join(plats),
                "price": price,
                "priceStatus": price_status,
                "reviewCount": total_reviews,
                "developer": developers[0] if developers else "",
                "publisher": publishers[0] if publishers else "",
                "description": clean_text(row[idx["short_description"]]),
                "image": image,
            })
        except IndexError:
            continue

print("qualifying rows:", len(rows_out))

rows_out.sort(key=lambda g: g["reviewCount"], reverse=True)
TOP_N = 18000
final = rows_out[:TOP_N]
print("final rows:", len(final))

with open("/home/claude/games-data.js", "w", encoding="utf-8") as out:
    out.write("// Gamify local dataset — sourced from a Steam games export (steam_games.csv).\n")
    out.write("// Curated: games with 10+ reviews, valid cover art, and at least one genre tag.\n")
    out.write(f"// {len(final)} games, sorted by review count.\n")
    out.write("const GAMES_DATA = ")
    json.dump(final, out, ensure_ascii=False, separators=(",", ":"))
    out.write(";\n")

import os
print("file size MB:", os.path.getsize("/home/claude/games-data.js") / 1e6)
