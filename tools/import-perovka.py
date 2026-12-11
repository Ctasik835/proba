"""Generate the daily Perovka gauge data from the repository workbook."""
import json
from datetime import date, timedelta
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
WORKBOOK = ROOT / 'Перовка_ИТОГ_расчёт_и_пояснения.xlsx'
ARCHIVE = ROOT / 'perovka-observations.js'

with ZipFile(WORKBOOK) as workbook:
    sheet = ET.fromstring(workbook.read('xl/worksheets/sheet14.xml'))
    rows = []
    for row in sheet.findall('.//{*}row')[1:]:
        columns = {
            cell.attrib['r'].rstrip('0123456789'): cell.findtext('{*}v')
            for cell in row.findall('{*}c')
        }
        if not columns.get('A'):
            continue
        day = date(1899, 12, 30) + timedelta(days=int(columns['A']))
        rows.append((day.isoformat(), float(columns['F']), float(columns['B'])))

days, discharge, stage = zip(*rows)
assert len(days) == 1827 and days[0] == '2008-01-01' and days[-1] == '2012-12-31'
assert all(date.fromisoformat(b) - date.fromisoformat(a) == timedelta(days=1)
           for a, b in zip(days, days[1:]))
output = {'station': '72007', 'start': days[0], 'end': days[-1], 'q': discharge, 'stageCm': stage}
ARCHIVE.write_text(
    '/* Перовка, пост 72007. Лист «Наблюдения 2008–2012». См. tools/import-perovka.py. */\n'
    'window.PEROVKA_OBSERVATIONS = ' + json.dumps(output, separators=(',', ':')) + ';\n',
    encoding='utf-8',
)
