"""Read official box-score pictures offline and write one Excel file per game.

    box_scores/s84_game-1/any-picture.png   ->   box_scores/s84_game-1/s84_game-1.xlsx

    python scan_box_scores.py                          scan every folder without an xlsx
    python scan_box_scores.py box_scores/s84_game-1    scan one folder
    python scan_box_scores.py --force                  rescan and overwrite existing xlsx

Works on the ruled UAAP sheets: "Official Game Statistics" (with or without OFD)
and the newer LiveStats sheet. Nothing is uploaded and no AI tokens are used.
Values are never guessed: anything unreadable or inconsistent is marked in the xlsx.
"""
import argparse
import re
import subprocess
import sys
from difflib import get_close_matches
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OCR_PYTHON = ROOT / '.ocr-venv' / 'Scripts' / 'python.exe'
try:
    import cv2
    import numpy as np
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill
    from openpyxl.utils import get_column_letter
    from rapidocr import RapidOCR
    from rapidocr.ch_ppocr_rec.typings import TextRecInput
except ImportError:
    if OCR_PYTHON.exists() and Path(sys.prefix).resolve() != OCR_PYTHON.parents[1]:
        sys.exit(subprocess.call([str(OCR_PYTHON), *sys.argv]))
    sys.exit('OCR packages are missing. Set them up once with Python 3.13:\n'
             '  py -3.13 -m venv .ocr-venv\n'
             '  .ocr-venv\\Scripts\\python -m pip install rapidocr==3.10.1 onnxruntime openpyxl')

IMAGES = {'.png', '.jpg', '.jpeg', '.webp', '.bmp'}
TEAMS = {'LASALLE': 'DLSU', 'DELASALLE': 'DLSU', 'DLSU': 'DLSU', 'ATENEO': 'ADMU', 'ADMU': 'ADMU',
         'ADAMSON': 'ADU', 'ADU': 'ADU', 'UP': 'UP', 'UE': 'UE', 'NU': 'NU', 'FEU': 'FEU', 'UST': 'UST'}
MONTHS = 'January February March April May June July August September October November December'.split()
HEADERS = {'NO': 'jersey', 'S': 'starter', 'PLAYERNAME': 'name', 'NAME': 'name', 'MIN': 'min',
           'PTS': 'pts', 'TOT': 'reb', 'OFF': 'oreb', 'OR': 'oreb', 'DR': 'dreb', 'DEF': 'dreb',
           'AST': 'ast', 'STL': 'stl', 'OFD': 'fouls_drawn', 'FD': 'fouls_drawn', 'TO': 'tov',
           'FOR': 'blk', 'BLK': 'blk', 'REC': 'blocks_received', 'FOULS': 'pf', 'PF': 'pf'}
SHOTS = ('fg', 'fg3', 'fg2', 'ft')
# Known column orders, used only to fill headers that could not be read.
LAYOUTS = [layout.split() for layout in (
    'jersey starter name min pts fg - fg3 - fg2 - ft - reb oreb ast stl tov blk blocks_received pf plus_minus',
    'jersey starter name min pts fg - fg3 - fg2 - ft - reb oreb ast stl fouls_drawn tov blk blocks_received pf plus_minus',
    'jersey name min fg - fg3 - fg2 - ft - oreb dreb reb ast tov stl blk pf fouls_drawn plus_minus pts')]
NEEDED = {'jersey', 'name', 'min', 'pts', 'fg', 'fg3', 'ft', 'reb', 'oreb', 'ast', 'stl', 'tov', 'blk', 'pf'}
COUNTS = ('pts', 'fgm', 'fga', 'fg2m', 'fg2a', 'fg3m', 'fg3a', 'ftm', 'fta', 'oreb', 'dreb', 'reb',
          'ast', 'tov', 'stl', 'blk', 'blocks_received', 'pf', 'fouls_drawn', 'plus_minus')
# Same columns as data/s<N>/player_game_stats.csv, plus the printed name.
SITE_FIELDS = ('season,game_id,date,team,opponent,player,jersey,pos,starter,dnp,min,pts,fgm,fga,fg2m,'
               'fg2a,fg3m,fg3a,ftm,fta,oreb,dreb,reb,ast,tov,stl,blk,pf,fouls_drawn,plus_minus,'
               'penalty_fouls,blocks_received,source_player').split(',')


# ---------- picture -> ruled cells ----------

def load(path):
    image = cv2.imdecode(np.fromfile(str(path), np.uint8), cv2.IMREAD_COLOR)
    if image is None:
        raise ValueError('not a readable picture')
    scale = 2000 / image.shape[1]
    if scale > 1:  # Bigger text separates more cleanly from the ruled lines.
        image = cv2.resize(image, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)
    return image


def find_cells(image, faintness):
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    ink = cv2.adaptiveThreshold(gray, 255, cv2.ADAPTIVE_THRESH_MEAN_C, cv2.THRESH_BINARY_INV, 41, 12)
    # Borders can be much fainter than text, but they are long and straight.
    faint = cv2.adaptiveThreshold(gray, 255, cv2.ADAPTIVE_THRESH_MEAN_C, cv2.THRESH_BINARY_INV, 41, faintness)
    width = image.shape[1]
    horizontal = cv2.morphologyEx(faint, cv2.MORPH_OPEN, np.ones((1, width // 35), np.uint8))
    # Digits are shorter than a full row, so only real borders survive this.
    vertical = cv2.morphologyEx(faint, cv2.MORPH_OPEN, np.ones((width // 68, 1), np.uint8))
    lines = cv2.dilate(horizontal | vertical, np.ones((3, 3), np.uint8))
    lines = cv2.morphologyEx(lines, cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8))
    _, _, stats, _ = cv2.connectedComponentsWithStats(cv2.bitwise_not(lines), connectivity=4)
    cells = [(int(x), int(y), int(x + w), int(y + h)) for x, y, w, h, area in stats[1:]
             if w >= 10 and 18 <= h <= 160 and area >= .75 * w * h and w < .9 * width]
    return cells, cv2.bitwise_and(ink, cv2.bitwise_not(lines))


def group_rows(cells):
    rows = []
    for cell in sorted(cells, key=lambda c: (c[1], c[0])):
        for row in rows[-6:]:
            if abs(row[0][1] - cell[1]) <= 9 and abs(row[0][3] - cell[3]) <= 9:
                row.append(cell)
                break
        else:
            rows.append([cell])
    return [sorted(row) for row in rows]


def find_tables(rows):
    """A player table is a block of rows sharing the same 20+ columns."""
    tables = []
    for row in rows:
        if len(row) < 19:
            continue
        last = tables[-1] if tables else None
        gap = row[0][1] - last[-1][0][3] if last else None
        if last and len(last[0]) == len(row) and gap < 25:
            last.append(row)
        else:
            tables.append([row])
    return [table for table in tables if len(table) >= 4]


def find_layout(image):
    """Try several border sensitivities and keep the one with the most intact rows."""
    best = None
    for faintness in (4, 7, 12):
        cells, ink = find_cells(image, faintness)
        rows = group_rows(cells)
        tables = find_tables(rows)
        score = (sum(len(table) for table in tables if len(table[0]) in (22, 23)), -len(tables), len(cells))
        if best is None or score > best[0]:
            best = score, cells, ink, rows, tables
    return best[1:]


class Reader:
    def __init__(self):
        self.engine = RapidOCR(params={'Global.log_level': 'error'})
        self.recognize = self.engine._load_rec_model()  # Text recognition only, no page search.
        self.recognize.rec_image_shape = [3, 48, 96]  # Cells are narrow; the default pads to 320.

    def crops(self, image, ink, cell):
        """Text lines inside a cell, tightly cropped."""
        x0, y0, x1, y1 = cell
        part = ink[y0:y1, x0:x1]
        filled = np.where((part > 0).any(axis=1))[0]
        if not len(filled):
            return []
        found = []
        for group in np.split(filled, np.where(np.diff(filled) > 4)[0] + 1):
            if len(group) < 4:
                continue
            top, bottom = max(group[0] - 5, 0), min(group[-1] + 6, y1 - y0)
            columns = np.where((part[group[0]:group[-1] + 1] > 0).any(axis=0))[0]
            left, right = max(columns[0] - 7, 0), min(columns[-1] + 8, x1 - x0)
            crop = image[y0 + top:y0 + bottom, x0 + left:x0 + right]
            found.append(cv2.copyMakeBorder(crop, 4, 4, 8, 8, cv2.BORDER_CONSTANT, value=(255, 255, 255)))
        return found

    def cells(self, image, ink, cells):
        """OCR many cells at once; returns {cell: (text, confidence)}."""
        crops, owner = [], []
        for cell in dict.fromkeys(cells):
            for crop in self.crops(image, ink, cell):
                crops.append(crop)
                owner.append(cell)
        result = {cell: ('', 1.0) for cell in cells}
        if crops:
            output = self.recognize(TextRecInput(img=crops))
            read = [(text.strip(), float(score)) for text, score in zip(output.txts, output.scores)]
            weak = [i for i, (text, score) in enumerate(read) if not text or score < .75]
            if weak:  # Second look with a different amount of padding.
                self.recognize.rec_image_shape = [3, 48, 320]
                output = self.recognize(TextRecInput(img=[crops[i] for i in weak]))
                self.recognize.rec_image_shape = [3, 48, 96]
                for i, text, score in zip(weak, output.txts, output.scores):
                    if text.strip() and (not read[i][0] or score > read[i][1]):
                        read[i] = text.strip(), float(score)
            for cell, (text, score) in zip(owner, read):
                old, old_score = result[cell]
                result[cell] = ((old + ' ' + text).strip(), min(old_score, score))
        return result

    def lines(self, image, ink, cell):
        crops = self.crops(image, ink, cell)
        return list(self.recognize(TextRecInput(img=crops)).txts) if crops else []

    def page(self, image):
        """Free text (titles, team names) as (x, y, text), top to bottom."""
        if image.shape[0] < 12:
            return []
        pad = 150  # The text detector misses lines in very thin strips.
        image = cv2.copyMakeBorder(image, pad, pad, 0, 0, cv2.BORDER_CONSTANT, value=(255, 255, 255))
        output = self.engine(image, use_cls=False)
        if output.txts is None:
            return []
        return sorted(((float(box[:, 0].min()), float(box[:, 1].mean()) - pad, text.strip())
                       for box, text in zip(output.boxes, output.txts)), key=lambda item: item[1])


# ---------- text -> values ----------

DIGITS = str.maketrans({'O': '0', 'o': '0', 'Q': '0', 'D': '0', 'l': '1', 'I': '1', 'i': '1', '|': '1',
                        't': '1', 'S': '5', 's': '5', 'B': '8', 'Z': '2', 'z': '2',
                        '−': '-', '–': '-', '—': '-', '：': ':', '／': '/', ' ': None})


def integer(text):
    text = text.translate(DIGITS).strip('.,')
    return int(text) if re.fullmatch(r'[+-]?\d{1,3}', text) else None


def shot(text):
    text = text.translate(DIGITS)
    match = re.fullmatch(r'(\d{1,3})/(\d{1,3})', text)
    if match:
        return int(match[1]), int(match[2])
    # "4/7" is sometimes read as "417". The slash is always printed, so accept the
    # split only when exactly one gives made <= attempted.
    splits = [(int(text[:i]), int(text[i + 1:])) for i in range(1, len(text) - 1)
              if text.isdecimal() and text[i] == '1'
              and all(part == str(int(part)) for part in (text[:i], text[i + 1:]))]
    splits = [pair for pair in splits if pair[0] <= pair[1]]
    return splits[0] if len(splits) == 1 and len(text) <= 5 else (None, None)


def seconds(text):
    """MM:SS on newer sheets, decimal minutes (30.17) on older ones."""
    text = text.translate(DIGITS).replace(',', '.')
    match = re.fullmatch(r'(\d{1,3}):([0-5]\d)', text)
    if match:
        return int(match[1]) * 60 + int(match[2])
    return round(float(text) * 60) if re.fullmatch(r'\d{1,3}\.\d\d', text) else None


def letters(text):
    return re.sub(r'[^A-Z]', '', text.upper())


def team_code(text):
    for candidate in [*reversed(re.findall(r'\(([^()]+)\)', text)), text]:
        if letters(candidate) in TEAMS:
            return TEAMS[letters(candidate)]
    return None


def full_name(text):
    text = re.sub(r'\s+', ' ', re.sub(r'^[*＊\s]+', '', text)).replace('，', ',').strip()
    if ',' in text:  # "Melecio, Aljun"
        last, first = text.split(',', 1)
        text = f'{first.strip()} {last.strip()}'
    return re.sub(r'(?<=[a-z])(?=[A-Z][a-z])', ' ', text) if ' ' not in text else text


def site_name(name):
    parts = name.split(' ', 1)
    return f'{parts[0][0]}. {parts[1]}' if len(parts) == 2 else name


def read_columns(reader, image, ink, cells, first_row):
    """Match each column to a stat by its printed header, so layouts may differ."""
    top = first_row[0][1]
    above = []
    for x0, _, x1, _ in first_row:
        middle = (x0 + x1) / 2
        stack = sorted((c for c in cells if c[0] <= middle <= c[2] and top - 110 < c[1] and c[3] <= top + 4),
                       key=lambda c: -c[3])
        above.append(stack[:2])
    texts = reader.cells(image, ink, [cell for stack in above for cell in stack])
    columns, unread = [], set()
    for stack in above:
        labels = [texts[cell][0] for cell in stack] + ['', '']
        label, parent = labels[0], labels[1].upper()
        key = letters(label)
        if '/' in label and 'M' in key:
            field = ('fg3' if '3' in parent else 'fg2' if '2' in parent else
                     'ft' if 'THROW' in parent or 'FREE' in parent else
                     'fg' if 'FG' in parent or 'GOAL' in parent else None)
            if field is None:
                unread.add(len(columns))
        elif '%' in label:
            field = None
        elif not key and re.search(r'[+\-/]', label):
            field = 'plus_minus'
        else:
            close = get_close_matches(key, HEADERS, 1, .75)
            field = HEADERS.get(key) or (HEADERS[close[0]] if close else None)
            if field is None:
                unread.add(len(columns))
        columns.append(field)
    if unread and len(unread) <= len(columns) // 2:
        fits = [layout for layout in LAYOUTS if len(layout) == len(columns) and all(
            index in unread or (field or '-') == layout[index] for index, field in enumerate(columns))]
        if len(fits) == 1:
            columns = [None if field == '-' else field for field in fits[0]]
    header_top = min((stack[0][1] for stack in above if stack), default=top)
    return columns, header_top


def parse_row(fields, texts, starred=None):
    row, doubts, raw = {}, set(), {}
    for field, (text, score) in zip(fields, texts):
        if field is None or field in ('name', 'starter'):
            continue
        raw[field] = raw[field + 'm'] = raw[field + 'a'] = text
        if field in SHOTS:
            made, tried = shot(text)
            row[field + 'm'], row[field + 'a'] = made, tried
            if made is None or score < .6:
                doubts |= {field + 'm', field + 'a'}
            continue
        row[field] = seconds(text) if field == 'min' else integer(text)
        if row[field] is None or score < .6:
            doubts.add(field)
    if starred is not None:
        row['starter'] = starred
    if 'dreb' not in row and None not in (row.get('reb'), row.get('oreb')):
        row['dreb'] = row['reb'] - row['oreb']
    row['doubts'], row['raw'] = doubts, raw
    return row


def read_table(reader, image, ink, cells, rows, table):
    columns, header_top = read_columns(reader, image, ink, cells, table[0])
    missing = NEEDED - set(columns)
    if missing:
        return None, header_top, f'table skipped, columns not found: {", ".join(sorted(missing))}'
    name_at = columns.index('name')
    bottom = table[-1][0][3]
    # Include the merged "Team" and "Totals" rows directly below the players.
    extra = [row for row in rows if len(row) >= 4 and bottom - 10 < row[0][1] < bottom + 90]
    wanted = [c for row in table for c, field in zip(row, columns) if field and field != 'starter']
    wanted += [c for row in extra for c in row]
    text = reader.cells(image, ink, wanted)
    centers = [((c[0] + c[2]) / 2, field) for c, field in zip(table[0], columns)]

    players, team_row, totals = [], {}, None
    for row in [*table, *extra]:
        label = ' '.join(text.get(c, ('',))[0] for c in row[:name_at + 1]).upper()
        if 'FG' in label:
            continue
        if 'TOTAL' in label or re.match(r'\W*TEAM', label):
            fields, values = [], []
            for cell in row:
                inside = [field for x, field in centers if cell[0] <= x <= cell[2]]
                if len(inside) == 1 and inside[0] not in (None, 'name', 'jersey', 'starter') and text[cell][0]:
                    fields.append(inside[0])
                    values.append(text[cell])
            parsed = parse_row(fields, values)
            if 'TOTAL' not in label:
                team_row = parsed
            elif totals is None:
                totals = parsed
            continue
        if len(row) != len(columns):
            continue
        printed, score = text[row[name_at]]
        if not printed:
            continue
        if 'starter' in columns:
            x0, y0, x1, y1 = row[columns.index('starter')]
            starred = int((ink[y0 + 2:y1 - 2, x0 + 2:x1 - 2] > 0).sum()) > 12
        else:
            starred = printed.startswith(('*', '＊'))
        parsed = parse_row(columns, [text.get(c, ('', 1)) for c in row], starred)
        parsed['name'] = full_name(printed)
        if score < .8:
            parsed['doubts'].add('name')
        players.append(parsed)
    end = max([row[0][3] for row in extra] + [bottom])
    return dict(players=players, team_row=team_row, totals=totals, end=end), header_top, None


def read_game_text(items):
    """Title-block details. Anything absent stays blank."""
    text = '\n'.join(item[2] for item in items)
    info = {}
    for key, pattern in (('season', r'Season\s*(\d{2})'), ('game', r'Game\s*No[.:\s]*(\d+)')):
        match = re.search(pattern, text, re.I)
        info[key] = int(match[1]) if match else None
    month = '(' + '|'.join(MONTHS) + ')'
    numeric = re.search(r'(\d\d)/(\d\d)/(?:20)?(\d\d)', text)
    worded, year = re.search(month + r'\s*(\d{1,2})\s*,', text), re.search(r'\b20(\d\d)\b', text)
    if numeric:
        info['date'] = '/'.join(numeric.groups())
    elif worded and year:
        info['date'] = f'{MONTHS.index(worded[1]) + 1:02}/{int(worded[2]):02}/{year[1]}'
    venue = re.search(r'Venue:\s*(.+)', text) or re.search(r'^(.+?),\s*' + month, text, re.M)
    info['venue'] = venue[1].strip() if venue else None
    info['partial'] = bool(re.search(r'\b(First Half|Halftime)\b', text, re.I)) or None
    return info


def quarters_for(team, items):
    """The line that starts with this team's name and continues with 4+ period scores."""
    for item in items:
        if team_code(item[2]) != team:
            continue
        line = sorted(o for o in items if abs(o[1] - item[1]) <= 16 and o[0] > item[0])
        numbers = [integer(part) for other in line for part in other[2].split()]
        if len(numbers) >= 4 and None not in numbers:
            return numbers
    return []


def read_analysis(reader, image, ink, rows, skip):
    """Small team tables: points off turnovers, bench points, paint points and so on."""
    runs = []
    for row in rows:
        if any(top <= row[0][1] <= bottom for top, bottom in skip):
            continue
        run = [row[0]]
        for cell in row[1:]:
            if cell[0] - run[-1][2] < 20:
                run.append(cell)
            else:
                runs.append(run)
                run = [cell]
        runs.append(run)
    runs = [run for run in runs if 2 <= len(run) <= 6]
    text = reader.cells(image, ink, [cell for run in runs for cell in run])
    stats = []
    for run in runs:
        label, values = '', []
        for value in [*(text[cell][0] for cell in run), 'end']:
            if re.search(r'[A-Za-z]{2}', value):
                if values:
                    if label:
                        stats.append((label, values))
                    label, values = '', []
                label = f'{label} {value}'.strip()
            elif value:
                values.append(value)
    return [(label, values) for label, values in stats if len(values) <= 2]


def scan_image(reader, path):
    image = load(path)
    cells, ink, rows, tables = find_layout(image)
    problems, teams, skip, all_text, previous = [], [], [], [], 0
    for table in tables:
        parsed, header_top, error = read_table(reader, image, ink, cells, rows, table)
        if error:
            problems.append(error)
            continue
        items = [(x, y + previous, t) for x, y, t in reader.page(image[previous:header_top])]
        all_text += items
        # The team's own heading is the closest team name above its table.
        named = [(y, team_code(t)) for x, y, t in items if team_code(t) and x < image.shape[1] * .4]
        parsed['team'] = max(named)[1] if named else None
        if not named:
            strip = (0, previous, int(image.shape[1] * .4), header_top)
            codes = [team_code(line) for line in reader.lines(image, ink, strip)]
            parsed['team'] = next((code for code in reversed(codes) if code), None)
        teams.append(parsed)
        skip.append((header_top - 5, parsed['end'] + 5))
        previous = parsed['end']
    if not teams:
        problems.append('no player box-score table found')
        return {}, [], [], problems
    for team in teams:
        team['quarters'] = quarters_for(team['team'], all_text)
    return read_game_text(all_text), teams, read_analysis(reader, image, ink, rows, skip), problems


# ---------- checks ----------

def check_team(team):
    """Compare every number with the sheet's own arithmetic and printed totals."""
    notes, code = [], team['team'] or '?'

    for row in team['players']:
        get = row.get
        for field in sorted(row['doubts']):
            notes.append((code, row['name'], f"{field}: hard to read ({row['raw'].get(field) or 'blank'!r}), please check"))

        def note(fields, message):
            notes.append((code, row['name'], message))
            row['doubts'] |= set(fields)

        if None not in (get('pts'), get('fgm'), get('fg3m'), get('ftm')) and \
                get('pts') != 2 * get('fgm') + get('fg3m') + get('ftm'):
            note(['pts', 'fgm', 'fg3m', 'ftm'], 'PTS does not match the made shots')
        for end, word in (('m', 'made'), ('a', 'attempts')):
            fields = [f'fg2{end}', f'fg3{end}', f'fg{end}']
            two, three, both = map(get, fields)
            if None not in (two, three, both) and two + three != both:
                note(fields, f'2P + 3P {word} do not equal FG')
        for kind in SHOTS:
            made, tried = get(kind + 'm'), get(kind + 'a')
            if None not in (made, tried) and made > tried:
                note([kind + 'm', kind + 'a'], f'{kind}: more made than attempted')
        if None not in (get('oreb'), get('dreb'), get('reb')) and \
                (get('dreb') < 0 or get('oreb') + get('dreb') != get('reb')):
            note(['oreb', 'dreb', 'reb'], 'rebounds do not add up')
    starters = sum(bool(row.get('starter')) for row in team['players'])
    if starters != 5:
        notes.append((code, 'TEAM', f'{starters} starters marked (expected 5)'))
    totals = team['totals']
    if not totals:
        notes.append((code, 'TEAM', 'Totals row not found, so the columns were not verified'))
        return notes
    for field in ('min', *COUNTS):
        values = [row.get(field) for row in team['players']]
        printed = totals.get(field)
        if printed is None:
            if any(value is not None for value in values):
                notes.append((code, 'TOTALS', f'{field}: printed total not read, column not verified'))
            continue
        if None in values:
            continue
        added = sum(values) + (team['team_row'].get(field) or 0)
        accepted = {printed}
        if field == 'plus_minus':  # Newer sheets print the margin, which five players share.
            accepted.add(printed * 5)
            printed = min(accepted, key=lambda value: abs(value - added))
        if field == 'pf' and sum(values) == printed:
            continue  # Some sheets leave the coach's fouls out of the total.
        # Decimal-minute sheets round each player's time.
        if min(abs(added - value) for value in accepted) > (12 if field == 'min' else 0):
            show = (lambda s: f'{s // 60}:{s % 60:02}') if field == 'min' else str
            notes.append((code, 'TOTALS', f'{field}: rows add to {show(added)}, sheet implies {show(printed)}'))
    if not team['quarters']:
        notes.append((code, 'TEAM', 'quarter scores not read'))
    elif totals.get('pts') is not None and sum(team['quarters']) != totals['pts']:
        notes.append((code, 'TEAM', f"quarters {team['quarters']} do not add to {totals['pts']}"))
    return notes


# ---------- Excel ----------

def write_xlsx(path, season, game, info, teams, analysis, notes):
    bold, head = Font(bold=True, color='FFFFFF'), PatternFill('solid', fgColor='1F2A44')
    warn = PatternFill('solid', fgColor='FFD966')
    book = Workbook()
    book.remove(book.active)

    def sheet(title, header):
        page = book.create_sheet(title)
        page.append(header)
        for cell in page[1]:
            cell.font, cell.fill = bold, head
        page.freeze_panes = 'A2'
        return page

    def minutes(row, digits):
        return round(row['min'] / 60, digits) if row.get('min') is not None else None

    codes = [team['team'] for team in teams]
    players = sheet('Players', SITE_FIELDS)
    for team in teams:
        opponent = next((code for code in codes if code != team['team']), None)
        for row in team['players']:
            values = {**row, 'season': season, 'game_id': game, 'date': info.get('date'), 'team': team['team'],
                      'opponent': opponent, 'player': site_name(row['name']), 'source_player': row['name'],
                      'dnp': False, 'min': minutes(row, 6)}
            players.append([values.get(field) for field in SITE_FIELDS])
            for index, field in enumerate(SITE_FIELDS, 1):
                if field in row['doubts'] or ('player' in field and 'name' in row['doubts']):
                    players.cell(players.max_row, index).fill = warn

    total_page = sheet('Team Totals', ['team', 'row', 'min', *COUNTS])
    for team in teams:
        for label, row in (('Team/Coach', team['team_row']), ('Totals', team['totals'] or {})):
            total_page.append([team['team'], label, minutes(row, 2), *(row.get(field) for field in COUNTS)])

    game_page = sheet('Game', ['item', *codes])
    for key, value in (('season', season), ('game', game), ('date', info.get('date')), ('venue', info.get('venue'))):
        game_page.append([key, value])
    game_page.append(['final score', *((team['totals'] or {}).get('pts') for team in teams)])
    for index in range(max(len(team['quarters']) for team in teams)):
        game_page.append([f'Q{index + 1}' if index < 4 else f'OT{index - 3}',
                          *(dict(enumerate(team['quarters'])).get(index) for team in teams)])
    for label, values in analysis:
        game_page.append([label, *(int(v) if v.isdecimal() else v for v in values)])

    check_page = sheet('Check', ['team', 'where', 'what to check'])
    for note in notes or [('', '', 'All arithmetic and printed totals match.')]:
        check_page.append(note)
    for page in book:
        for index, column in enumerate(page.columns, 1):
            longest = max(len(str(cell.value)) for cell in column if cell.value is not None) \
                if any(cell.value is not None for cell in column) else 0
            page.column_dimensions[get_column_letter(index)].width = min(60, longest + 3)
    book.save(path)


def scan_folder(reader, folder):
    match = re.fullmatch(r's(\d+)_game-?(\d+)', folder.name, re.I)
    if not match:
        raise ValueError('folder name must look like s84_game-1')
    season, game = map(int, match.groups())
    info, teams, analysis, notes = {}, [], [], []
    for path in sorted(p for p in folder.iterdir() if p.suffix.lower() in IMAGES):
        try:
            found, page_teams, page_stats, problems = scan_image(reader, path)
        except ValueError as error:
            found, page_teams, page_stats, problems = {}, [], [], [str(error)]
        notes += [('', path.name, problem) for problem in problems]
        for key, value in found.items():
            if value is not None:
                info.setdefault(key, value)
        for team in page_teams:
            if team['team'] and team['team'] in [t['team'] for t in teams]:
                notes.append((team['team'], path.name, 'second box score for this team ignored'))
            else:
                teams.append(team)
        analysis += [item for item in page_stats if item not in analysis]
    if not teams:
        raise ValueError('; '.join(note[2] for note in notes) or 'no pictures in this folder')
    for key, expected in (('season', season), ('game', game)):
        if info.get(key) not in (None, expected):
            notes.append(('', 'FOLDER', f'picture says {key} {info[key]}, folder name says {expected}'))
    if info.get('partial'):
        notes.append(('', 'GAME', 'this is a FIRST HALF sheet, not the final box score'))
    if len(teams) != 2 or None in [team['team'] for team in teams]:
        notes.append(('', 'TEAMS', f"expected two named teams, found {[team['team'] for team in teams]}"))
    for team in teams:
        notes += check_team(team)
    target = folder / f'{folder.name}.xlsx'
    write_xlsx(target, season, game, info, teams, analysis, notes)
    return target, teams, notes


def main():
    parser = argparse.ArgumentParser(description='Read box-score pictures into Excel, offline.')
    parser.add_argument('folders', nargs='*', type=Path, help='game folders (default: all in box_scores)')
    parser.add_argument('--force', action='store_true', help='overwrite an existing xlsx')
    options = parser.parse_args()
    home = ROOT / 'box_scores'
    home.mkdir(exist_ok=True)
    folders = options.folders or sorted(p for p in home.iterdir() if p.is_dir())
    if not folders:
        print(f'Create a folder such as {home / "s84_game-1"} and put the pictures inside.')
    reader, failed = None, False
    for folder in folders:
        folder = folder.resolve()
        if (folder / f'{folder.name}.xlsx').exists() and not options.force:
            print(f'{folder.name}: already has an xlsx, skipped (use --force to rescan)')
            continue
        try:
            reader = reader or Reader()
            target, teams, notes = scan_folder(reader, folder)
        except (ValueError, OSError) as error:
            failed = True
            print(f'{folder.name}: FAILED - {error}')
            continue
        score = ', '.join(f"{team['team']} {(team['totals'] or {}).get('pts')}" for team in teams)
        print(f"{folder.name}: {score} | {sum(len(t['players']) for t in teams)} players | "
              f"{len(notes)} thing(s) to check -> {target}", flush=True)
        for note in notes:
            print('   -', ' | '.join(part for part in note if part))
    sys.exit(failed)


if __name__ == '__main__':
    main()
