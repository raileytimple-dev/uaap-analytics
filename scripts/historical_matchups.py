"""Import published elimination score grids and matchup W-L tables."""
import re
import json
from pathlib import Path
import import_history as history
from import_award_history import team


def elimination_matchups(text, season, *, include_records=True):
    text=history.men_section(text)
    normalized=re.sub(r'#invoke:sports (results|rbr table)',lambda m:'#invoke:Sports '+m[1].lower(),text,flags=re.I)
    games=[]
    grid_body=next(history.templates(normalized,'#invoke:Sports results'),None)
    if grid_body:
        grid=history.params(grid_body)
        codes={value.strip():team(value.strip()) for key,value in grid.items() if re.fullmatch(r'team\d+',key)}
        for key,value in grid.items():
            match=re.fullmatch(r'match_(\w+)_(\w+)',key)
            if not match or match[1] not in codes or match[2] not in codes:
                continue
            score=re.search(r'(\d+)\s*[\u2013\u2014-]\s*(\d+)',history.plain(value))
            if not score:  # A dash in the source is not a 0-0 game.
                continue
            games.append(dict(team_a=codes[match[1]],team_b=codes[match[2]],score_a=int(score[1]),score_b=int(score[2]),ot='*' in value,date='',time='',venue=''))
    # Some pages publish dated rivalry games without a full score grid.
    cutoff=re.search(r'^={2,4}\s*(?:(?:First|Second|Third|Fourth) seed playoff|(?:Stepladder )?Semifinals)\s*=',text,re.M|re.I)
    elimination=text[:cutoff.start()] if cutoff else ''
    elimination=re.sub(r'\{\{Basketballbox','{{basketballbox',elimination)
    for body in history.templates(elimination,'basketballbox'):
        cleaned=re.sub(r'\[\[(?:Image|File):[^\]]+\]\]','',body,flags=re.I)
        # Older boxes use full school nicknames rather than the UAAPteam template.
        aliases={'UP Fighting Maroons':'UP','Ateneo Blue Eagles':'ADMU','La Salle Green Archers':'DLSU',
                 'FEU Tamaraws':'FEU','UE Red Warriors':'UE','UST Growling Tigers':'UST','NU Bulldogs':'NU','Adamson Falcons':'ADU'}
        params=history.params(cleaned)
        for side in ('A','B'):
            raw=history.plain(params.get('team'+side,''))
            if raw in aliases:
                cleaned=cleaned.replace(params['team'+side],aliases[raw])
        for game in history.playoff_games('{{'+cleaned+'}}',season+1937):
            game.update(date=game.pop('when').strftime('%m/%d/%y'),time='')
            signature=lambda row:frozenset(((row['team_a'],row['score_a']),(row['team_b'],row['score_b'])))
            existing=next((row for row in games if signature(row)==signature(game) and not row['date']),None)
            if existing:
                if existing['team_a']!=game['team_a'] and game.get('leaders'):
                    game['leaders']={'a':game['leaders']['b'],'b':game['leaders']['a']}
                existing.update({key:value for key,value in game.items() if key not in ('team_a','team_b','score_a','score_b')})
            elif not grid_body:
                games.append(game)
    corrections=json.loads(Path('data/historical_score_corrections.json').read_text(encoding='utf-8'))
    for correction in corrections:
        if correction['season']!=season:
            continue
        match=next((game for game in games if all(game[key]==correction[key] for key in ('team_a','team_b'))
                    and game['score_a']==correction['original_score_a'] and game['score_b']==correction['original_score_b']),None)
        if match:
            match.update({key:correction[key] for key in ('score_a','score_b','date','venue','source')})
            match['source_note']=correction['note']
    records={}
    rbr_body=next(history.templates(normalized,'#invoke:Sports rbr table'),None) if include_records else None
    if rbr_body:
        table=history.params(rbr_body)
        raw_codes=[value.strip() for key,value in table.items() if re.fullmatch(r'team\d+',key)]
        for raw in raw_codes:
            code=team(history.plain(table['name_'+raw])) if raw.isdigit() else team(raw)
            opponents=[team(value.strip()) for value in table['opp_'+raw].split('/')]
            results=[value.strip().upper() for value in table['res_'+raw].split('/')]
            assert len(opponents)==len(results),(season,code)
            for opponent,result in zip(opponents,results):
                assert result.endswith(('W','L')),(season,code,result)
                row=records.setdefault(code+'/'+opponent,dict(w=0,l=0))
                row['w' if result.endswith('W') else 'l']+=1
        for key,value in records.items():
            a,b=key.split('/')
            reverse=records[b+'/'+a]
            assert value['w']==reverse['l'] and value['l']==reverse['w'],(season,key)
    if include_records and not records:
        standings=next(history.templates(normalized,'#invoke:Sports table'),None)
        for value in history.params(standings).values() if standings else []:
            match=re.search(r'Head-to-head record:\s*(.+?)\s+(\d+)\s*[\u2013-]\s*(\d+)\s+([^;(]+)',history.plain(value),re.I)
            if not match:
                continue
            a,b=team(match[1].strip()),team(match[4].strip())
            w,l=int(match[2]),int(match[3])
            records[a+'/'+b]=dict(w=w,l=l)
            records[b+'/'+a]=dict(w=l,l=w)
    for index,game in enumerate(games,1001):
        game.update(game_id=index,stage='r1',round='Regular Season',winner=game['team_a'] if game['score_a']>game['score_b'] else game['team_b'])
    return games,records
