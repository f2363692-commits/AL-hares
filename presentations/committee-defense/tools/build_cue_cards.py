# -*- coding: utf-8 -*-
# يبني Cue_Cards_AR.docx: بطاقات تذكير قصيرة للمناقشة — افتتاحية رسمية، ونقاط الدقائق العشر الأولى،
# وجملة واحدة مختارة لكل شريحة بعدها. أرقام الشرائح وعناوينها تُقرأ من src/slides.meta.json.
import json, os
from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Pt, RGBColor, Cm

ROOT = os.path.join(os.path.dirname(__file__), '..')
META = json.load(open(os.path.join(ROOT, 'src', 'slides.meta.json'), encoding='utf-8'))
BY_ID = {s['id']: s for s in META}

# ---------------------------------------------------------------- الافتتاحية (تُحفظ)
OPENING = [
    'بسم الله الرحمن الرحيم، والصلاة والسلام على رسول الله.',
    'سعادة رئيس اللجنة، أعضاء اللجنة الموقرين، [اسم المشرف] — السلام عليكم ورحمة الله وبركاته.',
    'يشرفني أن أقف أمامكم اليوم لأقدّم مشروع تخرجنا: «الحارس: نظام أمني بلا خوادم للتراسل المشفّر وإخفاء البيانات وحماية الملفات».',
    'نحمي اليوم طريق الرسائل جيدًا، لكن البيانات نفسها تبقى مكشوفة حين تصل وتُحفظ. ومن هنا جاءت فكرة المشروع: أن نحمي البيانات ذاتها، أينما ذهبت.',
    'سأعرض المشكلة والأهداف، ثم النمذجة كما وثّقناها، ثم الركائز الأربع للنظام خطوة بخطوة، ثم التهديدات والنموذج العملي والقيود بصراحة.',
]

# ---------------------------------------------------------------- الدقائق العشر الأولى: (المعرّف، من، إلى، [نقاط])
FIRST10 = [
    ('title', '1:00', '2:00', ['الجامعة والقسم، ثم «الحارس: نظام أمني للتراسل المشفّر وإخفاء البيانات وحماية الملفات».', 'بإشراف أ.د. فاروق الفهيدي.', 'الفريق: فيصل مبخوت · فضل المطري · علي دوس · عبدالهادي خالد · همام سنان.']),
    ('introduction', '2:00', '3:00', ['البيانات في خطر في ثلاث حالات: أثناء النقل، والإخفاء، والتخزين.', 'أربع ركائز: الظرف ALHARIS1.، والإخفاء بعد التشفير، والحاويات *.alh، والمحادثة المباشرة.', 'القلب المشترك: AES-256-GCM.', '«لم نخترع خوارزمية؛ مساهمتنا تكامل هندسي لخوارزميات قياسية.»']),
    ('problem', '3:00', '4:00', ['المراسلة المشفرة تربطك بهوية (Signal: رقم هاتف).', 'التشفير يخفي المحتوى، لا وجود الاتصال.', 'الإخفاء بلا تشفير يُقرأ بجمع البتات الأخيرة.', 'الأدوات متفرقة، والملف المستلم مكشوف على الجهاز.']),
    ('motivation', '4:00', '4:45', ['جملة واحدة: «أن يملك المستخدم بياناته بالكامل».', 'لا حساب، ولا رقم هاتف، والمفاتيح لا تغادر الجهاز.']),
    ('objectives', '4:45', '5:45', ['الهدف: منصة واحدة، كل التشفير فيها محلي ووفق NIST وIETF.', 'ثلاثة أهداف منفذة ومختبرة؛ والمحادثة «منفّذة» لأن جلسة بين جهازين لم تكتمل.', '«سأميّز دائمًا بين ما وثّقناه، وما نفّذناه، وما اختبرناه.»']),
    ('related', '5:45', '6:30', ['محوران: أبحاث (غالبًا للصور، وبلا توقيع) وأنظمة (كل أداة لوظيفة واحدة).', 'Signal · Cryptomator · OpenStego · GnuPG.']),
    ('gap', '6:30', '7:15', ['أربع فجوات: انحصار الوسيط · غياب إثبات المصدر · أساس تشفيري غير موحد · تشتت الوظائف.', 'الحارس الصف الوحيد بالقدرات السبع؛ الإسهام هندسي.']),
    ('requirements', '7:15', '8:15', ['47 متطلبًا: 34 وظيفيًا في 6 وحدات + 13 غير وظيفي.', 'MoSCoW: 22 Must · 9 Should · 3 Could، ولكل NFR معيار رقمي.']),
    ('usecase-diagram', '8:15', '9:15', ['المخطط الأصلي من التوثيق، معاد رسمه دون إضافة شيء (زر «الشكل الأصلي»).', 'فاعلان، وعشر حالات، و«include» تعني: لا إخفاء ولا حاوية بلا تشفير.']),
    ('usecase-specs', '9:15', '10:00', ['أمرّ على حالتين فقط: UC-04 (التوقيع قبل الفك) وUC-08 (فحص المسارات).', 'في كل حالة بديلة: رفض دون عرض أي محتوى.']),
]

# ---------------------------------------------------------------- بعد الدقيقة العاشرة: (الجملة المختارة، كلمات مفتاحية)
LINES = {
    'architecture-doc': ('كل جهاز فيه نسخة كاملة، ولا خادم يخزن شيئًا.', 'قناة خارجية · اتصال مباشر · المُرحّل لاحقًا'),
    'architecture': ('مستودع واحد ونواة واحدة وبناءان، لا تطبيقان.', 'Rust · الجسر · Flutter'),
    'context': ('النظام صندوق واحد، وكل ما يخرج منه مشفر.', 'جهتان فقط'),
    'dfd1': ('إدارة المفاتيح وحدها تكتب في D1؛ والبقية تقرأ.', 'اتجاه الأسهم'),
    'dfd2': ('الرسائل محفوظة مشفرة، والسجل بلا أسرار.', 'D3 · D4 · D5'),
    'classes': ('سبعة أصناف، والكود جاء مطابقًا لها تقريبًا.', 'جدول الربط'),
    'database': ('ستة جداول، ولا شيء سري فيها غير مشفر.', 'فرقان: endpoint_id · الفهرس'),
    'methodology': ('قطعة، ثم اختبار، ثم القطعة التالية.', '11 مرحلة'),
    'pillar-messaging': ('نكتب، نشفّر بمفتاح جديد، نوقّع، ونرسل عبر أي قناة؛ والمستلم يتحقق قبل أن يفك.', 'أي خلل ← رفض بسبب واضح'),
    'pillar-stego': ('لا نخبئ شيئًا قبل أن نشفّره — ولا يوجد طريق آخر في الكود.', 'السعة = المقاعد ÷ 8 − 61 · حاسبة السعة'),
    'pillar-containers': ('صندوق مضغوط ومقفل بمقاطع مرقمة؛ نتحقق من كله قبل الاستعادة.', '.tmp ثم rename · Zip-Slip'),
    'pillar-chat': ('مباشر أولًا، ومُرحّل لا يقرأ عند الحاجة؛ مصافحة موقعة ثم رسائل مشفرة.', 'الإعادة مرفوضة · مهلة 20 ث'),
    'threats': ('لكل هجوم قفل، ولكل قفل حد نعلنه.', 'يكشف العبث ولا يمنعه'),
    'prototype-windows': ('هذه ليست تصاميم؛ هذه شاشات التطبيق وهو يعمل.', 'لقطة «توقيع غير صالح»'),
    'prototype-android': ('بنينا وثبّتنا على Android، والجولة الكاملة لم تكتمل.', 'المحاكي · الهاتف لم يُستخدم'),
    'limitations': ('أعرض القيود بنفسي قبل أن تُسأل.', 'السرية المستقبلية · مفتاح واحد'),
    'future': ('لكل قيد خطوة قادمة، وأولها التحقق على أجهزة حقيقية.', 'X25519 · Argon2id'),
    'conclusion': ('أداة واحدة تحمي البيانات في كل حالاتها، بخوارزميات معتمدة، وبأدلة.', '37 / 47 · تكامل هندسي'),
    'qa': ('شكرًا لحسن استماعكم، ويسعدني الإجابة عن أسئلتكم.', '—'),
}

# ---------------------------------------------------------------- عبارات تُنقذ الموقف
RESCUE = [
    ('سؤال عن شيء لم يُختبر', '«هذا منفّذ في الكود، ولم نختبره بعد في سيناريو كامل؛ وهو مسجل في ملف السيناريوهات.»'),
    ('سؤال لا تعرف جوابه', '«سؤال مهم؛ لا أريد أن أجيب بتخمين، وسأعود إليه بعد التحقق.»'),
    ('سؤال عن المُرحّل', '«المُرحّل يمرّر حزمًا مشفرة مرتين ولا يقرأها، لكنه يرى البيانات الوصفية — الشريحة 22.»'),
    ('للعودة إلى نقطة', '«اسمحوا لي أن أريكم ذلك مباشرة» — ثم افتح الشريحة واستخدم زر «فحص».'),
]

CLOSING = 'وفي الختام: الحارس أداة واحدة، بلا حساب ولا خادم تخزين، تحمي البيانات أثناء النقل، ومخفية في الوسائط، وعلى الجهاز؛ بخوارزميات قياسية، وأدلة حقيقية، وبيان صريح لما بقي. شكرًا لكم.'

first_ids = [f[0] for f in FIRST10]
ids = [s['id'] for s in META]
assert first_ids == ids[:len(first_ids)]
assert set(LINES) == set(ids[len(first_ids):]), set(LINES) ^ set(ids[len(first_ids):])

# ---------------------------------------------------------------- Word
FONT = 'Arial'
TEAL = RGBColor(0x0F, 0x4C, 0x5C)
BRASS = RGBColor(0x9A, 0x6A, 0x12)
GREY = RGBColor(0x66, 0x66, 0x66)


def rtl(p):
    p._p.get_or_add_pPr().insert(0, OxmlElement('w:bidi'))
    p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    return p


def run(p, text, bold=False, size=13, color=None, italic=False):
    r = p.add_run(text)
    r.bold, r.italic = bold, italic
    r.font.size = Pt(size)
    r.font.name = FONT
    rPr = r._r.get_or_add_rPr()
    f = rPr.find(qn('w:rFonts'))
    if f is None:
        f = OxmlElement('w:rFonts')
        rPr.insert(0, f)
    for a in ('w:ascii', 'w:hAnsi', 'w:cs'):
        f.set(qn(a), FONT)
    rPr.append(OxmlElement('w:rtl'))
    if bold:
        rPr.append(OxmlElement('w:bCs'))
    s = OxmlElement('w:szCs')
    s.set(qn('w:val'), str(size * 2))
    rPr.append(s)
    if color:
        r.font.color.rgb = color
    return r


def para(doc_or_cell, text, after=4, spacing=1.3, **kw):
    p = rtl(doc_or_cell.add_paragraph())
    p.paragraph_format.space_after = Pt(after)
    p.paragraph_format.line_spacing = spacing
    run(p, text, **kw)
    return p


def head(doc, text, size=16, color=TEAL, before=10):
    p = rtl(doc.add_paragraph())
    p.paragraph_format.space_before = Pt(before)
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.keep_with_next = True
    run(p, text, bold=True, size=size, color=color)


def rule(doc):
    # خط فاصل رفيع أسفل الفقرة
    p = rtl(doc.add_paragraph())
    pPr = p._p.get_or_add_pPr()
    b = OxmlElement('w:pBdr')
    e = OxmlElement('w:bottom')
    for k, v in (('w:val', 'single'), ('w:sz', '6'), ('w:space', '1'), ('w:color', 'C9B27A')):
        e.set(qn(k), v)
    b.append(e)
    pPr.append(b)
    p.paragraph_format.space_after = Pt(2)


def rtl_table(t):
    tblPr = t._tbl.tblPr
    tblPr.append(OxmlElement('w:bidiVisual'))
    t.alignment = WD_TABLE_ALIGNMENT.CENTER


def cell_text(cell, text, **kw):
    cell.paragraphs[0].text = ''
    p = rtl(cell.paragraphs[0])
    p.paragraph_format.space_after = Pt(1)
    run(p, text, **kw)


def shade(cell, hexcolor):
    tcPr = cell._tc.get_or_add_tcPr()
    s = OxmlElement('w:shd')
    s.set(qn('w:val'), 'clear')
    s.set(qn('w:fill'), hexcolor)
    tcPr.append(s)


doc = Document()
sec = doc.sections[0]
sec.page_width, sec.page_height = Cm(21), Cm(29.7)
sec.left_margin = sec.right_margin = Cm(1.8)
sec.top_margin = sec.bottom_margin = Cm(1.5)
sec._sectPr.append(OxmlElement('w:bidi'))
doc.styles['Normal'].font.name = FONT
doc.styles['Normal'].element.rPr.rFonts.set(qn('w:cs'), FONT)

head(doc, 'الحارس — بطاقات التذكير للمناقشة', size=20, before=0)
para(doc, 'للنظر السريع فقط: الافتتاحية تُحفظ، والباقي نقاط ترتكز عليها ثم ترتجل. تكلّم بهدوء، وانظر إلى اللجنة، ودع الشاشة تشرح معك.', size=11, color=GREY, italic=True)
rule(doc)

head(doc, 'الافتتاحية — من 0:00 إلى 1:00 (تُحفظ)', color=BRASS)
for t in OPENING:
    para(doc, t, size=13, after=5, spacing=1.4)
rule(doc)

head(doc, 'الدقائق العشر الأولى', color=BRASS)
t = doc.add_table(rows=0, cols=3)
t.style = 'Table Grid'
rtl_table(t)
for sid, a, b, points in FIRST10:
    s = BY_ID[sid]
    row = t.add_row().cells
    cell_text(row[0], f'من {a}', size=10, color=GREY)
    para(row[0], f'إلى {b}', after=0, spacing=1.0, size=10, color=GREY)
    cell_text(row[1], f'{s["n"]} · {s["title"]}', bold=True, size=11, color=TEAL)
    cell_text(row[2], '• ' + points[0], size=11)
    for p in points[1:]:
        para(row[2], '• ' + p, after=1, spacing=1.15, size=11)
    shade(row[1], 'EEF4F4')
for r in t.rows:
    r.cells[0].width, r.cells[1].width, r.cells[2].width = Cm(2.8), Cm(4.4), Cm(10.2)

head(doc, 'بقية الشرائح — جملة واحدة ثم ارتجل', color=BRASS, before=14)
t = doc.add_table(rows=1, cols=3)
t.style = 'Table Grid'
rtl_table(t)
for c, h in zip(t.rows[0].cells, ('الشريحة', 'أفضل ما يُقال', 'تذكير')):
    cell_text(c, h, bold=True, size=11, color=TEAL)
    shade(c, 'E3ECEC')
for s in META[len(FIRST10):]:
    line, keys = LINES[s['id']]
    row = t.add_row().cells
    cell_text(row[0], f'{s["n"]} · {s["title"]}', bold=True, size=10)
    cell_text(row[1], '«' + line + '»', size=11)
    cell_text(row[2], keys, size=9, color=GREY)
for r in t.rows:
    r.cells[0].width, r.cells[1].width, r.cells[2].width = Cm(4.6), Cm(8.6), Cm(4.2)

head(doc, 'عبارات تُنقذ الموقف', color=BRASS)
t = doc.add_table(rows=0, cols=2)
t.style = 'Table Grid'
rtl_table(t)
for when, say in RESCUE:
    row = t.add_row().cells
    cell_text(row[0], when, bold=True, size=11, color=TEAL)
    cell_text(row[1], say, size=11)
for r in t.rows:
    r.cells[0].width, r.cells[1].width = Cm(4.4), Cm(13)

head(doc, 'الخاتمة (تُحفظ)', color=BRASS)
para(doc, CLOSING, size=14, spacing=1.45)

out = os.path.join(ROOT, 'Cue_Cards_AR.docx')
doc.save(out)
print('saved', out)
