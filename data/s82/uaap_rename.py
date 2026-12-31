"""
UAAP stat-sheet auto-renamer  (v2 — with manual fix mode)
---------------------------------------------------------
Reads each UAAP "Official Game Statistics" image in a folder and renames it to:

    {ROUND}_G{gameNo}-{loser}vs{winner}

    Round: games 1-28 -> R1, 29-56 -> R2, 57+ -> F4
    Winner is always the SECOND team in the name.

Flow:
    1. Shows a PREVIEW of every auto-detected rename. Nothing changes yet.
    2. You type 'yes' to apply them.
    3. For any image it COULDN'T read, it opens the image on screen and lets
       you type the teams yourself, then renames it too.

HOW TO USE
    Put this file in the SAME folder as your images, then run:  python uaap_rename.py
"""

import os
import re
import sys
import shutil

try:
    import pytesseract
    from PIL import Image
except ImportError:
    print("Missing packages. Run this once:  pip install pytesseract pillow")
    sys.exit(1)

# --- Windows: find Tesseract even if it isn't on PATH ---
if not shutil.which("tesseract"):
    for p in (r"C:\Program Files\Tesseract-OCR\tesseract.exe",
              r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe"):
        if os.path.exists(p):
            pytesseract.pytesseract.tesseract_cmd = p
            break
    else:
        print("Tesseract OCR is not installed. Install it first (see the chat steps).")
        sys.exit(1)

TEAMS = ["ADMU", "DLSU", "UST", "UE", "UP", "FEU", "NU", "ADU"]
IMG_EXT = (".jpg", ".jpeg", ".png", ".webp")

GAME_RE = re.compile(r"Game\s*No[:\.\s]*([0-9]{1,3})", re.I)
PAIR_RE = re.compile(
    r"(?<![A-Z])(" + "|".join(TEAMS) + r")(?![A-Z])[\s.]+([0-9]{2,3})[^\n]*QUARTER SCORING",
    re.I,
)
TOTALS_RE = re.compile(r"Totals[:\.\s]+200[:\.]00[\[\s]+([0-9]{2,3})")
BLOCK_RE = re.compile(r"(?<![A-Z])(" + "|".join(TEAMS) + r")(?![A-Z])[\s.]+[0-9]{2,3}", re.I)
FNAME_GAME_RE = re.compile(r"[Gg]\s*([0-9]{1,3})")


def round_tag(game):
    return "R1" if game <= 28 else "R2" if game <= 56 else "F4"


def parse(path):
    """Return (basename_or_None, game_or_None, reason_or_None)."""
    txt = pytesseract.image_to_string(Image.open(path))

    gm = GAME_RE.search(txt)
    game = int(gm.group(1)) if gm else None

    pairs = [(t.upper(), int(s)) for t, s in PAIR_RE.findall(txt)]
    if len(pairs) < 2:
        order = [m.upper() for m in BLOCK_RE.findall(txt)]
        totals = TOTALS_RE.findall(txt)
        if len(order) >= 2 and len(totals) >= 2:
            pairs = [(order[0], int(totals[0])), (order[1], int(totals[1]))]

    if game is None:
        return None, None, "no 'Game No' found"
    if len(pairs) < 2:
        return None, game, "could not read both teams/scores"

    (t1, s1), (t2, s2) = pairs[0], pairs[1]
    if s1 == s2:
        return None, game, "scores tied in OCR (check manually)"
    winner, loser = (t1, t2) if s1 > s2 else (t2, t1)
    return f"{round_tag(game)}_G{game}-{loser}vs{winner}", game, None


def unique_name(folder, base, ext, current, used):
    name = base + ext
    n = 2
    while name.lower() in used or (name != current and os.path.exists(os.path.join(folder, name))):
        name = f"{base}_{n}{ext}"
        n += 1
    used.add(name.lower())
    return name


def read_teams(prompt):
    """Ask user for two team codes (loser first, winner second). Returns (loser, winner) or None."""
    while True:
        raw = input(prompt).strip()
        if raw == "":
            return None
        codes = [c.upper() for c in re.split(r"[\s,]*vs[\s,]*|[\s,]+", raw, flags=re.I) if c]
        codes = [c for c in codes if c in TEAMS]
        if len(codes) == 2:
            return codes[0], codes[1]
        print("   Please type exactly two valid codes, loser first. e.g.  UE UST")
        print("   Valid codes:", ", ".join(TEAMS))


def main():
    folder = os.path.dirname(os.path.abspath(__file__))
    files = sorted(f for f in os.listdir(folder)
                   if f.lower().endswith(IMG_EXT) and f != os.path.basename(__file__))
    if not files:
        print("No images found in this folder.")
        return

    planned, skipped, used = [], [], set()
    for f in files:
        base, game, reason = parse(os.path.join(folder, f))
        if reason:
            skipped.append((f, game, reason))
            continue
        ext = os.path.splitext(f)[1].lower()
        name = unique_name(folder, base, ext, f, used)
        planned.append((f, name))

    print("\n=== PREVIEW (nothing renamed yet) ===")
    for old, new in planned:
        print(f"  {old}  ->  {new}")
    if skipped:
        print("\n--- COULD NOT READ (you'll fix these next) ---")
        for old, _, reason in skipped:
            print(f"  {old}   [{reason}]")
    print(f"\n{len(planned)} auto, {len(skipped)} to fix by hand.")

    if planned and input("\nType 'yes' to apply the auto-renames: ").strip().lower() == "yes":
        for old, new in planned:
            if old != new:
                os.rename(os.path.join(folder, old), os.path.join(folder, new))
        print(f"Renamed {sum(1 for o, n in planned if o != n)} files.")
    elif planned:
        print("Auto-renames cancelled.")

    # --- manual fix pass for the skipped ones ---
    if skipped:
        print("\n=== FIX-BY-HAND ===")
        print("For each image I'll open it on screen. Type the two teams, LOSER first,")
        print("then the WINNER (e.g.  UE UST).  Press Enter alone to leave one unchanged.\n")
        for old, game, _ in skipped:
            path = os.path.join(folder, old)
            try:
                os.startfile(path)   # opens the image in your default viewer (Windows)
            except Exception:
                pass
            if game is None:
                m = FNAME_GAME_RE.search(old)
                if m:
                    game = int(m.group(1))
                else:
                    g = input(f"{old}: what's the game number? ").strip()
                    if not g.isdigit():
                        print("   Skipped.")
                        continue
                    game = int(g)
            teams = read_teams(f"{old}  (game {game}, {round_tag(game)}): loser winner > ")
            if not teams:
                print("   Left unchanged.")
                continue
            loser, winner = teams
            ext = os.path.splitext(old)[1].lower()
            new = unique_name(folder, f"{round_tag(game)}_G{game}-{loser}vs{winner}", ext, old, used)
            os.rename(path, os.path.join(folder, new))
            print(f"   -> {new}")

    print("\nAll done.")


if __name__ == "__main__":
    main()