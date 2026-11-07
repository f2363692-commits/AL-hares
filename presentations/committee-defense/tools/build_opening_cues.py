# -*- coding: utf-8 -*-
# يبني Opening_Cues_AR.docx: ورقة تذكير قصيرة للمناقشة (افتتاحية، جملة لكل شريحة، عبارات إنقاذ، خاتمة).
# أرقام الشرائح وعناوينها من src/slides.meta.json، ويفشل البناء إذا نقصت جملة لأي شريحة.
import json, os
from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Pt, RGBColor, Cm

ROOT = os.path.join(os.path.dirname(__file__), '..')
META = json.load(open(os.path.join(ROOT, 'src', 'slides.meta.json'), encoding='utf-8'))
OUT = os.path.join(ROOT, 'Opening_Cues_AR.docx')

AR_FONT = 'Arial'
TEAL = RGBColor(0x0F, 0x4C, 0x5C)
BRASS = RGBColor(0x9A, 0x6A, 0x12)
GREY = RGBColor(0x55, 0x55, 0x55)

OPENING = [
    'بسم الله الرحمن الرحيم، والصلاة والسلام على رسول الله.',
    'سعادة رئيس اللجنة، أعضاء اللجنة الموقرين، سعادة المشرف [الاسم]، السلام عليكم ورحمة الله وبركاته.',
    'يشرفني أن أقدّم لكم مشروع التخرج: «الحارس: نظام أمني بلا خوادم للتراسل المشفّر وإخفاء البيانات وحماية الملفات».',
    'فكرته في جملة واحدة: لا نكتفي بحماية الطريق، بل نحمي البيانات نفسها؛ وهي تنتقل، ووهي مخفية داخل وسيط، ووهي محفوظة على الجهاز. وكل ذلك على جهاز المستخدم، بلا حساب ولا خادم يخزّن شيئًا.',
    'وسأعرض المشكلة والأهداف، ثم التحليل والتصميم كما وثّقناه، ثم الخوارزميات خطوة بخطوة، ثم النموذج الأولي والاختبارات، وأختم بالقيود بصراحة.',
]

NUMBERS = [
    ('4', 'ركائز'), ('47', 'متطلبًا متتبَّعًا'), ('37', 'منفذة ومختبرة'),
    ('153', 'اختبارًا للنواة'), ('75', 'لقطة حقيقية'), ('43', 'سيناريو ناجح من 49، ولا فشل'),
]

# أقسام العرض: (العنوان، أول شريحة)
SECTIONS = [
    ('البداية: المشكلة والفجوة', 1),
    ('التحليل والتصميم', 8),
    ('الخوارزميات', 19),
    ('الصيغ والمحادثة', 31),
    ('الأمان والنتائج', 36),
    ('الختام', 42),
]

# لكل شريحة: (عنوان قصير، الجملة التي ترتكز عليها)
CUES = {
    'title': ('العنوان', 'تطبيق واحد على Windows وAndroid، بنواة Rust واحدة، وكل التشفير على جهاز المستخدم.'),
    'introduction': ('المقدمة', 'أربع ركائز: ظرف ALHARIS1. يُلصق في أي تطبيق، وإخفاء بعد التشفير، وحاويات ‎*.alh، ومحادثة مباشرة. القلب المشترك AES-256-GCM، والمساهمة تكامل هندسي لا خوارزمية جديدة.'),
    'problem': ('المشكلة', 'أربع مشكلات: المراسلة المشفرة تربطك بهوية، والتشفير لا يخفي وجود السر، والإخفاء بلا تشفير يُقرأ، والأدوات متفرقة.'),
    'motivation': ('الدوافع', 'سيادة البيانات، ودفاع على طبقتين، وحرية القناة، وأصالة تكشف العبث، وأداة واحدة بدل عدة أدوات.'),
    'objectives': ('الأهداف', 'هدف رئيس: منصة واحدة محلية وفق المعايير. وأربعة أهداف فرعية، هدف لكل ركيزة.'),
    'related': ('الدراسات السابقة', 'Signal وCryptomator وOpenStego وGnuPG، كل منها ممتاز في مجاله ولا يجمعها أحد. والأبحاث لم تحدد نمط AES ولا آلية لكشف التعديل.'),
    'gap': ('الفجوة', 'الحارس الصف الوحيد الذي يجمع الأعمدة كلها. والخانة الفارغة تعني أن المصدر لا يذكر الوظيفة، لا أننا أثبتنا غيابها.'),
    'requirements': ('المتطلبات', '34 وظيفيًا و13 غير وظيفي. لا نكتب «مختبر» إلا بعد اختبار حقيقي ناجح: 37 من 47، والبقية بأسبابها.'),
    'usecase-diagram': ('مخطط حالات الاستخدام', 'فاعلان فقط: المستخدم، والطرف البعيد في المحادثة. لا مدير نظام لأنه لا يوجد خادم.'),
    'usecase-specs': ('السيناريوهات العشر', 'كل حالة: من يبدأ، والشرط المسبق، والمسار الأساسي، والمسار البديل عند الخطأ، والنتيجة.'),
    'architecture-doc': ('المعمارية العامة', 'كل مستخدم يملك نسخة كاملة. الجهازان يتبادلان ملفات مشفرة عبر أي قناة، ويتحادثان مباشرة.'),
    'architecture': ('الطبقات الثلاث', 'نواة Rust، ثم جسر صغير، ثم واجهة Flutter. Windows وAndroid بناءان من الكود نفسه، فالصيغ واحدة بالبايت.'),
    'context': ('مخطط السياق', 'النظام صندوق واحد: ماذا يدخل، وماذا يخرج، ومع من.'),
    'dfd1': ('تدفق البيانات 1', 'أربع عمليات، كل منها تقرأ من مخزن محلي أو تكتب فيه.'),
    'dfd2': ('تدفق البيانات 2', 'المحادثة والسجل والإعدادات، وتبادل بياناتها مع المخازن.'),
    'classes': ('مخطط الأصناف', 'كل صنف يجمع بيانات شيء واحد وعملياته، مثل الهوية: المفتاح العام والبصمة وعملية الإنشاء.'),
    'database': ('قاعدة البيانات', 'ملف SQLite واحد بستة جداول. والسجل يحفظ الوقت والنوع والحالة وبصمة الملف فقط، بلا أي محتوى.'),
    'methodology': ('المنهجية', 'تكرارية تزايدية: إحدى عشرة مرحلة، ولا تُغلق مهمة قبل نجاح اختباراتها. ومثال التغذية الراجعة: الحاويات حتى 5 جيجابايت.'),
    'keyroles': ('أدوار المفاتيح', 'ثلاثة مفاتيح: من كلمة المرور، وعشوائي لكل عملية، وزوج RSA دائم هو الهوية. ولكل منها وظيفة لا يتعداها.'),
    'hybrid': ('التشفير الهجين', 'الرسالة في صندوق بقفل سريع (AES)، ومفتاحه في ظرف لا يفتحه إلا المستلم (OAEP)، والكل مختوم بتوقيعي (PSS).'),
    'aes': ('AES-256', '16 بايت تُخلط بالمفتاح في 14 جولة: استبدال، وإزاحة، وخلط، وإضافة مفتاح.'),
    'gcm': ('GCM', 'يشفّر ويصادق معًا: تغيير بايت واحد يغيّر الوسم، فتُرفض البيانات فورًا.'),
    'pbkdf2': ('PBKDF2', '100,000 تكرار مع ملح 16 بايت، فكل تخمين يكلّف المهاجم مئة ألف عملية.'),
    'sha256': ('SHA-256', 'أي مدخل يصير 32 بايت، والتغيير الصغير يغيّرها كليًا ولا رجوع منها. منها البصمة وسجل الملفات.'),
    'oaep': ('RSA-OAEP', 'حشو عشوائي قبل RSA: المفتاح نفسه لا يعطي النتيجة نفسها مرتين، ولا يُستغل التشفير الخام.'),
    'pss': ('RSA-PSS', 'ختم لا يصنعه إلا صاحب المفتاح الخاص، ويتحقق منه أي أحد بالعام، والملح يجعله مختلفًا كل مرة.'),
    'stego-flow': ('سير الإخفاء', 'القاعدة: لا إخفاء قبل التشفير. ولا يوجد في الكود مسار يخفي بيانات غير مشفّرة.'),
    'lsb': ('LSB في الصور', 'تغيير آخر بت يغيّر اللون بمقدار 1 فلا تلاحظه العين، وفيه نضع بتات البيانات المشفرة.'),
    'media': ('الصوت والفيديو وPolyglot', 'الصوت 65,536 مستوى للعينة، والفيديو غير المضغوط صور متتالية، وPolyglot يلحق السر بنهاية الصورة.'),
    'zw': ('المحارف عديمة العرض', 'محرفان لا يظهران يمثلان 0 و1، ويختبئان بين حروف جملة عادية.'),
    'envelope': ('ظرف ALHARIS1.', 'حقول بترتيب وأطوال ثابتة، والكل موقّع. والفتح بترتيب إلزامي: الصيغة، ثم التوقيع، ثم بصمتي، ثم الفك.'),
    'container': ('الحاويات ‎*.alh', 'أرشيف يُقطع مقاطع 1 MiB، كل مقطع مشفر ومرقّم. حذف مقطع أو تبديله أو قطع الملف يُرفض بلا كتابة أي ملف.'),
    'chat': ('سير المحادثة', 'مصافحة يثبت فيها الطرفان هويتهما، ثم كل رسالة مشفرة وموقّعة، ولها رقم ووقت ضد الإعادة.'),
    'iroh': ('iroh والمُرحّل', 'أشرحه بصدق: مسار مباشر أولًا، وإن منعته الشبكة فعبر مُرحّل n0. لا يقرأ الرسائل، لكنه يرى أن جهازين يتحادثان ومتى.'),
    'iroh-modes': ('أوضاع الاتصال', 'ثلاث حالات: مباشر، أو عبر المُرحّل، أو فشل يظهر سببه للمستخدم فيعيد المحاولة.'),
    'threats': ('التهديدات', 'سبعة تهديدات، لكل منها ضابط وحد. الحارس يكشف العبث ولا يمنعه، والأمان يعتمد على مطابقة البصمة وقوة كلمة المرور.'),
    'prototype-windows': ('نموذج Windows', 'ليست صورًا مرسومة: 75 لقطة التقطها اختبار آلي يشغّل التطبيق والنواة الحقيقيين.'),
    'prototype-android': ('نموذج Android', 'التطبيق نفسه بُني وثُبّت وبدأ التشغيل. وما لم يكتمل أقوله كما هو مكتوب على الشريحة، مع سببه.'),
    'testing': ('الاختبارات', '153 اختبارًا للنواة، وتعديل كل بايت رُفض 100%. ومن 49 سيناريو: 43 نجحت، ولا فشل، و6 محجوبة بأسبابها.'),
    'limitations': ('القيود', 'أعرضها قبل أن تُسأل: لا سرية مستقبلية، ومفتاح RSA واحد للتغليف والتوقيع، والإخفاء قابل للكشف، والقنوات الضاغطة تدمّره.'),
    'future': ('المرحلة القادمة', 'لكل قيد خطوة: تحقق على أجهزة حقيقية، وسرية مستقبلية، وفصل المفاتيح، ومُرحّل خاص.'),
    'conclusion': ('الخاتمة', 'الخاتمة المحفوظة في آخر الورقة.'),
    'qa': ('الأسئلة', 'شكرًا لحسن استماعكم، ويسعدني الآن الإجابة عن أسئلتكم.'),
}

RESCUE = [
    ('سؤال لا تعرف جوابه كاملًا', '«سؤال مهم. ما أستطيع تأكيده هو …، أما الجزء الآخر فلم نتحقق منه في هذه المرحلة، وهو ضمن العمل القادم.»'),
    ('تحتاج لحظة تفكير', '«اسمحوا لي لحظة أرتّب الإجابة.» ثم ابدأ بالفكرة البسيطة.'),
    ('سؤال عن شريحة سابقة', '«دعوني أعود إلى الشريحة [رقم]، فهي توضح هذا مباشرة.»'),
    ('تشكيك في قوة التشفير', '«لم نكتب خوارزمية بأنفسنا: كل ما في النواة مكتبات RustCrypto وفق معايير NIST، والمساهمة في دمجها.»'),
    ('توقف المشهد التفاعلي', '«المشهد للتوضيح، والقيم نفسها في الأدلة.» ثم اضغط R أو زر «الشكل الأصلي».'),
    ('فقدت الخيط', 'ارجع إلى الجملة المفتاحية للشريحة: «إذن، المهم هنا أن …»'),
]

CLOSING = [
    'وفي الختام: الحارس يجمع في نواة واحدة التشفير الهجين، والإخفاء بعد التشفير في خمسة حوامل، والحاويات حتى خمسة جيجابايت، والمحادثة الموثقة، على Windows وAndroid.',
    'سبعة وثلاثون متطلبًا من سبعة وأربعين منفذة ومختبرة، والبقية معلنة بأسبابها.',
    'ومساهمتنا هي التكامل الهندسي، مع بيان صريح لما بقي.',
    'أشكر سعادة المشرف [الاسم] على توجيهه، وأشكركم على حسن الاستماع.',
]

ids = [s['id'] for s in META]
assert set(CUES) == set(ids), set(CUES) ^ set(ids)


def rtl_par(p):
    p._p.get_or_add_pPr().insert(0, OxmlElement('w:bidi'))
    p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    return p


def run(p, text, bold=False, size=12, color=None):
    r = p.add_run(text)
    r.bold = bold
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
    szcs.set(qn('w:val'), str(int(size * 2)))
    rPr.append(szcs)
    if color:
        r.font.color.rgb = color
    return r


def para(container, text='', after=4, **kw):
    p = rtl_par(container.add_paragraph())
    p.paragraph_format.space_after = Pt(after)
    p.paragraph_format.line_spacing = 1.25
    if text:
        run(p, text, **kw)
    return p


def heading(doc, text, size=15):
    p = para(doc, after=4)
    p.paragraph_format.space_before = Pt(8)
    run(p, text, bold=True, size=size, color=TEAL)
    return p


def shade(cell, fill):
    tcPr = cell._tc.get_or_add_tcPr()
    sh = OxmlElement('w:shd')
    sh.set(qn('w:val'), 'clear')
    sh.set(qn('w:color'), 'auto')
    sh.set(qn('w:fill'), fill)
    tcPr.append(sh)


def table(doc, widths):
    t = doc.add_table(rows=0, cols=len(widths))
    t.style = 'Table Grid'
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t._tbl.tblPr.append(OxmlElement('w:bidiVisual'))
    t.autofit = False
    return t


def row(t, values, widths, colors=(), size=10.5):
    r = t.add_row()
    # الصف لا ينقسم بين صفحتين، فتبقى الجملة كاملة أمام العين.
    r._tr.get_or_add_trPr().append(OxmlElement('w:cantSplit'))
    for i, (cell, value) in enumerate(zip(r.cells, values)):
        cell.width = Cm(widths[i])
        cell.paragraphs[0]._p.getparent().remove(cell.paragraphs[0]._p)
        p = para(cell, after=0)
        run(p, value, bold=i < len(values) - 1, size=size,
            color=colors[i] if i < len(colors) else None)
    return r.cells


def section_row(t, title, widths):
    cells = row(t, [''] * len(widths), widths)
    merged = cells[0]
    for other in cells[1:]:
        merged = merged.merge(other)
    for extra in merged.paragraphs:
        extra._p.getparent().remove(extra._p)
    p = para(merged, after=0)
    run(p, title, bold=True, size=11.5, color=TEAL)
    shade(merged, 'DCE8EA')


doc = Document()
sec = doc.sections[0]
sec.page_width, sec.page_height = Cm(21), Cm(29.7)
sec.left_margin = sec.right_margin = Cm(1.8)
sec.top_margin = sec.bottom_margin = Cm(1.5)
sec._sectPr.append(OxmlElement('w:bidi'))
st = doc.styles['Normal']
st.font.name = AR_FONT
st.font.size = Pt(12)
st.element.rPr.rFonts.set(qn('w:cs'), AR_FONT)

# ---------- الصفحة الأولى: الافتتاحية
p = para(doc, after=2)
run(p, 'الحارس — ورقة التذكير للمناقشة', bold=True, size=20, color=TEAL)
para(doc, 'نظرة سريعة، التقط الفكرة، ثم ارفع رأسك إلى اللجنة. الافتتاحية والخاتمة تُحفظان، والباقي جملة ترتكز عليها ثم ترتجل.', size=11, color=GREY, after=6)

heading(doc, 'قبل أن تبدأ')
for tip in ('تنفّس، وابدأ أبطأ مما تظن: الدقيقة الأولى تحدد الانطباع.',
            'انظر إلى اللجنة لا إلى الشاشة، ودع المشهد يشرح معك.',
            'افصل دائمًا بين ما يقوله التوثيق، وما ينفّذه الكود، وما ثبت بالاختبار.'):
    para(doc, '•  ' + tip, size=11.5, after=2)

heading(doc, 'الافتتاحية (تُحفظ)')
for line in OPENING:
    para(doc, line, size=14, after=8)

heading(doc, 'أرقام تحفظها')
widths = [2.9] * len(NUMBERS)
t = table(doc, widths)
cells = t.add_row().cells
for i, (num, label) in enumerate(NUMBERS):
    cell = cells[i]
    cell.width = Cm(widths[i])
    cell.paragraphs[0]._p.getparent().remove(cell.paragraphs[0]._p)
    p = para(cell, after=0)
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run(p, num, bold=True, size=16, color=BRASS)
    p = para(cell, after=0)
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run(p, label, size=9.5)
    shade(cell, 'F4EFE3')

doc.add_paragraph().add_run().add_break(WD_BREAK.PAGE)

# ---------- كل شريحة في سطر
heading(doc, 'كل شريحة في جملة')
widths = [1.0, 3.6, 12.8]
t = table(doc, widths)
starts = {first: title for title, first in SECTIONS}
for s in META:
    if s['n'] in starts:
        section_row(t, starts[s['n']], widths)
    short, cue = CUES[s['id']]
    row(t, [str(s['n']), short, cue], widths, colors=(None, TEAL))

# ---------- عبارات الإنقاذ والخاتمة
heading(doc, 'عبارات تنقذ الموقف')
widths = [4.6, 12.8]
t = table(doc, widths)
for situation, phrase in RESCUE:
    row(t, [situation, phrase], widths, size=10.5)

heading(doc, 'الخاتمة (تُحفظ)')
for line in CLOSING:
    para(doc, line, size=13, after=6)

doc.save(OUT)
print('written', OUT, len(META), 'slides')
