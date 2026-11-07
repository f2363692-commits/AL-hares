# -*- coding: utf-8 -*-
# يبني Speaker_Notes_AR.docx (عربي، من اليمين لليسار) من tools/notes/*.py.
# مصادر الترتيب والعناوين هي نفسها التي يقرؤها العرض: src/slides.meta.json وsrc/data/steps.json وsrc/data/doc.json.
# يفشل البناء إذا نقصت شريحة أو قسم أو شرح خطوة أو شرح حقل، فلا يختلف المستند عن العرض أبدًا.
import json, os, importlib.util
from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Pt, RGBColor, Cm

ROOT = os.path.join(os.path.dirname(__file__), '..')
META = json.load(open(os.path.join(ROOT, 'src', 'slides.meta.json'), encoding='utf-8'))
STEPS = json.load(open(os.path.join(ROOT, 'src', 'data', 'steps.json'), encoding='utf-8'))
DOC = json.load(open(os.path.join(ROOT, 'src', 'data', 'doc.json'), encoding='utf-8'))

NOTES, GLOSSARY, FIELDS_AR = {}, [], {}
for f in sorted(os.listdir(os.path.join(ROOT, 'tools', 'notes'))):
    if not f.endswith('.py'):
        continue
    spec = importlib.util.spec_from_file_location(f[:-3], os.path.join(ROOT, 'tools', 'notes', f))
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    NOTES.update(getattr(m, 'NOTES', {}))
    GLOSSARY += getattr(m, 'GLOSSARY', [])
    FIELDS_AR.update(getattr(m, 'FIELDS_AR', {}))

# الشرائح التي فيها خطوات، وقائمة خطواتها بالترتيب نفسه في العرض
UC_STEPS = [{'id': u['id'], 'title': f"{u['id']} {u['name']}"} for u in DOC['usecases']]
STEP_SOURCE = {sid: STEPS[sid] for sid in STEPS if sid in {s['id'] for s in META}}
STEP_SOURCE['usecase-specs'] = UC_STEPS
STEP_SOURCE['iroh-modes'] = [{'id': f'{mode}:{s["id"]}', 'title': f'{label} · {s["title"]}'} for mode, label in (('iroh-direct', 'مباشر'), ('iroh-relay', 'عبر المُرحّل'), ('iroh-failure', 'الفشل')) for s in STEPS[mode]]

KEYS = ['purpose', 'shown', 'simple', 'why', 'how', 'role', 'example', 'limits', 'script', 'qa', 'transition']
ids = [s['id'] for s in META]
missing = [i for i in ids if i not in NOTES]
assert not missing, f'slides without notes: {missing}'
assert set(NOTES) == set(ids), set(NOTES) ^ set(ids)
for sid, d in NOTES.items():
    for k in KEYS:
        assert d.get(k), f'{sid}: missing section {k}'
    if sid in STEP_SOURCE:
        want = [s['id'] for s in STEP_SOURCE[sid]]
        have = list(d.get('walk', {}).keys())
        assert have == want, f'{sid}: step explanations {have} do not match the scene steps {want}'
dd = {(r['table'], r['field']) for r in DOC['datadict']['rows']}
assert dd == set(FIELDS_AR), f'data dictionary fields: missing {dd - set(FIELDS_AR)}, extra {set(FIELDS_AR) - dd}'

AR_FONT = 'Arial'
TEAL = RGBColor(0x0F, 0x4C, 0x5C)
BRASS = RGBColor(0x9A, 0x6A, 0x12)
GREY = RGBColor(0x55, 0x55, 0x55)


def rtl_par(p):
    pPr = p._p.get_or_add_pPr()
    pPr.insert(0, OxmlElement('w:bidi'))
    p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    return p


def run(p, text, bold=False, size=13, color=None, italic=False):
    r = p.add_run(text)
    r.bold, r.italic = bold, italic
    r.font.size = Pt(size)
    r.font.name = AR_FONT
    rPr = r._r.get_or_add_rPr()
    fonts = rPr.find(qn('w:rFonts'))
    if fonts is None:
        fonts = OxmlElement('w:rFonts')
        rPr.insert(0, fonts)
    for a in ('w:ascii', 'w:hAnsi', 'w:cs'):
        fonts.set(qn(a), AR_FONT)
    rPr.append(OxmlElement('w:rtl'))
    if bold:
        rPr.append(OxmlElement('w:bCs'))
    szcs = OxmlElement('w:szCs')
    szcs.set(qn('w:val'), str(size * 2))
    rPr.append(szcs)
    if color:
        r.font.color.rgb = color
    return r


def para(doc, text, **kw):
    p = rtl_par(doc.add_paragraph())
    p.paragraph_format.space_after = Pt(6)
    p.paragraph_format.line_spacing = 1.4
    run(p, text, **kw)
    return p


def heading(doc, text, level):
    p = rtl_par(doc.add_heading(level=level))
    run(p, text, bold=True, size={0: 26, 1: 18, 2: 14, 3: 13}[level], color=TEAL if level < 2 else BRASS)
    return p


def bullet(doc, text, numbered=False):
    p = rtl_par(doc.add_paragraph(style='List Number' if numbered else 'List Bullet'))
    p.paragraph_format.space_after = Pt(3)
    p.paragraph_format.line_spacing = 1.35
    run(p, text)
    return p


def toc(doc):
    p = rtl_par(doc.add_paragraph())
    r = p.add_run()
    for tag, attr in (('w:fldChar', 'begin'), ('w:instrText', None), ('w:fldChar', 'separate')):
        el = OxmlElement(tag)
        if attr:
            el.set(qn('w:fldCharType'), attr)
        else:
            el.set(qn('xml:space'), 'preserve')
            el.text = 'TOC \\o "1-1" \\h \\z \\u'
        r._r.append(el)
    t = OxmlElement('w:t')
    t.text = 'حدّث الفهرس من Word: انقر بزر الفأرة الأيمن ← تحديث الحقل.'
    r._r.append(t)
    end = OxmlElement('w:fldChar')
    end.set(qn('w:fldCharType'), 'end')
    r._r.append(end)


def page_break(doc):
    doc.add_paragraph().add_run().add_break(WD_BREAK.PAGE)


doc = Document()
sec = doc.sections[0]
sec.page_width, sec.page_height = Cm(21), Cm(29.7)
sec.left_margin = sec.right_margin = Cm(2.2)
sec.top_margin = sec.bottom_margin = Cm(2)
sec._sectPr.append(OxmlElement('w:bidi'))
st = doc.styles['Normal']
st.font.name = AR_FONT
st.font.size = Pt(13)
st.element.rPr.rFonts.set(qn('w:cs'), AR_FONT)

# ---------- الغلاف وطريقة الاستخدام
heading(doc, 'الحارس — دليل الشرح والتدريب للمناقشة', 0)
para(doc, 'دليل عملي بالعربية تذاكر منه وتتدرب عليه قبل المناقشة: لكل شريحة من العرض التفاعلي العربي شرح كامل بلغة طبيعية، يبدأ من الفكرة البسيطة ثم سبب الحاجة ثم طريقة العمل ثم دورها في الحارس، ثم شرح كل خطوة من خطوات المشهد ثلاثي الأبعاد بالترتيب نفسه، ثم مثال من المشروع والحدود وأسئلة اللجنة.', size=14)
para(doc, f'عدد الشرائح في العرض: {len(META)}، وعدد أقسام الشرح هنا: {len(NOTES)}. أرقام الشرائح وعناوينها وعناوين الخطوات منقولة آليًا من ملفات العرض نفسها، فهي مطابقة حرفيًا لما على الشاشة.', bold=True)
para(doc, 'كيف تستخدم هذا الدليل: اقرأ قسم «الفكرة ببساطة» حتى تستطيع قولها بلا ورقة، ثم «كيف تعمل»، ثم تدرّب على المشهد خطوة خطوة وأنت تقرأ قسم «الشرح خطوة بخطوة». قسم «النص الشفهي المقترح» صياغة جاهزة تقولها أمام اللجنة. وقسم «الأسئلة» تدريب على الدفاع.')
para(doc, 'التحكم في العرض: السهم الأيمن والأيسر للتنقل بين الشرائح. السهم للأسفل وللأعلى للتنقل بين خطوات المشهد. أزرار شريط الخطوات: «من البداية» يعيد إلى أول خطوة، و«الخطوة التالية» و«الخطوة السابقة» للتنقل، و«تشغيل» للتشغيل التلقائي، و«فحص» لفتح نافذة القيم الحقيقية للمرحلة الحالية. وزر «الشكل الأصلي» يعرض الشكل الأصلي من التوثيق فوق المشهد للمقارنة. المسافة توقف الحركة، وR تعيد الكاميرا، وF ملء الشاشة، وH إخفاء الواجهة، وEsc إغلاق الصورة المكبرة.')
para(doc, 'القاعدة الذهبية: ميّز دائمًا بين ثلاثة أشياء: ما يقوله التوثيق الأكاديمي، وما ينفّذه الكود فعلًا، وما شوهد في اختبار حقيقي. كل معلومة في هذا الدليل لها مصدر في التوثيق الأصلي أو الكود أو الأدلة، وما لم يُتحقق منه مكتوب أنه لم يُتحقق منه.', italic=True, color=BRASS)
page_break(doc)

heading(doc, 'مسرد المصطلحات', 1)
para(doc, 'كل مصطلح إنجليزي يرد في العرض مع معناه العربي ووظيفته. ارجع إليه كلما مرّ بك اختصار.', color=GREY)
for term, meaning in GLOSSARY:
    p = rtl_par(doc.add_paragraph(style='List Bullet'))
    p.paragraph_format.space_after = Pt(2)
    run(p, term + ': ', bold=True, color=TEAL)
    run(p, meaning)
page_break(doc)

heading(doc, 'الفهرس', 1)
toc(doc)
for s in META:
    bullet(doc, f'الشريحة {s["n"]}: {s["title"]}')
page_break(doc)

SEC = {
    'purpose': 'الهدف من الشريحة', 'shown': 'ما يظهر على الشاشة', 'simple': 'الفكرة ببساطة', 'why': 'لماذا نحتاجها',
    'how': 'كيف تعمل', 'role': 'دورها في الحارس', 'walk': 'الشرح خطوة بخطوة مع المشهد ثلاثي الأبعاد', 'example': 'مثال عملي من المشروع',
    'limits': 'الحدود والقيود', 'script': 'النص الشفهي المقترح أمام اللجنة', 'qa': 'أسئلة اللجنة المتوقعة والإجابات', 'transition': 'الانتقال إلى الشريحة التالية',
}
ORDER = ['purpose', 'shown', 'simple', 'why', 'how', 'role', 'walk', 'example', 'limits', 'script', 'qa', 'transition']
words = 0
for i, s in enumerate(META):
    d = NOTES[s['id']]
    heading(doc, f'الشريحة {s["n"]}: {s["title"]}', 1)
    para(doc, f'الشريحة رقم {s["n"]} من {len(META)} — العنوان على الشاشة: «{s["title"]}»', bold=True)
    k = 0
    for key in ORDER:
        if key == 'walk' and s['id'] not in STEP_SOURCE:
            continue
        k += 1
        heading(doc, f'{k}. {SEC[key]}', 2)
        v = d[key]
        if key == 'walk':
            para(doc, 'عنوان كل خطوة كما يظهر في شريط الخطوات على الشاشة، وتحته ما تقوله عنها.', color=GREY, size=11)
            for n, step in enumerate(STEP_SOURCE[s['id']], 1):
                p = rtl_par(doc.add_paragraph())
                p.paragraph_format.space_after = Pt(2)
                run(p, f'الخطوة {n}: ', bold=True, color=TEAL)
                run(p, f'«{step["title"]}»', bold=True)
                para(doc, d['walk'][step['id']])
                words += len(d['walk'][step['id']].split())
            if s['id'] == 'database':
                heading(doc, 'حقول الجداول الستة كما في قاموس البيانات (Table 3-24)', 3)
                for table in dict.fromkeys(r['table'] for r in DOC['datadict']['rows']):
                    para(doc, f'جدول {table}', bold=True, color=BRASS)
                    for r in DOC['datadict']['rows']:
                        if r['table'] == table:
                            p = rtl_par(doc.add_paragraph(style='List Bullet'))
                            run(p, f'{r["field"]} ({r["type"]}): ', bold=True)
                            run(p, FIELDS_AR[(table, r['field'])])
        elif key in ('how', 'limits'):
            for t in v:
                bullet(doc, t)
                words += len(t.split())
        elif key == 'script':
            for t in v:
                para(doc, t)
                words += len(t.split())
        elif key == 'qa':
            for q, a in v:
                para(doc, 'س: ' + q, bold=True, color=TEAL)
                para(doc, 'ج: ' + a)
                words += len((q + ' ' + a).split())
        else:
            para(doc, v, italic=(key == 'transition'))
            words += len(v.split())
    if i < len(META) - 1:
        page_break(doc)

out = os.path.join(ROOT, 'Speaker_Notes_AR.docx')
doc.save(out)
print('saved', out, '· slides', len(NOTES), '· glossary', len(GLOSSARY), '· approx words', words)
