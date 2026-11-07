import { head, sec, src, note, table, eq, tx, lab, chamber, procon, steps, code, $, busy, esc } from '../lib/ui.js';
import { utf8, hex, fromUtf8, fmtBytes } from '../lib/bytes.js';
import { streamSeal, streamOpen, MAGIC_CONTAINER } from '../lib/alharis.js';
import { chunkScene } from '../scenes/chunks.js';

// نقل حرفي لقواعد check_entry_path في container.rs (Anti Zip-Slip — FR-24).
function checkEntryPath(name, type = 'Regular') {
  if (type !== 'Regular' && type !== 'Directory') return `نوع المدخل ${type} مرفوض (الروابط الرمزية والصلبة وغيرها)`;
  if (name.includes('\\')) return 'يحتوي شرطة مائلة عكسية \\ (خطرة على Windows ولو صدرت من منصة أخرى)';
  if (name.length >= 2 && name[1] === ':') return 'يبدأ باسم قرص مثل C: (مسار مطلق على Windows)';
  if (name.startsWith('/')) return 'مسار مطلق RootDir';
  for (const part of name.split('/')) if (part === '..') return 'يحتوي .. (ParentDir): يخرج من مجلد الهدف';
  return null;
}

export default {
  id: 'containers',
  title: 'الحاويات *.alh',
  en: 'Containers',
  group: 'files',
  keywords: 'container alh tar gzip zip slip path traversal stream chunk 5 gib two pass tmp rename',
  html: () => `
  ${head('الملفات · الفصل 18', 'الحاويات المشفّرة *.alh', 'Encrypted containers & Anti Zip-Slip — FR-21..25, UC-07/08', 'الركيزة الثالثة تحمي البيانات المخزّنة: ملف أو مجلد كامل يُجمّع ويُضغط ويُشفّر في ملف واحد يُنقل بين Windows وAndroid. التحدي ليس التشفير فقط، بل الفتح الآمن: لا كتابة قبل التحقق، ولا ملف خارج المجلد.', src('doc', '§2.1.4, FR-21..25') + src('code', 'container.rs, sealed.rs'))}

  ${sec('pipeline', 'مسار الإنشاء والفتح', 1, `
    ${steps([
      '<b>التجميع</b>: الملفات والمجلدات ← أرشيف <b>tar</b> (يحفظ الشجرة والأسماء) ← ضغط <b>gzip</b> (مستوى سريع، لأن الملفات الكبيرة غالبًا مضغوطة أصلًا).',
      '<b>المفتاح</b>: كلمة مرور ← PBKDF2 بـ salt جديد؛ أو مفتاح جلسة عشوائي يُغلَّف بـ OAEP للمستلم (FR-22).',
      '<b>التشفير بالتدفق</b>: مقاطع 1 MiB، كل مقطع AES-256-GCM مستقل، والترويسة كاملة في AAD لكل مقطع.',
      '<b>الكتابة الآمنة</b>: إلى <code>name.alh.tmp</code> ثم إعادة تسمية بعد النجاح؛ الأصل لا يُلمس (NFR-10).',
      '<b>الفتح — المرور الأول</b>: فك كل المقاطع والتحقق من وسومها، وتحليل الأرشيف والتحقق من كل مسار ونوع وحجم، <b>بلا كتابة أي ملف</b> (FR-23, FR-24).',
      '<b>الفتح — المرور الثاني</b>: الفك في مجلد مؤقت <code>.alharis_tmp_&lt;hex&gt;</code>، ثم نقل العناصر العليا إلى الهدف (رفض الاسم الموجود)، وحذف المؤقت في كل الحالات.',
    ])}
    ${note('key', 'لماذا مرّتان؟', '<p>لأن الحاوية تُقرأ بالتدفق: مع 5 GiB لا يمكن فك كل شيء في الذاكرة ثم الكتابة. لو كُتبت الملفات أثناء المرور الوحيد، فقد تُكتب ملفات من مقاطع صحيحة قبل اكتشاف أن مقطعًا لاحقًا معدّل، وهذا يخالف FR-23. المقابل المُعلن: الفتح يستغرق ضعف الزمن ' + src('code', 'README القيود') + '.</p>')}`)}

  ${sec('format', 'الصيغتان', 2, `
    ${table(['الحقل', 'الصيغة 1 (قديمة، تُقرأ فقط)', 'الصيغة 2 (كل حاوية جديدة)'], [
      ['magic · version · mode', '<code>ALHC</code> · 1 · 1|2', '<code>ALHC</code> · 2 · 1|2'],
      ['الحماية', 'iterations u32 · salt 16 أو fp 32 · len u16 · wrapped', 'نفسها'],
      ['nonce', '12 عشوائي', '<code>nonce_prefix</code> 7 عشوائي + <code>chunk_size</code> u32'],
      ['المحتوى', 'كتلة GCM واحدة: ct‖tag', 'مقاطع: كل منها chunk_size + 16، عدا الأخير'],
      ['الحد', '200 MB (في الذاكرة)', '5 GiB بالتدفق'],
    ])}
    ${eq('N_i = \\underbrace{\\text{prefix}}_{7} \\,\\|\\, \\underbrace{[i]_{32}}_{4} \\,\\|\\, \\underbrace{\\text{last}_i}_{1}, \\qquad \\text{last}_i = \\begin{cases} 1 & i = n-1 \\\\ 0 & \\text{otherwise} \\end{cases}', [['\\text{prefix}', 'عشوائي لكل حاوية'], ['i', 'رقم المقطع (Big-Endian)'], ['\\text{last}', 'علامة المقطع الأخير']], 'طريقة STREAM (Hoang–Reyhanitabar–Rogaway–Vizár 2015)')}
    ${table(['الهجوم على المقاطع', 'لماذا يفشل'], [
      ['تبديل مقطعين', 'رقم المقطع جزء من nonce: المقطع 1 في الموضع 0 يُفك بـ nonce خاطئ ← فشل GCM'],
      ['حذف مقطع', 'المقطع التالي ينزاح إلى رقم لا يخصه ← فشل'],
      ['قطع النهاية', 'المقطع الأخير الجديد يُفك بعلامة last = 1 وقد خُتم بـ 0 ← فشل'],
      ['إلحاق مقطع', 'المقطع الأخير الأصلي يصبح غير أخير فيُفك بـ last = 0 وقد خُتم بـ 1 ← فشل'],
      ['تعديل الترويسة (مثلًا iterations)', 'الترويسة AAD لكل مقطع ← فشل الأول'],
      ['نقل مقطع من حاوية أخرى', 'prefix مختلف، ومفتاح مختلف غالبًا ← فشل'],
    ])}
    ${eq('n \\le 2^{32} \\text{ مقطع} \\times 1\\,\\text{MiB} = 4\\,\\text{PiB}', [], 'حد العدّاد نظريًا، والحد التطبيقي 5 GiB')}`)}

  ${sec('scene', 'المشهد والمختبر: هاجم سلسلة المقاطع', 2, `
    ${chamber('ch-scene', 'حاوية بالصيغة 2 بمقاطع صغيرة للعرض', { simplification: 'مقاطع 64 بايت بدل 1 MiB حتى تظهر عدة مقاطع؛ التشفير والفك حقيقيان' })}
    ${lab('ch-lab', 'أنشئ حاوية وهاجمها', `
      <div class="row"><div class="field grow"><label>المحتوى (أو اختر ملفًا صغيرًا)</label><input id="c-text" type="text" value="تقرير سري: الميزانية المقترحة للعام القادم هي ثلاثة ملايين، والتوقيع يوم الأحد."></div>
      <label class="field">ملف (حتى 64 KB) <input id="c-file" type="file"></label></div>
      <div class="row"><div class="field"><label>كلمة المرور</label><input id="c-pw" type="text" value="haris"></div>
      <label class="field">حجم المقطع <select id="c-size"><option>64</option><option>128</option><option>1024</option></select></label><button class="btn" id="c-make">أنشئ الحاوية</button></div>
      <div id="c-info" class="out"></div>
      <div class="row">
        <button class="btn ghost" data-a="open">افتح سليمة</button>
        <button class="btn danger" data-a="swap">بدّل المقطعين 0 و1</button>
        <button class="btn danger" data-a="drop">احذف المقطع 1</button>
        <button class="btn danger" data-a="trunc">اقطع المقطع الأخير</button>
        <button class="btn danger" data-a="append">ألحق نسخة من مقطع</button>
        <button class="btn danger" data-a="flip">اقلب بتًا في المقطع الأخير</button>
        <button class="btn danger" data-a="hdr">عدّل iterations في الترويسة</button>
        <button class="btn danger" data-a="pw">كلمة مرور خاطئة</button>
      </div>
      <div id="c-res" class="out"></div>`)}`)}

  ${sec('zipslip', 'Zip-Slip: الهجوم الذي يكتب خارج المجلد', 2, `
    <p><b>Zip-Slip</b> (Snyk، 2018) ثغرة في برامج فك الأرشيفات: أرشيف مصنوع يحوي مدخلًا اسمه <code>../../Windows/System32/evil.dll</code> أو <code>/etc/cron.d/x</code>، فإن ربط البرنامج الاسم بمجلد الهدف دون تحقق، كتب الملف خارج المجلد ويمكنه استبدال ملفات النظام ${src('doc', '§2.1.4.2, FR-24')}. والتشفير لا يحمي منها: المهاجم قد يكون مرسلًا مشروعًا يملك مفتاحك العام، فيصنع حاوية صحيحة التشفير بمحتوى خبيث.</p>
    ${code(`fn check_entry_path(path: &Path) -> Result<()> {
    let name = path.to_string_lossy();
    // الشرطة المائلة العكسية واسم القرص خطران على Windows ولو صدرا من منصة أخرى.
    if name.contains('\\\\') || (bytes.len() >= 2 && bytes[1] == b':') { return Err(bad_path(&name)); }
    for part in path.components() {
        match part {
            Component::Normal(_) | Component::CurDir => {}
            Component::ParentDir | Component::RootDir | Component::Prefix(_) => return Err(bad_path(&name)),
        }
    }
    Ok(())
}
// وفي validate: EntryType::Regular | Directory فقط، ومجموع الأحجام ≤ 5 GiB (قنبلة فك الضغط)`, 'haris_core/src/container.rs')}
    ${lab('zs-lab', 'جرّب أسماء مدخلات', `
      <div class="row"><div class="field grow"><label>اسم المدخل داخل الأرشيف</label><input id="zs-in" class="mono" type="text" value="../../Windows/System32/evil.dll"></div>
      <label class="field">النوع <select id="zs-type"><option>Regular</option><option>Directory</option><option>Symlink</option><option>Link</option></select></label></div>
      <div id="zs-out" class="out"></div>
      <div class="row" id="zs-examples"></div>`)}
    ${table(['طبقة دفاع', 'ما تمنعه'], [
      ['فحص المسار', '<code>..</code>، المسار المطلق، اسم القرص، الشرطة العكسية'],
      ['فحص النوع', 'الروابط الرمزية (symlink) التي تشير خارج المجلد ثم يُكتب عبرها، والروابط الصلبة'],
      ['حد الحجم الكلي 5 GiB', 'قنبلة فك الضغط: ملف صغير يتمدد حتى يملأ القرص'],
      ['<code>unpack_in</code> من مكتبة tar', 'خط دفاع ثانٍ: يرفض المسارات الخارجة ويعيد false'],
      ['مجلد مؤقت + نقل', 'لا يبقى نصف فك عند الفشل، ولا يُستبدل ملف موجود بالاسم نفسه'],
    ])}
    <p>الاختبار في النواة يصنع أرشيفًا يدويًا يحوي <code>../evil.txt</code> ومسارًا مطلقًا ويتحقق أن الفتح يُرفض ولا يُكتب أي ملف ${src('test', 'container.rs tests')}.</p>`)}

  ${sec('results', 'النتائج المقاسة', 1, `
    ${table(['القياس (Windows 11، 16 GB، release، ملف عشوائي 5 GiB)', 'النتيجة'], [
      ['زمن الإنشاء', '42 ثانية'], ['حجم الحاوية', '5,373,764,557 بايت (الأصل 5,368,709,120)'], ['زمن الفتح بالمرورين', '47 ثانية'],
      ['أعلى استهلاك للذاكرة', '11 MB'], ['تطابق SHA-256 بين الأصل والمستعاد', 'نعم'], ['تعديل بايت في المنتصف', 'رُفضت، ولم يُكتب أي ملف'], ['قطع المقطع الأخير عند حد مقطع', 'رُفضت، ولم يُكتب أي ملف'],
    ])}
    <p>${src('test', 'docs/v12_container_update.md, tests/large_container.rs')} ${src('gap', 'لم يُقس على Android')}. لاحظ الزيادة: ${tx('5{,}373{,}764{,}557 - 5{,}368{,}709{,}120 = 5{,}055{,}437')} بايت، منها 16 بايت وسم لكل من 5120 مقطعًا (81,920 بايت)، والباقي ترويسات tar (512 بايت لكل كتلة) وبنية gzip على بيانات عشوائية غير قابلة للضغط ${src('extra')}.</p>
    ${note('info', 'الخصائص حسب المنصة', '<p>على Windows: اختيار مجلد كامل، واختيار مجلد الاستعادة، وخيار حذف الأصل بعد التحقق (بكلمة مرور فقط، مع تنبيه حدود الحذف الآمن على SSD). على Android: ملفات متعددة، والاستعادة داخل التطبيق مع زر مشاركة، والنسخ من مزود المحتوى بالتدفق ' + src('code', 'PLAN 10.4, 11.3') + '.</p>')}`)}

  ${sec('cmp', 'المميزات والعيوب والبدائل', 2, `
    ${procon(['ملف واحد قابل للنقل بين المنصتين، بكلمة مرور أو لمستلم', 'كشف أي تعديل أو حذف أو إعادة ترتيب، ولا كتابة قبل التحقق الكامل', 'ذاكرة ثابتة تقريبًا (11 MB) مهما كبر الملف'], ['الفتح بمرورين: ضعف الزمن، ويحتاج القرص مساحة المحتوى كاملًا', 'لا يمكن إلغاء عملية جارية؛ إغلاق التطبيق يترك .tmp يُحذف يدويًا', 'اسم الحاوية وحجمها مكشوفان؛ وأسماء الملفات مخفية داخل التشفير', 'لا تحديث جزئي: أي تعديل يعني حاوية جديدة'])}
    ${table(['البديل', 'المقارنة'], [
      ['ZIP بتشفير AES (WinZip AE-2)', 'أسماء الملفات غير مشفّرة، ولا مصادقة للترويسة المركزية، وZip-Slip معروف فيه.'],
      ['VeraCrypt', 'مجلد افتراضي يُركّب كقرص، وتحرير مباشر؛ يحتاج تثبيت تعريفات نظام، وغير متاح كتطبيق Android بالطريقة نفسها.'],
      ['age / GPG', 'تشفير ملف لمستلم؛ لا يجمّع مجلدات بنفسه ولا يحمي من Zip-Slip عند فك tar بعده.'],
      ['Cryptomator', 'مصمم للسحابة ملفًا ملفًا، ويصرّح أن الحماية المحلية ليست هدفه ' + src('doc', '[14]')],
    ])}`)}
  `,
  mount(root) {
    const scene = chunkScene(root.querySelector('#ch-scene'));
    let c = null;
    let data = utf8($(root, '#c-text').value);
    const pw = () => $(root, '#c-pw').value;

    function show(chunks, res, verdict, mark = {}) {
      const items = chunks.map((ch, i) => {
        if (ch === null) return { gap: true };
        const r = res?.results?.[i];
        const state = !res ? undefined : r ? (r.ok ? 'ok' : 'bad') : 'skip';
        return { label: `chunk ${i}`, sub: `ctr=${i} last=${i === chunks.length - 1 ? 1 : 0}`, state, moved: mark[i], info: `${ch.length} بايت مشفّر (مع الوسم)<br><span class="mono">${hex(ch).slice(0, 64)}…</span>` };
      });
      scene?.build(c ? `${c.header.length} بايت: ALHC · 02 · mode · iterations · salt · prefix · chunk_size<span class="mono">${hex(c.header)}</span>` : '', items, verdict);
    }

    async function make() {
      const size = Number($(root, '#c-size').value);
      c = await streamSeal(MAGIC_CONTAINER, data, { password: pw(), iterations: 100_000 }, size);
      $(root, '#c-info').innerHTML = `<div class="kv"><span>المحتوى</span><span>${fmtBytes(data.length)}</span><span>الترويسة</span><span class="hexline k-aad">${hex(c.header)}</span>
        <span>nonce_prefix</span><span class="hexline k-nonce">${hex(c.prefix)}</span><span>المقاطع</span><span>${c.chunks.length} × (حتى ${size} + 16 وسم) — المجموع ${fmtBytes(c.header.length + c.chunks.reduce((a, b) => a + b.length, 0))}</span></div>`;
      show(c.chunks, null, null);
      $(root, '#c-res').className = 'out';
      $(root, '#c-res').textContent = 'اختر عملية: افتح سليمة أو هاجم.';
    }

    async function act(a) {
      if (!c) return;
      let header = c.header;
      let chunks = c.chunks.slice();
      let display = chunks;
      let mark = {};
      let unlock = { password: pw() };
      let desc = '';
      if (a === 'swap' && chunks.length > 1) { [chunks[0], chunks[1]] = [chunks[1], chunks[0]]; display = chunks; mark = { 0: true, 1: true }; desc = 'بُدّل المقطعان 0 و1.'; }
      if (a === 'drop' && chunks.length > 1) { chunks.splice(1, 1); display = [c.chunks[0], null, ...c.chunks.slice(2)]; desc = 'حُذف المقطع 1.'; }
      if (a === 'trunc' && chunks.length > 1) { chunks = chunks.slice(0, -1); display = chunks; desc = 'قُطع المقطع الأخير عند حد مقطع.'; }
      if (a === 'append') { chunks.push(chunks[0]); display = chunks; mark = { [chunks.length - 1]: true }; desc = 'أُلحقت نسخة من المقطع 0 في النهاية.'; }
      if (a === 'flip') { const last = Uint8Array.from(chunks.at(-1)); last[0] ^= 1; chunks[chunks.length - 1] = last; display = chunks; desc = 'قُلب بت في المقطع الأخير.'; }
      if (a === 'hdr') { header = Uint8Array.from(header); header[9] ^= 0x01; desc = 'تغيّر بايت من iterations في الترويسة (100000 ← ' + ((header[6] << 24) | (header[7] << 16) | (header[8] << 8) | header[9]) + ').'; }
      if (a === 'pw') { unlock = { password: pw() + 'x' }; desc = 'كلمة مرور خاطئة.'; }
      const r = $(root, '#c-res');
      try {
        const res = await streamOpen(MAGIC_CONTAINER, header, chunks, unlock);
        if (a === 'drop') res.results = res.results.map((x) => ({ ...x, index: x.index >= 1 ? x.index + 1 : x.index }));
        const shownRes = a === 'drop' ? { results: [res.results[0], undefined, ...res.results.slice(1)] } : res;
        show(display, shownRes, res.ok ? { t: 'كل الوسوم صحيحة: يبدأ المرور الثاني', ok: true } : { t: `فشل GCM عند المقطع ${res.failedAt}: لا يُكتب أي ملف`, ok: false }, mark);
        r.className = res.ok ? 'out ok' : 'out bad';
        r.innerHTML = res.ok
          ? `${desc} فُتحت الحاوية: <b>${esc(fromUtf8(res.plain).slice(0, 160))}</b>`
          : `${desc}<br><b>رُفضت الحاوية عند المقطع ${res.failedAt}</b> (من ${chunks.length}): البيانات معدّلة أو كلمة مرور خاطئة. المرور الأول توقف، ولم يُكتب أي ملف (FR-23).`;
      } catch (e) {
        r.className = 'out bad';
        r.innerHTML = `${desc} <b>${esc(e.message)}</b>`;
      }
    }

    $(root, '#c-make').addEventListener('click', (e) => busy(e.target, make));
    root.querySelector('#ch-lab').addEventListener('click', (e) => e.target.dataset?.a && act(e.target.dataset.a));
    $(root, '#c-text').addEventListener('input', (e) => (data = utf8(e.target.value)));
    $(root, '#c-file').addEventListener('change', async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      data = new Uint8Array(await f.slice(0, 65536).arrayBuffer());
      $(root, '#c-text').value = `[${f.name} — ${fmtBytes(data.length)}]`;
      make();
    });

    const zs = () => {
      const msg = checkEntryPath($(root, '#zs-in').value, $(root, '#zs-type').value);
      const out = $(root, '#zs-out');
      out.className = msg ? 'out bad' : 'out ok';
      out.innerHTML = msg ? `<b>UnsafePath — مسار غير آمن:</b> ${esc(msg)}. تُرفض الحاوية كلها ولا يُكتب أي ملف.` : '<b>مقبول</b>: يبقى داخل مجلد الهدف.';
    };
    $(root, '#zs-examples').innerHTML = ['docs/report.pdf', './notes.txt', '../evil.txt', 'a/b/../../../x', '/etc/passwd', 'C:/Windows/win.ini', 'dir\\..\\..\\x', 'photos/2026/IMG_01.jpg']
      .map((p) => `<button class="chip" data-p="${esc(p)}">${esc(p)}</button>`).join('');
    $(root, '#zs-examples').addEventListener('click', (e) => {
      if (e.target.dataset?.p === undefined) return;
      $(root, '#zs-in').value = e.target.dataset.p;
      zs();
    });
    $(root, '#zs-in').addEventListener('input', zs);
    $(root, '#zs-type').addEventListener('change', zs);
    zs();
    make();
    return () => scene?.dispose();
  },
};
