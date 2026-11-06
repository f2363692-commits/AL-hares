import { head, sec, src, note, table, lab, chamber, steps, code, legend, $, $$, busy, esc } from '../lib/ui.js';
import { hex, b64, fingerprintDisplay } from '../lib/bytes.js';
import { generateIdentity, publicOnly, envelopeSeal, envelopeOpen, envelopeParse, envelopeDecode, PREFIX } from '../lib/alharis.js';
import { layoutScene } from '../scenes/layout3d.js';

const FIELD_INFO = {
  version: 'رقم إصدار الصيغة = 1 (NFR-11): يسمح بصيغ مستقبلية دون كسر القديمة.',
  sender_fp: 'بصمة المرسل SHA-256(SPKI). يستخدمها المستلم ليجد المفتاح العام في جهات اتصاله قبل التحقق.',
  n_recipients: 'عدد المستلمين 1..10 (FR-12).',
  nonce: 'nonce عشوائي 12 بايت لـ AES-GCM.',
  ct_len: 'طول النص المشفّر مع الوسم (u32 Big-Endian).',
  'ciphertext‖tag': 'النص المشفّر بـ AES-256-GCM وآخر 16 بايت هي الوسم.',
  sig_len: 'طول التوقيع (u16).',
  signature: 'توقيع RSA-PSS على كل ما سبق من version حتى نهاية الوسم.',
};
const infoOf = (n) => FIELD_INFO[n] ?? (n.startsWith('recipient_fp') ? 'بصمة المستلم: يبحث كل مستلم عن بصمته هنا.' : n.startsWith('wrapped_len') ? 'طول الغلاف (u16).' : 'مفتاح الجلسة مغلّفًا بـ RSA-OAEP للمستلم.');

export default {
  id: 'envelope',
  title: 'ظرف ALHARIS1.‎',
  en: 'Envelope',
  group: 'crypto',
  keywords: 'envelope ظرف alharis1 base64 multi recipient signature aad tamper',
  html: () => `
  ${head('التشفير · الفصل 11', 'ظرف ALHARIS1.‎ بايتًا ببايت', 'The ALHARIS1. envelope — FR-07..12, UC-03/04', 'الركيزة الأولى: نص مشفّر وموقّع يُنسخ ويُلصق في أي تطبيق. هنا تبني ظرفًا حقيقيًا بالصيغة نفسها التي ينتجها الحارس، ثم تعدّل أي بايت فيه وترى عند أي خطوة يُرفض ولماذا.', src('doc', '§2.1.2, FR-07..12') + src('code', 'envelope.rs'))}

  ${sec('format', 'الصيغة الثنائية', 1, `
    <p>النص النهائي = <code>"ALHARIS1." + Base64(binary)</code>. البادئة تُعرّف الصيغة وإصدارها لمن يراها، وBase64 يجعل البايتات نصًا آمنًا لأي قناة (بريد، واتساب، حافظة) ${src('code', 'PLAN 3.1')}.</p>
    ${table(['الحقل', 'الحجم', 'داخل AAD؟', 'يغطيه التوقيع؟'], [
      ['version', 'u8 = 1', '✓', '✓'],
      ['sender_fp', '32', '✓', '✓'],
      ['n_recipients', 'u8 (1..10)', '✓', '✓'],
      ['لكل مستلم: recipient_fp · wrapped_len u16 · wrapped', '32 + 2 + 256 (RSA-2048)', '✓', '✓'],
      ['nonce', '12', '—', '✓'],
      ['ct_len', 'u32', '—', '✓'],
      ['ciphertext‖tag', 'ct_len', '—', '✓'],
      ['sig_len', 'u16', '—', '—'],
      ['signature (PSS)', 'sig_len = 256', '—', '—'],
    ])}
    ${legend([['c-aad', 'مدى AAD لـ GCM'], ['c-sig', 'مدى التوقيع']])}
    ${chamber('env-scene', 'الظرف مفجَّرًا: الحقول ومدى AAD ومدى التوقيع', {
      simplification: 'عرض كل لوح ∝ جذر حجم الحقل الحقيقي؛ انقر حقلًا لتفاصيله',
    })}`)}

  ${sec('why', 'لماذا صُمم هكذا؟ قرارات تُسأل عنها', 2, `
    ${table(['القرار', 'السبب'], [
      ['البصمات بدل الأسماء', 'لا هويات ولا أرقام هاتف (المشكلة 1 في §1.2). البصمة تحدد المفتاح بدقة ولا تكشف اسمًا.'],
      ['ترويسة المستلمين داخل AAD', 'لا يمكن حذف مستلم أو استبدال غلافه دون إفشال GCM، حتى لو أعاد المهاجم التوقيع بمفتاحه.'],
      ['التوقيع على النص المشفّر لا الصريح', 'يتحقق المستلم من المصدر والسلامة قبل أي فك (رفض مبكر)، ولا يحتاج المفتاح الخاص لكشف ظرف مزوّر. كما يغطي التوقيع قائمة المستلمين نفسها.'],
      ['مفتاح جلسة واحد لعدة مستلمين', 'المحتوى يُشفّر مرة واحدة، ولكل مستلم غلاف 256 بايت فقط (FR-12).'],
      ['حقول الطول صريحة', 'المحلل يرفض أي تجاوز للحدود أو بايتات زائدة (InvalidFormat) بقارئ آمن لا يقرأ خارج المصفوفة (Reader::take).'],
    ])}
    ${note('defense', 'سؤال: ماذا لو أزال المهاجم التوقيع ووقّع بمفتاحه؟', '<p>التوقيع الجديد صالح لمفتاح المهاجم، لكن sender_fp داخل البايتات الموقّعة يجب أن يطابق بصمة المفتاح المستخدم في التحقق. فإما أن يبقى sender_fp لعلياء فيفشل التوقيع، أو يغيّره لبصمته فيرى المستلم «مرسل غير معروف» أو اسم المهاجم الحقيقي. لا يمكنه انتحال علياء دون مفتاحها الخاص. ' + src('code', 'envelope.rs: open') + '</p>')}`)}

  ${sec('lab', 'المختبر: اختم، عدّل، افتح', 2, `
    ${lab('env-lab', 'ظرف حقيقي بين علياء وبدر وسارة', `
      <div id="env-keys" class="out">جارٍ توليد أربعة مفاتيح RSA-2048: علياء (المرسلة)، بدر وسارة (مستلمان محتملان)، ومالك (طرف ثالث)…</div>
      <div class="row"><div class="field grow"><label>نص الرسالة</label><input id="env-text" type="text" value="الاجتماع الساعة 9 في المكتبة 📚"></div></div>
      <div class="row"><label><input type="checkbox" id="env-r-bob" checked> بدر</label><label><input type="checkbox" id="env-r-sara"> سارة</label>
      <button class="btn" id="env-seal" disabled>اختم بمفتاح علياء</button></div>
      <div class="field"><label>الظرف (يمكنك تعديله يدويًا)</label><textarea id="env-armored" class="mono" rows="5"></textarea></div>
      <div class="row"><span>افتح بصفتي:</span><button class="btn ghost" data-open="bob">بدر</button><button class="btn ghost" data-open="sara">سارة</button><button class="btn ghost" data-open="mallory">مالك</button>
      <label><input type="checkbox" id="env-know" checked> علياء ضمن جهات الاتصال</label></div>
      <div id="env-result"></div>
      <h4 style="margin:16px 0 4px">عدّل حقلًا محددًا ثم افتح بصفة بدر</h4>
      <div class="row" id="env-tamper"></div>
      <div id="env-map"></div>`)}`)}

  ${sec('alharis', 'من الكود: الختم والفتح', 2, `
    ${steps([
      '<b>الختم</b> <code>envelope::seal</code>: مفتاح جلسة ← لكل مستلم (بصمة، طول، غلاف OAEP) ← GCM بالترويسة كـ AAD ← التوقيع ← Base64.',
      '<b>في الجسر</b> <code>api/messaging.rs</code>: <code>peek_sender</code> يقرأ بصمة المرسل ويبحث عنها في جهات الاتصال؛ غير موجود ← «مرسل غير معروف». ويسجل <code>MSG_ENCRYPT/MSG_DECRYPT</code>.',
      '<b>اختيار المفتاح:</b> <code>peek_recipients</code> يحدد أي من مفاتيحي موجّه إليه الظرف، فإن كان غير الأساسي يُطلب كلمة مروره لعملية واحدة (PLAN 10.3).',
      '<b>الفتح</b> <code>envelope::open</code> بالترتيب الإلزامي، وكل فشل بخطئه العربي المحدد (FR-11).',
    ])}
    ${code(`/// فتح الظرف بالترتيب الإلزامي: صيغة ← توقيع ← بصمتي ← unwrap ← GCM (FR-11).
pub fn open(armored: &str, sender_pub: &RsaPublicKey, me: &RsaPrivateKey) -> Result<String> {
    let binary = decode(armored)?;
    let parsed = parse(&binary)?;
    if parsed.sender_fp != fingerprint(sender_pub)? { return Err(HarisError::BadSignature); }
    pss_verify(sender_pub, parsed.signed, parsed.signature)?;
    let my_fp = fingerprint(&me.to_public_key())?;
    let wrapped = parsed.recipients.iter().find(|(fp, _)| *fp == my_fp)
        .map(|(_, w)| *w).ok_or(HarisError::NotForYou)?;
    let session_key = oaep_unwrap(me, wrapped)?;
    let plain = gcm_decrypt(&session_key, &parsed.nonce, parsed.header, parsed.ciphertext)?;
    String::from_utf8(plain).map_err(|_| HarisError::InvalidFormat)
}`, 'haris_core/src/envelope.rs')}
    <p>الاختبار <code>nfr03_every_byte_of_envelope</code> يقلب البت الأعلى في <b>كل</b> بايت من ظرف حقيقي ويتحقق أن الفتح يفشل في كل الحالات ${src('test', 'tests/nfr.rs — 7/7 ناجحة')}. واختبار هذا المرجع يكرر الشيء نفسه على ظرف يبنيه المتصفح، وظرف المتصفح فُتح بنواة Rust الحقيقية ${src('test', 'learning/tools/interop')}.</p>`)}
  `,
  async mount(root) {
    const scene = layoutScene(root.querySelector('#env-scene'));
    const keysOut = $(root, '#env-keys');
    const armoredEl = $(root, '#env-armored');
    const result = $(root, '#env-result');
    const ids = {};
    let last = null;
    let alive = true;

    function drawScene(binary, bad = -1) {
      try {
        const p = envelopeParse(binary);
        const fields = p.fields.map((f) => ({ ...f, info: infoOf(f.name) }));
        const hdrEnd = fields.findIndex((f) => f.name === 'nonce') - 1;
        const sigEnd = fields.findIndex((f) => f.name === 'sig_len') - 1;
        scene?.build(fields, [{ name: 'AAD', from: 0, to: hdrEnd, color: 0x80b4ff }, { name: 'مدى التوقيع', from: 0, to: sigEnd, color: 0xf0c46a }], bad);
        return p;
      } catch {
        return null;
      }
    }

    function fieldMap(binary) {
      const p = envelopeParse(binary);
      $(root, '#env-map').innerHTML = `<div class="tbl-wrap"><table><thead><tr><th>الحقل</th><th>الموقع</th><th>الحجم</th><th>أول البايتات</th></tr></thead><tbody>${p.fields
        .map((f) => `<tr><td><code>${f.name}</code></td><td>${f.start}</td><td>${f.end - f.start}</td><td><span class="hexline">${hex(f.bytes.subarray(0, 20))}${f.bytes.length > 20 ? '…' : ''}</span></td></tr>`)
        .join('')}</tbody></table></div>`;
      $(root, '#env-tamper').innerHTML = p.fields.map((f, i) => `<button class="btn danger" data-field="${i}">${f.name}</button>`).join('');
      return p;
    }

    async function open(who, armored) {
      const contacts = $(root, '#env-know').checked ? [publicOnly(ids.alice)] : [];
      const r = await envelopeOpen(armored, contacts, ids[who]);
      const stages = ['الصيغة', 'المرسل', 'التوقيع RSA-PSS', 'بصمتي ضمن المستلمين', 'فك التغليف RSA-OAEP', 'AES-256-GCM'];
      result.innerHTML = `<ul class="check-list">${stages
        .map((name, i) => {
          const s = r.steps[i];
          return s ? `<li class="${s.ok ? 'ok' : 'bad'}"><span class="st">${s.ok ? 'نجح' : 'رُفض'}</span><b>${name}</b><span>${esc(s.note)}</span></li>` : `<li class="skip"><span class="st">لم يُنفَّذ</span><b>${name}</b></li>`;
        })
        .join('')}</ul>
        <div class="out ${r.ok ? 'ok' : 'bad'}">${r.ok ? `النص: <b>${esc(r.text)}</b> — من ${r.sender.name} (${fingerprintDisplay(r.sender.fp).slice(0, 19)}…)` : `<b>${r.error}</b> — ولم يُعرض أي جزء من المحتوى (NFR-03).`}</div>`;
    }

    async function seal() {
      const rec = [];
      if ($(root, '#env-r-bob').checked) rec.push(publicOnly(ids.bob));
      if ($(root, '#env-r-sara').checked) rec.push(publicOnly(ids.sara));
      if (!rec.length) {
        result.innerHTML = '<div class="out bad">اختر مستلمًا واحدًا على الأقل.</div>';
        return;
      }
      last = await envelopeSeal($(root, '#env-text').value, ids.alice, rec);
      armoredEl.value = last.armored;
      fieldMap(last.binary);
      drawScene(last.binary);
      result.innerHTML = `<div class="out ok">الظرف ${last.binary.length} بايت ثنائي ← ${last.armored.length} حرف بعد Base64. جرّب الفتح أو التعديل.</div>`;
    }

    $(root, '#env-seal').addEventListener('click', (e) => busy(e.target, seal));
    root.querySelector('#env-lab').addEventListener('click', async (e) => {
      const who = e.target.dataset?.open;
      if (who && ids[who]) {
        await open(who, armoredEl.value);
        try { drawScene(envelopeDecode(armoredEl.value)); } catch { /* نص معدّل يدويًا غير قابل للتحليل */ }
      }
      const fi = e.target.dataset?.field;
      if (fi !== undefined && last) {
        const p = envelopeParse(last.binary);
        const f = p.fields[Number(fi)];
        const bad = Uint8Array.from(last.binary);
        bad[f.start + Math.floor((f.end - f.start) / 2)] ^= 0x01;
        armoredEl.value = PREFIX + b64(bad);
        await open('bob', armoredEl.value);
        drawScene(last.binary, Number(fi));
        scene?.readout(`<b>عُدّل بت في ${f.name}</b><br>انظر أي مدى (AAD أو التوقيع) يحتوي الحقل المعدّل.`);
      }
    });

    for (const [k, n] of [['alice', 'علياء'], ['bob', 'بدر'], ['sara', 'سارة'], ['mallory', 'مالك']]) {
      ids[k] = await generateIdentity(2048, n);
      if (!alive) return () => scene?.dispose();
    }
    keysOut.innerHTML = `<div class="kv">${Object.values(ids).map((i) => `<span>${i.name}</span><span class="hexline">${fingerprintDisplay(i.fp)}</span>`).join('')}</div>`;
    $(root, '#env-seal').disabled = false;
    await seal();
    await open('bob', armoredEl.value);
    return () => {
      alive = false;
      scene?.dispose();
    };
  },
};
