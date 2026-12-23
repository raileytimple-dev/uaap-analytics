"""Import published scores and official awards for UAAP 76, 79-82.

Elimination dates and round-by-round ordering are unavailable in this import;
keep one 14-game regular season rather than inventing a dated schedule.
"""
import csv
import json
import re
from pathlib import Path
import import_history as history
from import_award_history import parse_awards


def build(season):
    folder = Path(f'data/s{season}')
    uploaded_sheets = season == 82 and (folder / 'official_box_score_rows.txt').exists()
    previous_config = json.loads((folder / 'season.json').read_text(encoding='utf-8')) if uploaded_sheets else {}
    text = history.men_section(history.wiki_text(season, False))
    games = history.elimination_games(text)
    assert len(games) == 56
    playoffs = history.playoff_games(text, season + 1937)
    games += sorted(playoffs, key=lambda game: game['when'])
    folder = Path(f'data/s{season}')
    folder.mkdir(exist_ok=True)
    rows, leaders = [], {}
    for gid, game in enumerate(games, 1):
        rows.append(dict(game_id=gid, date=game['when'].strftime('%m/%d/%y') if game.get('when') else '',
                         venue=game.get('venue', ''), team_a=game['team_a'], score_a=game['score_a'],
                         team_b=game['team_b'], score_b=game['score_b'], ot=int(game['ot'])))
        if game.get('leaders'):
            leaders[gid] = game['leaders']
    with (folder / 'games.csv').open('w', newline='', encoding='utf-8') as f:
        writer = csv.DictWriter(f, fieldnames=rows[0])
        writer.writeheader()
        writer.writerows(rows)
    awards = parse_awards(text)
    assert all(awards.get(key) for key in ('mvp', 'roy', 'mythical', 'finals_mvp')), season
    assert len(awards['mythical']) == 5, season
    config = dict(complete=True, limited=True, rounds=[14], elim_label='Regular Season', elimination_order_unknown=True,
                  source='Published historical UAAP results',
                  sources=[f'https://en.wikipedia.org/wiki/{history.SEASONS[season][1]}'],
                  awards=awards,
                  note='All elimination and playoff scores are available. Elimination dates, round-by-round order, complete rosters, player box scores and SP breakdowns still need source records.')
    if season == 76:
        config['playoffs'] = dict(final='f', rounds=[
            dict(name='Seeding playoffs', note='Battle for the No. 2 seed', series=[dict(id='seed2', teams=['DLSU','FEU'], seeds=['2','3'], rule='single', game_ids=[57])]),
            dict(name='Semifinals', note='Top two seeds are twice-to-beat', series=[
                dict(id='s1', teams=['NU','UST'], seeds=['1','4'], rule='ttb', game_ids=[58,60]),
                dict(id='s2', teams=['DLSU','FEU'], seeds=['2','3'], rule='ttb', game_ids=[59])]),
            dict(name='Finals', note='Best-of-three', series=[dict(id='f', teams=['W:s1','W:s2'], rule='bo3')])])
    if season == 82:
        config['playoff_label'] = 'Stepladder'
        config['playoffs'] = dict(final='f', rounds=[
            dict(name='First round', note='Single elimination', series=[dict(id='s1', teams=['UST','FEU'], seeds=['4','3'], rule='single')]),
            dict(name='Semifinals', note='UP is twice-to-beat', series=[dict(id='s2', teams=['UP','W:s1'], seeds=['2','4'], rule='ttb')]),
            dict(name='Finals', note='Ateneo advances directly after a 14-0 sweep', series=[dict(id='f', teams=['ADMU','W:s2'], seeds=['1','4'], rule='bo3')])])
    for name, data in [('season.json', config), ('game_leaders.json', leaders)]:
        if name == 'season.json' and uploaded_sheets:
            data = {**previous_config, **data}
        (folder / name).write_text(json.dumps(data, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
    if uploaded_sheets:
        from import_s82_box_scores import apply
        apply(folder)
    print(f'Season {season}: {len(rows)} games, {len(awards["mythical"])} Mythical Five selections')


if __name__ == '__main__':
    for season in (76,79,80,81,82):
        build(season)
