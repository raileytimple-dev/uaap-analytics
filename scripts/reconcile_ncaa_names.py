"""Match full names in cached official reports to existing NCAA player IDs.

Only unique, same-team, same-game initial/surname matches are accepted.
Source spelling aliases are resolved after matching, without changing stats IDs.
"""
import csv
import argparse
import json
import re
import unicodedata
from collections import defaultdict
from html import unescape
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def norm(value):
    return re.sub(r"[^a-z0-9]", "", unicodedata.normalize("NFKD", value).casefold())


def matches(short, full):
    if ". " not in short:
        return norm(short) == norm(full)
    initial, surname = short.split(". ", 1)
    words = re.sub(r"\b(?:Jr\.?|II|III|IV)\s*$", "", full, flags=re.I).strip()
    surname = re.sub(r"\s+\(#\d+\)$", "", surname)
    surname = re.sub(r"\b(?:Jr\.?|II|III|IV)\s*$", "", surname, flags=re.I).strip()
    return norm(words).endswith(norm(surname)) and norm(initial)[:1] == norm(words)[:1]


def collect():
    aliases = json.loads((ROOT / "data/ncaa_player_aliases.json").read_text(encoding="utf-8"))
    disambiguations = json.loads((ROOT / "data/ncaa_player_disambiguations.json").read_text(encoding="utf-8"))
    result = {}
    for folder in sorted((ROOT / "data").glob("ncaa*")):
        if not folder.is_dir():
            continue
        key = folder.name
        boxes = defaultdict(lambda: defaultdict(set))
        with (folder / "player_game_stats.csv").open(encoding="utf-8") as stream:
            for row in csv.DictReader(stream):
                source = row["player"]
                canonical = disambiguations.get(key, {}).get(f"{row['team']}|{source}|{row['jersey']}", source)
                canonical = aliases.get(key, {}).get(f"{row['team']}|{canonical}", canonical)
                boxes[int(row["game_id"])][row["team"]].add((source, f"{row['team']}|{canonical}"))
        names = defaultdict(lambda: defaultdict(set))
        for gid, teams in boxes.items():
            path = ROOT / "cache" / key / f"game_{gid}.html"
            if not path.exists():
                continue
            html = path.read_text(encoding="utf-8")
            fragments = re.split(r'<div[^>]+class="[^\"]*\bpbpa\b[^\"]*"', html)[1:]
            for fragment in fragments:
                logo = re.search(r'<img[^>]+/images/([^/"\s]+)\.png', fragment)
                strong = re.search(r'<strong[^>]*>(.*?)</strong>', fragment, re.S)
                if not logo or not strong:
                    continue
                team = {"UPHD": "UPHSD", "SSC-R": "SSCR"}.get(logo[1].upper(), logo[1].upper())
                full_names = [unescape(re.sub(r"<[^>]*>", "", strong[1])).strip()]
                substitution = re.search(r'\bSub:\s*([^<\n]+?)\s+for\s+([^<\n]+)', fragment)
                if substitution:
                    full_names.extend(unescape(name).strip() for name in substitution.groups())
                for full in full_names:
                    full = " ".join(full.split())
                    if len(full.split()) < 2 or re.match(r"^[A-Z]\. ", full):
                        continue
                    matched = {pid for short, pid in teams.get(team, []) if matches(short, full)}
                    if len(matched) == 1:
                        names[next(iter(matched))][full].add(gid)
        result[key] = {
            pid: {name: sorted(gids) for name, gids in variants.items()}
            for pid, variants in sorted(names.items())
        }
        players = set(pid for teams in boxes.values() for rows in teams.values() for _, pid in rows)
        print(key, "players", len(players), "names", len(names), "missing", ", ".join(sorted(players - names.keys())))
        for pid, variants in names.items():
            if len(variants) > 1:
                print("  variants", pid, {name: len(gids) for name, gids in variants.items()})
    return result


def write_names(observations):
    """Emit durable names plus source URLs, requiring review for conflicts."""
    review = json.loads((ROOT / "data/ncaa_player_name_review.json").read_text(encoding="utf-8"))
    old_roster = json.loads((ROOT / "data/ncaa100m/roster_names.json").read_text(encoding="utf-8"))
    result = {}
    for key, observed in observations.items():
        data = json.loads((ROOT / "site/data" / f"{key}.json").read_text(encoding="utf-8"))
        players = {p["id"] for stage in data["stages"].values() for p in stage["players"]}
        resolved = {}
        unresolved = []
        for pid in sorted(players):
            variants = observed.get(pid, {})
            reviewed = review.get(key, {}).get(pid)
            if reviewed:
                resolved[pid] = reviewed
            elif len(variants) == 1:
                name, gids = next(iter(variants.items()))
                resolved[pid] = {"full_name": name, "source":
                    f"https://ncaa.livestats.ph/tournaments/ncaa-season-{key[4:7]}-{'men-s' if key.endswith('m') else 'juniors'}?game_id={gids[0]}"}
            elif key == "ncaa100m":
                team, short = pid.split("|", 1)
                full = old_roster["id_names"].get(pid)
                if not full:
                    candidates = [name for name in old_roster["teams"][team] if matches(short, name)]
                    if len(candidates) == 1:
                        full = candidates[0]
                if full:
                    resolved[pid] = {"full_name": full, "source": old_roster["source"]}
            if pid not in resolved:
                unresolved.append(f"{key}/{pid}: {list(variants)}")
        if unresolved:
            raise ValueError("Review required:\n" + "\n".join(unresolved))
        result[key] = resolved
        print(f"Resolved {key}: {len(resolved)}/{len(players)} players")
    (ROOT / "data/ncaa_player_names.json").write_text(
        json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args()
    path = ROOT / "reports/ncaa-name-observations.json"
    if args.write:
        write_names(json.loads(path.read_text(encoding="utf-8")))
    else:
        path.write_text(json.dumps(collect(), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
