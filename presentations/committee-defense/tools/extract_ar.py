# يستخرج النصوص العربية من ملفات المشاهد المنسوخة لترجمتها إلى الإنجليزية.
import glob, json, re, sys

ARABIC = re.compile('[؀-ۿ]')
LIT = re.compile(r"'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`")
out = {}
for f in sorted(glob.glob('src/scenes/*.js')) + ['src/lib/stage.js']:
    lits = set()
    for line in open(f, encoding='utf-8'):
        if line.strip().startswith('//'):
            continue
        for m in LIT.finditer(line):
            if ARABIC.search(m.group(0)):
                lits.add(m.group(0)[1:-1])
    out[f] = sorted(lits)
json.dump(out, open(sys.argv[1], 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(sum(len(v) for v in out.values()))
