"""Source-backed UAAP men's Seasons 57-63."""
import json
import re
from pathlib import Path
from urllib.parse import quote
import import_history as history
from historical_wikipedia import season_article, complete_standings_fields


def source_text(season):
    path = Path(f'cache/ext/awards-wiki{season}.txt')
    title = f'UAAP_Season_{season}'
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        history.fetch('https://en.wikipedia.org/w/index.php?title='+quote(title)+'&action=raw', str(path),False)
    return path.read_text(encoding='utf-8'), 'https://en.wikipedia.org/wiki/'+quote(title)


def early_awards():
    """Read the men's award tables only; leave unlisted winners unavailable."""
    from import_award_history import team
    path = Path('cache/ext/uaap-championships.txt')
    url = 'https://en.wikipedia.org/wiki/UAAP_basketball_championships'
    if not path.exists():
        history.fetch('https://en.wikipedia.org/w/index.php?title=UAAP_basketball_championships&action=raw',str(path),False)
    text = path.read_text(encoding='utf-8')
    awards = {n:{} for n in range(57,64)}
    for heading,key in [('Most Valuable Player','mvp'),('Rookie of the Year','roy'),('Finals MVP','finals_mvp')]:
        part = text[text.index('==='+heading):]
        part = part[part.index("====Men's tournament===="):]
        end = re.search(r'\n====[^=]',part[1:])
        part = part[:end.start()+1] if end else part
        for row in re.split(r'\n\|-',part):
            year = re.search(r'(?:\|\s*|\|)(199[1-9]|2000)(?:\]\])?\s*(?:\|\||\n\|)',row)
            if not year:
                continue
            season = int(year[1])-1937
            if season not in awards:
                continue
            tail = row[year.end():]
            school = re.search(r'\{\{UAAPteam\|([^|}]+)',tail)
            name = history.plain(tail.split('\n|',1)[0]).strip('| ')
            if school and name:
                awards[season][key] = dict(full_name=name,team=team(school[1]))
    # The university and contemporary reporting also identify Allado's 1998 Finals award.
    awards[61]['finals_mvp'] = dict(full_name='Don Allado',team='DLSU')
    assert all(awards[n].get('mvp') for n in awards)
    return awards, url


def build():
    from import_award_history import team
    from historical_playoffs import postseason
    from historical_matchups import elimination_matchups
    from historical_team_logs import early_matchups
    awards, award_source = early_awards()
    records = []
    for season in range(57,64):
        text,sources = season_article(season)
        sources.append(award_source)
        if season == 61:
            sources.append('https://en.wikipedia.org/wiki/Don_Allado')
        values=history.params(next(history.templates(text,'#invoke:Sports table')))
        rows=[dict(rank=int(key[4:]),team=team(code.strip()),w=int(values['win_'+code.strip()]),l=int(values['loss_'+code.strip()]))
              for key,code in values.items() if re.fullmatch(r'team\d+',key)]
        rows.sort(key=lambda row:row['rank'])
        for row in rows:
            gp=row['w']+row['l'] if row['w'] is not None and row['l'] is not None else None
            row.update(gp=gp,pct=round(row['w']/gp,3) if gp else None,pf=None,pa=None,diff=None,streak=None,gb=None)
        complete_standings_fields(rows, values)
        note='Published standings, available championship scores and sourced award winners are shown. Missing player statistics, award selections and dates remain unavailable.'
        if all(row['w'] is not None for row in rows) and sum(row['w'] for row in rows)!=sum(row['l'] for row in rows):
            note+=' The source standings have inconsistent aggregate win-loss totals; the published entries are shown without inventing corrections.'
        label='Final Four';games,bracket=postseason(text,season)
        final=next(s for rnd in bracket['rounds'] for s in rnd['series'] if s['id']=='f')
        last=next(game for game in games if game['game_id']==final['game_ids'][-1])
        champion=last['winner'];runner_up=next(code for code in final['teams'] if code!=champion)
        for game in games:game.setdefault('winner',game['team_a'] if game['score_a']>game['score_b'] else game['team_b'])
        config=dict(complete=True,limited=True,published_standings=rows,published_playoff_games=games,playoffs=bracket,
                    playoff_label=label,champion=champion,runner_up=runner_up,awards=awards[season],sources=sources,note=note)
        regular_games,head_to_head=elimination_matchups(text,season)
        regular_games,head_to_head,extra_sources=early_matchups(regular_games,head_to_head,season,rows)
        config['sources'].extend(extra_sources)
        config['note'] += f' {len(regular_games)} of {sum(row["gp"] for row in rows)//2} elimination scores are available from the season, team and rivalry articles. Matchup records also include published winless seasons and results without scores; remaining gaps are unavailable.'
        config.update(published_regular_games=regular_games,published_head_to_head=head_to_head)
        folder=Path(f'data/s{season}');folder.mkdir(exist_ok=True)
        (folder/'season.json').write_text(json.dumps(config,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
        records.append(dict(season=season,awards=awards[season],champion=champion,runner_up=runner_up,sources=sources))
        print(f'Season {season}: {len(rows)} standings entries, {len(games)} postseason results, {len(awards[season])} recorded awards')
    return records


if __name__=='__main__':
    build()
