# Builds REQUIREMENT_TRACEABILITY.xlsx and TEST_SCENARIOS.xlsx from tools/data.py,
# and exports src/data/*.json for the presentation.
import json, os, sys
from collections import Counter
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill, Border, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.table import Table, TableStyleInfo

sys.path.insert(0, os.path.dirname(__file__))
import data  # noqa: E402

ROOT = os.path.join(os.path.dirname(__file__), '..')
HEAD = PatternFill('solid', fgColor='0F4C5C')
FILL = {
    'Pass': 'D8F1DE', 'Fail': 'F8D4CF', 'Blocked': 'FBEBC8',
    data.IT: 'D8F1DE', data.I: 'E3EEF7', data.P: 'FBEBC8', data.N: 'F8D4CF', data.NV: 'EDE6F7',
}
thin = Side(style='thin', color='C9D6D2')


def sheet(ws, headers, rows, widths, status_col):
    ws.append(headers)
    for r in rows:
        ws.append(list(r))
    for i, w in enumerate(widths, 1):
        ws.column_dimensions[get_column_letter(i)].width = w
    for c in ws[1]:
        c.font = Font(bold=True, color='FFFFFF')
        c.fill = HEAD
        c.alignment = Alignment(wrap_text=True, vertical='center')
    for row in ws.iter_rows(min_row=2):
        for c in row:
            c.alignment = Alignment(wrap_text=True, vertical='top')
            c.border = Border(top=thin, bottom=thin, left=thin, right=thin)
        st = row[status_col].value
        if st in FILL:
            row[status_col].fill = PatternFill('solid', fgColor=FILL[st])
    ws.freeze_panes = 'B2'
    ref = f'A1:{get_column_letter(len(headers))}{len(rows) + 1}'
    t = Table(displayName=ws.title.replace(' ', '_'), ref=ref)
    t.tableStyleInfo = TableStyleInfo(name='TableStyleLight9', showRowStripes=False)
    ws.add_table(t)


def summary(ws, title, counts, note):
    ws.append([title])
    ws['A1'].font = Font(bold=True, size=14)
    ws.append([note])
    ws.append([])
    ws.append(['Status', 'Count'])
    for c in ws[4]:
        c.font = Font(bold=True, color='FFFFFF')
        c.fill = HEAD
    for k, v in counts:
        ws.append([k, v])
        if k in FILL:
            ws.cell(ws.max_row, 1).fill = PatternFill('solid', fgColor=FILL[k])
    ws.append(['Total', sum(v for _, v in counts)])
    ws.column_dimensions['A'].width = 34
    ws.column_dimensions['B'].width = 12


# ---------- traceability
scen = {s[0]: s for s in data.S}
rows = []
for (rid, name, desc, typ, ref, src, plat, status, tests, notes) in data.Q:
    ids = [t.strip().split(' ')[0] for t in tests.split(',') if t.strip().startswith('TS-')]
    results = sorted({scen[i][8] for i in ids if i in scen})
    evid = '; '.join(scen[i][9] for i in ids if i in scen)
    rows.append((rid, name, desc, typ, f'Al_Haris_Documentation_v11_EN1, {ref}', src, plat, status, tests, ' / '.join(results) or '—', evid or '—', notes))

wb = Workbook()
ws = wb.active
ws.title = 'Summary'
counts = Counter(r[7] for r in rows)
summary(ws, 'Al-Haris — Requirement Traceability', [(s, counts.get(s, 0)) for s in data.STATUS_ORDER],
        'A requirement is "Implemented and tested" only when a linked test scenario was executed and passed in this review. Code existence alone is "Implemented".')
ws2 = wb.create_sheet('Traceability')
sheet(ws2, ['Requirement ID', 'Requirement Name', 'Requirement Description', 'Requirement Type', 'Documentation Reference', 'Source File / Class / Function', 'Platform', 'Implementation Status', 'Test Case ID', 'Test Result', 'Evidence Reference', 'Notes / Discrepancies'],
      rows, [11, 30, 34, 18, 28, 42, 20, 24, 24, 14, 50, 44], 7)
wb.save(os.path.join(ROOT, 'REQUIREMENT_TRACEABILITY.xlsx'))

# ---------- test scenarios
wb = Workbook()
ws = wb.active
ws.title = 'Summary'
c2 = Counter(s[8] for s in data.S)
summary(ws, 'Al-Haris — Test Scenarios', [(k, c2.get(k, 0)) for k in ('Pass', 'Fail', 'Blocked')],
        'Pass = executed in this review (or a recorded measurement, noted per row) with the expected result. Blocked = could not be executed; the reason is in Technical notes.')
ws2 = wb.create_sheet('Scenarios')
sheet(ws2, ['Scenario ID', 'Area', 'Feature', 'Platform', 'Preconditions', 'Test steps', 'Expected result', 'Actual result', 'Pass / Fail / Blocked', 'Screenshot or evidence reference', 'Technical notes'],
      data.S, [11, 16, 36, 20, 26, 42, 40, 40, 12, 48, 40], 8)
wb.save(os.path.join(ROOT, 'TEST_SCENARIOS.xlsx'))

# ---------- JSON for the presentation
os.makedirs(os.path.join(ROOT, 'src', 'data'), exist_ok=True)
json.dump({'requirements': [dict(zip(['id', 'name', 'desc', 'type', 'ref', 'src', 'platform', 'status', 'tests', 'result', 'evidence', 'notes'], r)) for r in rows],
           'counts': dict(counts)}, open(os.path.join(ROOT, 'src', 'data', 'requirements.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
json.dump({'scenarios': [dict(zip(['id', 'area', 'feature', 'platform', 'pre', 'steps', 'expected', 'actual', 'status', 'evidence', 'notes'], s)) for s in data.S],
           'counts': dict(c2)}, open(os.path.join(ROOT, 'src', 'data', 'scenarios.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('requirements', len(rows), dict(counts))
print('scenarios', len(data.S), dict(c2))
