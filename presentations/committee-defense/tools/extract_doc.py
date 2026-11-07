# -*- coding: utf-8 -*-
# Extracts the documented models straight from the original DOCX (no summaries):
# actors (Table 3-1), use cases (Tables 3-9 … 3-19), DFD symbols and stores (Tables 3-22, 3-23),
# the data dictionary (Table 3-24), and the original figures with their captions, sections and pages.
# Output: src/data/doc.json and public/figures/fig-<n>.png (original image bytes, unchanged).
import json, os, re, subprocess, sys, zipfile
from lxml import etree

ROOT = os.path.join(os.path.dirname(__file__), '..')
REL = os.path.join('docs', 'references', 'Al_Haris_Documentation_v11_EN1.docx')


def find_docx():
    # The reference folder is not tracked; a worktree finds it in the main checkout.
    common = subprocess.run(['git', 'rev-parse', '--git-common-dir'], cwd=ROOT, capture_output=True, text=True).stdout.strip()
    for c in (os.environ.get('ALHARIS_DOCX'), os.path.join(ROOT, '..', '..', REL),
              os.path.join(os.path.dirname(os.path.abspath(os.path.join(ROOT, common))), REL) if common else None):
        if c and os.path.isfile(c):
            return c
    raise SystemExit('documentation DOCX not found; set ALHARIS_DOCX')


DOCX = find_docx()
W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
A = 'http://schemas.openxmlformats.org/drawingml/2006/main'
R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
NS = {'w': W}
# Figures shown in the deck; the UI prototypes (Fig. 3-7 … 3-15) are not reproduced.
WANTED = ['1-1', '2-1', '2-2', '2-3', '2-4', '2-5', '2-6', '3-1', '3-2', '3-3', '3-4', '3-5', '3-6']


def clean(s):
    # Word inserts LRM marks and field spacing inside captions ("Fig. 1-‎1‎").
    s = s.replace('‎', '').replace('‏', '')
    s = re.sub(r'\s*-\s*(?=\d)', '-', s)
    return re.sub(r'\s+', ' ', s).strip()


def text(el, tabs=False):
    out = []
    for t in el.iter('{%s}t' % W, '{%s}tab' % W):
        out.append('\t' if t.tag.endswith('}tab') else t.text or '')
    return ''.join(out) if tabs else ''.join(x for x in out if x != '\t')


z = zipfile.ZipFile(DOCX)
rels = {r.get('Id'): r.get('Target') for r in etree.fromstring(z.read('word/_rels/document.xml.rels'))}
styles = etree.fromstring(z.read('word/styles.xml'))
style_name = {}
for s in styles.findall('w:style', NS):
    n = s.find('w:name', NS)
    style_name[s.get('{%s}styleId' % W)] = n.get('{%s}val' % W) if n is not None else ''
body = etree.fromstring(z.read('word/document.xml')).find('w:body', NS)

# Pass 1: linear list of blocks (paragraph / table), with the current heading.
blocks, heading = [], ''
for el in body:
    tag = etree.QName(el).localname
    if tag == 'p':
        st = el.find('w:pPr/w:pStyle', NS)
        st = style_name.get(st.get('{%s}val' % W), '') if st is not None else ''
        t = clean(text(el))
        imgs = [rels[b.get('{%s}embed' % R)] for b in el.iter('{%s}blip' % A)]
        if st.lower().startswith('heading') and t:
            heading = t
        blocks.append({'kind': 'p', 'style': st, 'text': t, 'raw': text(el, tabs=True), 'imgs': imgs, 'section': heading})
    elif tag == 'tbl':
        rows = []
        for tr in el.findall('w:tr', NS):
            rows.append([clean(' '.join(text(p) for p in tc.findall('.//w:p', NS))) for tc in tr.findall('w:tc', NS)])
        blocks.append({'kind': 't', 'rows': rows, 'section': heading})

# Page numbers come from the document's own list of figures and tables.
pages = {}
for b in blocks:
    if b['kind'] == 'p' and b['style'] == 'table of figures':
        # "<caption>\t<page>": the page is the last tab-separated field.
        caption, _, page = b['raw'].rpartition('\t')
        m = re.match(r'(Fig\.|Table) (\d-\d+),', clean(caption))
        if m and page.strip().isdigit():
            pages[(m.group(1), m.group(2))] = int(page)


def section_no(title):
    m = re.match(r'(\d+(?:\.\d+)*)', title)
    return m.group(1) if m else title


# Figures: an image paragraph followed by its caption.
figures = {}
for i, b in enumerate(blocks):
    if b['kind'] == 'p' and b['imgs']:
        cap = blocks[i + 1]['text'] if i + 1 < len(blocks) else ''
        m = re.match(r'Fig\. (\d-\d+), (.*)', cap)
        if not m:
            continue
        n = m.group(1)
        figures[n] = {'n': n, 'caption': m.group(2), 'section': b['section'], 'sectionNo': section_no(b['section']),
                      'page': pages.get(('Fig.', n)), 'media': b['imgs'][0]}


def table_after(caption_prefix):
    # The table that follows the caption paragraph "Table X-Y, …".
    for i, b in enumerate(blocks):
        if b['kind'] == 'p' and b['text'].startswith(caption_prefix + ','):
            for nb in blocks[i + 1:i + 4]:
                if nb['kind'] == 't':
                    return b, nb, blocks[i - 1].get('text', '') if i else ''
    raise SystemExit('table not found: ' + caption_prefix)


def tinfo(n):
    cap, tbl, before = table_after('Table ' + n)
    return {'n': n, 'caption': cap['text'].split(', ', 1)[1], 'section': cap['section'], 'sectionNo': section_no(cap['section']),
            'page': pages.get(('Table', n))}, tbl['rows'], before


def numbered(s, pat):
    # "1. a 2. b" → ['a', 'b'] keeping the documented numbers.
    parts = re.split(pat, ' ' + s)
    out = []
    for k in range(1, len(parts) - 1, 2):
        out.append({'id': parts[k], 'text': parts[k + 1].strip()})
    return out


meta_actors, rows, _ = tinfo('3-1')
actors = [{'actor': r[0], 'type': r[1], 'role': r[2]} for r in rows[1:]]

meta_sum, rows, _ = tinfo('3-9')
summary = {r[0]: {'name': r[1], 'brief': r[2], 'pillar': r[3]} for r in rows[1:]}

usecases = []
for k in range(10):
    n = f'3-{10 + k}'
    meta, rows, intro = tinfo(n)
    f = {r[0]: r[1] for r in rows if len(r) >= 2}
    head = f['Case identifier and name']
    uc_id, uc_name = head.split(': ', 1)
    usecases.append({
        'id': uc_id, 'name': uc_name, 'table': meta, 'intro': intro,
        'summary': summary[uc_id],
        'primary': f['Primary actor'], 'secondary': f['Secondary actors'],
        'description': f['Description'], 'pre': f['Preconditions'],
        'basic': numbered(f['Basic scenario'], r'\s(\d+)\.\s'),
        'alt': numbered(f['Alternative paths and exceptions'], r'\s(\d+[a-z])\.\s'),
        'post': f['Postconditions'],
        'reqs': [x.strip() for x in f['Associated requirements'].split(',')],
    })

meta_sym, rows, _ = tinfo('3-22')
symbols = [{'symbol': r[0], 'name': r[1], 'meaning': r[2]} for r in rows[1:]]
meta_st, rows, _ = tinfo('3-23')
stores = [{'store': r[0], 'description': r[1], 'part': r[2], 'reqs': r[3]} for r in rows[1:]]
meta_dd, rows, _ = tinfo('3-24')
datadict = [{'table': r[0], 'field': r[1], 'type': r[2], 'description': r[3]} for r in rows[1:]]

# Paragraphs quoted on the diagram slides, kept verbatim.
def para_starting(prefix):
    for b in blocks:
        if b['kind'] == 'p' and b['text'].startswith(prefix):
            return b['text']
    raise SystemExit('paragraph not found: ' + prefix)

quotes = {
    'usecaseDiagram': para_starting('The use-case diagram in Fig. 3-1'),
    'architecture': para_starting('Fig. 1-1 illustrates the general architecture'),
    'context': para_starting('Fig. 3-3 presents the context diagram'),
    'dfd1': para_starting('Fig. 3-4 presents the first part of level one'),
    'dfd2': para_starting('Fig. 3-5 presents the second part'),
    'classes': para_starting('In addition to the traceability matrix'),
    'database': para_starting('Each copy of the system keeps its persistent data'),
    'erd': para_starting('Fig. 3-6 presents the logical model'),
    'dbNote': para_starting('The database stores no plaintext'),
    'chatLimit': para_starting('The direct chat requires both parties'),
}

out = {
    'source': 'docs/references/Al_Haris_Documentation_v11_EN1.docx',
    'actors': {'table': meta_actors, 'rows': actors},
    'usecaseSummary': meta_sum,
    'usecases': usecases,
    'dfd': {'symbols': {'table': meta_sym, 'rows': symbols}, 'stores': {'table': meta_st, 'rows': stores}},
    'datadict': {'table': meta_dd, 'rows': datadict},
    'figures': {n: {k: v for k, v in figures[n].items() if k != 'media'} | {'file': f'figures/fig-{n}.png'} for n in WANTED},
    'quotes': quotes,
}
assert len(usecases) == 10 and [u['id'] for u in usecases] == [f'UC-{i:02d}' for i in range(1, 11)]
assert len({r['table'] for r in datadict}) == 6, 'six documented tables'

os.makedirs(os.path.join(ROOT, 'src', 'data'), exist_ok=True)
json.dump(out, open(os.path.join(ROOT, 'src', 'data', 'doc.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
fig_dir = os.path.join(ROOT, 'public', 'figures')
os.makedirs(fig_dir, exist_ok=True)
for n in WANTED:
    data = z.read('word/' + figures[n]['media'])
    assert data[:8] == b'\x89PNG\r\n\x1a\n', n
    open(os.path.join(fig_dir, f'fig-{n}.png'), 'wb').write(data)
print('use cases', len(usecases), '· dictionary rows', len(datadict), '· figures', len(WANTED))
