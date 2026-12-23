"""Preserve published UAAP seeding when complete score datasets have tied teams."""
import json
from pathlib import Path
from historical_wikipedia import season_article, elimination_order


def build():
    for season in range(57, 90):
        folder = Path(f'data/s{season}')
        if not (folder / 'games.csv').exists():
            continue  # Published-standings seasons already retain their source order.
        text, sources = season_article(season)
        path = folder / 'season.json'
        config = json.loads(path.read_text(encoding='utf-8'))
        config['official_elimination_order'] = elimination_order(text)
        config['official_elimination_order_source'] = sources[0]
        path.write_text(json.dumps(config, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        print(f'Season {season}: published elimination seed order saved')


if __name__ == '__main__':
    build()
