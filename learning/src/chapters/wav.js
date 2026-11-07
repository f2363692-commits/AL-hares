import { head, sec, src, note, table, eq, tx, lab, chamber, procon, code, $, busy, esc } from '../lib/ui.js';
import { utf8, fromUtf8, bitsOf, readU16 } from '../lib/bytes.js';
import { payloadEncode, frameSeal, frameRead, sealedOpen, MAGIC_STEGO } from '../lib/alharis.js';
import { mse, psnr, ber } from '../lib/metrics.js';
import { wordTowerScene } from '../scenes/wordtower.js';

const RATE = 22050;
const SECONDS = 3;

// غطاء صوتي مولّد: نغمتان مع غلاف وضوضاء خفيفة، PCM 16-bit أحادي.
function coverAudio() {
  const n = RATE * SECONDS;
  const out = new Int16Array(n);
  let seed = 3;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    const env = Math.min(1, t * 4) * Math.min(1, (SECONDS - t) * 3);
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    const v = 0.35 * Math.sin(2 * Math.PI * 330 * t) + 0.22 * Math.sin(2 * Math.PI * 495 * t + Math.sin(t * 3)) + ((seed % 200) - 100) / 40000;
    out[i] = Math.round(Math.max(-1, Math.min(1, v * env)) * 32767);
  }
  return out;
}

function play(samples) {
  const ctx = new AudioContext();
  const buf = ctx.createBuffer(1, samples.length, RATE);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < samples.length; i++) ch[i] = samples[i] / 32768;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.connect(ctx.destination);
  src.start();
  src.onended = () => ctx.close();
}

export default {
  id: 'wav',
  title: 'الصوت: LSB في WAV',
  en: 'Audio LSB',
  group: 'stego',
  keywords: 'wav pcm audio sample 16-bit lsb psnr 65535',
  html: () => `
  ${head('الإخفاء · الفصل 14', 'LSB في الصوت WAV', 'Audio LSB in 16-bit PCM — FR-15', 'العيّنة الصوتية 16-bit عدد بين −32768 و32767. تغيير البت الأدنى يغيّرها بمقدار 1 من 65536، أي نحو −96 dB تحت أعلى إشارة: أخفض كثيرًا من ضوضاء أي سماعة.', src('doc', '§2.1.3.3 (2)') + src('code', 'stego/wav.rs'))}

  ${sec('def', 'التعريف والتمثيل', 1, `
    <p>ملف WAV بصيغة PCM يخزّن الموجة الصوتية كعيّنات متتالية بلا ضغط: ${tx('f_s')} عيّنة في الثانية لكل قناة، وكل عيّنة عدد صحيح بإشارة بـ 16 بت (Little-Endian داخل الملف). في الاستريو تأتي العيّنات متشابكة: يسار، يمين، يسار، يمين…</p>
    ${eq("s' = (s \\;\\&\\; \\lnot 1) \\;|\\; b, \\qquad C = N_{samples} \\text{ bits} = f_s \\times t \\times \\text{channels}", [['s', 'العيّنة (i16)'], ['f_s', 'معدل العيّنات، مثل 44100'], ['t', 'المدة بالثواني']])}
    <p>مثال: دقيقة استريو بـ 44.1 kHz ← ${tx('44100 \\times 60 \\times 2 = 5{,}292{,}000')} بت ≈ 661 KB سعة.</p>
    ${eq('\\mathrm{PSNR}_{audio} = 10\\log_{10}\\frac{65535^2}{\\mathrm{MSE}}', [['65535', 'مدى العيّنة 16-bit، كما في metrics::audio_metrics']])}
    <p>إن تغيّرت نصف العيّنات بمقدار 1: ${tx('\\mathrm{MSE} = 0.5')} و${tx('\\mathrm{PSNR} \\approx 99.3')} dB. لا SSIM للصوت لأنه مقياس بنية صورة ${src('doc', 'Table 2-2')}.</p>
    ${table(['القاعدة في الكود', 'السبب'], [
      ['PCM 16-bit عدد صحيح فقط (hound)', 'الصيغ العائمة 32-bit و8-bit لها سلوك مختلف؛ والمضغوطة تمحو البتات'],
      ['LSB لكل عيّنة بالترتيب المتشابك', 'كل القنوات تُستخدم بالتساوي'],
      ['المخرج بالمواصفات نفسها (المعدل والقنوات)', 'يُشغّل في أي مشغّل كما كان'],
    ])}`)}

  ${sec('scene', 'المشهد: العيّنات كأعمدة بتات', 2, `
    ${chamber('wav-scene', '48 عيّنة من بداية الملف', { simplification: 'كل عمود عيّنة 16-bit، والخط الذهبي شكل الموجة؛ الأحمر = بت تغيّر' })}`)}

  ${sec('lab', 'المختبر: أخفِ نصًا في صوت واستمع', 2, `
    ${lab('wav-lab', 'تضمين في WAV مولّد (22.05 kHz، 3 ثوانٍ، أحادي)', `
      <div class="row"><div class="field grow"><label>النص السري</label><input id="w-text" type="text" value="الشيفرة: نسر أبيض"></div><div class="field"><label>كلمة المرور</label><input id="w-pw" type="text" value="haris"></div><button class="btn" id="w-run">أخفِ</button></div>
      <canvas id="w-wave" width="900" height="160" style="width:100%;height:160px;background:var(--bg);border-radius:8px;border:1px solid var(--line)"></canvas>
      <div id="w-out" class="out"></div>
      <div class="row"><button class="btn ghost" id="w-play0">شغّل الأصل</button><button class="btn ghost" id="w-play1">شغّل بعد الإخفاء</button><button class="btn ghost" id="w-extract">استخرج</button><button class="btn ghost" id="w-mp3">محاكاة ضغط مُتلف ثم استخرج</button></div>
      <div id="w-ext" class="out"></div>`)}`)}

  ${sec('cmp', 'المميزات والعيوب والبدائل', 2, `
    ${code(`for (bit, sample) in frame.bits().zip(samples.iter_mut()) {
    *sample = (*sample & !1) | i16::from(bit);
}`, 'haris_core/src/stego/wav.rs: embed')}
    ${procon(['التغيير ±1 من 65536 لا يُسمع إطلاقًا', 'سعة كبيرة (بت لكل عيّنة)', 'BER = 0 مختبر في nfr07_zero_bit_errors ' + src('test')], ['أي تحويل إلى MP3/AAC أو إعادة تسجيل أو تغيير المعدل يمحو البيانات', 'الصمت الرقمي التام (أصفار) يُظهر LSB المتغيرة بوضوح للتحليل', 'منصات التواصل تعيد ترميز المقاطع الصوتية: أرسل كمستند'])}
    ${table(['البديل', 'المقارنة'], [
      ['Phase coding', 'يخفي في طور الإشارة؛ أكثر مقاومة لكن سعته أقل بكثير.'],
      ['Echo hiding', 'يضيف صدى قصيرًا يمثل البتات؛ يتحمل بعض الضغط وسعته منخفضة.'],
      ['Spread spectrum', 'ينشر البتات على الطيف؛ يقاوم الضغط والضوضاء، وهو أساس العلامات المائية الصوتية.'],
    ])}`)}
  `,
  mount(root) {
    const scene = wordTowerScene(root.querySelector('#wav-scene'), { count: 48, bits: 16, title: 'عيّنات PCM 16-bit' });
    const cover = coverAudio();
    let stego = null;

    function drawWave(a, b) {
      const cv = $(root, '#w-wave');
      const g = cv.getContext('2d');
      const css = getComputedStyle(root);
      g.clearRect(0, 0, cv.width, cv.height);
      const seg = 400; // أول 400 عيّنة
      const plot = (arr, color, dy = 0) => {
        g.strokeStyle = color;
        g.beginPath();
        for (let i = 0; i < seg; i++) {
          const x = (i / seg) * cv.width;
          const y = cv.height / 2 - (arr[i] / 32768) * (cv.height / 2.3) + dy;
          i ? g.lineTo(x, y) : g.moveTo(x, y);
        }
        g.stroke();
      };
      plot(a, css.getPropertyValue('--c-key'));
      if (b) {
        g.globalAlpha = 0.85;
        plot(b, css.getPropertyValue('--c-cipher'), 1);
        g.globalAlpha = 1;
      }
      g.fillStyle = css.getPropertyValue('--muted');
      g.font = '13px IBM Plex Sans Arabic';
      g.fillText('أول 400 عيّنة: الأصل (ذهبي) وبعد الإخفاء (فيروزي) متطابقان بصريًا', 10, 18);
    }

    async function embed() {
      const frame = await frameSeal(payloadEncode(1, '', utf8($(root, '#w-text').value)), { password: $(root, '#w-pw').value });
      const bits = bitsOf(frame);
      stego = Int16Array.from(cover);
      for (let i = 0; i < bits.length; i++) stego[i] = (stego[i] & ~1) | bits[i];
      const back = frameRead(Array.from(stego, (s) => s & 1), stego.length);
      const m = mse(cover, stego);
      let maxDiff = 0;
      for (let i = 0; i < cover.length; i++) maxDiff = Math.max(maxDiff, Math.abs(cover[i] - stego[i]));
      $(root, '#w-out').className = 'out ok';
      $(root, '#w-out').innerHTML = `<div class="stats">
        <div class="stat">${frame.length} / ${Math.floor(cover.length / 8)}<small>بايت الإطار / السعة</small></div>
        <div class="stat">${bits.length.toLocaleString('en-US')}<small>عيّنة استُخدمت من ${cover.length.toLocaleString('en-US')}</small></div>
        <div class="stat">${m.toExponential(3)}<small>MSE على الملف كله</small></div>
        <div class="stat">${psnr(m, 65535).toFixed(1)} dB<small>PSNR بذروة 65535</small></div>
        <div class="stat">±${maxDiff}<small>أكبر تغيير في عيّنة</small></div>
        <div class="stat">${ber(frame, back)}<small>BER</small></div></div>`;
      drawWave(cover, stego);
      scene?.load(Array.from(cover.subarray(0, 48)), Array.from(stego.subarray(0, 48)));
    }

    async function extract(samples, label) {
      const ext = $(root, '#w-ext');
      try {
        const frame = frameRead(Array.from(samples, (s) => s & 1), samples.length);
        const plain = await sealedOpen(MAGIC_STEGO, frame.subarray(4), { password: $(root, '#w-pw').value });
        ext.className = 'out ok';
        ext.innerHTML = `${label}: <b>${esc(fromUtf8(plain.subarray(3 + readU16(plain, 1))))}</b>`;
      } catch (e) {
        ext.className = 'out bad';
        ext.innerHTML = `${label}: <b>${esc(e.message)}</b>`;
      }
    }

    $(root, '#w-run').addEventListener('click', (e) => busy(e.target, embed));
    $(root, '#w-play0').addEventListener('click', () => play(cover));
    $(root, '#w-play1').addEventListener('click', () => stego && play(stego));
    $(root, '#w-extract').addEventListener('click', () => stego && extract(stego, 'الاستخراج'));
    $(root, '#w-mp3').addEventListener('click', () => {
      if (!stego) return;
      // تقريب للضغط المُتلف: مرشح تمرير منخفض بسيط ثم تكميم — يكفي لتغيير البتات الدنيا
      const lossy = Int16Array.from(stego, (v, i) => Math.round(((stego[i - 1] ?? v) + 2 * v + (stego[i + 1] ?? v)) / 4));
      extract(lossy, 'بعد ضغط مُتلف تقريبي');
    });
    drawWave(cover);
    embed();
    return () => scene?.dispose();
  },
};
