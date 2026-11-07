# Writes src/data/evidence.json: curated authentic screenshots for the prototype slides.
# Windows files come from the UI tour; Android frames are listed in evidence/android/selected.json
# (chosen by inspecting the adb screencap sequence). Paths are relative to dist/index.html.
import json, os

ROOT = os.path.join(os.path.dirname(__file__), '..')
W = '../evidence/windows/tour/'
WIN = [
    ('04-home.png', 'Home: local & isolated status, algorithms, counters', 'TS-CR-13'),
    ('06-keys-qr.png', 'Public key as QR (ALHPUB1:)', 'TS-CR-14'),
    ('10-import-preview.png', 'Import contact with SHA-256 fingerprint preview', 'TS-CR-15'),
    ('15-msg-result.png', 'Encrypted and signed ALHARIS1. envelope', 'TS-CR-05'),
    ('18-msg-decrypted.png', 'Decrypted, signature valid, sender fingerprint', 'TS-CR-05'),
    ('19-msg-rejected.png', 'Modified envelope rejected: invalid signature', 'TS-CR-07'),
    ('23-stego-png-result.png', 'PNG LSB with PSNR / SSIM / BER', 'TS-ST-01'),
    ('25-stego-extract-ok.png', 'Hidden text extracted', 'TS-ST-01'),
    ('27-stego-capacity-polyglot.png', 'Capacity exceeded → polyglot offer', 'TS-ST-03'),
    ('30-stego-avi-result.png', 'AVI frame LSB with mean SSIM', 'TS-ST-05'),
    ('37-stego-text-result.png', 'Zero-Width text output', 'TS-ST-07'),
    ('41-container-result.png', 'Container *.alh created', 'TS-CO-01'),
    ('43-container-open-rejected.png', 'Wrong password: container rejected', 'TS-CO-02'),
    ('44-container-opened.png', 'Container verified and restored', 'TS-CO-03'),
    ('57-chat-verify-dialog.png', 'Fingerprint check before chatting', 'TS-CM-03'),
    ('60-chat-unreachable.png', 'Peer unreachable → envelope suggestion', 'TS-CM-03'),
    ('62-audit.png', 'Audit log: type, time, status, SHA-256', 'TS-AU-01'),
    ('72-wide-messages.png', 'Desktop layout (wide window)', 'TS-CR-05'),
]
sc = {s['id']: s for s in json.load(open(os.path.join(ROOT, 'src', 'data', 'scenarios.json'), encoding='utf-8'))['scenarios']}
out = {'windows': [], 'android': [], 'androidNote': ''}
for f, feat, sid in WIN:
    assert os.path.exists(os.path.join(ROOT, 'evidence', 'windows', 'tour', f)), f
    out['windows'].append({'file': W + f, 'feature': feat, 'scenario': sid, 'status': sc[sid]['status'], 'result': sc[sid]['actual'][:90], 'platform': 'Windows 11'})
sel = os.path.join(ROOT, 'evidence', 'android', 'selected.json')
if os.path.exists(sel):
    for e in json.load(open(sel, encoding='utf-8')):
        e['file'] = '../evidence/android/' + e['file']
        e['status'] = sc[e['scenario']]['status']
        out['android'].append(e)
else:
    out['androidNote'] = 'Android frames not yet selected.'
json.dump(out, open(os.path.join(ROOT, 'src', 'data', 'evidence.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(out['windows']), len(out['android']))
