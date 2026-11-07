# Translate the Arabic UI strings of the copied 3D scenes into academic English (comments are left as they are).
import glob

MAP = {
    # aesstate.js
    "'الكتلة المدخلة'": "'Input block'", "`صف ${r}`": "`row ${r}`", "الجولة ${st.round}": "Round ${st.round}",
    # bitplanes.js
    "<b>النافذة 24×24 من القناة ${'RGB'[ch]}</b><br>بتات تغيّرت: <b>${flips}</b> من ${S * S * 8}، وكلها في طبقة LSB. الطبقات العليا التي تحمل شكل الصورة لم تُلمس.":
        "<b>24×24 window, channel ${'RGB'[ch]}</b><br>Bits changed: <b>${flips}</b> of ${S * S * 8}, all in the LSB plane. The upper planes that carry the image structure are untouched.",
    "<b>قبل التضمين</b><br>لاحظ أن الطبقات العليا تحمل شكل الصورة، وطبقة LSB تبدو ضوضاء أصلًا.":
        "<b>Before embedding</b><br>The upper planes carry the image structure; the LSB plane already looks like noise.",
    "LSB (1) ← هنا يكتب الحارس": "LSB (1) ← Al-Haris writes here",
    # chatnet.js
    " ✗ مرفوض": " ✗ rejected",
    "<b>عبر مُرحّل</b><br>فشل الاتصال المباشر (NAT صارم)، فتمر حزم QUIC المشفّرة عبر مُرحّل n0. المُرحّل لا يرى إلا بايتات مشفّرة، ورسائلنا مشفّرة وموقّعة فوقها أصلًا.":
        "<b>Relayed path</b><br>The direct path failed (strict NAT), so encrypted QUIC packets travel through an n0 relay. The relay sees only ciphertext, and Al-Haris messages are already encrypted and signed above QUIC.",
    "<b>مسار مباشر</b><br>iroh نجح في الوصول مباشرة (نفس الشبكة أو اختراق NAT بـ UDP hole punching). الواجهة تعرض شارة «مباشر».":
        "<b>Direct path</b><br>iroh reached the peer directly (same LAN or UDP hole punching). The UI shows a “direct” badge.",
    "بدر (المستجيب)": "Bob (responder)", "علياء (المبادرة)": "Alice (initiator)", "مهاجم على الشبكة": "Network attacker",
    "مُرحّل n0 (يرى حزم QUIC مشفّرة فقط)": "n0 relay (sees encrypted QUIC only)",
    # chunks.js
    "<b>الترويسة</b><br>${header}": "<b>Header</b><br>${header}", "الترويسة = AAD": "Header = AAD", "'محذوف'": "'deleted'",
    # gcmflow.js
    "'كتلة AAD'": "'AAD block'", "'كتلة الأطوال [len(A)]₆₄‖[len(C)]₆₄'": "'Length block [len(A)]₆₄‖[len(C)]₆₄'", "'كتلة نص مشفّر'": "'Ciphertext block'",
    "هذه الكتلة معدّلة: قُلب أول بت فيها.": "This block was tampered: its first bit was flipped.",
    "'انقر الكتلة مرتين لقلب بت فيها ومشاهدة الرفض.'": "'Click the block to flip a bit and watch the rejection.'",
    "العدّاد: آخر 4 بايت تزيد 1 لكل كتلة.": "Counter: the last 4 bytes increase by 1 per block.",
    "مفتاح الضرب في GHASH، مشتق من K.": "GHASH multiplication key, derived from K.",
    "يُشفَّر في النهاية ليقنّع الوسم، ولا يُستخدم للنص.": "Encrypted at the end to mask the tag; never used for plaintext.",
    "(نص صريح)": "(plaintext)",
    "الوسم المحسوب يطابق الوسم المرسل: يُقبل.": "Computed tag equals the received tag: accepted.",
    "ضرب في الحقل GF(2¹²⁸)": "Multiplication in GF(2¹²⁸)", "تغيّرت هذه القيمة بسبب التعديل": "This value changed because of the tampering",
    "<b>الوسم لا يطابق</b>المرسل: <span class=\"mono\">${hex(tag)}</span>المحسوب بعد التعديل يختلف كليًا، فيُرفض النص كله دون إخراج أي بايت (NFR-03).":
        "<b>Tag mismatch</b>Received: <span class=\"mono\">${hex(tag)}</span>The recomputed tag differs completely, so everything is rejected and no plaintext byte is released (NFR-03).",
    "<b>انقر أي مكعب</b> لرؤية قيمته الحقيقية بالـ hex.<br>انقر كتلة نص مشفّر C لقلب بت فيها.":
        "<b>Click any cube</b> to see its real hex value.<br>Click a ciphertext block C to flip one bit.",
    "سلسلة المفتاح AES_K": "Keystream AES_K", "AES-256 بالمفتاح K": "AES-256 under key K", "مرفوض: Integrity": "Rejected: Integrity",
    "مسار التشفير CTR": "CTR encryption path", "مسار المصادقة GHASH": "GHASH authentication path", "'مقبول'": "'Accepted'",
    # hero.js
    "SQLite محلي: المفاتيح · جهات الاتصال · السجل · الإعدادات": "Local SQLite: keys · contacts · audit log · settings",
    "'الإخفاء بعد التشفير'": "'Steganography'", "'الحاويات *.alh'": "'Secure containers *.alh'",
    "'الرسائل ALHARIS1.\\u200E'": "'Cryptography · ALHARIS1. envelopes'", "'الرسائل ALHARIS1.‎'": "'Cryptography · ALHARIS1. envelopes'",
    "'المحادثة المباشرة'": "'Secure communication'",
    # keygraph.js
    "'في الذاكرة فقط'": "'memory only'", "'مخزّن على الجهاز'": "'stored on device'", "'عملية'": "'operation'",
    "<b>الجلسة مفتوحة</b><br>المفتاح الخاص في ذاكرة Rust فقط.": "<b>Session unlocked</b><br>The private key lives only in Rust memory.",
    "<b>الجلسة مقفلة</b><br>مُحيت المفاتيح المؤقتة والمفتاح الخاص المفتوح من الذاكرة. على القرص يبقى فقط: المفتاح الخاص المشفّر، والمفتاح العام، والبصمة، وجهات الاتصال.":
        "<b>Session locked</b><br>Ephemeral keys and the unlocked private key are erased from memory. Only the encrypted private key, the public key, the fingerprint and contacts remain on disk.",
    "<b>انقر أي عقدة</b><br>الكرات في الذاكرة، والأسطوانات على القرص، والمجسمات المدببة عمليات.":
        "<b>Click any node</b><br>Spheres live in memory, cylinders on disk, octahedra are operations.",
    "SHA-256(SPKI DER): 64 hex تُطابَق يدويًا عبر قناة موثوقة.": "SHA-256(SPKI DER): 64 hex digits compared manually over a trusted channel.",
    "SPKI PEM، يُصدَّر ويُشارك ويُعرض QR (ALHPUB1:).": "SPKI PEM; exported, shared, shown as QR (ALHPUB1:).",
    "UnlockedKey: نوع معتم في ذاكرة Rust لا يعبر إلى Dart كبايتات. يُمحى عند القفل أو الإغلاق.": "UnlockedKey: an opaque Rust object never exposed to Dart as bytes. Erased on lock or exit.",
    "key_pair.private_key_pem_enc في SQLite: ENCRYPTED PRIVATE KEY. هذا وحده ما يبقى على القرص.": "key_pair.private_key_pem_enc in SQLite: ENCRYPTED PRIVATE KEY. The only form kept on disk.",
    "'البصمة SHA-256'": "'SHA-256 fingerprint'", "'المفتاح الخاص المشفّر'": "'Encrypted private key'", "'المفتاح الخاص المفتوح'": "'Unlocked private key'",
    "'المفتاح العام للمستلم'": "'Recipient public key'", "'المفتاح العام'": "'Public key'",
    "عشوائي من OsRng لكل ظرف أو حاوية أو جلسة محادثة. Zeroizing يمحوه بعد الاستخدام.": "Fresh from OsRng for each envelope, container or chat session; Zeroizing wipes it after use.",
    "'كلمة المرور'": "'Password'", "مع salt عشوائي 16 بايت مخزّن داخل PKCS#8.": "With a random 16-byte salt stored inside PKCS#8.",
    "'مفتاح جلسة 32 بايت'": "'32-byte session key'", "'مفتاح حماية 256 بت'": "'256-bit key-encryption key'",
    "من جهات الاتصال، ويُوثَّق بمطابقة البصمة (verified).": "From the contact book; trusted after fingerprint verification (verified).",
    "يشفّر المحتوى ويصادق الترويسة.": "Encrypts content and authenticates the header.", "يغلّف مفتاح الجلسة بالمفتاح العام للمستلم.": "Wraps the session key with the recipient public key.",
    "يكتبها المستخدم عند الدخول. لا تُخزّن أبدًا.": "Typed at unlock; never stored.", "يوقّع بالمفتاح الخاص للمرسل.": "Signs with the sender private key.",
    "يُشتق عند الفتح فقط ثم يُمحى؛ يفك AES-256-CBC داخل PBES2.": "Derived only at unlock, then erased; decrypts AES-256-CBC inside PBES2.",
    # layers.js
    "<b>انقر أي وحدة</b><br>لمعرفة دورها وملفها في المستودع.": "<b>Click any module</b><br>to see its role and source file.",
    "AES-256-GCM وPBKDF2 وSHA-256 وOsRng": "AES-256-GCM, PBKDF2, SHA-256, OsRng", "PNG وWAV وAVI ونص وPolyglot والمقاييس": "PNG, WAV, AVI, text, polyglot, metrics",
    "RSA وPKCS#8 المشفّر والبصمات وOAEP وPSS": "RSA, encrypted PKCS#8, fingerprints, OAEP, PSS", "SQLite: ستة جداول Table 3-24": "SQLite: six tables (Table 3-24)",
    "core/session/app_session.dart: المفتاح المفتوح والقفل التلقائي (FR-32)": "core/session/app_session.dart: unlocked key and auto-lock (FR-32)",
    "features/chat: قائمة المحادثات وشارة المسار والتحقق": "features/chat: conversations, path and verification badges",
    "features/containers: إنشاء وفتح مع مؤشر تقدم": "features/containers: create and open with progress",
    "features/keys: إنشاء وتصدير واستيراد ومطابقة البصمة وQR": "features/keys: generate, export, import, fingerprint check, QR",
    "features/messaging: تشفير في 3 خطوات وفك مع شارة التحقق": "features/messaging: 3-step encryption, decryption with verification badge",
    "features/stego: ماذا تخفي ← الوسيط ← الحماية، وعرض المقاييس": "features/stego: payload → carrier → protection, with metrics",
    "tar.gz وAnti Zip-Slip والكتابة الآمنة": "tar.gz, Anti Zip-Slip, safe writes", "أحداث المحادثة تصل إلى Dart كتيار": "Chat events stream to Dart",
    "'الإخفاء'": "'Stego'", "'الجلسة'": "'Session'", "'الحاويات'": "'Containers'", "'الرسائل'": "'Messaging'", "'المحادثة'": "'Chat'", "'المفاتيح'": "'Keys'",
    "الكتلة المختومة v1 ومقاطع STREAM v2": "Sealed blob v1 and STREAM v2 chunks", "بروتوكول hello/ack/msg فوق iroh": "hello/ack/msg protocol over iroh",
    "دوال قصيرة: تستدعي النواة ثم تسجّل العملية في audit_log (FR-30)": "Short functions: call the core, then write audit_log (FR-30)",
    "طبقة 1: النواة haris_core (Rust)": "Layer 1 · haris_core security core (Rust)", "طبقة 2: الجسر flutter_rust_bridge": "Layer 2 · flutter_rust_bridge API",
    "طبقة 3: واجهة Flutter (Dart)": "Layer 3 · Flutter UI (Dart)", "'ظرف ALHARIS1.'": "'ALHARIS1. envelope'",
    "نفس haris_core ونفس الصيغ الثنائية على المنصتين (NFR-09)": "Same haris_core and identical binary formats on both platforms (NFR-09)",
    "نوع معتم #[frb(opaque)]: المفتاح الخاص لا يعبر إلى Dart كبايتات أبدًا": "#[frb(opaque)] handle: the private key never reaches Dart as bytes",
    # layout3d.js
    "بايت، الموقع": "bytes, offset",
    # pbkdf2helix.js
    "'salt S (16 بايت)'": "'salt S (16 bytes)'", "التكرار ≈": "iteration ≈", "'كلمة المرور P'": "'password P'",
    # wordtower.js
    "'عيّنة'": "'samples'", "'بايتًا'": "'bytes'", "متتالية</b><br>بتات تغيّرت: <b>${flips}</b>، كلها في صف LSB، وكل تغيير قيمته ±1 فقط.": "in sequence</b><br>Bits changed: <b>${flips}</b>, all in the LSB row; each change is ±1.",
    "`<b>قبل التضمين</b>`": "`<b>Before embedding</b>`", "LSB ← البت الذي يُكتب فيه": "LSB ← the bit that carries data", "'بت الإشارة (MSB)'": "'sign bit (MSB)'",
    # stage.js
    "متصفحك لا يدعم WebGL، لذلك لا يظهر المشهد ثلاثي الأبعاد. بقية المحتوى والمحاكاة تعمل.": "WebGL is not available in this browser, so the 3D scene cannot be shown. The rest of the slide still works.",
}

for f in sorted(glob.glob('src/scenes/*.js')) + ['src/lib/stage.js']:
    s = open(f, encoding='utf-8').read()
    for k in sorted(MAP, key=len, reverse=True):
        s = s.replace(k, MAP[k])
    open(f, 'w', encoding='utf-8').write(s)

# أي نص عربي متبقٍ خارج التعليقات
import re
left = []
for f in sorted(glob.glob('src/scenes/*.js')) + ['src/lib/stage.js']:
    for n, line in enumerate(open(f, encoding='utf-8'), 1):
        if re.search('[؀-ۿ]', line) and not line.strip().startswith('//'):
            left.append(f'{f}:{n}: {line.strip()[:110]}')
print('\n'.join(left) or 'clean')
