"""Refresh site JSON after seeding historical ROY review records."""
import os
import sys
from pathlib import Path

import build_search_index
import build_site_data

ROOT = Path(__file__).resolve().parents[1]
os.chdir(ROOT)
for season in (tuple(int(value) for value in sys.argv[1:]) or (77, 78, 79, 80, 81, 82, 84, 85)):
    build_site_data.build_season(str(season))
build_search_index.main()
