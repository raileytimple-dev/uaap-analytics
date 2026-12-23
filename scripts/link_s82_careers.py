"""Join verified Season 82 men's players to their later UAAP player cards.

Run after importing box scores and before building site data. These are identity
links only: they do not infer class years or eligibility from the canceled S83.
"""

import csv
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

# S82 player ID, then season:number/team/player ID. Only players with an actual
# box-score appearance in both seasons are included.
LINKS = """
UST|S. Concepcion;84:UST|S. Concepcion
UST|C. Cansino;84:UP|C. Cansino;85:UP|C. Cansino;86:UP|C. Cansino
UST|M. Nonoy;84:DLSU|M. Nonoy;85:DLSU|M. Nonoy;86:DLSU|M. Nonoy
UST|M. Pangilinan;84:UST|M. Pangilinan;85:UST|M. Pangilinan;86:UST|M. Pangilinan;87:UST|M. Pangilinan
UST|D. Cuajao;84:DLSU|D. Cuajao
UST|D. Ando;84:UST|A. Ando
UE|H. Pagsanjan;84:UE|K. Pagsanjan;85:UE|H. Pagsanjan
UE|A. Sawat;84:UE|A. Sawat;85:UE|A. Sawat;86:UE|A. Sawat
UE|J. Antiporda;84:UE|J. Antiporda;85:UE|F. Antiporda
UE|J. Cruz;84:UE|Jem Cruz
UP|R. Rivero;84:UP|R. Rivero
UP|N. Webb;84:UP|N. Webb
UP|J. Spencer;84:UP|J. Spencer;85:UP|J. Spencer
FEU|L. Gonzales;84:FEU|L. Gonzales;85:FEU|L. Gonzales;86:FEU|L. Gonzales
FEU|P. Tchuente;84:FEU|P. Kamdem Tchuente;85:FEU|P. Tchuente
FEU|X. Torres;84:FEU|X. Torres;85:FEU|X. Torres;86:FEU|X. Torres
FEU|D. Celzo;84:FEU|D. Celzo;85:FEU|D. Celzo
FEU|R. Alforque;84:FEU|R. Alforque;85:FEU|R. Alforque;86:FEU|R. Alforque;87:FEU|R. Alforque
ADMU|A. Kouame;84:ADMU|A. Kouame;85:ADMU|A. Kouame
ADMU|S. Belangel;84:ADMU|S. Belangel
ADMU|G. Mamuyac;84:ADMU|G. Mamuyac
ADMU|T. Tio;84:ADMU|T. Tio
ADMU|M. Daves;84:ADMU|M. Daves;85:ADMU|M. Daves
ADMU|J. Credo;84:ADMU|J. Credo;86:ADMU|J. Credo
ADMU|B. Andrade;84:ADMU|B. Andrade;85:ADMU|B. Andrade
ADU|L. Douanga;84:ADU|L. Douanga;85:ADU|L. Douanga
ADU|A. Manlapaz;85:ADU|A. Manlapaz
ADU|A. Flowers;85:ADU|A. Flowers
ADU|J. Lastimosa;84:ADU|J. Lastimosa;85:ADU|J. Lastimosa;86:ADU|J. Lastimosa
ADU|V. Magbuhos;84:ADU|V. Magbuhos;85:ADU|V. Magbuhos;86:ADU|V. Magbuhos
ADU|P. Zaldivar;84:ADU|P. Zaldivar
ADU|J. Yerro;84:ADU|J. Yerro;85:ADU|J. Yerro;86:ADU|J. Yerro;87:ADU|J. Yerro
ADU|J. Sabandal;84:ADU|J. Sabandal;85:ADU|J. Sabandal;86:ADU|J. Sabandal
NU|I. Gaye;84:NU|I. Gaye
NU|J. Clemente;84:NU|J. Clemente;85:NU|J. Clemente
NU|E. Joson;84:NU|E. Joson
NU|S. Ildefonso;84:NU|S. Ildefonso
NU|D. Ildefonso;84:ADMU|D. Ildefonso;85:ADMU|D. Ildefonso
NU|R. Minerva;84:NU|R. Minerva;85:NU|R. Minerva
NU|J. Tibayan;84:NU|J. Tibayan;85:NU|J. Tibayan
NU|P. Yu;84:NU|P. Yu;85:NU|P. Yu;86:NU|P. Yu;87:NU|P. Yu
UE|A. Beltran;84:UE|A. Beltran;85:UE|A. Beltran
DLSU|J. Baltazar;84:DLSU|J. Baltazar
DLSU|K. Lojera;84:DLSU|K. Lojera
DLSU|J. Manuel;84:DLSU|J. Manuel;85:DLSU|J. Manuel;86:DLSU|J. Manuel
DLSU|R. Cu;84:DLSU|R. Cu
DLSU|J. Cagulangan;84:UP|J. Cagulangan;85:UP|J. Cagulangan;86:UP|J. Cagulangan;87:UP|J. Cagulangan
NU|J. Galinato;84:NU|J. Galinato;85:NU|J. Galinato;86:NU|J. Galinato
ADMU|G. Chiu;84:ADMU|G. Chiu;85:ADMU|G. Chiu;86:ADMU|G. Chiu
FEU|J. Tempra;84:FEU|J. Tempra;85:FEU|J. Tempra;86:FEU|J. Tempra
NU|M. Malonzo;84:NU|M. Malonzo;85:NU|M. Malonzo;86:NU|M. Malonzo
UE|L. Lorenzana;84:UE|L. Lorenzana
DLSU|F. Escandor;84:DLSU|F. Escandor;85:DLSU|F. Escandor;86:DLSU|F. Escandor
DLSU|D. Lim;84:DLSU|D. Lim
"""


def appearances(season):
    with (ROOT / f"data/s{season}/player_game_stats.csv").open(newline="", encoding="utf-8") as file:
        return {f"{r['team']}|{r['player']}" for r in csv.DictReader(file) if r['dnp'].lower() == 'false'}


def main():
    names_path = ROOT / 'data/uaap_player_names.json'
    careers_path = ROOT / 'data/uaap_careers.json'
    names = json.loads(names_path.read_text(encoding='utf-8'))
    careers = json.loads(careers_path.read_text(encoding='utf-8'))
    appearances_by_season = {s: appearances(s) for s in [82, 84, 85, 86, 87]}
    assigned = {}
    added = 0
    extended = 0
    skipped = []
    for line in LINKS.strip().splitlines():
        s82, *parts = line.split(';')
        ids = {82: s82}
        ids.update((int(part.split(':', 1)[0]), part.split(':', 1)[1]) for part in parts)
        if s82 not in appearances_by_season[82]:
            raise ValueError(f'No appearance: S82 {s82}')
        for season, player_id in list(ids.items()):
            if player_id not in appearances_by_season[season]:
                skipped.append((season, player_id))
                del ids[season]
                continue
            key = (season, player_id)
            if key in assigned and assigned[key] != s82:
                raise ValueError(f'Duplicate identity: {key}')
            assigned[key] = s82
        existing = [career for career in careers if any(
            n in career['played'] and career.get('ids', {}).get(str(n), career['id']) == player_id
            for n, player_id in ids.items())]
        if len(existing) > 1:
            raise ValueError(f'Multiple existing careers for {s82}: {existing}')
        canonical = next((names.get(str(n), {}).get(player_id) for n, player_id in ids.items()
                          if n > 82 and names.get(str(n), {}).get(player_id)), None)
        if not canonical:
            raise ValueError(f'No later canonical name: {s82}')
        if existing:
            career = existing[0]
            if not career.get('history_only') and 82 not in career['played']:
                # Keep documented eligibility timelines intact. A new S82 link
                # cannot be inserted into a researched timeline automatically.
                raise ValueError(f'Career timeline needs manual review: {s82}')
            career['played'] = sorted(set(career['played']) | set(ids))
            career.setdefault('ids', {}).update({str(n): player_id for n, player_id in ids.items()
                                                if player_id != career['id']})
            career['full_name'] = canonical
            extended += 1
        else:
            careers.append({'id': s82, 'full_name': canonical, 'played': sorted(ids),
                            'ids': {str(n): player_id for n, player_id in ids.items() if player_id != s82},
                            'history_only': True})
            added += 1
        names.setdefault('82', {})[s82] = canonical
    # A career can have one ID per season; other entries must not claim any of
    # these appearances, including via their default ID.
    for season, player_id in assigned:
        matches = [career for career in careers if season in career['played'] and
                   career.get('ids', {}).get(str(season), career['id']) == player_id]
        if len(matches) != 1:
            raise ValueError(f'Conflicting careers: S{season} {player_id}: {matches}')
    names_path.write_text(json.dumps(names, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    careers_path.write_text(json.dumps(careers, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'Linked {len(LINKS.strip().splitlines())} S82 players; {added} new careers, {extended} extended careers')
    print(f'Skipped {len(skipped)} unavailable season/ID pairs: {skipped}')


if __name__ == '__main__':
    main()
