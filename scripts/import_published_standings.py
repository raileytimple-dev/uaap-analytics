"""Import published UAAP men's standings when full game logs are unavailable."""
import json
import re
from pathlib import Path
import import_history as history
from import_award_history import team
from historical_playoffs import postseason
from historical_matchups import elimination_matchups
from historical_team_logs import early_matchups
from historical_wikipedia import season_article, complete_standings_fields


def build():
    awards = json.loads(Path('site/data/uaap-award-history.json').read_text(encoding='utf-8'))
    for record in awards['seasons']:
        season = record['season']
        if season < 64:
            continue  # The early importer handles incomplete tables and older championship formats.
        folder = Path(f'data/s{season}')
        if (folder / 'games.csv').exists():
            continue
        text,article_sources = season_article(season)
        text = history.men_section(text)
        body = next(history.templates(text, '#invoke:Sports table'))
        values = history.params(body)
        ordered = sorted((int(key[4:]), value.strip()) for key, value in values.items() if re.fullmatch(r'team\d+', key))
        rows = []
        for rank, code in ordered:
            wins, losses = int(values[f'win_{code}']), int(values[f'loss_{code}'])
            rows.append(dict(rank=rank, team=team(code), w=wins, l=losses, gp=wins+losses,
                             pct=round(wins/(wins+losses),3), pf=None, pa=None, diff=None, streak=None,
                             gb='—' if rank == 1 else str((rows[0]['w']-wins+losses-rows[0]['l'])/2).removesuffix('.0')))
        assert len(rows) in (7,8), season
        assert sum(row['w'] for row in rows) == sum(row['l'] for row in rows), season
        complete_standings_fields(rows, values)
        sources = list(dict.fromkeys([*article_sources,*record['sources']]))
        playoff_games, bracket = postseason(text, season)
        regular_games,head_to_head=elimination_matchups(text,season)
        regular_games,head_to_head,extra_sources=early_matchups(regular_games,head_to_head,season,rows)
        sources.extend(extra_sources)
        expected=sum(row['gp'] for row in rows)//2
        note = f'Published standings, playoff scores and official awards are available. {len(regular_games)} of {expected} elimination game scores have been imported; missing dates, player box scores and SP values remain unavailable.'
        if any(not game['date'] for game in playoff_games):
            note += ' Some playoff dates are unavailable in the source.'
        if any(game.get('source_note') for game in playoff_games):
            note += ' A conflicting summary score is resolved using the detailed game box.'
        if season in (66,67,68):
            note += ' Standings reproduce the source table before the later La Salle forfeitures; they are not a recomputation of the adjusted records.'
        if record.get('note'):
            note += ' ' + record['note']
        config = dict(complete=True, limited=True, published_standings=rows, awards=record['awards'],
                      champion=record.get('champion'), runner_up=record.get('runner_up'),
                      series_wins=record.get('series_wins'), note=note, sources=sources)
        config.update(published_playoff_games=playoff_games, playoffs=bracket)
        config.update(published_regular_games=regular_games,published_head_to_head=head_to_head)
        if season == 70:
            config['playoff_label'] = 'Stepladder'
        if record.get('note'):
            config['championship_note'] = record['note']
        folder.mkdir(exist_ok=True)
        (folder/'season.json').write_text(json.dumps(config,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
        print(f'Season {season}: {len(rows)} published standings rows')


if __name__ == '__main__':
    build()
