"""Resolve NCAA careers without linking different players by initials alone."""
import json
import re
import unicodedata
from collections import defaultdict
from functools import lru_cache
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


@lru_cache(maxsize=1)
def player_history_ids():
    names = json.loads((ROOT / "data/ncaa_player_names.json").read_text(encoding="utf-8"))
    reviewed = json.loads((ROOT / "data/ncaa_history_links.json").read_text(encoding="utf-8"))["links"]
    parents = {(key, pid): (key, pid) for key, players in names.items() for pid in players}

    def find(node):
        while parents[node] != node:
            parents[node] = parents[parents[node]]
            node = parents[node]
        return node

    def join(nodes):
        nodes = list(nodes)
        roots = {find(node) for node in nodes}
        if len(roots) < 2:
            return
        members = [node for node in parents if find(node) in roots]
        keys = [key for key, _ in members]
        if len(set(key[-1] for key in keys)) > 1 or len(set(keys)) != len(keys):
            raise ValueError(f"Conflicting NCAA career link: {members}")
        for root in roots:
            parents[root] = nodes[0]
        parents[nodes[0]] = nodes[0]

    by_name = defaultdict(list)
    for key, players in names.items():
        for pid, entry in players.items():
            name = re.sub(r"[^a-z0-9]", "", unicodedata.normalize("NFKD", entry["full_name"]).casefold())
            by_name[(key[-1], name)].append((key, pid))
    for nodes in by_name.values():
        # Ambiguous same-season names need an explicit decision.
        if len({key for key, _ in nodes}) == len(nodes):
            join(nodes)
    for entry in reviewed:
        join(entry["ids"].items())
    groups = defaultdict(dict)
    for key, pid in parents:
        groups[find((key, pid))][key[4:7]] = pid
    return {node: groups[find(node)] for node in parents}
