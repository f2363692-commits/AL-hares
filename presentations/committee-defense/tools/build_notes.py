# -*- coding: utf-8 -*-
# Builds Speaker_Notes_AR.docx (Arabic, RTL) from tools/notes/*.py and src/slides.meta.json.
# Fails if any slide lacks notes or a section, so slide numbers/titles always match the deck.
import json, os, sys, importlib.util
from docx import Document
from docx.enum.section import WD_ORIENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Pt, RGBColor, Cm

ROOT = os.path.join(os.path.dirname(__file__), '..')
META = json.load(open(os.path.join(ROOT, 'src', 'slides.meta.json'), encoding='utf-8'))

NOTES = {}
for f in ('notes_1', 'notes_2', 'notes_3', 'notes_4', 'notes_android'):
    spec = importlib.util.spec_from_file_location(f, os.path.join(ROOT, 'tools', 'notes', f + '.py'))
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    NOTES.update(m.NOTES)

KEYS = ['purpose', 'shown', 'oral', 'interact', 'tech', 'example', 'qa', 'transition']
missing = [s['n'] for s in META if s['n'] not in NOTES]
assert not missing, f'slides without notes: {missing}'
assert len(NOTES) == len(META), (len(NOTES), len(META))
for n, d in NOTES.items():
    for k in KEYS:
        assert d.get(k), f'slide {n} missing section {k}'

AR_FONT = 'Arial'
TEAL = RGBColor(0x0F, 0x4C, 0x5C)
BRASS = RGBColor(0x9A, 0x6A, 0x12)


def rtl_par(p):
    pPr = p._p.get_or_add_pPr()
    b = OxmlElement('w:bidi')
    pPr.insert(0, b)
    p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    return p


def run(p, text, bold=False, size=13, color=None, italic=False):
    r = p.add_run(text)
    r.bold = bold
    r.italic = italic
    r.font.size = Pt(size)
    r.font.name = AR_FONT
    rPr = r._r.get_or_add_rPr()
    fonts = rPr.find(qn('w:rFonts'))
    if fonts is None:
        fonts = OxmlElement('w:rFonts')
        rPr.insert(0, fonts)
    for a in ('w:ascii', 'w:hAnsi', 'w:cs'):
        fonts.set(qn(a), AR_FONT)
    rtl = OxmlElement('w:rtl')
    rPr.append(rtl)
    if bold:
        bcs = OxmlElement('w:bCs')
        rPr.append(bcs)
    szcs = OxmlElement('w:szCs')
    szcs.set(qn('w:val'), str(size * 2))
    rPr.append(szcs)
    if color:
        r.font.color.rgb = color
    return r


def para(doc, text, style=None, **kw):
    p = doc.add_paragraph(style=style) if style else doc.add_paragraph()
    rtl_par(p)
    p.paragraph_format.space_after = Pt(6)
    p.paragraph_format.line_spacing = 1.35
    run(p, text, **kw)
    return p


def heading(doc, text, level):
    p = doc.add_heading(level=level)
    rtl_par(p)
    run(p, text, bold=True, size={0: 26, 1: 18, 2: 14}[level], color=TEAL if level < 2 else BRASS)
    return p


def bullet(doc, text, numbered=False):
    p = doc.add_paragraph(style='List Number' if numbered else 'List Bullet')
    rtl_par(p)
    p.paragraph_format.space_after = Pt(3)
    p.paragraph_format.line_spacing = 1.3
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


doc = Document()
sec = doc.sections[0]
sec.page_width, sec.page_height = Cm(21), Cm(29.7)
for m in ('left_margin', 'right_margin'):
    setattr(sec, m, Cm(2.2))
sec.top_margin = sec.bottom_margin = Cm(2)
# اتجاه المستند من اليمين لليسار
sectPr = sec._sectPr
bidi = OxmlElement('w:bidi')
sectPr.append(bidi)
st = doc.styles['Normal']
st.font.name = AR_FONT
st.font.size = Pt(13)
st.element.rPr.rFonts.set(qn('w:cs'), AR_FONT)

# ---------- الغلاف
heading(doc, 'الحارس — ملاحظات المتحدث للمناقشة', 0)
para(doc, 'دليل شفهي مفصل بالعربية لكل شريحة ومشهد في العرض التفاعلي ثلاثي الأبعاد (بالإنجليزية) أمام لجنة مناقشة مشروع التخرج.', size=14)
para(doc, f'عدد الشرائح في العرض: {len(META)} — وعدد أقسام الملاحظات في هذا المستند: {len(NOTES)}. أرقام الشرائح وعناوينها مطابقة حرفيًا للعرض.', bold=True, size=13)
para(doc, 'لكل شريحة تسعة أقسام: (1) رقم الشريحة وعنوانها، (2) الهدف الأكاديمي، (3) ما يُعرض على الشاشة، (4) الشرح الشفهي التفصيلي، (5) تعليمات التفاعل ثلاثي الأبعاد، (6) الشرح التقني، (7) مثال عملي من الحارس، (8) أسئلة اللجنة المتوقعة وإجاباتها، (9) الانتقال إلى الشريحة التالية.')
para(doc, 'اختصارات العرض: السهم الأيمن للتالي، والأيسر للسابق، وF لملء الشاشة، وR لإعادة الكاميرا، وH لإخفاء الواجهة، والمسافة لإيقاف الحركة مؤقتًا، وEscape للخروج من ملء الشاشة أو إغلاق اللقطة المكبرة.')
para(doc, 'قاعدة ذهبية أثناء المناقشة: ميّز دائمًا بين ما يقوله التوثيق، وما ينفذه الكود، وما قيس فعلًا. لا تدّعِ نتيجة غير موجودة في جدول السيناريوهات.', italic=True, color=BRASS)
doc.add_paragraph().add_run().add_break(WD_BREAK.PAGE)
heading(doc, 'الفهرس', 1)
toc(doc)
for s in META:
    bullet(doc, f'الشريحة {s["n"]}: {s["title"]}', numbered=False)
doc.add_paragraph().add_run().add_break(WD_BREAK.PAGE)

# ---------- الشرائح
SEC = {
    'purpose': '2. الهدف الأكاديمي من الشريحة', 'shown': '3. ما يُعرض على الشاشة', 'oral': '4. الشرح الشفهي التفصيلي',
    'interact': '5. تعليمات التفاعل ثلاثي الأبعاد', 'tech': '6. الشرح التقني', 'example': '7. مثال عملي من الحارس',
    'qa': '8. أسئلة اللجنة المتوقعة والإجابات الدقيقة', 'transition': '9. الانتقال إلى الشريحة التالية',
}
for i, s in enumerate(META):
    d = NOTES[s['n']]
    heading(doc, f'الشريحة {s["n"]}: {s["title"]}', 1)
    heading(doc, '1. رقم الشريحة وعنوانها', 2)
    para(doc, f'الشريحة رقم {s["n"]} من {len(META)} — العنوان في العرض: «{s["title"]}»', bold=True)
    for k in KEYS:
        heading(doc, SEC[k], 2)
        v = d[k]
        if k == 'oral':
            for t in v:
                para(doc, t)
        elif k in ('interact',):
            for t in v:
                bullet(doc, t, numbered=True)
        elif k == 'tech':
            for t in v:
                bullet(doc, t)
        elif k == 'qa':
            for q, a in v:
                para(doc, 'س: ' + q, bold=True, color=TEAL)
                para(doc, 'ج: ' + a)
        else:
            para(doc, v, italic=(k == 'transition'))
    if i < len(META) - 1:
        doc.add_paragraph().add_run().add_break(WD_BREAK.PAGE)

out = os.path.join(ROOT, 'Speaker_Notes_AR.docx')
doc.save(out)
words = sum(len(' '.join(str(x) for x in d.values()).split()) for d in NOTES.values())
print('saved', out, 'slides', len(NOTES), 'approx words', words)
