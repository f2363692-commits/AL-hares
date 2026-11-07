# Expose the most recent stage so the presentation controls (reset camera, layers) can reach it.
p = 'src/lib/stage.js'
s = open(p, encoding='utf-8').read()
a = '\n  return {\n    THREE,\n    scene,'
b = "      host.innerHTML = '';\n    },\n  };\n}"
assert s.count(a) == 1 and s.count(b) == 1, (s.count(a), s.count(b))
s = s.replace(a, '\n  const api = {\n    THREE,\n    scene,')
s = s.replace(b, "      host.innerHTML = '';\n    },\n  };\n  // آخر مسرح أُنشئ؛ يستخدمه العرض لأزرار إعادة الكاميرا والطبقات\n  globalThis.__alharisStage = api;\n  return api;\n}")
open(p, 'w', encoding='utf-8').write(s)
print('patched')
