"""Downloads the Pinoy Basketball Miscellany UAAP men's roster posts and saves rows (team, no, name, pos, ht, yr, school) to research/rosters/s<N>.json."""
import html, json, re, sys, urllib.request
from pathlib import Path
ROOT = Path(__file__).parents[1]
URLS = {72: "2025/07", 73: "2025/07", 74: "2025/07", 75: "2025/07", 76: "2025/07", 88: "2025/09", 77: "2025/08", 78: "2025/09", 79: "2025/09", 80: "2025/09", 81: "2026/01", 82: "2026/01", 84: "2026/01", 85: "2026/02", 86: "2026/02", 87: "2026/02"}
TEAM = re.compile(r"(ADAMSON|ATENEO|LA SALLE|DE LA SALLE|FAR EASTERN|NATIONAL UNIVERSITY|UNIVERSITY OF THE EAST|UNIVESITY OF THE PHIL|UNIVERSITY OF THE PHIL|SANTO TOMAS)", re.I)
CODE = [("ADAMSON", "ADU"), ("ATENEO", "ADMU"), ("LA SALLE", "DLSU"), ("FAR EASTERN", "FEU"), ("NATIONAL", "NU"), ("EAST", "UE"), ("PHIL", "UP"), ("SANTO", "UST")]
def code(t):
    t = t.upper()
    return next((c for k, c in CODE if k in t), None)
def clean(x):
    return html.unescape(re.sub(r"<[^>]+>", "", x)).replace("\xa0", " ").strip()
for s in [int(a) for a in sys.argv[1:]] or URLS:
    u = f"https://pinoybasketballmiscellany.blogspot.com/{URLS[s]}/uaap-season-{s}-mens-basketball-rosters.html"
    h = urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0"}), timeout=30).read().decode("utf-8", "replace")
    h = h[h.find("post-body"):]
    parts = re.split(r"(?=<tr[ >])", h)
    ORDER = ["ADU", "ADMU", "DLSU", "FEU", "NU", "UE", "UP", "UST"]
    idx = -1; rows = []
    for p in parts:
        if not p.startswith("<tr"): continue
        cells = [clean(c) for c in re.findall(r"<td[^>]*>(.*?)(?=</td>|<td|$)", p, re.S)]
        if len(cells) >= 6 and cells[1].upper() in ("PLAYERS", "PLAYER"):
            idx += 1; continue
        if idx < 0 or idx > 7 or len(cells) < 6 or not cells[1]: continue
        rows.append([ORDER[idx]] + cells[:6])
    json.dump(rows, open(ROOT / f"research/rosters/s{s}.json", "w", encoding="utf-8"), ensure_ascii=False, indent=0)
    from collections import Counter
    print(s, len(rows), dict(Counter(r[0] for r in rows)))
