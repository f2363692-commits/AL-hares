import { head, sec, src, note, table, eq, tx, lab, chamber, procon, code, $, busy, esc } from '../lib/ui.js';
import { utf8, fromUtf8, readU16 } from '../lib/bytes.js';
import { payloadEncode, frameSeal, zwEmbed, zwExtract, sealedOpen, MAGIC_STEGO, ZW } from '../lib/alharis.js';
import { createStage, THREE, COLORS, mat } from '../lib/stage.js';

// مشهد سطر النص: الحروف المرئية كتل طويلة، والمحارف الخفية بلاطات مسطّحة ترتفع عند «الكشف».
function zwScene(el) {
  const s = createStage(el, { camera: [0, 6, 16], target: [0, 0, 0], minDistance: 5, maxDistance: 40 });
  if (!s) return null;
  const group = new THREE.Group();
  s.scene.add(group);
  let tiles = [];
  let reveal = 0;
  let target = 1;
  function build(text, maxBits = 40) {
    s.clearGroup(group);
    tiles = [];
    const chars = Array.from(text);
    const shown = [];
    let bits = 0;
    let inside = false;
    for (const c of chars) {
      if (c === ZW.MARK) { shown.push(c); inside = !inside; continue; }
      if (inside) { if (bits++ < maxBits) shown.push(c); continue; }
      if (shown.filter((x) => x !== ZW.ZERO && x !== ZW.ONE && x !== ZW.MARK).length < 12) shown.push(c);
    }
    const step = 0.42;
    let x = (shown.length * step) / 2;
    for (const c of shown) {
      const hidden = c === ZW.ZERO || c === ZW.ONE || c === ZW.MARK;
      const color = c === ZW.MARK ? COLORS.key : c === ZW.ZERO ? COLORS.nonce : c === ZW.ONE ? COLORS.cipher : COLORS.plain;
      const m = new THREE.Mesh(new THREE.BoxGeometry(hidden ? 0.28 : 0.32, hidden ? 0.08 : 1.4, 0.3), mat(color, { emissive: color, emissiveIntensity: 0.2 }));
      m.position.set(x, hidden ? -0.66 : 0, 0);
      m.userData.hidden = hidden;
      group.add(m);
      if (!hidden) {
        const l = s.label(c, 'big');
        l.position.set(0, 1.1, 0);
        m.add(l);
      } else tiles.push(m);
      x -= step;
    }
    const l = s.label(`البتات المعروضة: ${Math.min(bits, maxBits)} من ${bits}`, '');
    l.position.set(0, -2.2, 0);
    group.add(l);
  }
  s.onFrame((dt) => {
    reveal += (target - reveal) * Math.min(1, dt * 3);
    tiles.forEach((t, i) => {
      t.position.y = -0.66 + reveal * (0.9 + Math.sin(i * 0.5) * 0.08) ;
      t.scale.y = 1 + reveal * 6;
    });
  });
  s.readout('<b>البنفسجي = U+200B (بت 0)</b><br>الفيروزي = U+200C (بت 1)، الذهبي = U+2063 الفاصل. في النص الحقيقي عرضها صفر.');
  return { build, reveal(v) { target = v ? 1 : 0; }, dispose: () => s.dispose() };
}

const cps = (t) => Array.from(t).map((c) => (c === ZW.ZERO ? '0' : c === ZW.ONE ? '1' : c === ZW.MARK ? '|' : c)).join('');

export default {
  id: 'zw',
  title: 'النص: Zero-Width',
  en: 'Zero-Width',
  group: 'stego',
  keywords: 'zero width unicode 200b 200c 2063 text steganography invisible',
  html: () => `
  ${head('الإخفاء · الفصل 16', 'الإخفاء في النص بمحارف عرضها صفر', 'Zero-Width Unicode steganography — FR-16', 'يونيكود يحتوي محارف لا تُرسم: موجودة في النص وتُنسخ معه، لكن عرضها صفر. الحارس يجعل اثنين منها بتين، ويضع السر المشفّر كله بين فاصلين بعد أول حرف من رسالة عادية.', src('doc', '§2.1.3.3 (4)') + src('code', 'stego/text.rs'))}

  ${sec('def', 'التعريف والترميز', 1, `
    ${table(['المحرف', 'الاسم', 'دوره في الحارس', 'UTF-8'], [
      ['<code>U+200B</code>', 'ZERO WIDTH SPACE', 'البت 0', '<code>e2 80 8b</code>'],
      ['<code>U+200C</code>', 'ZERO WIDTH NON-JOINER', 'البت 1', '<code>e2 80 8c</code>'],
      ['<code>U+2063</code>', 'INVISIBLE SEPARATOR', 'فاصل البداية والنهاية', '<code>e2 81 a3</code>'],
    ])}
    ${eq('\\text{out} = c_1 \\,\\|\\, \\texttt{U+2063} \\,\\|\\, \\underbrace{z(b_1)\\,z(b_2)\\cdots z(b_{8L})}_{\\text{بتات الإطار MSB-first}} \\,\\|\\, \\texttt{U+2063} \\,\\|\\, c_2 c_3 \\cdots', [['c_1', 'أول حرف من نص الغطاء'], ['z(0), z(1)', 'U+200B وU+200C'], ['L', 'طول الإطار بالبايت']])}
    ${eq('|\\text{out}|_{bytes} = |\\text{cover}| + 3 \\cdot (8L + 2)', [], 'الزيادة: كل بت = 3 بايت UTF-8، أي 24 بايت مخفي لكل بايت سر')}
    <p><b>لماذا بعد أول حرف؟</b> لأن الإدراج في البداية قد يُقص بتطبيقات تحذف المسافات البادئة، وفي النهاية قد يُقص أيضًا. ووضعه بعد الحرف الأول ثابت ومعروف للمستخرج، الذي يأخذ ما بين أول U+2063 وثانيه فقط ${src('code', 'text.rs: extract')}.</p>
    ${note('info', 'U+200C في العربية ليس محايدًا تمامًا', '<p>ZWNJ يمنع اتصال الحرفين المجاورين. لأن الحارس يضع السلسلة بعد الحرف الأول مباشرة، قد ينفصل الحرف الأول عن الثاني بصريًا في كلمة عربية متصلة، مثل «مرحبا» التي قد تظهر «م رحبا» متقطعة. اختر غطاءً يبدأ بكلمة من حرف منفصل، أو بحرف يليه فراغ. ' + src('extra') + '</p>')}`)}

  ${sec('scene', 'المشهد: سطر النص بأبعاده الخفية', 2, `
    ${chamber('zw-scene', 'الحروف المرئية والمحارف الخفية', { controls: '<button data-act="reveal" aria-pressed="true">إظهار/إخفاء المحارف الخفية</button>', simplification: 'المحارف الخفية مكبّرة عمدًا؛ عرضها الحقيقي صفر' })}`)}

  ${sec('lab', 'المختبر: أخفِ وانسخ والصق', 2, `
    ${lab('zw-lab', 'نص بريء يحمل سرًا مشفّرًا', `
      <div class="row"><div class="field grow"><label>نص الغطاء</label><input id="z-cover" type="text" value="و عليكم السلام، أراك غدًا إن شاء الله"></div></div>
      <div class="row"><div class="field grow"><label>السر</label><input id="z-secret" type="text" value="غيّر الموعد إلى الخميس"></div><div class="field"><label>كلمة المرور</label><input id="z-pw" type="text" value="haris"></div><button class="btn" id="z-run">أخفِ</button></div>
      <div class="field"><label>الناتج (يبدو مطابقًا للغطاء)</label><textarea id="z-out" rows="2"></textarea></div>
      <div id="z-stats" class="out"></div>
      <div class="row"><button class="btn ghost" id="z-copy">انسخ الناتج</button><button class="btn ghost" id="z-show">اعرض نقاط الترميز</button><button class="btn ghost" id="z-strip">حاكِ منصة تحذف المحارف الخفية</button></div>
      <div class="field"><label>الصق هنا نصًا لاستخراجه (من أي تطبيق)</label><textarea id="z-in" rows="2"></textarea></div>
      <div class="row"><button class="btn" id="z-ext">استخرج</button></div>
      <div id="z-res" class="out"></div>`)}
    <p>جرّب: انسخ الناتج، والصقه في تطبيق مراسلة أو محرر ثم انسخه من هناك والصقه في خانة الاستخراج. بعض التطبيقات تحفظه، وبعضها يحذف المحارف فيفشل الاستخراج بـ «لا توجد بيانات مخفية» ${src('doc', '§3.15.2')}.</p>`)}

  ${sec('cmp', 'المميزات والعيوب والبدائل', 2, `
    ${code(`pub(crate) fn embed(cover: &str, frame: &Frame) -> Result<String> {
    let mut chars = cover.chars();
    let first = chars.next().ok_or_else(|| HarisError::InvalidInput("نص الغطاء فارغ".into()))?;
    let mut out = String::with_capacity(cover.len() + frame.bytes().len() * 24 + 8);
    out.push(first);
    out.push(MARK);
    for bit in frame.bits() { out.push(if bit == 0 { ZERO } else { ONE }); }
    out.push(MARK);
    out.push_str(chars.as_str());
    Ok(out)
}`, 'haris_core/src/stego/text.rs')}
    ${procon(['يعمل عبر أي تطبيق نصي يحترم يونيكود', 'لا سعة قصوى من الغطاء: أي نص قصير يكفي', 'سهل النسخ واللصق، لا ملفات'], ['كثير من المنصات والمحررات تحذف المحارف الخفية أو تطبّع النص', 'سهل الكشف: أي فحص لنقاط الترميز يكشف آلاف المحارف غير المرئية', 'النص يكبر 24 ضعف حجم السر بالبايت (قد يتجاوز حدود طول الرسائل)', 'لا MSE/PSNR/SSIM: لا يوجد وسيط يتشوّه (Table 2-2)'])}
    ${table(['البديل', 'المقارنة'], [
      ['المسافات البيضاء في نهاية الأسطر (SNOW)', 'أقدم؛ تُقص بسهولة.'],
      ['المحارف المتشابهة (homoglyphs)', 'استبدال حروف بأخرى متطابقة الشكل؛ سعة منخفضة.'],
      ['الإخفاء الدلالي بنماذج اللغة', 'يولّد نصًا طبيعيًا يحمل البتات (انظر مسح arXiv 2202.01633 في المراجع)؛ أقوى بكثير وأعقد.'],
    ])}`)}
  `,
  mount(root) {
    const scene = zwScene(root.querySelector('#zw-scene'));
    async function run() {
      const frame = await frameSeal(payloadEncode(1, '', utf8($(root, '#z-secret').value)), { password: $(root, '#z-pw').value });
      const cover = $(root, '#z-cover').value;
      const out = zwEmbed(cover, frame);
      $(root, '#z-out').value = out;
      $(root, '#z-in').value = out;
      $(root, '#z-stats').innerHTML = `<div class="kv"><span>الغطاء</span><span>${Array.from(cover).length} محرف، ${utf8(cover).length} بايت</span>
        <span>الناتج</span><span>${Array.from(out).length} محرف، ${utf8(out).length} بايت (+${utf8(out).length - utf8(cover).length})</span>
        <span>الإطار</span><span>${frame.length} بايت ← ${frame.length * 8} محرفًا خفيًا</span>
        <span>هل يتساويان بعد حذف الخفي؟</span><span>${out.replace(/[​‌⁣]/g, '') === cover ? '<b class="k-tag">نعم</b>' : 'لا'}</span></div>`;
      scene?.build(out);
    }
    $(root, '#z-run').addEventListener('click', (e) => busy(e.target, run));
    $(root, '#z-copy').addEventListener('click', () => navigator.clipboard?.writeText($(root, '#z-out').value));
    $(root, '#z-show').addEventListener('click', () => {
      const t = cps($(root, '#z-out').value);
      $(root, '#z-res').className = 'out';
      $(root, '#z-res').innerHTML = `الحرف الأول ثم | ثم البتات ثم | ثم بقية الغطاء:<span class="hexline">${esc(t.slice(0, 400))}${t.length > 400 ? '…' : ''}</span>`;
    });
    $(root, '#z-strip').addEventListener('click', () => {
      $(root, '#z-in').value = $(root, '#z-out').value.replace(/[​-‍⁠-⁤﻿]/g, '');
      $(root, '#z-res').className = 'out';
      $(root, '#z-res').textContent = 'حُذفت المحارف الخفية من خانة الاستخراج كما تفعل بعض المنصات. اضغط «استخرج».';
    });
    $(root, '#z-ext').addEventListener('click', async () => {
      const res = $(root, '#z-res');
      try {
        const frame = zwExtract($(root, '#z-in').value);
        const plain = await sealedOpen(MAGIC_STEGO, frame.subarray(4), { password: $(root, '#z-pw').value });
        res.className = 'out ok';
        res.innerHTML = `السر: <b>${esc(fromUtf8(plain.subarray(3 + readU16(plain, 1))))}</b>`;
      } catch (e) {
        res.className = 'out bad';
        res.textContent = e.message;
      }
    });
    root.querySelector('#zw-scene .ctrl').addEventListener('click', (e) => {
      if (e.target.dataset?.act !== 'reveal') return;
      const v = e.target.getAttribute('aria-pressed') !== 'true';
      e.target.setAttribute('aria-pressed', String(v));
      scene?.reveal(v);
    });
    run();
    return () => scene?.dispose();
  },
};
