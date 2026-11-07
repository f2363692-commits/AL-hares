import { head, sec, src, note, table, eq, tx, lab, chamber, procon, steps, code, $, busy } from '../lib/ui.js';
import { utf8, hex } from '../lib/bytes.js';
import { payloadEncode, frameSeal } from '../lib/alharis.js';
import { pipelineScene } from '../scenes/pipeline.js';
import { COLORS } from '../lib/stage.js';

export default {
  id: 'stego',
  title: 'مبادئ الإخفاء',
  en: 'Steganography',
  group: 'stego',
  keywords: 'steganography lsb encrypt then embed frame payload capacity psnr ssim ber mse steganalysis',
  html: () => `
  ${head('الإخفاء · الفصل 12', 'التشفير ثم الإخفاء', 'Encrypt-then-Embed Steganography', 'التشفير يخفي المحتوى، لكنه يعلن أن هناك سرًّا. الإخفاء يخفي وجود الرسالة نفسها داخل صورة أو صوت أو نص بريء. الحارس يرفض أي إخفاء بلا تشفير مسبق، وهذا الفصل يشرح لماذا وكيف.', src('doc', '§2.1.3, FR-13..20, FR-34'))}

  ${sec('def', 'التعريف والمشكلة', 1, `
    <p><b>إخفاء المعلومات <span class="en">Steganography</span></b> (من اليونانية: «الكتابة المغطاة») يضمّن بيانات سرية داخل وسيط حامل <span class="en">cover / carrier</span> بحيث لا يبدو أنه تغيّر. هدفه <b>عدم الملاحظة</b>، بينما هدف التشفير <b>عدم القراءة</b> ${src('doc', '§1.2 (2)')}.</p>
    <p><b>مشكلة الإخفاء وحده:</b> طرق LSB التسلسلية يمكن استخراجها بمجرد جمع البتات الأدنى ${src('doc', '§1.2 (3) [9], [10]')}. أي من يشك يستطيع قراءة السر. لذلك يفرض الحارس <b>Encrypt-then-Embed</b>: حتى لو اكتُشفت البتات واستُخرجت، فهي نص AES-256-GCM لا يُقرأ ولا يُعدَّل دون كشف.</p>
    ${note('key', 'FR-13 مفروض في بنية الكود لا في الواجهة', `<p>لا توجد في <code>stego/</code> أي دالة تضمين تقبل بايتات عادية. دوال التضمين تقبل النوع <code>Frame</code> فقط، والطريق الوحيد لبناء <code>Frame</code> هو <code>Frame::seal(payload, protection)</code> الذي يختم بـ AES-GCM. أي أن الإخفاء بلا تشفير <b>مستحيل برمجيًا</b>، لا مجرد خيار معطّل ${src('code', 'stego/mod.rs')}.</p>`)}
    ${code(`/// حمولة مختومة جاهزة للتضمين: \`len u32 · sealed_blob\`.
pub struct Frame(Vec<u8>);   // الحقل خاص: لا يُبنى من الخارج
impl Frame {
    /// الطريق الوحيد لبناء إطار: الختم إلزامي (FR-13).
    pub fn seal(payload: &Payload, protection: &Protection) -> Result<Self> {
        let blob = sealed::seal(MAGIC_STEGO, &payload.encode()?, protection)?;
        ...
    }
}`, 'haris_core/src/stego/mod.rs')}`)}

  ${sec('frame', 'من السر إلى البتات: الحمولة والإطار', 2, `
    ${steps([
      '<b>الحمولة</b> <span class="en">Payload</span>: <code>kind u8 · name_len u16 · name UTF-8 · data</code>. kind: 1 نص، 2 ملف، 3 مجلد (tar.gz)، والبت 0x80 يعني أن data مضغوطة gzip.',
      '<b>الختم</b>: <code>sealed::seal(b"ALH1", payload, protection)</code> ← <code>ALH1 · 01 · mode · (iterations · salt | fp · len · wrapped) · nonce · ct‖tag</code>. بكلمة مرور أو بمفتاح مستلم.',
      '<b>الإطار</b> <span class="en">Frame</span>: <code>len u32 · sealed_blob</code>. الطول يخبر المستخرج أين يتوقف.',
      '<b>البتات</b>: كل بايت من الإطار ← 8 بتات بترتيب MSB-first ← تُوضع في الوسيط حسب نوعه.',
    ])}
    ${chamber('st-scene', 'مسار السر حتى الوسيط', { simplification: 'القيم الحقيقية من المختبر أدناه؛ انقر أي لوح' })}
    ${lab('st-lab', 'ابنِ إطار إخفاء حقيقيًا', `
      <div class="row"><div class="field grow"><label>النص السري</label><input id="st-text" type="text" value="الكنز تحت النخلة"></div><div class="field"><label>كلمة المرور</label><input id="st-pw" type="text" value="haris"></div><button class="btn" id="st-run">اختم</button></div>
      <div id="st-out" class="out"></div>`)}
    ${eq('\\text{overhead}_{min} = \\underbrace{4}_{len} + \\underbrace{4+1+1+4+16+12+16}_{\\text{sealed (password)} = 54} + \\underbrace{3}_{kind, name\\_len} = 61 \\text{ بايت}', [], 'أقل زيادة فوق السر (MIN_OVERHEAD في الكود)')}`)}

  ${sec('carriers', 'الوسائط الخمسة', 1, `
    ${table(['الوسيط', 'أين تذهب البتات', 'السعة', 'ما يتغير', 'شرط النجاح', 'المقاييس'], [
      ['<a href="#/png">PNG</a> (FR-14)', 'LSB لقنوات R,G,B، صفًا صفًا', tx('W \\cdot H \\cdot 3') + ' بت', 'قيم البكسلات ±1', 'لا ضغط مُتلف', 'MSE, PSNR, SSIM, BER'],
      ['<a href="#/wav">WAV</a> (FR-15)', 'LSB لكل عيّنة PCM 16-bit', 'عدد العيّنات بت', 'العيّنات ±1', 'لا تحويل لـ MP3', 'MSE, PSNR(65535), BER'],
      ['<a href="#/avi">AVI</a> (FR-17)', 'LSB لبايتات إطارات <code>00db</code>', 'مجموع بايتات الإطارات بت', 'بايتات الإطارات ±1', 'غير مضغوط، لا إعادة ترميز', 'MSE, PSNR, SSIM (24-bit), BER'],
      ['<a href="#/zw">نص</a> (FR-16)', 'محارف U+200B/U+200C بعد أول حرف', 'غير محدودة (يكبر النص)', 'لا شيء مرئي', 'المنصة لا تحذف المحارف الخفية', 'BER فقط'],
      ['<a href="#/polyglot">Polyglot</a> (FR-34)', 'بعد نهاية PNG كاملة', 'غير محدودة (يكبر الملف)', 'لا بكسل يتغير', 'لا تُعاد معالجة الملف', 'BER فقط'],
    ])}
    <p><b>الكشف التلقائي (FR-19)</b> بالترتيب: PNG ينتهي بـ <code>ALHP</code> ← Polyglot؛ توقيع PNG ← LSB؛ <code>RIFF…WAVE</code> ← WAV؛ <code>RIFF…AVI </code> ← AVI؛ نص UTF-8 فيه U+2063 ← نص ${src('code', 'stego/detect.rs')}. Polyglot يُفحص أولًا لأنه PNG صالح أيضًا.</p>`)}

  ${sec('metrics', 'مقاييس الجودة: ماذا تقيس وما حدودها', 2, `
    ${eq('\\mathrm{MSE} = \\frac{1}{N}\\sum_{i=1}^{N} (x_i - y_i)^2', [['x_i, y_i', 'قيمة العيّنة/القناة قبل التضمين وبعده'], ['N', 'عدد القيم (لـ PNG: W×H×3)']])}
    ${eq('\\mathrm{PSNR} = 10 \\log_{10}\\!\\left(\\frac{\\mathrm{MAX}^2}{\\mathrm{MSE}}\\right)\\ \\text{dB}', [['\\mathrm{MAX}', '255 للصور 8-bit، و65535 للصوت 16-bit في الحارس']])}
    ${eq('\\mathrm{SSIM}(x,y) = \\frac{(2\\mu_x\\mu_y + C_1)(2\\sigma_{xy} + C_2)}{(\\mu_x^2+\\mu_y^2+C_1)(\\sigma_x^2+\\sigma_y^2+C_2)}', [['\\mu, \\sigma^2', 'المتوسط والتباين داخل نافذة 8×8 على الإضاءة Y'], ['\\sigma_{xy}', 'التغاير بين الصورتين'], ['C_1, C_2', '(0.01·255)² و(0.03·255)²']])}
    ${eq('\\mathrm{BER} = \\frac{\\text{عدد البتات الخاطئة}}{\\text{عدد البتات المضمّنة}}', [])}
    <p><b>حساب سريع يجب أن تحفظه:</b> LSB يغيّر القيمة بمقدار 1 على الأكثر، وبما أن البت المضمّن عشوائي (نص مشفّر) فنصف البتات تتطابق مصادفة. إن مُلئت السعة كلها فـ ${tx('\\mathrm{MSE} \\approx 0.5')} و${tx('\\mathrm{PSNR} \\approx 10\\log_{10}(255^2/0.5) \\approx 51.1')} dB. ولنصف السعة ${tx('\\mathrm{MSE} \\approx 0.25')} و${tx('\\mathrm{PSNR} \\approx 54.2')} dB. الهدف في NFR-06 أكثر من 40 dB، واختبار النواة يتحقق منه بصورة 256×256 بنصف السعة ${src('code', 'PLAN 5.6')}.</p>
    ${note('warn', 'حدود التفسير (يصرّح بها التوثيق)', '<p>PSNR العالي يعني أن العين لا ترى الفرق، <b>لا</b> أن التحليل الإحصائي لا يكتشفه. تحليل Chi-square وRS يكشفان LSB التسلسلي عند معدلات تضمين عالية ' + src('doc', 'Table 3-21 [21]') + '. التشفير المسبق يجعل المحتوى غير مقروء حتى عند الاكتشاف، لكنه لا يخفي حقيقة وجود تضمين. والمشروع لا يدّعي مقاومة كاملة للتحليل.</p>')}`)}

  ${sec('limits', 'القيود التشغيلية', 1, `
    ${procon(['التشفير المسبق: الاستخراج لا يكشف المحتوى، والتعديل يُكشف بـ GCM', 'BER = 0 مضمون لأن أي بت خاطئ يفشل الوسم (NFR-07)', 'خمسة وسائط بإطار واحد وواجهة واحدة'], ['ضغط الصور والصوت في واتساب وتيليجرام يمحو LSB: أرسل الملف <b>كمستند</b> ' + src('doc', '§3.15.2'), 'بعض التطبيقات تحذف المحارف الخفية', 'JPEG وMP3 وAVI المضغوط غير مدعومة', 'LSB التسلسلي قابل للكشف إحصائيًا', 'الحد 200 MB لأن الإخفاء يُعالج في الذاكرة'])}
    <p>عند فشل GCM بعد الاستخراج يعرض الحارس سببًا مفيدًا: «كلمة مرور خاطئة أو بيانات معدّلة، وقد تكون القناة أعادت ضغط الملف» (UC-06 4a) ${src('code', 'stego/mod.rs: open_blob')}. وعند تجاوز السعة يقترح وسيطًا أكبر أو Polyglot (UC-05 4a).</p>`)}
  `,
  mount(root) {
    const scene = pipelineScene(root.querySelector('#st-scene'), { camera: [0, 1, 16] });
    async function run() {
      const text = utf8($(root, '#st-text').value);
      const payload = payloadEncode(1, '', text);
      const frame = await frameSeal(payload, { password: $(root, '#st-pw').value, iterations: 100_000 });
      const blob = frame.subarray(4);
      $(root, '#st-out').innerHTML = `<div class="kv">
        <span>السر (UTF-8)</span><span>${text.length} بايت</span>
        <span>الحمولة kind·name_len·name·data</span><span class="hexline k-plain">${hex(payload)}</span>
        <span>الإطار كاملًا</span><span>${frame.length} بايت = السر + ${frame.length - text.length} زيادة</span>
        <span>len u32</span><span class="hexline">${hex(frame.subarray(0, 4))} = ${blob.length}</span>
        <span>magic · version · mode</span><span class="hexline k-aad">${hex(blob.subarray(0, 6))} = "ALH1" · 01 · 01 (كلمة مرور)</span>
        <span>iterations · salt</span><span class="hexline k-salt">${hex(blob.subarray(6, 26))}</span>
        <span>nonce</span><span class="hexline k-nonce">${hex(blob.subarray(26, 38))}</span>
        <span>ct‖tag</span><span class="hexline k-cipher">${hex(blob.subarray(38))}</span>
        <span>عدد البتات للتضمين</span><span><b>${frame.length * 8}</b> بت ← تحتاج صورة PNG بها ${Math.ceil((frame.length * 8) / 3)} بكسل على الأقل</span></div>`;
      scene?.build({
        columns: [{ x: 0, title: '', stages: [
          { id: 'a', t: 'السر', v: `${text.length}B`, c: COLORS.plain },
          { id: 'b', t: 'Payload kind=1', v: `${payload.length}B`, c: COLORS.plain },
          { id: 'c', t: 'AES-256-GCM ← ALH1 sealed', v: `${blob.length}B`, c: COLORS.cipher, info: `<b>الكتلة المختومة</b><span class="mono">${hex(blob).slice(0, 120)}…</span>` },
          { id: 'd', t: 'Frame = len‖sealed', v: `${frame.length}B`, c: COLORS.nonce },
          { id: 'e', t: 'بتات MSB-first', v: `${frame.length * 8} bit`, c: COLORS.key },
          { id: 'f', t: 'الوسيط: PNG · WAV · AVI · نص · Polyglot', c: COLORS.tag, w: 6 },
        ] }],
        links: [['a', 'b'], ['b', 'c'], ['c', 'd'], ['d', 'e'], ['e', 'f']],
      });
    }
    $(root, '#st-run').addEventListener('click', (e) => busy(e.target, run));
    run();
    return () => scene?.dispose();
  },
};
