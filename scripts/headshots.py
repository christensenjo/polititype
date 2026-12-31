# /// script
# requires-python = ">=3.10"
# dependencies = ["opencv-python-headless>=4.9,<5", "numpy>=1.26"]
# ///
"""Regenerates public/headshots/<id>.webp, data/headshots.json and data/headshots-skipped.json.

    uv run scripts/headshots.py            # every person in data/people.json
    uv run scripts/headshots.py obama mao  # only these ids (others keep their entries)

Each person's photo is the Wikidata "image" (P18) of their Wikipedia article, taken from Wikimedia Commons only when
Commons' metadata gives a license this site can reuse: public domain, CC0, CC BY or CC BY-SA. Anything else, or a
missing license, is skipped and listed with the reason. The crop is a square around the largest detected face
(OpenCV's bundled Haar cascade); without a face it falls back to a top-biased square. Output is 192px WebP.
"""

from __future__ import annotations

import html
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
PEOPLE = ROOT / "data" / "people.json"
OUT_JSON = ROOT / "data" / "headshots.json"
SKIPPED_JSON = ROOT / "data" / "headshots-skipped.json"
OUT_DIR = ROOT / "public" / "headshots"
SIZE = 192
UA = "PolititypeHeadshots/1.0 (https://github.com/christensenjo/polititype; headshot sourcing script)"

# Exact English Wikipedia titles, so an ambiguous name ("Mike Johnson", "Suharto") never picks the wrong person.
TITLES = {
    "obama": "Barack Obama", "biden": "Joe Biden", "harris": "Kamala Harris", "hclinton": "Hillary Clinton",
    "bclinton": "Bill Clinton", "sanders": "Bernie Sanders", "aoc": "Alexandria Ocasio-Cortez",
    "warren": "Elizabeth Warren", "mamdani": "Zohran Mamdani", "omar": "Ilhan Omar", "khanna": "Ro Khanna",
    "newsom": "Gavin Newsom", "buttigieg": "Pete Buttigieg", "pritzker": "J. B. Pritzker", "jshapiro": "Josh Shapiro",
    "schumer": "Chuck Schumer", "pelosi": "Nancy Pelosi", "manchin": "Joe Manchin", "sinema": "Kyrsten Sinema",
    "fetterman": "John Fetterman", "stein": "Jill Stein", "cwest": "Cornel West", "trump": "Donald Trump",
    "vance": "JD Vance", "desantis": "Ron DeSantis", "rubio": "Marco Rubio", "romney": "Mitt Romney",
    "lcheney": "Liz Cheney", "dcheney": "Dick Cheney", "gwbush": "George W. Bush", "reagan": "Ronald Reagan",
    "pence": "Mike Pence", "haley": "Nikki Haley", "graham": "Lindsey Graham", "cruz": "Ted Cruz",
    "mjohnson": "Mike Johnson", "hawley": "Josh Hawley", "mtg": "Marjorie Taylor Greene", "massie": "Thomas Massie",
    "randpaul": "Rand Paul", "ronpaul": "Ron Paul", "ramaswamy": "Vivek Ramaswamy", "rfk": "Robert F. Kennedy Jr.",
    "gabbard": "Tulsi Gabbard", "bannon": "Steve Bannon", "tucker": "Tucker Carlson", "shapiro": "Ben Shapiro",
    "kirk": "Charlie Kirk", "fuentes": "Nick Fuentes", "musk": "Elon Musk", "thiel": "Peter Thiel",
    "rogan": "Joe Rogan", "piker": "Hasan Piker", "eklein": "Ezra Klein", "chomsky": "Noam Chomsky",
    "rufo": "Christopher Rufo", "yarvin": "Curtis Yarvin", "deneen": "Patrick Deneen",
    "vermeule": "Adrian Vermeule", "ahmari": "Sohrab Ahmari", "hazony": "Yoram Hazony",
    "mearsheimer": "John Mearsheimer", "andreessen": "Marc Andreessen", "kristol": "Bill Kristol",
    "dthompson": "Derek Thompson (journalist)",
    "fdr": "Franklin D. Roosevelt", "goldwater": "Barry Goldwater", "gaddafi": "Muammar Gaddafi",
    "nasser": "Gamal Abdel Nasser", "mao": "Mao Zedong", "deng": "Deng Xiaoping", "castro": "Fidel Castro",
    "guevara": "Che Guevara", "raulcastro": "Raúl Castro", "diazcanel": "Miguel Díaz-Canel",
    "batista": "Fulgencio Batista", "allende": "Salvador Allende", "pinochet": "Augusto Pinochet",
    "mosaddegh": "Mohammad Mosaddegh", "arbenz": "Jacobo Árbenz", "franco": "Francisco Franco",
    "suharto": "Suharto", "pahlavi": "Mohammad Reza Pahlavi", "lky": "Lee Kuan Yew",
    "adenauer": "Konrad Adenauer", "degaulle": "Charles de Gaulle", "thatcher": "Margaret Thatcher",
    "nehru": "Jawaharlal Nehru", "mandela": "Nelson Mandela", "tlaib": "Rashida Tlaib",
    "elsayed": "Abdul El-Sayed", "talarico": "James Talarico", "golden": "Jared Golden", "colby": "Elbridge Colby",
    "milei": "Javier Milei", "merkel": "Angela Merkel", "blair": "Tony Blair",
    "marx": "Karl Marx", "lenin": "Vladimir Lenin", "luxemburg": "Rosa Luxemburg", "debs": "Eugene V. Debs",
    "goldman": "Emma Goldman", "rothbard": "Murray Rothbard", "buckley": "William F. Buckley Jr.",
    "buchanan": "Pat Buchanan", "bryan": "William Jennings Bryan", "dubois": "W. E. B. Du Bois",
}

# Commons files to use instead of the Wikidata image, when that image does not show the face. Same license check.
FILES = {
    "adenauer": "Bundesarchiv B 145 Bild-F005630-0005, Konrad Adenauer.jpg",  # Wikidata's shows him looking down at a desk
}

# The license URL recorded for a public domain file whose Commons metadata gives none.
PD_MARK = "https://creativecommons.org/publicdomain/mark/1.0/"


def get_json(url: str, params: dict) -> dict:
    req = urllib.request.Request(f"{url}?{urllib.parse.urlencode(params)}", headers={"User-Agent": UA})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.load(r)
        except Exception:  # noqa: BLE001 - network hiccups and 429s: back off and retry
            time.sleep(2 * (attempt + 1))
    raise RuntimeError(f"request failed: {url}")


def get_bytes(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.read()
        except Exception:  # noqa: BLE001
            time.sleep(2 * (attempt + 1))
    raise RuntimeError(f"download failed: {url}")


def plain(s: str | None) -> str:
    """Commons metadata is HTML; keep only its text."""
    if not s:
        return ""
    s = re.sub(r"<[^>]+>", " ", s)
    s = re.sub(r"\s+", " ", html.unescape(s))
    return re.sub(r"\s*\[\s*\d+\s*\]", "", s).strip()  # footnote markers such as "[ 1 ]"


def wikidata_item(title: str) -> str | None:
    r = get_json("https://en.wikipedia.org/w/api.php", {
        "action": "query", "titles": title, "prop": "pageprops", "redirects": 1, "format": "json",
    })
    for page in r["query"]["pages"].values():
        return page.get("pageprops", {}).get("wikibase_item")
    return None


def p18(qid: str) -> str | None:
    r = get_json("https://www.wikidata.org/w/api.php", {
        "action": "wbgetclaims", "entity": qid, "property": "P18", "format": "json",
    })
    claims = r.get("claims", {}).get("P18", [])
    # A preferred-rank image wins, then the first normal one.
    claims.sort(key=lambda c: {"preferred": 0, "normal": 1}.get(c.get("rank"), 2))
    for c in claims:
        v = c.get("mainsnak", {}).get("datavalue", {}).get("value")
        if v:
            return v
    return None


def commons_info(filename: str) -> dict | None:
    r = get_json("https://commons.wikimedia.org/w/api.php", {
        "action": "query", "titles": f"File:{filename}", "prop": "imageinfo",
        "iiprop": "url|extmetadata|size", "iiurlwidth": 900, "format": "json",
    })
    for page in r["query"]["pages"].values():
        info = page.get("imageinfo")
        return info[0] if info else None
    return None


def license_of(meta: dict) -> tuple[str, str] | str:
    """(name, url) for an accepted license, or the reason it is refused."""
    get = lambda k: (meta.get(k) or {}).get("value", "")  # noqa: E731
    if get("NonFree").lower() in ("true", "1", "yes"):
        return "marked non-free on Commons"
    code = get("License").strip().lower()
    short = plain(get("LicenseShortName"))
    url = re.sub(r"^http://", "https://", get("LicenseUrl").strip())
    if not code and not short:
        return "no license in Commons metadata"
    if code in ("pd", "cc0") or code.startswith("pd-") or short.lower().startswith("public domain"):
        name = "CC0 1.0" if code == "cc0" else "Public domain"
        return name, url or (PD_MARK if name == "Public domain" else "https://creativecommons.org/publicdomain/zero/1.0/")
    if re.fullmatch(r"cc-by(-sa)?-\d\.\d(-[a-z]+)?", code):
        if not url:
            return f"{short or code} has no license URL"
        return short or code.upper(), url
    return f"license not in the allowed set (public domain, CC0, CC BY, CC BY-SA): {short or code}"


_cascade = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_default.xml")
_cascade_alt = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_alt2.xml")


def crop_square(img: np.ndarray) -> tuple[np.ndarray, bool]:
    """A square around the largest face, or a top-biased square when no face is found. Returns (crop, face_found)."""
    h, w = img.shape[:2]
    gray = cv2.equalizeHist(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY))
    faces = []
    # A strict pass first; then the alt2 cascade, which finds smaller or softer faces (a full-length photo, an old
    # print) with fewer false hits. A portrait's face is in its upper part, so a hit low in the frame (a tie, a hand)
    # is ignored.
    for cascade, neighbors, frac in ((_cascade, 6, 0.08), (_cascade_alt, 3, 0.03)):
        min_face = max(20, int(min(w, h) * frac))
        found = cascade.detectMultiScale(gray, scaleFactor=1.05, minNeighbors=neighbors, minSize=(min_face, min_face))
        faces = [f for f in found if f[1] + f[3] / 2 < h * 0.6]
        if faces:
            break
    if faces:
        x, y, fw, fh = max(faces, key=lambda f: f[2] * f[3])
        side = int(min(max(fw, fh) * 2.3, w, h))
        cx, cy = x + fw / 2, y + fh / 2 + fh * 0.12  # a little below the face center, to take in the chin and collar
        found = True
    else:
        side = min(w, h)
        cx, cy = w / 2, (side / 2 + h * 0.04) if h > w else h / 2
        found = False
    left = int(round(min(max(cx - side / 2, 0), w - side)))
    top = int(round(min(max(cy - side / 2, 0), h - side)))
    return img[top:top + side, left:left + side], found


def process(pid: str, label: str) -> dict:
    title = TITLES.get(pid, label)
    qid = wikidata_item(title)
    if not qid:
        return {"skip": f"no Wikidata item for the Wikipedia article “{title}”"}
    filename = FILES.get(pid) or p18(qid)
    if not filename:
        return {"skip": f"Wikidata {qid} has no image (P18)"}
    info = commons_info(filename)
    if not info:
        return {"skip": f"Commons has no file info for {filename}"}
    meta = info.get("extmetadata", {})
    lic = license_of(meta)
    if isinstance(lic, str):
        return {"skip": lic, "source": info.get("descriptionurl")}
    artist = plain((meta.get("Artist") or {}).get("value")) or "Unknown author"
    # Commons' "Attribution" field is the uploader's requested credit line when they gave one.
    attribution = plain((meta.get("Attribution") or {}).get("value")) or artist
    raw = get_bytes(info.get("thumburl") or info["url"])
    img = cv2.imdecode(np.frombuffer(raw, np.uint8), cv2.IMREAD_COLOR)
    if img is None:
        return {"skip": f"could not decode {filename}"}
    crop, face = crop_square(img)
    out = cv2.resize(crop, (SIZE, SIZE), interpolation=cv2.INTER_AREA)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    cv2.imwrite(str(OUT_DIR / f"{pid}.webp"), out, [cv2.IMWRITE_WEBP_QUALITY, 82])
    name, url = lic
    return {"photo": {
        "file": f"/headshots/{pid}.webp",
        "source": info["descriptionurl"],
        "title": filename.replace("_", " "),
        "author": artist[:300],
        "attribution": attribution[:300],
        "license": name,
        "licenseUrl": url,
        "wikidata": qid,
        "faceCrop": face,
    }}


def main() -> None:
    sys.stdout.reconfigure(line_buffering=True)
    people = json.loads(PEOPLE.read_text())
    only = set(sys.argv[1:])
    photos: dict = json.loads(OUT_JSON.read_text())["photos"] if only and OUT_JSON.exists() else {}
    skipped: dict = json.loads(SKIPPED_JSON.read_text())["skipped"] if only and SKIPPED_JSON.exists() else {}
    for p in people:
        pid = p["id"]
        if only and pid not in only:
            continue
        photos.pop(pid, None)
        skipped.pop(pid, None)
        r = process(pid, p["label"])
        if "photo" in r:
            photos[pid] = r["photo"]
            print(f"ok   {pid:12} {r['photo']['license']:16} face={r['photo']['faceCrop']}  {r['photo']['title']}")
        else:
            skipped[pid] = {"label": p["label"], "reason": r["skip"], **({"source": r["source"]} if r.get("source") else {})}
            (OUT_DIR / f"{pid}.webp").unlink(missing_ok=True)
            print(f"SKIP {pid:12} {r['skip']}")
        time.sleep(0.4)
    order = [p["id"] for p in people]
    photos = {k: photos[k] for k in order if k in photos}
    skipped = {k: skipped[k] for k in order if k in skipped}
    OUT_JSON.write_text(json.dumps({
        "$comment": "Headshots for data/people.json, from Wikimedia Commons under free licenses. Written by scripts/headshots.py; checked by tests/headshots.rs. faceCrop: false means the crop fell back to a top-biased square.",
        "photos": photos,
    }, ensure_ascii=False, indent=2) + "\n")
    SKIPPED_JSON.write_text(json.dumps({
        "$comment": "People with no usable headshot, and why. Written by scripts/headshots.py. They show an initials avatar.",
        "skipped": skipped,
    }, ensure_ascii=False, indent=2) + "\n")
    print(f"{len(photos)} photos, {len(skipped)} skipped")


if __name__ == "__main__":
    main()
