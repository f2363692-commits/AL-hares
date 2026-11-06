// سجل الفصول بترتيب التعلّم: من الأساسيات إلى المعمارية ثم المناقشة.
import home from './home.js';
import map from './map.js';
import basics from './basics.js';
import sha from './sha256.js';
import aes from './aes.js';
import gcm from './gcm.js';
import pbkdf2 from './pbkdf2.js';
import rsa from './rsa.js';
import oaep from './oaep.js';
import pss from './pss.js';
import hybrid from './hybrid.js';
import envelope from './envelope.js';
import stego from './stego.js';
import png from './png.js';
import wav from './wav.js';
import avi from './avi.js';
import zw from './zw.js';
import polyglot from './polyglot.js';
import containers from './containers.js';
import chat from './chat.js';
import architecture from './architecture.js';
import testing from './testing.js';
import defense from './defense.js';
import glossary from './glossary.js';

export const GROUPS = [
  { id: 'start', title: 'المدخل' },
  { id: 'crypto', title: 'التشفير والتوقيع' },
  { id: 'stego', title: 'إخفاء المعلومات' },
  { id: 'files', title: 'الملفات والمنظومة' },
  { id: 'defense', title: 'الاستعداد للمناقشة' },
];

export const CHAPTERS = [
  home, map, basics,
  sha, aes, gcm, pbkdf2, rsa, oaep, pss, hybrid, envelope,
  stego, png, wav, avi, zw, polyglot,
  containers, chat, architecture, testing,
  defense, glossary,
];
