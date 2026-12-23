"""Compare all UAAP men's seasons with their resolved Wikipedia source tables."""
import json
import re
from collections import Counter
from pathlib import Path
import import_history as history
from import_award_history import team
from historical_matchups import elimination_matchups
from historical_playoffs import postseason
from historical_wikipedia import season_article, elimination_order


def signature(game):
    return tuple(sorted(((game['team_a'], game['score_a']), (game['team_b'], game['score_b']))))


def bracket_games(text, season):
    if season <= 78:
        games, bracket = postseason(text, season)
        ids = {game_id for rd in bracket['rounds'] if rd['name'] != 'Seeding playoffs'
               for series in rd['series'] for game_id in series['game_ids']}
        return [game for game in games if game['game_id'] in ids]
    body = next(history.templates(text, '4TeamBracket'))
    values = history.params(body)
    stepladder = 'Stepladder' in body.split('|', 1)[0]
    games = []
    for rd in range(1, 4 if stepladder else 3):
        for a, b in ([(1, 2), (3, 4)] if rd == 1 and not stepladder else [(1, 2)]):
            for leg in (1, 2, 3):
                scores = [history.plain(values.get(f'RD{rd}-score{i}-{leg}',
                          values.get(f'RD{rd}-score{i}', '') if leg == 1 else '')) for i in (a, b)]
                if not all(re.match(r'^\d+', score) for score in scores):
                    continue
                games.append(dict(team_a=team(history.plain(values[f'RD{rd}-team{a}'])),
                                  team_b=team(history.plain(values[f'RD{rd}-team{b}'])),
                                  score_a=int(re.match(r'\d+', scores[0])[0]),
                                  score_b=int(re.match(r'\d+', scores[1])[0])))
    return games


def matchup_records(data):
    published = data.get('official', {}).get('head_to_head', {})
    records = {key: dict(value) for key, value in published.items()}
    for game in data['games']:
        if game['stage'] not in ('r1', 'r2'):
            continue
        for side, other in [('a', 'b'), ('b', 'a')]:
            key = game['team_' + side] + '/' + game['team_' + other]
            if key in published:
                continue
            result = records.setdefault(key, dict(w=0, l=0))
            result['w' if game['score_' + side] > game['score_' + other] else 'l'] += 1
    return records


def audit():
    report = []
    corrections = json.loads(Path('data/historical_score_corrections.json').read_text(encoding='utf-8'))
    for season in range(57, 90):
        if season == 83:
            report.append(dict(season=83, status='No basketball tournament'))
            continue
        text, sources = season_article(season)
        text = history.men_section(text)
        data = json.loads(Path(f'site/data/s{season}.json').read_text(encoding='utf-8'))
        table = history.params(next(history.templates(text, '#invoke:Sports table')))
        order = [(int(key[4:]), value.strip()) for key, value in table.items() if re.fullmatch(r'team\d+', key)]
        if not order:
            order = list(enumerate([code.strip() for code in table['team_order'].split(',')], 1))
        expected_standings = [(rank, team(code), int(table['win_' + code]), int(table['loss_' + code]))
                              for rank, code in sorted(order)]
        actual_standings = [(row['rank'], row['team'], row['w'], row['l']) for row in data['stages']['season']['standings']]
        assert actual_standings == expected_standings, (season, 'Standings', expected_standings, actual_standings)
        main_text, main_sources = season_article(season, main_basketball=True)
        main_standings = [(row['rank'], row['team'], row['w'], row['l']) for row in elimination_order(main_text)]
        assert main_standings == expected_standings, (season, 'Main Basketball section standings', main_standings, expected_standings)
        expected_playoffs = Counter(signature(game) for game in bracket_games(text, season))
        main_playoffs = Counter(signature(game) for game in bracket_games(main_text, season))
        main_bracket_note = None
        if main_playoffs != expected_playoffs:
            # The S66 main-page bracket says 69-53; the men's detailed game
            # box and contemporary Philstar report both give 69-56.
            assert season == 66 and main_playoffs-expected_playoffs == Counter({(('ADMU',53),('FEU',69)):1}) and expected_playoffs-main_playoffs == Counter({(('ADMU',56),('FEU',69)):1}), (season, 'Main Basketball section bracket', main_playoffs-expected_playoffs, expected_playoffs-main_playoffs)
            main_bracket_note = dict(note='The detailed game box and contemporary report give FEU 69-56 Ateneo; the main-page bracket gives 69-53.',
                                     source='https://www.philstar.com/palaro/2003/10/06/223288/feu-tamaraws-kampeon-ng-uaap')
        actual_playoffs = Counter(signature(game) for game in data['games'] if game['stage'] == 'playoffs')
        assert actual_playoffs == expected_playoffs, (season, 'Bracket', expected_playoffs-actual_playoffs, actual_playoffs-expected_playoffs)

        # Compare scores independently of schedule tables, some of which have
        # malformed opponent lists in the current Wikipedia revision.
        source_games, _ = elimination_matchups(text, season, include_records=False)
        actual_scores = Counter(signature(game) for game in data['games'] if game['stage'] in ('r1', 'r2'))
        missing = Counter(signature(game) for game in source_games) - actual_scores
        assert not missing, (season, 'Source elimination scores omitted', missing)
        records = matchup_records(data)
        full_pairs = sum(row['w'] + row['l'] == 2 for row in records.values()) // 2
        expected_pairs = len(order) * (len(order) - 1) // 2
        for key, result in records.items():
            a, b = key.split('/')
            reverse = records[b + '/' + a]
            assert result['w'] == reverse['l'] and result['l'] == reverse['w'], (season, key)
        row = dict(season=season, main_basketball_url=main_sources[0]+'#Basketball',
                   main_basketball_standings_match=True,
                   main_basketball_completed_bracket_match=main_playoffs == expected_playoffs,
                   main_basketball_bracket_conflict=main_bracket_note,
                   main_basketball_has_score_grid='sports results' in main_text.lower(),
                   main_basketball_has_matchup_table='sports rbr table' in main_text.lower(),
                   sources=list(dict.fromkeys([*main_sources,*sources])), standings_match=True,
                   completed_bracket_games_match=True, completed_bracket_games=sum(actual_playoffs.values()),
                   source_elimination_scores=len(source_games), imported_elimination_scores=sum(actual_scores.values()),
                   source_scores_all_imported=True, complete_matchup_pairs=full_pairs, expected_matchup_pairs=expected_pairs,
                   head_to_head_complete=full_pairs == expected_pairs,
                   reviewed_source_score_corrections=[entry for entry in corrections if entry['season'] == season],
                   status='In progress' if not data['meta']['complete'] else 'Completed season')
        report.append(row)
        print(f'S{season}: standings and {sum(actual_playoffs.values())} bracket games match; '
              f'{full_pairs}/{expected_pairs} matchups; all {len(source_games)} source elimination scores imported')
    Path('reports/uaap-history-wikipedia-audit.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    return report


if __name__ == '__main__':
    audit()
