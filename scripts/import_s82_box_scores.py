"""Apply the uploaded Season 82 sheets without dropping the score-only archive.

Run this, then: python build_site_data.py --season 82
The source rows retain printed names; CSV identities combine reviewed variants.
"""
import csv
import json
from collections import defaultdict
from pathlib import Path

FOLDER = Path(__file__).resolve().parents[1] / 'data' / 's82'
# Fifth starters the sheets leave unmarked (G8 UST and G11 UE print four starter marks each).
STARTER_CORRECTIONS = {(8, 'UST'): ['S. Chabi Yo'], (11, 'UE'): ['J. Apacible']}
STARTER_SOURCE = "starting lineups supplied by the site owner, December 25, 2026"
FIELDS = ('season,game_id,date,team,opponent,player,jersey,pos,starter,dnp,min,pts,'
          'fgm,fga,fg2m,fg2a,fg3m,fg3a,ftm,fta,oreb,dreb,reb,ast,tov,stl,blk,pf,'
          'fouls_drawn,plus_minus,penalty_fouls,blocks_received,source_ofd,source_player').split(',')
NAME_VARIANTS = {
    'James Tempral': ('J. Tempra', 'James Tempra'),
    'Troy Mallilin': ('T. Mallillin', 'Troy Mallillin'),
    'David Murrel': ('D. Murrell', 'David Murrell'),
    'Kimle Bayquin': ('K. Bayquin', 'Kimlee Bayquin'),
    'Matt Nieto': ('Ma. Nieto', 'Matt Nieto'),
    'Mike Nieto': ('Mi. Nieto', 'Mike Nieto'),
    'Chabi Chabiyo': ('S. Chabi Yo', 'Soulémane Chabi Yo'),
    'Javi Gomez de Liano': ('Ja. Gomez de Liano', 'Javi Gomez de Liano'),
    'Juan Gomez de Liano': ('Ju. Gomez de Liano', 'Juan Gomez de Liano'),
    'Jd Dulatre': ('J. Dulatre', 'JD Dulatre'),
    'Javi Gomez de Llano': ('Ja. Gomez de Liano', 'Javi Gomez de Liano'),
    'Juan Gomez de Llano': ('Ju. Gomez de Liano', 'Juan Gomez de Liano'),
    'Kris Pagsanjan': ('H. Pagsanjan', 'Kris Harvey Pagsanjan'),
    'Harvey Pagsanjan': ('H. Pagsanjan', 'Kris Harvey Pagsanjan'),
    'Xyrus Torres': ('X. Torres', 'Xyrus Torres'),
    'Xyus Torres': ('X. Torres', 'Xyrus Torres'),
    'JLC Clemente': ('J. Clemente', 'JLC Clemente'),
    'Cj Cansino': ('C. Cansino', 'CJ Cansino'),
    'Sj Belangel': ('S. Belangel', 'SJ Belangel'),
    'Bj Andrade': ('B. Andrade', 'BJ Andrade'),
    'Lj Gonzales': ('L. Gonzales', 'LJ Gonzales'),
    'Rj Minerva': ('R. Minerva', 'RJ Minerva'),
    'Jv Gallego': ('J. Gallego', 'JV Gallego'),
    'Ap Manlapaz': ('A. Manlapaz', 'AP Manlapaz'),
}


def read_json(path):
    return json.loads(path.read_text(encoding='utf-8'))


def write_json(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def read_csv(path):
    with path.open(encoding='utf-8', newline='') as handle:
        return list(csv.DictReader(handle))


def write_csv(path, rows, fields):
    with path.open('w', encoding='utf-8', newline='') as handle:
        writer = csv.DictWriter(handle, fieldnames=fields)
        writer.writeheader()
        writer.writerows(rows)


def signature(teams, scores):
    return tuple(sorted(zip(teams, map(int, scores))))


def apply(folder=FOLDER):
    metadata = read_json(folder / 'official_game_metadata.json')
    sheets = {game['game_id']: game for game in metadata['games']}
    first_game, last_game = min(sheets), max(sheets)
    assert set(sheets) == set(range(first_game, last_game + 1)), 'Uploaded game range must be contiguous'
    by_signature = {signature(game['teams'], game['scores']): game for game in sheets.values()}
    assert len(by_signature) == len(sheets)
    games = read_csv(folder / 'games.csv')
    old_ids, assigned = {}, set()
    # Unknown elimination IDs are provisional archive keys; they never establish
    # round order. Match every new sheet by teams AND final scores, not old IDs.
    for game in games:
        old = int(game['game_id'])
        found = by_signature.get(signature([game['team_a'], game['team_b']],
                                           [game['score_a'], game['score_b']]))
        if found:
            gid = found['game_id']
            assert gid not in assigned, f'Duplicate match for sheet {gid}'
            game.update(game_id=gid, date=found['date'], venue=found['venue'],
                        team_a=found['teams'][0], score_a=found['scores'][0],
                        team_b=found['teams'][1], score_b=found['scores'][1],
                        ot=int(len(found['quarters'][0]) > 4))
            assigned.add(gid)
            old_ids[old] = gid
        elif old > 56:
            old_ids[old] = old
    assert assigned == set(sheets), f'Unmatched sheets: {set(sheets) - assigned}'
    free = iter(gid for gid in range(1, 57) if gid not in assigned)
    for game in games:
        old = int(game['game_id'])
        if signature([game['team_a'], game['team_b']], [game['score_a'], game['score_b']]) not in by_signature and old <= 56:
            gid = next(free)
            old_ids[old] = gid
            game['game_id'] = gid
    games.sort(key=lambda game: int(game['game_id']))
    assert len(games) == len({int(game['game_id']) for game in games}) == 61
    leaders_path = folder / 'game_leaders.json'
    leaders = {str(old_ids[int(gid)]): value for gid, value in read_json(leaders_path).items()}

    source_exceptions = [dict(game_id=gid, **item) for gid, sheet in sheets.items()
                         for item in sheet.get('source_exceptions', [])]
    used_exceptions = set()

    def source_exception(gid, team, field, **values):
        for index, item in enumerate(source_exceptions):
            if (item['game_id'], item['team'], item['field']) == (gid, team, field) and all(item.get(key) == value for key, value in values.items()):
                used_exceptions.add(index)
                return True
        return False

    rows, profiles, by_team = [], {}, defaultdict(list)
    for number, line in enumerate((folder / 'official_box_score_rows.txt').read_text(encoding='utf-8').splitlines(), 1):
        if not line or line.startswith('#'):
            continue
        if line.startswith('@'):
            _, gid, team = line.split()
            gid = int(gid)
            assert team in sheets[gid]['teams']
            continue
        cells = line.split('|')
        assert len(cells) in (16, 17), (number, cells)
        jersey, source_name, time, pts, fg, three, ft, reb, oreb, ast, stl, tov, blk, received, pf, pm = cells[:16]
        player, full_name = NAME_VARIANTS.get(source_name, (source_name[0] + '. ' + source_name.split()[-1], source_name))
        fgm, fga = map(int, fg.split('/'))
        fg3m, fg3a = map(int, three.split('/'))
        ftm, fta = map(int, ft.split('/'))
        minutes, seconds = map(int, time.split(':'))
        seconds += 60 * minutes
        stats = dict(pts=int(pts), fgm=fgm, fga=fga, fg2m=fgm-fg3m, fg2a=fga-fg3a,
                     fg3m=fg3m, fg3a=fg3a, ftm=ftm, fta=fta, reb=int(reb), oreb=int(oreb),
                     dreb=int(reb)-int(oreb), ast=int(ast), stl=int(stl), tov=int(tov),
                     blk=int(blk), blocks_received=int(received), pf=int(pf), plus_minus=int(pm))
        assert stats['pts'] == 2*fgm + fg3m + ftm, (gid, team, player, 'points')
        for key in ('fg', 'fg2', 'fg3', 'ft'):
            assert 0 <= stats[key+'m'] <= stats[key+'a'], (gid, team, player, key)
        assert stats['reb'] >= 0 and stats['oreb'] >= 0
        if stats['oreb'] > stats['reb']:
            assert source_exception(gid, team, 'rebounds', player=player, reb=stats['reb'], oreb=stats['oreb']), (gid, team, player, 'rebounds')
            stats['dreb'] = None  # Never publish a negative derived rebound count.
        stats['source_ofd'] = int(cells[16]) if len(cells) == 17 else None
        assert 0 <= seconds <= (45 if len(sheets[gid]['quarters'][0]) == 5 else 40)*60
        opponent = next(code for code in sheets[gid]['teams'] if code != team)
        row = dict(season=82, game_id=gid, date=sheets[gid]['date'], team=team, opponent=opponent,
                   player=player, jersey=int(jersey.rstrip('*')), pos='', starter=jersey.endswith('*'),
                   dnp=False, min=f'{seconds/60:.6f}', fouls_drawn='', penalty_fouls='',
                   source_player=source_name, **stats)
        rows.append(row)
        by_team[gid, team].append(row)
        profiles.setdefault(f'{team}|{player}', dict(full_name=full_name, full_name_source=metadata['source']))
    assert len(rows) == len({(row['game_id'], row['team'], row['player']) for row in rows})
    for (gid, team), players in STARTER_CORRECTIONS.items():  # the sheet marks only four starters
        for player in players:
            row = next(row for row in by_team[gid, team] if row['player'] == player)
            assert not row['starter'], (gid, team, player, 'already marked')
            row['starter'] = True
        assert sum(row['starter'] for row in by_team[gid, team]) == 5, (gid, team, 'starters')

    totals, differences = {}, []
    sum_fields = ('pts', 'fgm', 'fga', 'fg3m', 'fg3a', 'ftm', 'fta', 'reb', 'oreb', 'ast', 'stl', 'tov', 'blk', 'pf', 'blocks_received', 'source_ofd')
    for total in read_csv(folder / 'official_team_totals.csv'):
        total = {key: value if key == 'team' else int(value) for key, value in total.items() if value != ''}
        gid, team = total['game_id'], total['team']
        entries = by_team[gid, team]
        total.update(fg2m=total['fgm']-total['fg3m'], fg2a=total['fga']-total['fg3a'],
                     dreb=total['reb']-total['oreb'], plus_minus=total['margin'])
        assert sum(round(float(row['min'])*60) for row in entries) == total['seconds'], (gid, team, 'minutes')
        expected_seconds = (40 + 5 * (len(sheets[gid]['quarters'][0]) - 4)) * 60 * 5
        if total['seconds'] != expected_seconds:
            assert source_exception(gid, team, 'seconds', player_rows_plus_team=total['seconds'], printed_total=total['seconds'], expected_regulation_total=expected_seconds), (gid, team, 'duration')
        pm_sum = sum(row['plus_minus'] for row in entries)
        if pm_sum != 5 * total['margin']:
            assert source_exception(gid, team, 'plus_minus', player_rows_plus_team=pm_sum, printed_total=total['margin'], expected_sum=5*total['margin']), (gid, team, 'plus-minus')
        assert total['pts'] == sum(sheets[gid]['quarters'][sheets[gid]['teams'].index(team)])
        assert sum(row['pts'] for row in entries) == total['pts']
        for field in sum_fields:
            if field not in total:
                continue
            calculated = sum(row[field] for row in entries if row[field] is not None)
            calculated += total.get({'reb':'team_reb', 'oreb':'team_oreb', 'tov':'team_tov'}.get(field, ''), 0)
            if calculated != total[field]:
                # Shooting must reconcile. Other discrepancies stay visible as
                # source issues; never distribute them to individual players.
                assert field not in ('pts', 'fgm', 'fga', 'fg3m', 'fg3a', 'ftm', 'fta') or source_exception(gid, team, field, player_rows_plus_team=calculated, printed_total=total[field]), (gid, team, field)
                differences.append(dict(game_id=gid, team=team, field=field,
                                        player_rows_plus_team=calculated, printed_total=total[field]))
        totals[gid, team] = total
    assert set(totals) == set(by_team)
    assert used_exceptions == set(range(len(source_exceptions))), 'A declared source exception did not match the data'

    details = {}
    for gid, sheet in sheets.items():
        teams = sheet['teams']
        detail = dict(source=metadata['source'], sheet_timestamp=sheet['sheet_timestamp'],
                      date_source=sheet['date_source'], referees=sheet['referees'],
                      quarters=dict(zip(teams, sheet['quarters'])),
                      totals={team: totals[gid, team] for team in teams},
                      analysis={team: dict(zip(metadata['analysis_columns'], values))
                                for team, values in zip(teams, sheet['analysis'])})
        for field in ('biggest_lead', 'deadlocks', 'lead_changes', 'technical_fouls'):
            if field in sheet:
                detail[field] = dict(zip(teams, sheet[field])) if isinstance(sheet[field], list) else sheet[field]
        for field in ('printed_game_number', 'numbering_note', 'schedule_source', 'source_team_labels', 'printed_venue', 'venue_note'):
            if field in sheet:
                detail[field] = sheet[field]
        detail['source_exceptions'] = [item for item in source_exceptions if item['game_id'] == gid]
        detail['source_discrepancies'] = [item for item in differences if item['game_id'] == gid]
        starter_counts = {team: sum(row['starter'] for row in by_team[gid, team]) for team in teams}
        added = {team: STARTER_CORRECTIONS[gid, team] for team in teams if (gid, team) in STARTER_CORRECTIONS}
        if added:
            detail['starter_note'] = ' '.join(f'The sheet marks four {team} starters; {", ".join(players)} '
                                              f'is the fifth ({STARTER_SOURCE}).' for team, players in added.items())
        if any(value != 5 for value in starter_counts.values()):
            detail['starter_note'] = 'Starter markers reproduce the sheet; the printed markers do not identify five starters for each team.'
            detail['printed_starter_counts'] = starter_counts
        details[str(gid)] = detail

    config = read_json(folder / 'season.json')
    regular_complete = set(range(1, 57)).issubset(sheets)
    playoffs_complete = set(range(57, 62)).issubset(sheets)
    # A complete season is built like Seasons 84-89 (full team stats, computed awards); "limited" only while games are missing.
    if regular_complete and playoffs_complete:
        config.pop('limited', None)
    else:
        config['limited'] = True
    config.update(elimination_order_unknown=not regular_complete,
                  rounds=[7, 7] if regular_complete else [14],
                  source='Published historical UAAP results and user-uploaded official box-score sheets',
                  box_score_source=metadata['source'],
                  note=(f'Official box scores cover all 56 regular-season games and all 5 playoff games ({len(rows)} listed appearances). '
                        'All final scores and official award winners are retained. The verified schedule provides first- and second-round splits and streaks. '
                        'Source discrepancies, including incomplete G30/G54 minutes, are preserved and documented. Unlisted/DNP status and complete individual foul records remain unavailable.'
                        if regular_complete and playoffs_complete else
                        f'Official player box scores are available for games {first_game}–{last_game} ({len(rows)} appearances). '
                        'Player statistics use available box scores; printed totals may differ from player rows.'),
                  rating_note='Season 82 uses single-weight assists and steals. Calculated SP uses the uploaded regular-season box scores; '
                              'sourced individual penalty fouls are applied where known, but foul coverage is incomplete. '
                              'Some values differ slightly from the published season figures.')
    documented = {(entry['game_id'], entry['id']): entry for entry in config.get('documented_penalty_fouls', [])}
    for gid, sheet in sheets.items():
        for foul in sheet.get('documented_penalty_fouls', []):
            documented[gid, foul['id']] = dict(game_id=gid, **foul)
    config['documented_penalty_fouls'] = list(documented.values())
    # Link the published regular-season selections to their uploaded player stats.
    for award_key, selections in config.get('awards', {}).items():
        if award_key == 'finals_mvp' and not {60, 61}.issubset(sheets):
            continue  # Link the Finals MVP only when both Finals boxes exist.
        for selection in selections if isinstance(selections, list) else [selections]:
            matches = [player_id for player_id, profile in profiles.items()
                       if player_id.split('|')[0] == selection.get('team')
                       and profile['full_name'] == selection.get('full_name')]
            if len(matches) == 1:
                selection['id'] = matches[0]
    config['profile_overrides'] = {**config.get('profile_overrides', {}), **profiles}
    config['player_display_names'] = {**config.get('player_display_names', {}),
                                      **{key: profile['full_name'] for key, profile in profiles.items()}}
    names_path = folder.parent / 'uaap_player_names.json'
    canonical_names = read_json(names_path)
    season_names = canonical_names.setdefault('82', {})
    for player_id, profile in profiles.items():
        season_names.setdefault(player_id, profile['full_name'])
    notes = config.setdefault('box_score_notes', {})
    for gid, detail in details.items():
        messages = [item['note'] for item in detail['source_exceptions']]
        if detail.get('venue_note'):
            messages.insert(0, detail['venue_note'])
        if detail.get('numbering_note'):
            messages.insert(0, detail['numbering_note'])
        if detail['source_discrepancies']:
            messages.append('Some printed team totals differ from the player rows; both are preserved from the sheet.')
        if detail.get('starter_note'):
            messages.append(detail['starter_note'])
        notes[gid] = dict(text=' '.join(messages) or 'Transcribed from the uploaded official game-statistics sheet.',
                          source=detail['date_source'])
    audit = dict(source=metadata['source'], games=len(sheets), team_box_scores=len(by_team),
                 player_appearances=len(rows), players=len(profiles),
                 verified='Player shooting/scoring, printed team minutes, quarter sums and player plus/minus are validated, with explicitly declared source exceptions retained.',
                 source_discrepancies=differences, source_exceptions=source_exceptions,
                 documented_penalty_fouls=list(documented.values()),
                 numbering_corrections=[dict(game_id=gid, printed_game_number=sheet['printed_game_number'], note=sheet['numbering_note']) for gid, sheet in sheets.items() if sheet.get('numbering_note')],
                 missing_regular_season_box_scores=[gid for gid in range(1, 57) if gid not in sheets],
                 missing_playoff_box_scores=[gid for gid in range(57, 62) if gid not in sheets],
                 unknown_fields=['complete individual penalty-foul records', 'fouls drawn', 'unlisted player/DNP status'],
                 schedule_note=('All 56 elimination games and five playoff games have verified chronological IDs and dates; original printed labels and numbering corrections are retained.' if regular_complete and playoffs_complete else f'Games {first_game}–{last_game} are matched by teams and scores; remaining game IDs are provisional.'))
    # Write only after all structural and arithmetic checks pass.
    write_csv(folder / 'games.csv', games, list(games[0]))
    write_csv(folder / 'player_game_stats.csv', rows, FIELDS)
    write_json(leaders_path, leaders)
    write_json(folder / 'box_score_details.json', details)
    write_json(folder / 'box_score_audit.json', audit)
    write_json(folder / 'season.json', config)
    write_json(names_path, canonical_names)
    print(f'Season 82: {len(sheets)} sheets, {len(rows)} player appearances, {len(differences)} printed-total discrepancies')


if __name__ == '__main__':
    apply()
