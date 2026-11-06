import { head, sec, src, note, table, lab, chamber, procon, code, $, busy, esc } from '../lib/ui.js';
import { utf8, fromUtf8, readU32, readU16, hex } from '../lib/bytes.js';
import { payloadEncode, sealedSeal, sealedOpen, polyglotBuild, polyglotExtract, MAGIC_STEGO } from '../lib/alharis.js';
import { layoutScene } from '../scenes/layout3d.js';

function pngChunks(bytes) {
  const out = [{ name: 'PNG signature', kind: 'magic', start: 0, end: 8 }];
  let p = 8;
  while (p + 12 <= bytes.length) {
    const len = readU32(bytes, p);
    const type = String.fromCharCode(...bytes.subarray(p + 4, p + 8));
    out.push({ name: type, kind: type === 'IEND' ? 'tag' : type === 'IDAT' ? 'ct' : 'meta', start: p, end: p + 12 + len });
    p += 12 + len;
    if (type === 'IEND') break;
  }
  return { chunks: out, end: p };
}

function smallPng() {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 100;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 160, 100);
  gr.addColorStop(0, '#0f4c5c');
  gr.addColorStop(1, '#e6bb5c');
  g.fillStyle = gr;
  g.fillRect(0, 0, 160, 100);
  g.fillStyle = '#fff';
  g.font = '700 22px sans-serif';
  g.fillText('صورة بريئة', 26, 58);
  return new Promise((r) => c.toBlob(async (b) => r(new Uint8Array(await b.arrayBuffer())), 'image/png'));
}

export default {
  id: 'polyglot',
  title: 'Polyglot PNG',
  en: 'Polyglot',
  group: 'stego',
  keywords: 'polyglot png iend trailer alhp append file structure',
  html: () => `
  ${head('الإخفاء · الفصل 17', 'الملف متعدد اللغات: صورة وحاوية معًا', 'Polyglot PNG — FR-34', 'عارض الصور يقرأ PNG حتى قطعة IEND ويتوقف. ما بعدها يتجاهله. الحارس يُلحق الكتلة المختومة بعد نهاية الصورة كما هي، فتبقى الصورة تُعرض دون أن يتغير بكسل واحد، ويقرأ الحارس الذيل من نهاية الملف.', src('doc', '§2.1.3.3 (5), FR-34') + src('code', 'stego/polyglot.rs'))}

  ${sec('def', 'البنية', 1, `
    ${table(['الجزء', 'المحتوى', 'من يقرؤه'], [
      ['PNG الأصلية كما هي', 'التوقيع 89 50 4E 47 … ثم IHDR وIDAT… وIEND', 'عارض الصور، ويتوقف عند IEND'],
      ['sealed_blob', 'الكتلة المختومة ALH1 (كلمة مرور أو مستلم)', 'الحارس'],
      ['len', 'u32 Big-Endian = طول الكتلة', 'الحارس: يقرأ من النهاية للخلف'],
      ['ALHP', '4 بايت علامة ختامية', 'الكشف: PNG وآخر 4 بايت ALHP ← Polyglot (FR-19)'],
    ])}
    <p><b>لماذا الطول في النهاية لا في البداية؟</b> لأن الكتلة تبدأ بعد صورة طولها متغير، والحارس لا يحتاج تحليل قطع PNG: يقرأ آخر 8 بايت (len · ALHP) فيعرف أين تبدأ الكتلة بالضبط ${src('code', 'polyglot.rs: extract')}.</p>
    ${note('key', 'الفرق الجوهري عن LSB', '<p>لا يتغير أي بكسل، فلا معنى لـ MSE أو PSNR أو SSIM (Table 2-2)، وتُقاس BER فقط. والسعة غير محدودة بحجم الصورة: هذا هو الوضع الذي يقترحه الحارس عند تجاوز سعة LSB (PLAN 10.6). المقابل: حجم الملف يزيد بحجم السر تمامًا، وهذا قابل للملاحظة.</p>')}`)}

  ${sec('scene', 'المشهد: ما يراه العارض وما يراه الحارس', 2, `
    ${chamber('pg-scene', 'ملف Polyglot مفجَّرًا', { simplification: 'القطع الحقيقية للملف المولّد في المختبر؛ العرض ∝ جذر الحجم' })}`)}

  ${sec('lab', 'المختبر: صورة تحمل ملفًا', 2, `
    ${lab('pg-lab', 'ألحق كتلة مختومة بصورة PNG', `
      <div class="row"><div class="field grow"><label>السر</label><input id="g-secret" type="text" value="هذا ملف كامل يمكن أن يكون بأي حجم"></div><div class="field"><label>كلمة المرور</label><input id="g-pw" type="text" value="haris"></div><button class="btn" id="g-run">ابنِ Polyglot</button></div>
      <div class="row" style="align-items:flex-start;gap:16px"><figure style="margin:0"><img id="g-img" alt="الصورة الناتجة تُعرض طبيعيًا" style="border-radius:8px;max-width:100%"><figcaption style="font-size:13px">ملف Polyglot معروضًا كصورة عادية في المتصفح</figcaption></figure><div id="g-out" class="out" style="flex:1"></div></div>
      <div class="row"><button class="btn ghost" id="g-ext">استخرج</button><button class="btn ghost" id="g-strip">حاكِ منصة تعيد حفظ الصورة</button><a class="btn ghost" id="g-dl" download="polyglot.png" hidden>نزّل الملف</a></div>
      <div id="g-res" class="out"></div>`)}`)}

  ${sec('cmp', 'المميزات والعيوب', 2, `
    ${code(`/// المخرج: PNG الأصلية كما هي · sealed_blob · len u32 · ALHP.
pub(crate) fn embed(png_bytes: &[u8], frame: &Frame) -> Result<Vec<u8>> {
    let blob = frame.blob();
    out.extend_from_slice(png_bytes);
    out.extend_from_slice(blob);
    out.extend_from_slice(&(blob.len() as u32).to_be_bytes());
    out.extend_from_slice(TRAILER);   // b"ALHP"
}`, 'haris_core/src/stego/polyglot.rs')}
    ${procon(['سعة بلا حد من الوسيط، ولا تشويه للصورة إطلاقًا', 'تنفيذ بسيط جدًا ومتين', 'الصورة تُعرض على Windows وAndroid كأي صورة'], ['أي منصة تعيد ترميز الصورة أو تحفظها من جديد تحذف الذيل', 'الحجم الزائد وبيانات ما بعد IEND تُكتشف بسهولة بأدوات مثل binwalk', 'هو «إخفاء بنيوي» أضعف إخفاءً من LSB، لكنه أقوى في السعة'])}`)}
  `,
  async mount(root) {
    const scene = layoutScene(root.querySelector('#pg-scene'));
    let poly = null;
    let url = null;
    const png = await smallPng();
    async function run() {
      const blob = await sealedSeal(MAGIC_STEGO, payloadEncode(1, '', utf8($(root, '#g-secret').value)), { password: $(root, '#g-pw').value });
      poly = polyglotBuild(png, blob);
      if (url) URL.revokeObjectURL(url);
      url = URL.createObjectURL(new Blob([poly], { type: 'image/png' }));
      $(root, '#g-img').src = url;
      const a = $(root, '#g-dl');
      a.href = url;
      a.hidden = false;
      const { chunks, end } = pngChunks(poly);
      $(root, '#g-out').innerHTML = `<div class="kv"><span>حجم PNG الأصلية</span><span>${png.length} بايت (IEND تنتهي عند ${end})</span>
        <span>الكتلة المختومة</span><span>${blob.length} بايت</span><span>الذيل</span><span class="hexline">${hex(poly.subarray(poly.length - 8))} = len ${blob.length} · "ALHP"</span>
        <span>الحجم الكلي</span><span>${poly.length} بايت</span><span>قطع PNG</span><span>${chunks.map((c) => c.name).join(' · ')}</span></div>`;
      const fields = [...chunks, { name: 'sealed ALH1', kind: 'ct', start: end, end: end + blob.length }, { name: 'len', kind: 'len', start: poly.length - 8, end: poly.length - 4 }, { name: 'ALHP', kind: 'magic', start: poly.length - 4, end: poly.length }];
      scene?.build(fields, [{ name: 'ما يقرؤه عارض الصور', from: 0, to: chunks.length - 1, color: 0x7fdc96 }, { name: 'ما يقرؤه الحارس من النهاية', from: chunks.length, to: fields.length - 1, color: 0x4fd8c9 }]);
    }
    async function extract(bytes, label) {
      const res = $(root, '#g-res');
      try {
        const plain = await sealedOpen(MAGIC_STEGO, polyglotExtract(bytes), { password: $(root, '#g-pw').value });
        res.className = 'out ok';
        res.innerHTML = `${label}: <b>${esc(fromUtf8(plain.subarray(3 + readU16(plain, 1))))}</b>`;
      } catch (e) {
        res.className = 'out bad';
        res.textContent = `${label}: ${e.message}`;
      }
    }
    $(root, '#g-run').addEventListener('click', (e) => busy(e.target, run));
    $(root, '#g-ext').addEventListener('click', () => poly && extract(poly, 'الاستخراج'));
    $(root, '#g-strip').addEventListener('click', async () => {
      const bmp = await createImageBitmap(new Blob([poly], { type: 'image/png' }));
      const c = document.createElement('canvas');
      c.width = bmp.width;
      c.height = bmp.height;
      c.getContext('2d').drawImage(bmp, 0, 0);
      const re = await new Promise((r) => c.toBlob(async (b) => r(new Uint8Array(await b.arrayBuffer())), 'image/png'));
      extract(re, 'بعد إعادة حفظ الصورة');
    });
    await run();
    return () => {
      if (url) URL.revokeObjectURL(url);
      scene?.dispose();
    };
  },
};
