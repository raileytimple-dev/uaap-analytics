"""Supplement sparse early UAAP articles with Wikipedia team logs and rivalries."""
import re
from collections import Counter
from datetime import datetime
from pathlib import Path
from urllib.parse import quote
import import_history as history


def source(cache_name, title):
    path = Path('cache/ext') / cache_name
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        history.fetch('https://en.wikipedia.org/w/index.php?title=' + quote(title) + '&action=raw', str(path), False)
    return path.read_text(encoding='utf-8'), 'https://en.wikipedia.org/wiki/' + quote(title.replace(' ', '_'))


def early_matchups(games, records, season, standings):
    """Keep published records separate from scores; binary rivalry results are not scores."""
    if not 57 <= season <= 64:
        return games, records, []
    from import_award_history import team
    games = [dict(game) for game in games]
    records = {key: dict(value) for key, value in records.items()}
    sources = []

    def publish(a, b, wins, losses):
        for key, value in [(a+'/'+b, dict(w=wins, l=losses)), (b+'/'+a, dict(w=losses, l=wins))]:
            assert key not in records or records[key] == value, (season, key, records.get(key), value)
            records[key] = value

    def add_game(a, b, sa, sb, date, venue, url, ot=False):
        signature = frozenset(((a, sa), (b, sb)))
        existing = next((g for g in games if frozenset(((g['team_a'],g['score_a']), (g['team_b'],g['score_b']))) == signature
                         and (not g['date'] or g['date'] == date)), None)
        if existing:
            existing.update(date=date, venue=venue, source=url)
        else:
            games.append(dict(team_a=a, team_b=b, score_a=sa, score_b=sb, date=date, time='', venue=venue, source=url, ot=ot))

    text, url = source(f'ust-season{season}.txt', f'{season+1937} UST Growling Tigers basketball team')
    sources.append(url)
    start = next(body for body in history.templates(text, 'CBB game log start')
                 if history.params(body).get('season') == f'UAAP Season {season}')
    offset = text.index('{{' + start + '}}')
    part = text[offset:text.index('{{CBB game log end', offset)]
    # The next section header marks seeding playoffs or the Final Four.
    headers = list(re.finditer(r'\{\{CBB game log section header\b', part))
    if len(headers) > 1:
        part = part[:headers[1].start()]
    entries = [history.params(body) for body in history.templates(part, 'CBB game log section entry')]
    entries = [entry for entry in entries if entry.get('status') != 'postponed']
    expected = next(row for row in standings if row['team'] == 'UST')
    assert len(entries) == expected['gp'], (season, len(entries), expected['gp'])
    aliases = {'Ateneo Blue Eagles':'ADMU', 'De La Salle Green Archers':'DLSU', 'FEU Tamaraws':'FEU',
               'UE Red Warriors':'UE', 'UP Fighting Maroons':'UP', 'NU Bulldogs':'NU',
               'Adamson Falcons':'ADU', 'Adamson Soaring Falcons':'ADU'}
    results = []
    for entry in entries:
        raw = entry['opponent']
        code = re.search(r'\{\{UAAPteam-noicon\|([^|}]+)', raw)
        opponent = team(code[1]) if code else aliases[history.plain(raw)]
        score = re.fullmatch(r'(\d+)\s*[\u2013-]\s*(\d+)', entry.get('score', ''))
        won = None
        if score:
            sa, sb = int(score[1]), int(score[2])
            won = sa > sb
            date = datetime.strptime(entry['date'] + f' {season+1937}', '%b %d %Y').strftime('%m/%d/%y')
            add_game('UST', opponent, sa, sb, date, history.plain(entry.get('site_stadium', '')), url, bool(entry.get('overtime')))
        results.append([opponent, won])
    unknown = [row for row in results if row[1] is None]
    # A single unscored result can be determined by the published overall record
    # without inventing either score.
    if len(unknown) == 1:
        missing_wins = expected['w'] - sum(won is True for _, won in results)
        assert missing_wins in (0, 1), season
        unknown[0][1] = bool(missing_wins)
    for opponent in {row[0] for row in results}:
        outcomes = [won for code, won in results if code == opponent]
        assert len(outcomes) == 2, (season, opponent)
        if None not in outcomes:
            publish('UST', opponent, outcomes.count(True), outcomes.count(False))
    assert sum(won is True for _, won in results) == expected['w'], season

    rivalries = [
        ('rivalry-0.txt', 'Ateneo\u2013La Salle rivalry', "===UAAP men's basketball results===", 'Ateneo', 'La Salle'),
        ('rivalry-1.txt', 'Battle of the East', '===Final Four Era===', 'FEU', 'UE'),
        ('rivalry-2.txt', 'Battle of Katipunan', '==== Final Four era ====', 'Ateneo', 'UP'),
    ]
    codes = {'Ateneo':'ADMU', 'La Salle':'DLSU', 'FEU':'FEU', 'UE':'UE', 'UP':'UP'}
    for cache, title, heading, first, second in rivalries:
        text, url = source(cache, title)
        part = text.split(heading, 1)[1]
        table = next(history.templates(part, 'sports rivalry series table'))
        outcomes = []
        for line in table.splitlines():
            # Strip link markup before separating the positional row fields.
            line = re.sub(r'\[\[(?:[^]|]+\|)?([^]]+)\]\]', r'\1', line)
            fields = [field.strip() for field in line.split('|')]
            if len(fields) < 7 or fields[3] != first or fields[5] != second:
                continue
            label = fields[1]
            if any(marker in label for marker in ('*', '^', '\u2260')):
                continue  # Finals, semifinals and seeding games are separate.
            year = re.search(r'\b(19\d{2}|20\d{2})\b', label)
            if not year or int(year[1]) != season + 1937:
                continue
            sa, sb = (int(re.match(r'\d+', fields[index])[0]) for index in (4, 6))
            outcomes.append(sa > sb)
            if max(sa, sb) > 1:  # Several early entries publish W/L only as 1/0.
                date = datetime.strptime(label.strip(), '%B %d, %Y').strftime('%m/%d/%y')
                add_game(codes[first], codes[second], sa, sb, date, history.plain(fields[2]), url,
                         'OT' in fields[4] + fields[6])
        if outcomes:
            assert len(outcomes) == 2, (season, title, outcomes)
            publish(codes[first], codes[second], outcomes.count(True), outcomes.count(False))
            sources.append(url)

    # A team's published 0-win double round robin record explicitly establishes
    # a 0-2 record against every opponent, even where scores are unavailable.
    for row in standings:
        if row['w'] == 0:
            for opponent in standings:
                if opponent['team'] != row['team']:
                    publish(row['team'], opponent['team'], 0, 2)
    for index, game in enumerate(games, 1001):
        game.update(game_id=index, stage='r1', round='Regular Season',
                    winner=game['team_a'] if game['score_a'] > game['score_b'] else game['team_b'])
    assert max(Counter(tuple(sorted((g['team_a'],g['team_b']))) for g in games).values()) <= 2, season
    return games, records, sources
