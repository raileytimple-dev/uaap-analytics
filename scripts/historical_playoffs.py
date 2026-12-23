"""Read historical UAAP brackets and match their scores to published game boxes."""
import re
import import_history as history
from import_award_history import team


def postseason(text, season):
    text = history.men_section(text)
    bracket = next(history.templates(text, '4TeamBracket'), None)
    if not bracket:
        raise ValueError(f'Season {season}: no published bracket')
    values = history.params(bracket)
    table = history.params(next(history.templates(text,'#invoke:Sports table')))
    seed_of = {team(value.strip()): int(key[4:]) for key,value in table.items() if re.fullmatch(r'team\d+',key)}
    stepladder = 'Stepladder' in bracket.split('|', 1)[0]
    rounds, expected = [], []
    for rd in range(1, 4 if stepladder else 3):
        final = rd == (3 if stepladder else 2)
        name = 'Finals' if final else 'First round' if stepladder and rd == 1 else 'Semifinals'
        rule = 'bo3' if final else 'single' if stepladder and rd == 1 else 'ttb'
        series = []
        for a, b in ([(1,2),(3,4)] if not stepladder and rd == 1 else [(1,2)]):
            teams = [team(history.plain(values[f'RD{rd}-team{i}'])) for i in (a,b)]
            seeds = [history.plain(values.get(f'RD{rd}-seed{i}', '')) or str(seed_of[code]) for i,code in zip((a,b),teams)]
            sid = 'f' if final else f's{rd}_{a}'
            series.append(dict(id=sid, teams=teams, seeds=seeds, rule=rule, game_ids=[]))
            for leg in range(1,4):
                scores = [values.get(f'RD{rd}-score{i}-{leg}', values.get(f'RD{rd}-score{i}', '') if leg == 1 else '') for i in (a,b)]
                scores = [history.plain(score) for score in scores]
                if not all(re.match(r'^\d+', score) for score in scores):
                    continue
                expected.append(dict(team_a=teams[0],team_b=teams[1],score_a=int(re.match(r'\d+',scores[0])[0]),
                                     score_b=int(re.match(r'\d+',scores[1])[0]),date='',time='',venue='',
                                     ot=any('*' in score for score in scores),series=sid))
        rounds.append(dict(name=name,note='Best-of-three' if final else 'Single elimination' if rule=='single' else 'Higher seed is twice-to-beat',series=series))
    # Restrict boxes to the postseason; some older pages also list elimination games.
    start = re.search(r'^={2,4}\s*(?:(?:Second|Third|Fourth) seed playoff|(?:Stepladder )?Semifinals)\s*=',text,re.M|re.I)
    boxes = text[start.start():] if start else ''
    boxes = re.sub(r'\{\{Basketballbox', '{{basketballbox', boxes)
    actual = []
    for body in history.templates(boxes,'basketballbox'):
        params = history.params(body)
        games = history.playoff_games('{{'+body+'}}',season+1937) if not params.get('date','').startswith('Sept.') else history.playoff_games('{{'+body.replace('Sept.', 'September')+'}}',season+1937)
        for game in games:
            game.update(date=game.pop('when').strftime('%m/%d/%y'),time=history.plain(params.get('time','')))
            actual.append(game)
    def signature(game):
        return frozenset(((game['team_a'],game['score_a']),(game['team_b'],game['score_b'])))
    for game in expected:
        match = next((g for g in actual if signature(g)==signature(game)),None)
        if match:
            actual.remove(match)
            if match['team_a'] != game['team_a'] and match.get('leaders'):
                match['leaders'] = {'a':match['leaders']['b'],'b':match['leaders']['a']}
            game.update({key:value for key,value in match.items() if key not in ('team_a','team_b','score_a','score_b')})
    for game in expected:
        if game['date']:
            continue
        matches = [g for g in actual if {g['team_a'],g['team_b']} == {game['team_a'],game['team_b']}]
        if len(matches) == 1:
            match = matches[0]
            actual.remove(match)
            # Prefer the detailed game box if the summary bracket disagrees.
            game.update(match)
            game['source_note'] = 'Detailed game box score used; the summary bracket reports a different score.'
    extra = []
    for game in actual:
        # The remaining postseason boxes are the separate seeding playoffs.
        game['series'] = f'extra{len(extra)+1}'
        extra.append(game)
    for value in table.values():
        match = re.search(r'(?:First|Second|Third|Fourth)[\s\-\u2013]seed playoff:\s*(.+?)\s+(\d+)[\u2013\u2014-](\d+)\s+([A-Za-z ]+)',history.plain(value))
        if not match:
            continue
        game=dict(team_a=team(match[1].strip()),score_a=int(match[2]),team_b=team(match[4].strip()),score_b=int(match[3]),date='',time='',venue='',ot='OT' in value)
        if not any(signature(game)==signature(existing) for existing in extra+expected):
            game['series']=f'extra{len(extra)+1}'
            extra.append(game)
    # Season 64 records its fourth-seed playoff in the standings table only.
    if season == 64 and not extra:
        extra.append(dict(team_a='NU',score_a=108,team_b='UE',score_b=102,date='',time='',venue='',ot=True,series='extra1'))
    games = extra + expected
    if all(game['date'] for game in games):
        games.sort(key=lambda game:game['date'][6:]+game['date'][:5])
    by_id = {s['id']:s for rnd in rounds for s in rnd['series']}
    if extra:
        extras = []
        for game in extra:
            seed = min(seed_of[game['team_a']],seed_of[game['team_b']])
            extras.append(dict(id=game['series'],teams=[game['team_a'],game['team_b']],
                               seeds=[str(seed),str(seed+1)],rule='single',game_ids=[]))
        rounds.insert(0,dict(name='Seeding playoffs',note='Single-game seeding tiebreakers',series=extras))
        by_id.update({s['id']:s for s in extras})
    for gid,game in enumerate(games,1):
        sid=game.pop('series')
        game.update(game_id=gid,stage='playoffs',winner=game['team_a'] if game['score_a']>game['score_b'] else game['team_b'])
        by_id[sid]['game_ids'].append(gid)
    return games,dict(final='f',rounds=rounds)
