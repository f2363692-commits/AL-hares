import { head, sec, src, note, table, eq, tx, lab, chamber, procon, code, $, busy, esc } from '../lib/ui.js';
import { utf8, fromUtf8, hex, bitsOf, readU16 } from '../lib/bytes.js';
import { payloadEncode, frameSeal, frameRead, sealedOpen, MAGIC_STEGO } from '../lib/alharis.js';
import { mse, psnr, ssim, ber, rgbChannels } from '../lib/metrics.js';
import { bitPlaneScene } from '../scenes/bitplanes.js';

const W = 256;
const H = 256;

// صورة غطاء مولّدة: سماء متدرجة وشمس وتلال وملمس خفيف، حتى تشبه صورة حقيقية.
function coverImage() {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#16405a');
  sky.addColorStop(0.6, '#e0a96d');
  sky.addColorStop(1, '#5a3d2b');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#ffd98a';
  g.beginPath();
  g.arc(178, 120, 30, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#2e4a3a';
  g.beginPath();
  g.moveTo(0, 190);
  for (let x = 0; x <= W; x += 8) g.lineTo(x, 175 + Math.sin(x / 23) * 14 + Math.cos(x / 9) * 4);
  g.lineTo(W, H);
  g.lineTo(0, H);
  g.fill();
  const img = g.getImageData(0, 0, W, H);
  let seed = 7;
  for (let i = 0; i < img.data.length; i += 4) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    const n = (seed % 9) - 4;
    for (let k = 0; k < 3; k++) img.data[i + k] = Math.max(0, Math.min(255, img.data[i + k] + n));
    img.data[i + 3] = 255;
  }
  return img;
}

// فهارس بايتات R,G,B بترتيب الصفوف، دون alpha (مثل rgb_indices في png.rs).
function* rgbIndices(len) {
  for (let i = 0; i < len; i++) if (i % 4 < 3) yield i;
}

export default {
  id: 'png',
  title: 'الصور: LSB في PNG',
  en: 'Image LSB',
  group: 'stego',
  keywords: 'png lsb image pixel bit plane psnr ssim capacity',
  html: () => `
  ${head('الإخفاء · الفصل 13', 'LSB في الصور PNG', 'Spatial Least-Significant-Bit embedding — FR-14, FR-18', 'كل بكسل ثلاث قنوات، وكل قناة بايت. تغيير البت الأدنى يغيّر اللون بمقدار 1 من 255: لا تراه العين، لكنه يتسع لـ 3 بتات في كل بكسل.', src('doc', '§2.1.3.3, Eq. 2.1.5') + src('code', 'stego/png.rs'))}

  ${sec('def', 'التعريف والمعادلة', 1, `
    <p><b>LSB المكاني</b> يستبدل البت الأدنى وزنًا في قيم البكسلات مباشرة (المجال المكاني، لا مجال التحويل مثل DCT في JPEG).</p>
    ${eq("v' = (v \\;\\&\\; \\texttt{0xFE}) \\;|\\; b", [["v, v'", 'قيمة القناة قبل وبعد'], ['b', 'البت المضمّن (0 أو 1)'], ['\\texttt{0xFE}', '11111110: يصفّر البت الأدنى']])}
    ${eq('C_{max} = M \\times N \\times 3 \\text{ bits}', [['M \\times N', 'أبعاد الصورة'], ['3', 'قنوات R,G,B (alpha لا تُلمس)']], 'المعادلة (2.1.5) في التوثيق')}
    <p>صورة 1920×1080 تتسع لـ ${tx('1920 \\cdot 1080 \\cdot 3 / 8 \\approx 777{,}600')} بايت ناقص 61 بايت زيادة الإطار. التغيير الأقصى لكل قناة ${tx('|v - v\'| \\le 1')}، ونصف البتات لا تتغير أصلًا لأنها تطابق البت المضمّن مصادفةً.</p>
    ${table(['القاعدة في الكود', 'السبب'], [
      ['PNG بعمق 8-bit فقط، RGB8 أو RGBA8', 'PNG ضغطه بلا فقد فتبقى البتات كما هي؛ JPEG يعيد التكميم فيمحوها'],
      ['قناة alpha لا تُلمس', 'تعديل الشفافية قد يُلاحظ، وبعض البرامج تعيد حساب البكسلات الشفافة'],
      ['الترتيب: بايتات R,G,B صفًا بعد صف، وبتات الإطار MSB-first', 'ترتيب ثابت يعرفه المستخرج دون مفتاح إضافي'],
      ['الحفظ بنوع الألوان نفسه', 'الصورة الناتجة تُفتح كأي PNG'],
      ['السعة تُفحص قبل التضمين (FR-18)', 'خطأ CapacityExceeded باقتراح وسيط أكبر أو Polyglot'],
    ])}`)}

  ${sec('scene', 'المشهد: برج مستويات البت', 2, `
    ${chamber('bp-scene', 'مستويات البت الثمانية لنافذة من الصورة', {
      controls: `<label>القناة <select data-act="ch"><option value="0">R</option><option value="1">G</option><option value="2">B</option></select></label><label>التباعد <input type="range" min="1" max="3" step="0.1" value="1.3" data-act="spread"></label>`,
      simplification: 'نافذة 24×24 من الزاوية العليا اليسرى (أول ما يُكتب فيه)؛ الأحمر = بت تغيّر فعلًا',
    })}`)}

  ${sec('lab', 'المختبر: أخفِ نصًا في صورة واستخرجه', 2, `
    ${lab('png-lab', 'تضمين حقيقي بصيغة الحارس', `
      <div class="row"><div class="field grow"><label>النص السري</label><input id="p-text" type="text" value="لقاؤنا عند البوابة الشمالية"></div><div class="field"><label>كلمة المرور</label><input id="p-pw" type="text" value="haris"></div></div>
      <div class="row"><label class="field">حجم إضافي للتجربة <select id="p-pad"><option value="0">النص فقط</option><option value="6000">+6 KB</option><option value="12000">+12 KB (≈ نصف السعة)</option><option value="24400">+24.4 KB (≈ كامل السعة)</option><option value="26000">+26 KB (يتجاوز السعة)</option></select></label>
      <label class="field">صورتك (اختياري، PNG/أي صورة) <input id="p-file" type="file" accept="image/*"></label><button class="btn" id="p-run">أخفِ</button></div>
      <div class="row" style="gap:12px;align-items:flex-start">
        <figure style="margin:0"><canvas id="p-c0" width="256" height="256" style="max-width:100%;border-radius:8px"></canvas><figcaption style="font-size:13px">الأصلية</figcaption></figure>
        <figure style="margin:0"><canvas id="p-c1" width="256" height="256" style="max-width:100%;border-radius:8px"></canvas><figcaption style="font-size:13px">بعد الإخفاء</figcaption></figure>
        <figure style="margin:0"><canvas id="p-c2" width="256" height="256" style="max-width:100%;border-radius:8px;background:#000"></canvas><figcaption style="font-size:13px">الفرق مضخّمًا ×255 (أبيض = تغيّر)</figcaption></figure>
      </div>
      <div id="p-out" class="out"></div>
      <div class="row"><button class="btn ghost" id="p-extract" disabled>استخرج من الصورة الناتجة</button><button class="btn ghost" id="p-wrong" disabled>استخرج بكلمة مرور خاطئة</button><button class="btn ghost" id="p-jpeg" disabled>محاكاة ضغط JPEG ثم استخرج</button><a class="btn ghost" id="p-dl" download="stego.png" hidden>نزّل PNG الناتجة</a></div>
      <div id="p-ext" class="out"></div>`)}`)}

  ${sec('code', 'من الكود', 3, `
    ${code(`pub(crate) fn embed(bytes: &[u8], frame: &Frame) -> Result<Vec<u8>> {
    let mut img = decode(bytes)?;                       // RGB8 أو RGBA8 فقط
    let available = capacity_bits(&img) / 8;            // w*h*3 / 8
    let needed = frame.bytes().len();
    if needed > available { return Err(HarisError::CapacityExceeded { needed, available }); }
    let indices: Vec<usize> = rgb_indices(&img).collect();   // i % stride < 3
    ...
    for (bit, index) in frame.bits().zip(indices) {
        pixels[index] = (pixels[index] & 0xFE) | bit;
    }
    encode(&img)
}`, 'haris_core/src/stego/png.rs')}
    <p>بعد التضمين يستخرج الحارس الإطار مرة أخرى فورًا ويحسب BER بين المضمّن والمستخرج، ثم MSE وPSNR وSSIM بين الصورتين، ويعرضها للمستخدم (FR-20) ${src('code', 'stego/detect.rs: embed')}.</p>`)}

  ${sec('cmp', 'المميزات والعيوب والبدائل', 2, `
    ${procon(['سعة عالية: 3 بتات لكل بكسل', 'تغيير لا يُرى (PSNR > 51 dB حتى عند امتلاء السعة)', 'تنفيذ بسيط قابل للتحقق'], ['يُمحى بأي ضغط مُتلف أو تصغير أو قص', 'التضمين التسلسلي من الزاوية العليا يترك أثرًا إحصائيًا قابلًا للكشف (Chi-square, RS)', 'الحجم الناتج قد يختلف عن الأصل لأن PNG يُعاد ضغطه'])}
    ${table(['البديل', 'المقارنة'], [
      ['LSB بمواقع عشوائية مشتقة من مفتاح', 'يوزّع التغيير فيضعف التحليل الإحصائي (مثل دراسة Pixel Locator مع AES في المراجع arXiv 2012.02494). عمل مستقبلي محتمل.'],
      ['LSB Matching (±1)', 'يضيف أو يطرح 1 عشوائيًا بدل الاستبدال، فيقاوم كشف Chi-square أفضل.'],
      ['مجال DCT (JPEG مثل F5/J-UNIWARD)', 'يتحمل JPEG لكن سعته أقل وأعقد كثيرًا.'],
      ['التكيفي (HUGO, WOW, S-UNIWARD)', 'يضمّن في المناطق المزدحمة فقط؛ الأقوى أمام التحليل.'],
    ])}`)}
  `,
  mount(root) {
    const scene = bitPlaneScene(root.querySelector('#bp-scene'));
    const c0 = $(root, '#p-c0').getContext('2d', { willReadFrequently: true });
    const c1 = $(root, '#p-c1').getContext('2d', { willReadFrequently: true });
    const c2 = $(root, '#p-c2').getContext('2d');
    let cover = coverImage();
    let stego = null;
    let lastFrame = null;
    let ch = 0;
    c0.putImageData(cover, 0, 0);
    scene?.load(cover.data, null, W, ch);

    async function embed() {
      const capBits = W * H * 3;
      const pad = Number($(root, '#p-pad').value);
      const text = $(root, '#p-text').value + (pad ? ' ' + 'ـ'.repeat(pad / 2) : '');
      const frame = await frameSeal(payloadEncode(1, '', utf8(text)), { password: $(root, '#p-pw').value });
      const out = $(root, '#p-out');
      if (frame.length * 8 > capBits) {
        out.className = 'out bad';
        out.textContent = `السعة غير كافية: المطلوب ${frame.length} بايت والمتاح ${capBits / 8} بايت. اختر وسيطًا أكبر أو استخدم وضع Polyglot.`;
        return;
      }
      const bits = bitsOf(frame);
      const data = Uint8ClampedArray.from(cover.data);
      let k = 0;
      for (const i of rgbIndices(data.length)) {
        if (k >= bits.length) break;
        data[i] = (data[i] & 0xfe) | bits[k++];
      }
      stego = new ImageData(data, W, H);
      c1.putImageData(stego, 0, 0);
      const diff = new ImageData(W, H);
      let changedPx = 0;
      for (let i = 0; i < data.length; i += 4) {
        const dd = Math.max(...[0, 1, 2].map((c) => Math.abs(data[i + c] - cover.data[i + c])));
        if (dd) changedPx++;
        diff.data[i] = diff.data[i + 1] = diff.data[i + 2] = dd * 255;
        diff.data[i + 3] = 255;
      }
      c2.putImageData(diff, 0, 0);
      // استخراج فوري وBER كما يفعل الحارس بعد التضمين
      const back = frameRead(Array.from(rgbIndices(data.length), (i) => data[i] & 1), capBits);
      const m = mse(rgbChannels(cover.data), rgbChannels(data));
      const p = psnr(m, 255);
      const sv = ssim(cover.data, data, W, H);
      const b = ber(frame, back);
      lastFrame = frame;
      out.className = 'out ok';
      out.innerHTML = `<div class="stats">
        <div class="stat">${frame.length.toLocaleString('en-US')} / ${(capBits / 8).toLocaleString('en-US')}<small>بايت الإطار / السعة (${((frame.length * 800) / capBits).toFixed(1)}%)</small></div>
        <div class="stat">${m.toFixed(4)}<small>MSE</small></div>
        <div class="stat">${p === Infinity ? '∞' : p.toFixed(2)} dB<small>PSNR (الهدف > 40 — NFR-06)</small></div>
        <div class="stat">${sv.toFixed(5)}<small>SSIM (الهدف ≥ 0.98)</small></div>
        <div class="stat">${b}<small>BER (يجب أن يكون 0 — NFR-07)</small></div>
        <div class="stat">${changedPx.toLocaleString('en-US')}<small>بكسل تغيّر فعلًا</small></div></div>`;
      scene?.load(cover.data, data, W, ch);
      ['#p-extract', '#p-wrong', '#p-jpeg'].forEach((s) => ($(root, s).disabled = false));
      const blob = await new Promise((r) => $(root, '#p-c1').toBlob(r, 'image/png'));
      const a = $(root, '#p-dl');
      if (a.href) URL.revokeObjectURL(a.href);
      a.href = URL.createObjectURL(blob);
      a.hidden = false;
      $(root, '#p-ext').innerHTML = '';
    }

    async function extract(pixels, password, label) {
      const ext = $(root, '#p-ext');
      try {
        const frame = frameRead(Array.from(rgbIndices(pixels.length), (i) => pixels[i] & 1), W * H * 3);
        const plain = await sealedOpen(MAGIC_STEGO, frame.subarray(4), { password });
        const nameLen = readU16(plain, 1);
        ext.className = 'out ok';
        ext.innerHTML = `${label}: kind=${plain[0]}، النص: <b>${esc(fromUtf8(plain.subarray(3 + nameLen)).slice(0, 200))}</b>`;
      } catch (e) {
        ext.className = 'out bad';
        ext.innerHTML = `${label}: <b>${e.message === 'البيانات معدّلة أو كلمة مرور خاطئة' ? 'كلمة مرور خاطئة أو بيانات معدّلة، وقد تكون القناة أعادت ضغط الملف' : esc(e.message)}</b>`;
      }
    }

    $(root, '#p-run').addEventListener('click', (e) => busy(e.target, embed));
    $(root, '#p-extract').addEventListener('click', () => extract(stego.data, $(root, '#p-pw').value, 'استخراج بكلمة المرور الصحيحة'));
    $(root, '#p-wrong').addEventListener('click', () => extract(stego.data, 'wrong-password', 'كلمة مرور خاطئة'));
    $(root, '#p-jpeg').addEventListener('click', async () => {
      const blob = await new Promise((r) => $(root, '#p-c1').toBlob(r, 'image/jpeg', 0.92));
      const bmp = await createImageBitmap(blob);
      const t = document.createElement('canvas');
      t.width = W;
      t.height = H;
      const g = t.getContext('2d', { willReadFrequently: true });
      g.drawImage(bmp, 0, 0);
      const px = g.getImageData(0, 0, W, H).data;
      let flips = 0;
      for (const i of rgbIndices(px.length)) if ((px[i] & 1) !== (stego.data[i] & 1)) flips++;
      await extract(px, $(root, '#p-pw').value, `بعد JPEG جودة 92% (انقلب ${((flips / (W * H * 3)) * 100).toFixed(1)}% من بتات LSB)`);
    });
    $(root, '#p-file').addEventListener('change', async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const bmp = await createImageBitmap(f);
      const t = document.createElement('canvas');
      t.width = W;
      t.height = H;
      const g = t.getContext('2d', { willReadFrequently: true });
      g.drawImage(bmp, 0, 0, W, H);
      cover = g.getImageData(0, 0, W, H);
      for (let i = 3; i < cover.data.length; i += 4) cover.data[i] = 255; // معتمة، حتى لا يغيّر المتصفح القيم
      c0.putImageData(cover, 0, 0);
      scene?.load(cover.data, null, W, ch);
    });
    root.querySelector('#bp-scene .ctrl').addEventListener('input', (e) => {
      if (e.target.dataset.act === 'spread') scene?.spread(Number(e.target.value));
      if (e.target.dataset.act === 'ch') {
        ch = Number(e.target.value);
        scene?.load(cover.data, stego?.data ?? null, W, ch);
      }
    });
    scene?.spread(1.3);
    embed();
    return () => {
      const a = $(root, '#p-dl');
      if (a?.href) URL.revokeObjectURL(a.href);
      scene?.dispose();
    };
  },
};
