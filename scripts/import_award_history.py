"""Build sourced UAAP men's award history for Seasons 57-82.

Wikipedia source snapshots live in cache/ext/awards-*.txt. The generated
award-only records do not imply available schedules, box scores or SP totals.
"""
import json
import re
from pathlib import Path
from urllib.parse import quote
import import_history as history


def team(code):
    return {'ADM': 'ADMU', 'DLS': 'DLSU', 'UEA': 'UE', 'NUI': 'NU', 'UPD': 'UP'}.get(code) or history.team_code(code)


def athlete(body):
    parts = body.split('|')[1:]
    code = team(parts[0].strip())
    named = dict(part.split('=', 1) for part in parts[1:] if '=' in part)
    names = [named[key].strip() for key in ('athl', 'athl2') if named.get(key)]
    if not names:
        names = [next(part.strip() for part in parts[1:] if '=' not in part)]
    result = dict(full_name=' & '.join(history.plain(name) for name in names), team=code)
    if len(names) > 1:
        result['co_winners'] = names
    return result


def parse_awards(text):
    """Match complete award labels so Finals MVP never becomes season MVP."""
    text = history.men_section(text)
    awards = {}
    for label, key in [('Most Valuable Player', 'mvp'), ('Rookie of the Year', 'roy'),
                       ('Finals Most Valuable Player', 'finals_mvp')]:
        line = re.search(r"^\*\s*'''" + label + r"[': ]+([^\n]+)", text, re.M)
        if line:
            body = next(history.templates(line[1], 'UAAPathlete'), None)
            if body:
                awards[key] = athlete(body)
    mythical = re.search(r"^\*\s*'''Mythical (?:Team|Five)[^\n]*\n((?:\*\*[^\n]*\n)+)", text, re.M)
    if mythical:
        awards['mythical'] = [athlete(body) for body in history.templates(mythical[1], 'UAAPathlete')]
    return awards


def build():
    from import_early_seasons import build as build_early
    records = build_early()
    p = lambda name, code: dict(full_name=name, team=code)
    records.append(dict(season=64, awards=dict(
        mvp=p('Rich Alvarez', 'ADMU'), roy=p('Mark Cardona', 'DLSU'),
        mythical=[p('Enrico Villanueva','ADMU'),p('Rich Alvarez','ADMU'),p('Leo Avenido','FEU'),
                  p('Renren Ritualo','DLSU'),p('Froilan Baguion','NU')],
        finals_mvp=p('Renren Ritualo','DLSU')),
        champion='DLSU', runner_up='ADMU',
        sources=['https://www.philstar.com/palaro/2001/10/05/135767/uaap-mens-basketball-may-game-3-pa',
                 'https://en.wikipedia.org/wiki/UAAP_basketball_championships',
                 'https://goarchers-ifpza.wordpress.com/2009/06/18/green-archers-2001-uaap-season-recap/']))
    for season in range(65,83):
        separate = season in (71,72,73)
        path = Path(f'cache/ext/awards-{ "men" if separate else "wiki"}{season}.txt')
        title = (f"UAAP_Season_{season}_men's_basketball_tournament" if separate or season <= 68
                 else f'UAAP_Season_{season}_basketball_tournaments')
        if not path.exists():
            path.parent.mkdir(parents=True, exist_ok=True)
            history.fetch('https://en.wikipedia.org/w/index.php?title='+quote(title)+'&action=raw', str(path), False)
        text = path.read_text(encoding='utf-8')
        url = 'https://en.wikipedia.org/wiki/'+quote(title)
        awards = parse_awards(text)
        assert all(awards.get(key) for key in ('mvp','roy','mythical','finals_mvp')), (season, awards)
        assert len(awards['mythical']) == 5, season
        record = dict(season=season, awards=awards, sources=[url])
        # The men's finals infobox, when present, provides the series result.
        box = next(history.templates(text, 'Infobox PhilCollFinals'), None)
        if box:
            values = history.params(box)
            if all(values.get(key) for key in ('higherseed','lowerseed')) and all(
                    history.plain(values.get(side+'_series','')).isdigit() for side in ('higherseed','lowerseed')):
                teams = [team(history.plain(values[side])) for side in ('higherseed','lowerseed')]
                wins = [int(history.plain(values[side+'_series'])) for side in ('higherseed','lowerseed')]
                winner = wins.index(max(wins))
                record.update(champion=teams[winner], runner_up=teams[1-winner], series_wins=dict(zip(teams,wins)))
        champions = next(history.templates(history.men_section(text), 'UAAP champions'), None)
        if champions:
            record['champion'] = team(history.params(champions)['team'])
        if season == 67:
            record.update(champion='FEU', runner_up=None, series_wins=None,
                          note='La Salle won the played series 2-1; the title was later forfeited and awarded to FEU. Mark Cardona is listed as the Finals MVP originally awarded.')
        records.append(record)
    output = dict(league='UAAP', division="Men's", first_season=57, final_four_start=56,
                  final_four_source='https://en.wikipedia.org/wiki/UAAP_Final_Four', seasons=records)
    Path('site/data/uaap-award-history.json').write_text(json.dumps(output,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(f'Wrote {len(records)} seasons of verified award history')
    return records


if __name__ == '__main__':
    build()
