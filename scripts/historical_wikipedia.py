"""Resolve UAAP men's article titles and Wikipedia section transclusions."""
import re
from pathlib import Path
from urllib.parse import quote
import import_history as history


def primary_title(season):
    if season == 83:
        return None  # No basketball tournament was held.
    if 57 <= season <= 64:
        return f'UAAP Season {season}'
    if 65 <= season <= 73 or season == 84:
        return f"UAAP Season {season} men's basketball tournament"
    return f'UAAP Season {season} basketball tournaments'


def article_url(title):
    return 'https://en.wikipedia.org/wiki/' + quote(title.replace(' ', '_'))


def elimination_order(text):
    from import_award_history import team
    table = history.params(next(history.templates(history.men_section(text), '#invoke:Sports table')))
    order = [(int(key[4:]), value.strip()) for key, value in table.items() if re.fullmatch(r'team\d+', key)]
    if not order:
        order = list(enumerate([code.strip() for code in table['team_order'].split(',')], 1))
    return [dict(rank=rank, team=team(code), w=int(table['win_' + code]), l=int(table['loss_' + code]))
            for rank, code in sorted(order)]


def complete_standings_fields(rows, table):
    """Fill arithmetic standings fields and preserve the source's qualification labels."""
    leader = min(rows, key=lambda row: row['rank'])
    for row in rows:
        row['gp'] = row['w'] + row['l']
        row['pct'] = round(row['w'] / row['gp'], 3) if row['gp'] else 0
        behind = (leader['w'] - row['w'] + row['l'] - leader['l']) / 2
        row['gb'] = '\u2014' if behind == 0 else f'{behind:g}'
        result = table.get(f'result{row["rank"]}', '')
        row['qualification'] = history.plain(table.get('text_' + result, '')) or None
        if table.get('ranking_style') == 'points':
            # These basketball source tables award two points for a win and
            # one for a loss; retain any explicitly configured weights.
            row['table_points'] = (int(table.get('win_points', 2)) * row['w']
                                   + int(table.get('loss_points', 1)) * row['l'])
    return rows


def raw_article(title):
    match = re.fullmatch(r'UAAP[ _]Season[ _](\d+)(.*)', title)
    if match:
        season, suffix = int(match[1]), match[2].replace('_', ' ')
        filename = ((f'awards-wiki{season}.txt' if season <= 64 else f'main-season{season}.txt') if not suffix else
                    f'tournament-men{season}.txt' if "men's" in suffix else f'tournament-wiki{season}.txt')
    else:
        filename = quote(title, safe='') + '.txt'
    path = Path('cache/ext') / filename
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        history.fetch('https://en.wikipedia.org/w/index.php?title=' + quote(title) + '&action=raw', str(path), False)
    return path.read_text(encoding='utf-8')


def season_article(season, *, main_basketball=False):
    """Return source wikitext including the tables rendered from other articles."""
    title = f'UAAP Season {season}' if main_basketball else primary_title(season)
    if title is None:
        return '', []
    sources = []

    def expand(title, stack=()):
        assert title not in stack, ('Circular Wikipedia transclusion', stack, title)
        url = article_url(title)
        if url not in sources:
            sources.append(url)
        text = raw_article(title)
        if main_basketball and not stack:
            start = re.search(r'^==\s*Basketball\s*==\s*$', text, re.M | re.I)
            assert start, (season, 'No Basketball section')
            part = text[start.end():]
            end = re.search(r'^==[^=].*?==\s*$', part, re.M)
            part = part[:end.start()] if end else part
            # Men's headings vary from levels 3 to 5. Stop before women/juniors
            # so their tables can never fill a missing men's field.
            end = re.search(r'^={2,6}\s*(?:Women\W*s|Juniors\b|Boys\W*|Girls\W*)', part, re.M | re.I)
            text = part[:end.start()] if end else part
            text = re.sub(r'<!--.*?-->', '', text, flags=re.S)
        redirect = re.match(r'\s*#redirect\s*\[\[([^]#]+)(?:#[^]]*)?\]\]', text, re.I)
        if redirect:
            return expand(redirect[1], (*stack, title))

        def section(match):
            parent, label = match[1].strip(), match[2].strip()
            parent_text = expand(parent, (*stack, title))
            begin = re.search(r'<section\s+begin=["\']' + re.escape(label) + r'["\']\s*/>', parent_text, re.I)
            end = re.search(r'<section\s+end=["\']' + re.escape(label) + r'["\']\s*/>', parent_text, re.I)
            assert begin and end and begin.end() <= end.start(), (parent, label)
            return parent_text[begin.end():end.start()]

        return re.sub(r'\{\{#section:([^|}]+)\|([^}]+)\}\}', section, text)

    return expand(title), sources
