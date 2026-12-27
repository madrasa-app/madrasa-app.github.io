/* ============================================================
   بستان — تطبيق المذاكرة واللعب
   كل حاجة هنا بتشتغل من غير إنترنت بعد أول تحميل.
   ============================================================ */
(() => {
  "use strict";

  const D = window.BOSTAN;
  const SCH = D.school || { name: "مدرسة", short: "مدرسة", stage: "رياض الأطفال", tagline: "", intro: "", footer: "" };

  /* مفاتيح الميزات: كل ميزة بتتفتح أو تتقفل من data.js */
  const F = Object.assign({
    points: true, stars: true, activity: true, quiz: true, stickers: true,
    album: true, backup: true, sound: true, speak: true, levels: 10, perLevel: 10
  }, D.features || {});
  const TOTAL_Q = Math.max(10, (F.levels || 10) * (F.perLevel || 10));
  const app = document.getElementById("app");
  const KEY = "bostan.v1";
  const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";
  const ar = n => String(n).replace(/[0-9]/g, d => AR_DIGITS[+d]);
  /* الأرقام العربية من ١ لـ ١٠٠ */
  const NUMERALS = Array.from({length: 100}, (_, i) => String(i + 1).replace(/[0-9]/g, d => "٠١٢٣٤٥٦٧٨٩"[+d]));
  const AR_LETTERS = ["أ", "ب", "ت", "ث", "ج", "ح", "خ", "د", "ذ", "ر", "ز", "س", "ش", "ص", "ض", "ط", "ظ", "ع", "غ", "ف", "ق", "ك", "ل", "م", "ن", "ه", "و", "ي"];
  const EN_LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

  /* ---------------- التخزين: كل حاجة على جهاز صاحب التطبيق ---------------- */
  /* كل طفل على الجهاز ليه ملف باسمه ونجومه. مفيش حساب ولا نت ولا رقم تليفون. */
  const blank = () => ({ pts: 0, st: 0, levels: {}, act: {}, stickers: {}, sound: true, last: null });
  let DB;
  try { DB = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) { DB = {}; }
  if (!DB.kids) {
    /* ترحيل: تقدّم قديم كان لطفل واحد من غير اسم */
    const old = (DB.pts != null || DB.levels || DB.stickers) ? DB : null;
    DB = { cur: "", kids: {} };
    if (old) {
      DB.kids.k1 = Object.assign(blank(), old, { name: "" });
      DB.kids.k1.st = DB.kids.k1.st || Math.round((old.pts || 0) / 10);
      DB.cur = "k1";
    }
  }
  function newKid(name) {
    const id = "k" + Date.now().toString(36) + Math.floor(Math.random() * 900 + 100).toString(36);
    DB.kids[id] = Object.assign(blank(), { name: String(name || "").trim() });
    return id;
  }
  if (!DB.cur || !DB.kids[DB.cur]) DB.cur = newKid("");
  let S = DB.kids[DB.cur];
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(DB)); } catch (e) {} };
  const kidStars = k => (DB.kids[k].st || 0);
  const boardList = () => Object.keys(DB.kids)
    .map(k => ({ id: k, name: DB.kids[k].name || "بطل", st: kidStars(k) }))
    .sort((a, b) => b.st - a.st);

  /* ---------------- أدوات صغيرة ---------------- */
  const hashStr = s => { let h = 5381; for (const c of String(s)) h = (h * 33 + c.codePointAt(0)) >>> 0; return h >>> 0; };
  function rng(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function shuffle(arr, r) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  const sample = (arr, n, r) => shuffle(arr, r).slice(0, n);
  const uniq = arr => [...new Set(arr)];
  const starsFor = (score, total) => { const q = total ? score / total : 0; return q >= 0.9 ? 3 : q >= 0.7 ? 2 : q >= 0.5 ? 1 : 0; };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  /* ---------------- البحث في المحتوى ---------------- */
  const allGrades = () => D.stages.flatMap(st => st.grades.map(g => Object.assign({ stage: st }, g)));
  function findGrade(gid) { return allGrades().find(g => g.id === gid); }
  function findSubject(gid, sid) { const g = findGrade(gid); return g && (g.subjects || []).find(s => s.id === sid); }
  function findLesson(lid) {
    for (const g of allGrades()) for (const s of (g.subjects || [])) for (const l of s.lessons) if (l.id === lid) return { grade: g, subject: s, lesson: l };
    return null;
  }
  const lessonCount = g => (g.subjects || []).reduce((n, s) => n + s.lessons.length, 0);

  /* ---------------- الأصوات (من غير أي ملفات) ---------------- */
  let actx = null;
  function tone(freq, dur, when, type) {
    if (!S.sound) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = type || "sine"; o.frequency.value = freq;
      const t0 = actx.currentTime + (when || 0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.16, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(actx.destination);
      o.start(t0); o.stop(t0 + dur + 0.02);
    } catch (e) {}
  }
  const sndGood = () => { tone(660, 0.14, 0); tone(880, 0.16, 0.1); };
  const sndBad = () => { tone(220, 0.18, 0, "triangle"); };
  const sndWin = () => { tone(660, 0.14, 0); tone(880, 0.14, 0.12); tone(1100, 0.22, 0.24); };

  /* ---------------- نطق الكلمة بصوت عربي من المتصفح ----------------
     من غير أي ملف صوت ولا نت ولا حساب.
     لو الجهاز مفيهوش صوت عربي: مفيش علامة نطق، ومفيش أي حاجة مكسورة. */
  const hasTTS = () => !!(F.speak && window.speechSynthesis && window.SpeechSynthesisUtterance);
  let arVoice = null, speakSeq = 0;
  function refreshVoiceUI() {
    const on = !!(hasTTS() && arVoice && S.sound);
    document.documentElement.classList.toggle("ar-voice", on);
  }
  function findArVoice() {
    if (!hasTTS()) { refreshVoiceUI(); return; }
    let vs = [];
    try { vs = window.speechSynthesis.getVoices() || []; } catch (e) {}
    const ar = vs.filter(v => /^ar/i.test(v.lang || ""));
    arVoice = ar.find(v => /-?(EG|SA)\b/i.test(v.lang || "")) || ar[0] || null;
    refreshVoiceUI();
  }
  if (hasTTS()) {
    findArVoice();
    try { window.speechSynthesis.addEventListener("voiceschanged", findArVoice); }
    catch (e) { window.speechSynthesis.onvoiceschanged = findArVoice; }
    setTimeout(findArVoice, 800);
    setTimeout(findArVoice, 2000);
  }

  /* ينطق مرة واحدة، وبيرجع وعد بيخلص سواء نجح أو فشل */
  function sayOnce(text, rate) {
    return new Promise(done => {
      let fin = false;
      const end = () => { if (!fin) { fin = true; done(); } };
      try {
        const u = new SpeechSynthesisUtterance(text);
        if (arVoice) u.voice = arVoice;
        u.lang = (arVoice && arVoice.lang) || "ar-EG";
        u.rate = rate; u.pitch = 1; u.volume = 1;
        u.onend = end; u.onerror = end;
        window.speechSynthesis.speak(u);
      } catch (e) { end(); }
      setTimeout(end, 3200);
    });
  }

  /* كلمة، وبعدها سكتة صغيرة يردد فيها الطفل، وبعدها الكلمة تاني.
     الضغط تاني = يبدأ من الأول. */
  function sayWord(text, btn) {
    if (!hasTTS() || !S.sound || !text) return;
    if (!arVoice) { findArVoice(); if (!arVoice) return; }
    const seq = ++speakSeq;
    try { window.speechSynthesis.cancel(); } catch (e) {}
    app.querySelectorAll(".pcard.speaking").forEach(b => b.classList.remove("speaking"));
    if (btn) btn.classList.add("speaking");
    setTimeout(() => {
      if (seq !== speakSeq) return;
      (async () => {
        await sayOnce(text, 0.8);
        if (seq !== speakSeq) return;
        await new Promise(r => setTimeout(r, 1150));
        if (seq !== speakSeq) return;
        await sayOnce(text, 0.85);
        if (seq === speakSeq && btn) btn.classList.remove("speaking");
      })();
    }, 90);
  }
  const isAr = s => /[\u0600-\u06FF]/.test(String(s || ""));

  /* ---------------- بناء أسئلة الدرس ----------------
     كل سؤال بيتولّد من كروت الدرس نفسها + أسئلة مكتوبة عندنا.
     ١٠٠ سؤال على ١٠ مستويات لكل درس. ---------------- */
  /* ================== محرّك الأسئلة ==================
     كل نوع سؤال مولّد مستقل في GENS. لإضافة نوع جديد من غير
     لمس بيانات الدروس: GENS.push(function (x) { ... }).
     المولّد بياخد x فيه: lesson, wordCards, countCards, shapeCards,
     wordPool, picPool, shapePool, letters, NPOOL, add, r
     ================================================== */
  const GENS = [];

  /* الكلمة ← الصورة */
  GENS.push(function wordToPicture(x) {
    x.wordCards.forEach(c => {
      const near = sample(x.wordCards.filter(y => y.w !== c.w).map(y => ({ t: y.w, e: y.e })), 4, x.r);
      const far = sample(x.picPool.filter(p => p.t !== c.w && !near.some(n => n.t === p.t)), 4 - near.length, x.r);
      const opts = shuffle([{ t: c.w, e: c.e }].concat(near, far), x.r);
      x.add({ t: "اختار الصورة اللي اسمها «" + c.w + "»", v: null, om: "emoji", opts, ai: opts.findIndex(o => o.t === c.w) });
    });
  });

  /* الصورة ← الكلمة */
  GENS.push(function pictureToWord(x) {
    x.wordCards.forEach(c => {
      const near = sample(x.wordCards.filter(y => y.w !== c.w).map(y => ({ t: y.w })), 4, x.r);
      const far = sample(x.wordPool.filter(w => w !== c.w && !near.some(n => n.t === w)).map(w => ({ t: w })), 4 - near.length, x.r);
      const opts = shuffle([{ t: c.w }].concat(near, far), x.r);
      const ask = x.lesson.prompt || (x.lesson.lang === "en" ? "إيه ده بالإنجليزي؟" : "إيه اللي في الصورة؟");
      x.add({ t: ask, v: { kind: "emoji", e: c.e }, om: "text", opts, ai: opts.findIndex(o => o.t === c.w) });
    });
  });

  /* الحرف الأول */
  GENS.push(function firstLetterQuestion(x) {
    if (!x.letters) return;
    x.wordCards.forEach(c => {
      const good = firstLetter(c.w);
      const nearL = uniq(x.wordCards.map(y => firstLetter(y.w)).filter(l => l !== good)).map(l => ({ t: l }));
      const rest = sample(x.letters.filter(l => l !== good && !nearL.some(n => n.t === l)).map(l => ({ t: l })), 4 - Math.min(3, nearL.length), x.r);
      const opts = shuffle([{ t: good }].concat(sample(nearL, 3, x.r), rest), x.r);
      x.add({ t: "كلمة «" + c.w + "» بتبدأ بحرف إيه؟", v: { kind: "word", t: c.w }, om: "text", opts, ai: opts.findIndex(o => o.t === good) });
    });
  });

  /* العدّ: كام حاجة في الصورة */
  GENS.push(function counting(x) {
    x.countCards.forEach(c => {
      const good = NUMERALS[c.n - 1];
      const opts = shuffle([{ t: good }].concat(sample(x.NPOOL.filter(v => v !== good).map(v => ({ t: v })), 4, x.r)), x.r);
      x.add({ t: "كام حاجة في الصورة؟", v: { kind: "count", e: c.e, n: c.n }, om: "text", opts, ai: opts.findIndex(o => o.t === good) });
    });
  });

  /* العدّ: اختار الصورة اللي فيها الرقم */
  GENS.push(function countingChoice(x) {
    x.countCards.forEach(c => {
      const good = NUMERALS[c.n - 1];
      const pool = [];
      x.countCards.filter(y => y !== c).forEach(y => pool.push({ t: NUMERALS[y.n - 1], e: y.e, n: y.n }));
      x.NPOOL.forEach(v => { if (v !== good && !pool.some(p => p.t === v)) pool.push({ t: v, e: c.e, n: NUMERALS.indexOf(v) + 1 }); });
      const opts = shuffle([{ t: good, e: c.e, n: c.n }].concat(sample(pool, 4, x.r)), x.r);
      x.add({ t: "اختار الصورة اللي فيها " + good + " حاجة", v: { kind: "num", t: good }, om: "count", opts, ai: opts.findIndex(o => o.t === good) });
    });
  });

  /* الأرقام: اللي بعد واللي قبل وزود واحد والأكبر */
  GENS.push(function numberNeighbours(x) {
    x.countCards.forEach(c => {
      const good = NUMERALS[c.n - 1];
      const after = NUMERALS[c.n];
      const before = NUMERALS[c.n - 2];
      const others = sample(x.NPOOL.filter(v => v !== good && v !== after && v !== before).map(v => ({ t: v })), 6, x.r);
      if (after) {
        const opts = shuffle([{ t: after }].concat(sample(x.NPOOL.filter(v => v !== after).map(v => ({ t: v })), 4, x.r)), x.r);
        x.add({ t: "إيه الرقم اللي بعد " + good + "؟", v: { kind: "num", t: good }, om: "text", opts, ai: opts.findIndex(o => o.t === after) });
        const o2 = shuffle([{ t: after }].concat(sample(x.NPOOL.filter(v => v !== after).map(v => ({ t: v })), 4, x.r)), x.r);
        x.add({ t: good + " وزود واحد يبقى كام؟", v: null, om: "text", opts: o2, ai: o2.findIndex(o => o.t === after) });
      }
      if (before) {
        const opts = shuffle([{ t: before }].concat(sample(x.NPOOL.filter(v => v !== before).map(v => ({ t: v })), 4, x.r)), x.r);
        x.add({ t: "إيه الرقم اللي قبل " + good + "؟", v: { kind: "num", t: good }, om: "text", opts, ai: opts.findIndex(o => o.t === before) });
      }
      const rival = others[0] && others[0].t;
      if (rival) {
        const bigger = NUMERALS.indexOf(good) > NUMERALS.indexOf(rival) ? good : rival;
        const rest = sample(NUMERALS.filter(v => v !== good && v !== rival).map(v => ({ t: v })), 3, x.r);
        const opts = shuffle([{ t: bigger }, { t: bigger === good ? rival : good }].concat(rest), x.r);
        x.add({ t: "إيه الرقم الأكبر: " + good + " ولا " + rival + "؟", v: null, om: "text", opts, ai: opts.findIndex(o => o.t === bigger) });
      }
    });
  });

  /* اسم الشكل */
  GENS.push(function shapeName(x) {
    x.shapeCards.forEach(c => {
      const opts = shuffle([{ t: c.w }].concat(sample(x.shapePool.filter(s => s.t !== c.w).map(s => ({ t: s.t })), 4, x.r)), x.r);
      x.add({ t: "إيه اسم الشكل ده؟", v: { kind: "shape", shape: c.shape, color: c.color }, om: "text", opts, ai: opts.findIndex(o => o.t === c.w) });
    });
  });

  /* اختار الشكل */
  GENS.push(function shapeChoice(x) {
    x.shapeCards.forEach(c => {
      const opts = shuffle([{ t: c.w, shape: c.shape, color: c.color }].concat(sample(x.shapePool.filter(s => s.t !== c.w), 4, x.r)), x.r);
      x.add({ t: "اختار الشكل اللي اسمه «" + c.w + "»", v: null, om: "shape", opts, ai: opts.findIndex(o => o.t === c.w) });
    });
  });

  const pools = new Map();

  function firstLetter(w) {
    const c = String(w).trim()[0];
    return c === "ا" ? "أ" : c;
  }

  function buildPool(subject, lesson) {
    const r = rng(hashStr(lesson.id));
    const out = [], seen = new Set();
    const add = q => {
      if (out.length >= TOTAL_Q) return;
      if (!q.opts || q.opts.length < 2 || q.ai < 0) return;
      const sig = q.t + "|" + JSON.stringify(q.v || null) + "|" + q.opts.map(o => o.t).join("~");
      if (seen.has(sig)) return;
      seen.add(sig); out.push(q);
    };

    const cards = (lesson.cards || []).filter(c => c.e || c.shape);
    const wordCards = cards.filter(c => c.w && c.e && !c.n);
    const countCards = cards.filter(c => c.n);
    const shapeCards = cards.filter(c => c.shape);
    const siblings = subject.lessons.flatMap(l => l.cards || []);
    const wordPool = uniq(siblings.filter(c => c.w && c.e).map(c => c.w));
    const picPool = [];
    siblings.filter(c => c.w && c.e).forEach(c => { if (!picPool.some(p => p.t === c.w)) picPool.push({ t: c.w, e: c.e }); });
    const shapePool = [];
    siblings.filter(c => c.shape).forEach(c => { if (!shapePool.some(p => p.t === c.w)) shapePool.push({ t: c.w, shape: c.shape, color: c.color }); });
    const letters = lesson.letter ? AR_LETTERS : (lesson.lang === "en" ? EN_LETTERS : null);
    const maxN = countCards.length ? Math.max.apply(null, countCards.map(c => c.n)) : 10;
    const NCAP = maxN > 20 ? 100 : (maxN > 10 ? 20 : 10);   /* كي جي ١ لحد ١٠، كي جي ٢ لحد ٢٠، والابتدائي لحد ١٠٠ */
    const NPOOL = NUMERALS.slice(0, Math.max(3, Math.min(NCAP, maxN + 3)));

    const ctx = { lesson, wordCards, countCards, shapeCards, wordPool, picPool, shapePool, letters, NPOOL, add, r };

    /* أسئلة الدرس المكتوبة بإيدينا أولاً */
    (lesson.extras || []).forEach(q => {
      const rr = rng(hashStr(lesson.id + "|" + q.q));
      const opts = shuffle(q.options.map(t => ({ t })), rr);
      add({ t: q.q, v: null, om: "text", opts, ai: opts.findIndex(o => o.t === q.a) });
    });

    /* وبعدها المولّدات، لفة ورا لفة لحد ما نوصل لعدد الأسئلة */
    for (let round = 0; round < 26 && out.length < TOTAL_Q; round++) {
      GENS.forEach(g => { try { g(ctx); } catch (e) {} });
    }

    const ordered = shuffle(out, rng(hashStr(lesson.id + "|levels")));
    const levels = [];
    for (let i = 0; i < (F.levels || 10); i++) levels.push([]);
    ordered.forEach(q => {
      const sig = q.t + "|" + JSON.stringify(q.v || null);
      let slot = levels.find(l => l.length < (F.perLevel || 10) && !l.some(y => y.__sig === sig));
      if (!slot) slot = levels.find(l => l.length < (F.perLevel || 10));
      if (!slot) return;
      q.__sig = sig;
      slot.push(q);
    });
    levels.forEach(l => l.forEach(q => { delete q.__sig; }));

    const res = { levels, total: ordered.length };
    pools.set(lesson.id, res);
    return res;
  }

  function poolFor(subject, lesson) { return pools.get(lesson.id) || buildPool(subject, lesson); }

  /* ---------------- شعار المدرسة ---------------- */
  function crest(cls) {
    return '<svg class="crest ' + (cls || "") + '" viewBox="0 0 40 44" aria-hidden="true">' +
      '<path d="M20 2 L37 8v14c0 11-8 17-17 20C11 39 3 33 3 22V8Z" fill="#0B4A3A"/>' +
      '<path d="M20 6 L33 11v11c0 8.6-6.3 13.4-13 16-6.7-2.6-13-7.4-13-16V11Z" fill="#147A61"/>' +
      '<path d="M20 13l2.6 5.6 6 .7-4.4 4.2 1.2 6-5.4-3-5.4 3 1.2-6-4.4-4.2 6-.7Z" fill="#F5C15A"/>' +
      "</svg>";
  }

  /* ---------------- رسم الأشكال ---------------- */
  function shapeHTML(shape, color, cls) {
    const c = color || "#16755C";
    const common = 'viewBox="0 0 100 100" class="shape ' + (cls || "") + '" aria-hidden="true"';
    if (shape === "circle") return '<svg ' + common + '><circle cx="50" cy="50" r="42" fill="' + c + '"/></svg>';
    if (shape === "square") return '<svg ' + common + '><rect x="10" y="10" width="80" height="80" rx="8" fill="' + c + '"/></svg>';
    if (shape === "triangle") return '<svg ' + common + '><path d="M50 10 L92 88 H8 Z" fill="' + c + '" stroke-linejoin="round"/></svg>';
    if (shape === "rect") return '<svg ' + common + '><rect x="6" y="26" width="88" height="48" rx="6" fill="' + c + '"/></svg>';
    if (shape === "star") return '<svg ' + common + '><path d="M50 6 L61 38 H95 L67 58 L78 92 L50 72 L22 92 L33 58 L5 38 H39 Z" fill="' + c + '"/></svg>';
    return "";
  }

  /* ---------------- رسم أي عنصر بصري ---------------- */
  function visual(v, cls) {
    if (!v) return "";
    if (v.kind === "emoji") return '<div class="vis ' + (cls || "") + '"><span class="emo">' + v.e + "</span></div>";
    if (v.kind === "word") return '<div class="vis ' + (cls || "") + '"><span class="visword">' + esc(v.t) + "</span></div>";
    if (v.kind === "num") return '<div class="vis ' + (cls || "") + '"><span class="visnum">' + v.t + "</span></div>";
    if (v.kind === "shape") return '<div class="vis ' + (cls || "") + '">' + shapeHTML(v.shape, v.color) + "</div>";
    if (v.kind === "count") {
      let items = "";
      for (let i = 0; i < v.n; i++) items += '<span class="emo sm">' + v.e + "</span>";
      return '<div class="vis count ' + (cls || "") + '">' + items + "</div>";
    }
    return "";
  }

  /* ---------------- شاشة الرئيسية ---------------- */
  function starsLine(n) {
    return '<span class="stars">' + [0, 1, 2].map(i => '<span class="' + (i < n ? "on" : "off") + '">★</span>').join("") + "</span>";
  }
  function totalStars() {
    let t = 0;
    Object.keys(S.levels).forEach(lid => Object.values(S.levels[lid]).forEach((sc, i) => {
      const f = findLesson(lid); if (!f) return;
      const p = poolFor(f.subject, f.lesson);
      const total = (p.levels[i] || []).length || 10;
      t += starsFor(sc, total);
    }));
    return t;
  }
  function gradeProgress(g) {
    const subjects = g.subjects || [];
    const lessons = subjects.reduce((n, s) => n + s.lessons.length, 0);
    const ready = subjects.reduce((n, s) => n + s.lessons.filter(l => l.ready !== false).length, 0);
    const done = subjects.reduce((n, s) => n + s.lessons.filter(l => S.stickers[l.id]).length, 0);
    return { lessons, ready, done };
  }

  function header(back) {
    return '<header class="topbar">' +
      (back ? '<a class="iconbtn" href="' + back + '" aria-label="رجوع">›</a>' : crest()) +
      '<a class="brand" href="#/">' + esc(SCH.name) + "</a>" +
      '<div class="topright">' +
        (F.stars_total
          ? '<a class="pill pts" href="#/board" title="نجومك ولوحة الترتيب">⭐ <b id="pts">' + ar(S.st || 0) + "</b></a>"
          : (F.points ? '<span class="pill pts" title="نقطك">⭐ <b id="pts">' + ar(S.pts) + "</b></span>" : "")) +
        (F.sound ? '<button class="iconbtn sound" data-act="sound" aria-label="الصوت">' + (S.sound ? "🔊" : "🔇") + "</button>" : "") +
      "</div></header>";
  }

  function viewHome() {
    const kg = findGrade("kg1");
    const last = S.last && findLesson(S.last.lid);
    const p = gradeProgress(kg);
    let html = header("");
    html += '<section class="hero">' +
      '<p class="kicker">' + esc(SCH.name) + " · " + esc(SCH.stage) + "</p>" +
      "<h1>اتعلّم، العب،<br>واجمع ملصقات</h1>" +
      "<p>" + esc(SCH.intro) + "</p>" +
      '<a class="btn big" href="#/g/kg1">ابدأ من كي جي ١</a>' +
      '<div class="herochips">' +
        (F.quiz ? "<span>🎯 " + ar(TOTAL_Q) + " سؤال لكل درس</span>" : "") +
        (F.stars ? "<span>⭐ " + ar(totalStars()) + " نجمة</span>" : "") +
      "</div>" +
      "</section>";

    if (F.board) {
      if (!S.name) {
        html += '<div class="card block namebox"><b>اسمك إيه؟</b>' +
          '<small>اكتب اسمك مرة واحدة، وكل نجمة تاخدها هتتحسب ليك.</small>' +
          '<div class="row"><input id="kidname" class="field" maxlength="14" placeholder="اكتب اسمك">' +
          '<button class="btn" data-act="setname">يلا نبدأ</button></div>' +
          '<p id="kidmsg" class="msg" role="status"></p></div>';
      } else {
        const rank = boardList().findIndex(x => x.id === DB.cur) + 1;
        html += '<a class="card boardcard" href="#/board"><span class="board-ico">🏆</span>' +
          '<span class="grow"><b>أهلاً ' + esc(S.name) + '</b><small>⭐ ' + ar(S.st || 0) +
          ' نجمة · ترتيبك ' + ar(rank) + '</small></span><span class="chev">‹</span></a>';
      }
    }

    if (last) {
      html += '<a class="card continue" href="#/l/' + last.lesson.id + '">' +
        '<span class="continue-ico">' + last.lesson.icon + "</span>" +
        '<span class="grow"><b>كمّل من حيث وقفت</b><small>' + esc(last.lesson.title) + "</small></span>" +
        '<span class="chev">‹</span></a>';
    }

    /* شهاداتي · الدفتر · الاستراحة */
    html += '<div class="grid trio">' +
      '<a class="card minicard" href="#/certs"><span class="gi">🎓</span><b>شهاداتي</b><small>' + ar(certCount()) + ' جاهزة</small></a>' +
      '<a class="card minicard" href="#/journal"><span class="gi">📓</span><b>دفتر المذاكرة</b><small>' + ar((S.journal || []).length) + ' سطر</small></a>' +
      '<a class="card minicard" href="#/games"><span class="gi">🫧</span><b>استراحة</b><small>٣ ألعاب</small></a>' +
      '</div>';

    html += '<h2 class="sec">المراحل</h2>';
    D.stages.forEach(st => {
      html += '<h3 class="stagehead">' + st.icon + " " + esc(st.name) + "</h3><div class=\"grid grades\">";
      st.grades.forEach(g => {
        if (!g.ready) {
          html += '<div class="card grade locked"><span class="gnum">' + esc(g.name) + '</span><small>قريبًا</small></div>';
        } else {
          const pr = gradeProgress(g);
          const pct = pr.ready ? Math.round((pr.done / pr.ready) * 100) : 0;
          html += '<a class="card grade" href="#/g/' + g.id + '">' +
            '<span class="gnum">' + esc(g.name) + "</span>" +
            '<small>' + (pr.ready ? ar(pr.ready) + " من " + ar(pr.lessons) + " درس جاهز" : "الدروس بتتضاف") + "</small>" +
            '<span class="bar"><i style="width:' + pct + '%"></i></span></a>';
        }
      });
      html += "</div>";
    });

    /* مدخل المعلّم: صفحة منفصلة على نفس الموقع */
    html += '<a class="card teachlink" href="/moallem/#/dash" target="_blank" rel="noopener">' +
      '<span class="ticon">🧑‍🏫</span>' +
      '<span class="grow"><b>للمعلّم: مجموعتك وحضورك</b>' +
      '<small>لو انت معلّم — صفحة لمجموعتك ومواعيدها، وحضور ودرجات ومصاريف، وكود لولي الأمر. الطالب مش محتاج يفتحها.</small></span>' +
      '<span class="chev">‹</span></a>';

    if (F.backup) html += '<details class="card block backup"><summary>📲 انقل تقدّمك لجهاز تاني</summary>' +
      "<p>نجومك وملصقاتك محفوظة على الجهاز ده بس. اعمل كود، والصقه على الجهاز التاني.</p>" +
      '<textarea id="code" class="field" dir="ltr" rows="3" placeholder="الكود هنا"></textarea>' +
      '<div class="row"><button class="btn" data-act="code-out">اعمل كود</button><button class="btn ghost" data-act="code-in">رجّع تقدّمي</button></div>' +
      '<p id="codemsg" class="msg" role="status"></p></details>';
    html += '<p class="foot">' + esc(SCH.footer) + " · " + esc(SCH.name) + "</p>";
    return html;
  }

  function viewGrade(gid) {
    const g = findGrade(gid);
    if (!g || !g.ready) return viewMissing();
    let html = header("#/");
    html += '<h1 class="pagetitle">' + esc(g.name) + "</h1>";
    const pr = gradeProgress(g);
    html += '<p class="lead">' + ar((g.subjects || []).length) + " مواد · " + ar(pr.ready) + " درس جاهز من " + ar(pr.lessons) + " · خدت " + ar(pr.done) + " ملصق</p>";
    if (F.album) html += '<a class="card albumcard" href="#/album/' + g.id + '">' +
      '<span class="album-ico">🏅</span><span class="grow"><b>ألبوم الملصقات</b><small>' + ar(pr.done) + " من " + ar(pr.lessons) + "</small></span><span class=\"chev\">‹</span></a>";
    html += '<div class="grid subj">';
    (g.subjects || []).forEach(s => {
      const readyN = s.lessons.filter(l => l.ready !== false).length;
      const done = s.lessons.filter(l => S.stickers[l.id]).length;
      const pct = readyN ? Math.round((done / readyN) * 100) : 0;
      html += '<a class="card subject" href="#/s/' + g.id + "/" + s.id + '" style="--c:' + s.color + '">' +
        '<span class="sicon">' + s.icon + "</span>" +
        "<h3>" + esc(s.name) + "</h3>" +
        (s.full && s.full !== s.name ? "<small>" + esc(s.full) + "</small>" : "") +
        '<span class="bar"><i style="width:' + pct + '%"></i></span>' +
        "<small>" + (readyN ? ar(readyN) + " من " + ar(s.lessons.length) + " درس" : "الدروس بتتضاف") + "</small></a>";
    });
    html += "</div>";
    return html;
  }

  function viewSubject(gid, sid) {
    const g = findGrade(gid), s = findSubject(gid, sid);
    if (!g || !s) return viewMissing();
    let html = header("#/g/" + gid);
    html += '<h1 class="pagetitle"><span style="color:' + s.color + '">' + s.icon + "</span> " + esc(s.name) + "</h1>";
    html += '<p class="lead">' + esc(s.full) + " · " + esc(g.name) + "</p>";
    const _t = trackState(g, s);
    if (_t.unlocked) html += '<a class="card certbanner" href="#/cert/' + gid + "/" + sid + '">' +
      '<span class="gi">🎓</span><span class="grow"><b>شهادة ' + esc(s.name) + ' جاهزة</b>' +
      '<small>خلّصت كل دروس المادة — افتح شهادتك</small></span><span class="chev">‹</span></a>';
    html += '<div class="lessonlist">';
    s.lessons.forEach((l, i) => {
      /* النشاط: مالوش أسئلة، ليه أيام متابعة */
      if (l.kind === "activity") {
        const ax = (S.act && S.act[l.id]) || { days: {} };
        const dn = Object.keys(ax.days || {}).length;
        const tt = l.days || 7;
        html += '<a class="card lessonrow" href="#/l/' + l.id + '">' +
          '<span class="lnum">' + ar(i + 1) + "</span>" +
          '<span class="lico">' + (l.icon || "🌱") + "</span>" +
          '<span class="grow"><b>' + esc(l.title) + "</b><small>نشاط بيت · " + ar(dn) + " من " + ar(tt) + " أيام</small></span>" +
          '<span class="lstat">' + (S.stickers[l.id] ? '<span class="sticker-mini">' + l.sticker.e + "</span>" : (dn ? starsLine(Math.min(3, Math.ceil(dn / (tt / 3)))) : "")) + "</span>" +
          "</a>";
        return;
      }
      if (l.ready === false) {
        html += '<div class="card lessonrow soon">' +
          '<span class="lnum">' + ar(i + 1) + "</span>" +
          '<span class="lico">' + (l.icon || "📘") + "</span>" +
          '<span class="grow"><b>' + esc(l.title) + "</b><small>الدروس بتتضاف هنا قريب</small></span>" +
          '<span class="lstat soonbadge">قريبًا</span></div>';
        return;
      }
      const got = S.levels[l.id] || {};
      const p = poolFor(s, l);
      let st = 0;
      Object.keys(got).forEach(k => { st += starsFor(got[k], (p.levels[k] || []).length || 10); });
      const hasSticker = !!S.stickers[l.id];
      html += '<a class="card lessonrow" href="#/l/' + l.id + '">' +
        '<span class="lnum">' + ar(i + 1) + "</span>" +
        '<span class="lico">' + l.icon + "</span>" +
        '<span class="grow"><b>' + esc(l.title) + "</b><small>" + ar(p.total) + " سؤال · ١٠ مستويات</small></span>" +
        '<span class="lstat">' + (hasSticker && F.stickers ? '<span class="sticker-mini">' + l.sticker.e + "</span>" : (F.stars ? starsLine(st > 0 ? Math.min(3, Math.ceil(st / 3)) : 0) : "")) + "</span>" +
        "</a>";
    });
    html += "</div>";
    return html;
  }

  function viewLesson(lid) {
    const f = findLesson(lid);
    if (!f) return viewMissing();
    const { grade, subject, lesson } = f;
    if (lesson.ready === false) return viewComing(grade, subject, lesson);
    if (lesson.kind === "activity") return viewActivity(grade, subject, lesson);
    const p = poolFor(subject, lesson);
    const got = S.levels[lid] || {};
    let html = header("#/s/" + grade.id + "/" + subject.id);
    html += '<h1 class="pagetitle">' + lesson.icon + " " + esc(lesson.title) + "</h1>";
    html += '<p class="lead">' + esc(lesson.intro) + "</p>";

    html += '<div class="cards">';
    let anySay = false;
    (lesson.cards || []).forEach(c => {
      let vis = "";
      if (c.n) {
        let items = "";
        for (let i = 0; i < c.n; i++) items += '<span class="emo">' + c.e + "</span>";
        vis = '<span class="cardvis countvis">' + items + "</span>";
      } else if (c.shape) {
        vis = '<span class="cardvis">' + shapeHTML(c.shape, c.color) + "</span>";
      } else {
        vis = '<span class="cardvis"><span class="emo">' + c.e + "</span></span>";
      }
      /* الكلمة بالتشكيل لو موجود، والنطق لو الجهاز فيه صوت عربي */
      const word = c.t || c.w || "";
      const say = c.w && isAr(c.w) ? word : "";
      if (say) anySay = true;
      const tag = say ? "button" : "div";
      const attrs = say ? ' type="button" data-say="' + esc(say) + '"' : "";
      html += "<" + tag + ' class="card pcard' + (say ? " say" : "") + '"' + attrs + ">" +
        (say ? '<span class="saymark" aria-hidden="true">🔊</span>' : "") + vis +
        "<b" + (c.t ? ' class="tash"' : "") + ">" + esc(word) + "</b><small>" + esc(c.note || "") + "</small></" + tag + ">";
    });
    html += "</div>";
    if (anySay) html += '<p class="sayhint">دوس على الكلمة تسمعها، وبعدها سيب له وقت يرددها.</p>';

    if (F.activity) {
      html += '<div class="cta">' +
        '<a class="btn big" href="#/a/' + lid + '">نشاط سريع · ٥ أسئلة</a>' +
        (F.stickers ? '<small class="hint">خلّص النشاط وهتاخد ملصق الدرس ' + lesson.sticker.e + "</small>" : "") +
        "</div>";
    }

    if (F.quiz) html += '<h2 class="sec">الاختبار · ' + ar(p.levels.length) + ' مستويات</h2><div class="levels">';
    p.levels.forEach((lv, i) => {
      const best = got[i];
      html += '<a class="card level" href="#/q/' + lid + "/" + i + '">' +
        '<span class="lnum">' + ar(i + 1) + "</span>" +
        starsLine(best == null ? 0 : starsFor(best, lv.length)) +
        "<small>" + (best == null ? "لسه" : ar(best) + " / " + ar(lv.length)) + "</small></a>";
    });
    if (F.quiz) html += "</div>";
    return html;
  }

  function viewAlbum(gid) {
    const g = findGrade(gid);
    if (!g || !g.ready) return viewMissing();
    const total = (g.subjects || []).reduce((n, s) => n + s.lessons.length, 0);
    const have = (g.subjects || []).reduce((n, s) => n + s.lessons.filter(l => S.stickers[l.id]).length, 0);
    let html = header("#/g/" + gid);
    html += '<h1 class="pagetitle">🏅 ألبوم الملصقات</h1>';
    html += '<p class="lead">' + ar(have) + " من " + ar(total) + " ملصق</p>";
    (g.subjects || []).forEach(s => {
      html += '<h2 class="sec">' + s.icon + " " + esc(s.name) + "</h2><div class=\"albumgrid\">";
      s.lessons.forEach(l => {
        const got = !!S.stickers[l.id];
        html += '<a class="sticker ' + (got ? "got" : "lock") + '" href="#/l/' + l.id + '" style="--c:' + s.color + '">' +
          '<span class="se">' + (got ? l.sticker.e : "🔒") + "</span>" +
          "<small>" + (got ? esc(l.sticker.n) : "لسه") + "</small></a>";
      });
      html += "</div>";
    });
    return html;
  }

  function viewBoard() {
    const list = boardList();
    let html = header("#/");
    html += '<h1 class="pagetitle">🏆 لوحة النجوم</h1>';
    html += '<p class="lead">الترتيب هنا على الجهاز ده بس. النجوم بتتحسب على الجهاز، مفيش نت ولا حساب ولا رقم تليفون.</p>';
    html += '<div class="boardlist">';
    list.forEach((k, i) => {
      const medal = i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : ar(i + 1);
      const me = k.id === DB.cur;
      html += '<div class="boardrow' + (me ? " me" : "") + '"><span class="medal">' + medal + "</span>" +
        '<span class="grow"><b>' + esc(k.name) + (me ? " (أنت)" : "") + "</b><small>⭐ " + ar(k.st) + " نجمة</small></span>" +
        (me ? '<span class="here">اللاعب دلوقتي</span>' : '<button class="btn ghost mini" data-play="' + k.id + '">العب باسمه</button>') +
        "</div>";
    });
    html += "</div>";
    html += '<div class="card block addkid"><b>زوّد طفل تاني</b>' +
      '<small>لو الجهاز بيتشترك بين أكتر من طفل، كل واحد يبقى ليه اسمه ونجومه، والترتيب بيبقى بينهم.</small>' +
      '<div class="row"><input id="newkid" class="field" maxlength="14" placeholder="اسم الطفل">' +
      '<button class="btn" data-act="addkid">زوّد</button></div>' +
      '<p id="kidmsg" class="msg" role="status"></p></div>';
    html += '<p class="foot">النجوم محفوظة على الجهاز ده. لو عايز تنقلها لجهاز تاني، استخدم كود النقل من الصفحة الرئيسية.</p>';
    return html;
  }

  function viewComing(grade, subject, lesson) {
    let html = header("#/s/" + grade.id + "/" + subject.id);
    html += '<h1 class="pagetitle">' + (lesson.icon || "📘") + " " + esc(lesson.title) + "</h1>";
    html += '<p class="lead">' + esc(subject.full) + " · " + esc(grade.name) + "</p>";
    html += '<div class="card block soonbox"><div class="big">🛠️</div>' +
      "<b>الدرس ده لسه بيتجهّز</b>" +
      "<p>بنكتب كل درس بنفس الطريقة: كلمات بالتشكيل، صوت، وأسئلة. لما يخلص هيتفتح هنا على طول.</p>" +
      '<a class="btn" href="#/s/' + grade.id + "/" + subject.id + '">ارجع للمادة</a></div>';
    return html;
  }

  /* ---------------- النشاط: خطوات البيت ومتابعة الأيام ---------------- */
  function todayKey() {
    const d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function actState(lid) {
    if (!S.act) S.act = {};
    if (!S.act[lid]) S.act[lid] = { start: todayKey(), days: {} };
    if (!S.act[lid].days) S.act[lid].days = {};
    return S.act[lid];
  }
  function viewActivity(grade, subject, lesson) {
    const st = actState(lesson.id);
    const t = todayKey();
    const days = lesson.days || 7;
    const done = Object.keys(st.days).length;
    const canToday = !st.days[t];
    let html = header("#/s/" + grade.id + "/" + subject.id);
    html += '<h1 class="pagetitle">' + lesson.icon + " " + esc(lesson.title) + "</h1>";
    html += '<p class="lead">' + esc(lesson.intro || "") + "</p>";
    html += '<div class="steps">';
    (lesson.steps || []).forEach((x, i) => {
      html += '<div class="card step"><span class="snum">' + ar(i + 1) + "</span>" +
        '<span class="sico">' + x.e + "</span>" +
        '<span class="grow"><b>' + esc(x.title) + "</b><small>" + esc(x.note || "") + "</small></span></div>";
    });
    html += "</div>";
    if (lesson.sheet) {
      html += '<div class="card sheetbox"><span class="grow"><b>الورقة على ورق</b>' +
        "<small>نفس النشاط مطبوع في صفحتين، لو تحب تطبعه وتعلّقه.</small></span>" +
        '<a class="btn mini" href="' + lesson.sheet + '" target="_blank" rel="noopener" download>نزّل الورقة</a></div>';
    }
    html += '<div class="card trackbox">' +
      '<div class="trackhead"><b>متابعة ' + ar(days) + " أيام</b><small>" + ar(done) + " من " + ar(days) + " أيام</small></div>" +
      '<div class="daygrid">';
    for (let i = 0; i < days; i++) {
      const on = i < done;
      html += '<span class="daycell' + (on ? " on" : "") + '"><b>' + ar(i + 1) + "</b><small>" + (on ? "✓" : "·") + "</small></span>";
    }
    html += "</div>";
    html += canToday
      ? '<button class="btn wide" data-act="checkin" data-lid="' + lesson.id + '">سجّل النهارده ✓</button>'
      : '<div class="alreadydone">سجّلت النهارده ✓ — كمّل بكرة.</div>';
    html += '<small class="hintline">النجمة بتتاخد على المتابعة اليومية، مش على إجابة. لو غبت يوم مفيش عقاب، وبتكمّل من يومك عادي.</small>';
    html += "</div>";
    if (lesson.talk && lesson.talk.length) {
      html += '<h2 class="sect">كلام مع الطفل</h2><div class="talk">';
      lesson.talk.forEach((q, i) => {
        html += '<div class="card talkrow"><span class="lnum">' + ar(i + 1) + '</span><span class="grow">' + esc(q) + "</span></div>";
      });
      html += "</div>";
    }
    return html;
  }

  function viewMissing() {
    return header("#/") + '<div class="empty"><div class="big">🚧</div><p>الصفحة دي مش موجودة.</p><a class="btn" href="#/">ارجع للرئيسية</a></div>';
  }

  /* ---------------- التشغيل: اختبار أو نشاط ---------------- */
  let run = null;
  function startQuiz(lid, levelIdx, mode) {
    const f = findLesson(lid);
    if (!f) { location.hash = "#/"; return; }
    const p = poolFor(f.subject, f.lesson);
    let items;
    if (mode === "act") {
      const r = rng(hashStr(lid + "|act"));
      items = shuffle(p.levels[0] || [], r).slice(0, 5);
      if (items.length < 5) items = (p.levels[0] || []).slice(0, 5);
    } else {
      items = p.levels[levelIdx] || [];
    }
    run = { lid, levelIdx, mode, items, i: 0, score: 0, locked: false, f };
    paintQuiz();
  }

  function paintQuiz() {
    const { f, items, i, mode } = run;
    const q = items[i];
    const pct = Math.round((i / items.length) * 100);
    let html = '<div class="quiztop">' +
      '<button class="iconbtn" data-act="quit" aria-label="اقفل">✕</button>' +
      '<div class="qprog"><i style="width:' + pct + '%"></i></div>' +
      '<span class="qcount">' + ar(i + 1) + " / " + ar(items.length) + "</span>" +
      (F.stars_total ? '<span class="qstars">⭐ <b id="pts">' + ar(S.st || 0) + "</b></span>" : "") + "</div>";
    html += '<div class="quizbody">';
    html += '<p class="qask">' + esc(q.t) + "</p>";
    html += visual(q.v);
    html += '<div class="opts ' + (q.om || "text") + '">';
    q.opts.forEach((o, k) => {
      let inner;
      if (q.om === "emoji") inner = '<span class="emo">' + o.e + "</span>";
      else if (q.om === "shape") inner = shapeHTML(o.shape, o.color, "opt");
      else if (q.om === "count") {
        let s = "";
        for (let z = 0; z < o.n; z++) s += '<span class="emo sm">' + o.e + "</span>";
        inner = '<span class="countopt">' + s + "</span>";
      } else inner = "<b>" + esc(o.t) + "</b>";
      html += '<button class="opt" data-opt="' + k + '">' + inner + "</button>";
    });
    html += "</div></div>";
    html += '<div class="qfeed" id="qfeed" aria-live="polite"></div>';
    app.innerHTML = html;
    app.scrollTop = 0;
    window.scrollTo(0, 0);
  }

  function answer(k) {
    if (!run || run.locked) return;
    run.locked = true;
    const q = run.items[run.i];
    const ok = k === q.ai;
    const btns = app.querySelectorAll(".opt");
    btns.forEach((b, idx) => {
      b.disabled = true;
      if (idx === q.ai) b.classList.add("right");
      if (idx === k && !ok) b.classList.add("wrong");
    });
    const feed = document.getElementById("qfeed");
    if (ok) {
      run.score++; sndGood();
      S.st = (S.st || 0) + 1; save();
      const pel = document.getElementById("pts");
      if (pel) pel.textContent = ar(S.st);
      feed.className = "qfeed show good";
      feed.textContent = "أحسنت! ⭐ نجمة";
      starFly();
    }
    else { sndBad(); feed.className = "qfeed show bad"; feed.textContent = "الإجابة الصح: " + q.opts[q.ai].t; }
    setTimeout(() => {
      run.locked = false;
      run.i++;
      if (run.i >= run.items.length) finishQuiz();
      else paintQuiz();
    }, ok ? 750 : 1250);
  }

  function finishQuiz() {
    const { f, items, score, mode, levelIdx, lid } = run;
    const total = items.length;
    const st = starsFor(score, total);
    const gained = score * 10 + (st === 3 ? 30 : 0);
    S.pts += gained;
    if (mode === "act") {
      const prev = S.act[lid] || 0;
      S.act[lid] = Math.max(prev, score);
      const pass = score >= 4 && F.stickers;
      if (pass && !S.stickers[lid]) { S.stickers[lid] = 1; S.pts += 50; }
    } else {
      S.levels[lid] = S.levels[lid] || {};
      const prev = S.levels[lid][levelIdx];
      if (prev == null || score > prev) S.levels[lid][levelIdx] = score;
    }
    S.last = { lid, lvl: mode === "act" ? 0 : levelIdx };
    save();
    if (st === 3 || (mode === "act" && score >= 4)) sndWin();

    let html = '<div class="quiztop"><button class="iconbtn" data-act="quit" aria-label="اقفل">✕</button><div class="qprog"><i style="width:100%"></i></div><span class="qcount">خلصت</span></div>';
    html += '<div class="result">';
    html += '<div class="rstars">' + [0, 1, 2].map(i => '<span class="' + (i < st ? "on" : "off") + '">★</span>').join("") + "</div>";
    html += "<h2>" + (st === 3 ? "ممتاز!" : st === 2 ? "حلو أوي" : st === 1 ? "كويس" : "خلّينا نجرّب تاني") + "</h2>";
    html += '<p class="rscore">' + ar(score) + " صح من " + ar(total) + "</p>";
    html += '<p class="rgain">' + (F.stars_total ? "⭐ +" + ar(score) + " نجمة · " : "") + "+" + ar(gained) + " نقطة</p>";

    if (mode === "act") {
      const pass = score >= 4;
      if (pass && S.stickers[lid]) {
        html += '<div class="stickerbig"><span>' + f.lesson.sticker.e + "</span><b>خدت ملصق " + esc(f.lesson.sticker.n) + "!</b></div>";
      } else if (!pass) {
        html += '<p class="msg">لازم ٤ إجابات صح على الأقل عشان تاخد الملصق. جرّب تاني.</p>';
      }
    }
    html += '<div class="rbtns">';
    if (mode === "act") {
      html += '<a class="btn big" href="#/l/' + lid + '">رجوع للدرس</a>';
      html += '<button class="btn ghost" data-act="again">أعيد النشاط</button>';
    } else {
      const next = levelIdx + 1;
      const hasNext = run.f && poolFor(run.f.subject, run.f.lesson).levels[next];
      if (hasNext) html += '<a class="btn big" href="#/q/' + lid + "/" + next + '">المستوى اللي بعده</a>';
      else html += '<a class="btn big" href="#/l/' + lid + '">رجوع للدرس</a>';
      html += '<button class="btn ghost" data-act="again">أعيد المستوى</button>';
      html += '<a class="btn ghost" href="#/l/' + lid + '">كل المستويات</a>';
    }
    html += "</div></div>";
    app.innerHTML = html;
    if (st === 3 || (mode === "act" && score >= 4)) confetti();
    window.scrollTo(0, 0);
  }

  /* نجمة بتطير لفوق لما الطفل يجاوب صح */
  function starFly() {
    if (!F.stars_total) return;
    const s = document.createElement("div");
    s.className = "starfly";
    s.textContent = "⭐";
    document.body.appendChild(s);
    setTimeout(() => { try { s.remove(); } catch (e) {} }, 1100);
  }

  function confetti() {
    const box = document.createElement("div");
    box.className = "confetti";
    const bits = ["⭐", "🎉", "✨", "🌟", "🎈"];
    for (let i = 0; i < 24; i++) {
      const s = document.createElement("span");
      s.textContent = bits[Math.floor(Math.random() * bits.length)];
      s.style.left = Math.random() * 100 + "%";
      s.style.animationDelay = (Math.random() * 0.6).toFixed(2) + "s";
      s.style.fontSize = (14 + Math.random() * 18).toFixed(0) + "px";
      box.appendChild(s);
    }
    document.body.appendChild(box);
    setTimeout(() => box.remove(), 2600);
  }

  /* ---------------- نسخ احتياطي ---------------- */
  function codeOut() {
    try {
      const code = btoa(unescape(encodeURIComponent(JSON.stringify(S))));
      const ta = document.getElementById("code");
      ta.value = code;
      ta.select();
      document.execCommand && document.execCommand("copy");
      document.getElementById("codemsg").textContent = "الكود جاهز ومتنسخ. الصقه في الجهاز التاني.";
    } catch (e) {
      document.getElementById("codemsg").textContent = "معرفتش أعمل الكود.";
    }
  }
  function codeIn() {
    const ta = document.getElementById("code");
    try {
      const obj = JSON.parse(decodeURIComponent(escape(atob(ta.value.trim()))));
      if (!obj || typeof obj !== "object") throw new Error("bad");
      const keepName = S.name;
      Object.assign(DB.kids[DB.cur], blank(), obj, { name: keepName });
      S = DB.kids[DB.cur];
      save();
      route();
    } catch (e) {
      document.getElementById("codemsg").textContent = "الكود مش صح. اتأكد إنك نسخته كله.";
    }
  }

  /* ============================================================
     الشهادات · الدفتر · الاستراحة
     كلها من غير نت ولا حساب: الشهادة بتتطبع من المتصفح،
     والدفتر واللعب محفوظين على الجهاز.
     ============================================================ */
  const MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
  function dateStr(ts) {
    const d = ts ? new Date(ts) : new Date();
    return ar(d.getDate()) + " " + MONTHS[d.getMonth()] + " " + ar(d.getFullYear());
  }

  /* المسار = مادة كاملة في صف. الشهادة بتتفتح لما كل دروس المادة تخلص. */
  function trackState(g, s) {
    const ready = s.lessons.filter(l => l.ready !== false);
    const done = ready.filter(l => S.stickers[l.id]).length;
    const pct = ready.length ? Math.round((done / ready.length) * 100) : 0;
    return { ready: ready.length, done: done, pct: pct, unlocked: ready.length > 0 && done >= ready.length };
  }
  function certCount() {
    let n = 0;
    allGrades().forEach(g => {
      if (!g.ready) return;
      (g.subjects || []).forEach(s => { if (trackState(g, s).unlocked) n++; });
    });
    return n;
  }
  function trackStars(s) {
    let n = 0;
    s.lessons.forEach(l => {
      const got = S.levels[l.id] || {};
      const p = poolFor(s, l);
      Object.keys(got).forEach(k => { n += starsFor(got[k], (p.levels[k] || []).length || 10); });
    });
    return n;
  }

  function viewCerts() {
    let html = header("#/");
    html += '<h1 class="pagetitle">🎓 شهاداتي</h1>';
    html += '<p class="lead">شهادة لكل مادة تخلّصها كلها. فيها اسمك واسم المادة، وتقدر تطبعها أو تحفظها PDF.</p>';
    html += '<div class="card certsum"><span class="gi">🏅</span><span class="grow"><b>' + ar(certCount()) +
      ' شهادة جاهزة</b><small>كل مادة تخلّصها كلها بتاخد شهادة</small></span></div>';
    let any = false;
    D.stages.forEach(st => {
      st.grades.forEach(g => {
        if (!g.ready) return;
        const rows = (g.subjects || []).filter(s => s.lessons.filter(l => l.ready !== false).length > 0);
        if (!rows.length) return;
        html += '<h2 class="sec">' + esc(g.name) + '</h2><div class="lessonlist">';
        rows.forEach(s => {
          const t = trackState(g, s);
          any = true;
          if (t.unlocked) {
            html += '<a class="card lessonrow certrow" href="#/cert/' + g.id + "/" + s.id + '">' +
              '<span class="lico">🎓</span>' +
              '<span class="grow"><b>' + esc(s.name) + '</b><small>شهادة جاهزة · ' + ar(t.done) + ' من ' + ar(t.ready) + ' درس</small></span>' +
              '<span class="lstat go">افتح ‹</span></a>';
          } else {
            html += '<div class="card lessonrow">' +
              '<span class="lico">' + s.icon + '</span>' +
              '<span class="grow"><b>' + esc(s.name) + '</b><small>فاضل ' + ar(t.ready - t.done) + ' درس · ' + ar(t.pct) + '%</small>' +
              '<span class="bar"><i style="width:' + t.pct + '%"></i></span></span>' +
              '<span class="lstat">🔒</span></div>';
          }
        });
        html += "</div>";
      });
    });
    if (!any) html += '<div class="card block empty">لسه مفيش مواد جاهزة.</div>';
    return html;
  }

  function viewCert(gid, sid) {
    const g = findGrade(gid), s = findSubject(gid, sid);
    if (!g || !s) return viewMissing();
    const t = trackState(g, s);
    let html = header("#/certs");
    html += '<h1 class="pagetitle">🎓 شهادة المسار</h1>';
    if (!t.unlocked) {
      html += '<div class="card block soonbox"><div class="big">🔒</div><b>الشهادة لسه مقفولة</b>' +
        '<p>خلّص كل دروس «' + esc(s.name) + '» في ' + esc(g.name) + ' وهتتفتح لوحدها. فاضل ' + ar(t.ready - t.done) + ' درس.</p>' +
        '<span class="bar"><i style="width:' + t.pct + '%"></i></span>' +
        '<div class="row"><a class="btn" href="#/s/' + gid + "/" + sid + '">كمّل الدروس</a></div></div>';
      return html;
    }
    const key = gid + "/" + sid;
    S.certs = S.certs || {};
    if (!S.certs[key]) { S.certs[key] = Date.now(); save(); }
    const when = dateStr(S.certs[key]);
    html += '<div class="certwrap"><div class="cert">' +
      '<div class="cert-orn">🏅</div>' +
      '<p class="cert-kicker">شهادة إتمام مسار</p>' +
      '<p class="cert-to">تُمنح إلى</p>' +
      '<p class="cert-name">' + (S.name ? esc(S.name) : "اسمك هنا") + '</p>' +
      '<p class="cert-line">لإتمام مسار <b>' + esc(s.name) + '</b><br><span>' + esc(g.name) + '</span></p>' +
      '<p class="cert-meta">' + ar(t.ready) + ' درس · ' + ar(trackStars(s)) + ' نجمة · ' + when + '</p>' +
      '<div class="cert-sign"><span>' + esc(SCH.name) + '</span><span>توقيع المعلّم</span></div>' +
      '</div></div>';
    if (!S.name) {
      html += '<div class="card block"><b>اكتب اسمك على الشهادة</b>' +
        '<div class="row"><input id="certname" class="field" maxlength="20" placeholder="اسمك">' +
        '<button class="btn" data-act="certname">حطّه</button></div>' +
        '<p id="certmsg" class="msg" role="status"></p></div>';
    }
    html += '<div class="certbtns">' +
      '<button class="btn" data-act="print">🖨️ اطبع أو احفظ PDF</button>' +
      '<a class="btn ghost" href="#/certs">كل الشهادات</a></div>';
    html += '<p class="foot">الشهادة بتتفتح لما تخلّص كل دروس المادة. مفيش حساب ولا نت.</p>';
    return html;
  }

  function viewJournal() {
    const list = S.journal || [];
    let html = header("#/");
    html += '<h1 class="pagetitle">📓 دفتر المذاكرة</h1>';
    html += '<p class="lead">اكتب اللي اتعلمته النهاردة، أو سؤال تحب تسأله بكرة. الدفتر على الجهاز ده.</p>';
    html += '<div class="card block"><b>سطر جديد</b>' +
      '<textarea id="jtext" class="field" rows="3" maxlength="500" placeholder="النهاردة اتعلمت..."></textarea>' +
      '<div class="row"><button class="btn" data-act="jadd">احفظ السطر</button><span class="grow"></span>' +
      '<small id="jcount">' + ar(list.length) + ' سطر</small></div>' +
      '<p id="jmsg" class="msg" role="status"></p></div>';
    if (!list.length) {
      html += '<div class="card block empty">الدفتر فاضي. أول سطر بيبدأ من هنا.</div>';
    } else {
      html += '<div class="jlist">';
      list.forEach((e, i) => {
        html += '<div class="card jrow"><div class="grow"><p class="jtext">' + esc(e.x) + '</p>' +
          '<small class="jdate">' + dateStr(e.t) + '</small></div>' +
          '<button class="iconbtn jdel" data-act="jdel" data-i="' + i + '" aria-label="امسح">✕</button></div>';
      });
      html += "</div>";
    }
    return html;
  }

  /* ---------------- الاستراحة ---------------- */
  const PALETTE = ["#E4694F", "#F2B23E", "#16755C", "#3C8DBC", "#8E6BC4", "#E06B9C", "#2FA98C", "#8A6A4F"];
  let gridCells = {}, gridColor = 0, bubbleHits = 0;

  function viewGames() {
    let html = header("#/");
    html += '<h1 class="pagetitle">🫧 استراحة</h1>';
    html += '<p class="lead">خمس دقايق لعب وبعدها نرجع نذاكر. اللعب ده مش عليه نجوم — راحة بس.</p>';
    html += '<div class="grid games">' +
      '<a class="card gamecard" href="#/game/color" style="--c:#E4694F"><span class="gi">🎨</span><b>لوّن الشبكة</b><small>املا المربعات بالألوان</small></a>' +
      '<a class="card gamecard" href="#/game/mandala" style="--c:#8E6BC4"><span class="gi">🌸</span><b>الماندالا</b><small>لوّن بالتناظر</small></a>' +
      '<a class="card gamecard" href="#/game/bubbles" style="--c:#3C8DBC"><span class="gi">🫧</span><b>فقاقيع</b><small>فرقع اللي تقدر عليه</small></a>' +
      '</div>';
    html += '<p class="foot">الاستراحة جزء من المذاكرة. ارجع بعدها لدرسك.</p>';
    return html;
  }

  function paletteHTML() {
    let out = '<div class="palette">';
    PALETTE.forEach((c, i) => {
      out += '<button class="sw' + (i === gridColor ? " on" : "") + '" data-act="pick" data-i="' + i +
        '" style="background:' + c + '" aria-label="لون"></button>';
    });
    return out + "</div>";
  }

  function viewColor() {
    let html = header("#/games");
    html += '<h1 class="pagetitle">🎨 لوّن الشبكة</h1>';
    html += '<p class="lead">اختار لون ودوس على أي مربع.</p>';
    html += '<div class="card block">' + paletteHTML() + '<div class="gamegrid">';
    for (let i = 0; i < 64; i++) {
      html += '<button class="gcell" data-act="paint" data-i="' + i + '" style="background:' +
        (gridCells[i] || "#fff") + '" aria-label="مربع"></button>';
    }
    html += '</div><div class="row"><button class="btn ghost" data-act="cleargrid">امسح الكل</button>' +
      '<span class="grow"></span><a class="btn" href="#/games">خلّصت</a></div></div>';
    return html;
  }

  function ringPath(r0, r1, a0, a1) {
    const cx = 100, cy = 100;
    const p = (r, a) => [(cx + r * Math.cos(a)).toFixed(2), (cy + r * Math.sin(a)).toFixed(2)];
    const p1 = p(r0, a0), p2 = p(r0, a1), p3 = p(r1, a1), p4 = p(r1, a0);
    return "M" + p1[0] + " " + p1[1] + "A" + r0 + " " + r0 + " 0 0 1 " + p2[0] + " " + p2[1] +
      "L" + p3[0] + " " + p3[1] + "A" + r1 + " " + r1 + " 0 0 0 " + p4[0] + " " + p4[1] + "Z";
  }

  function viewMandala() {
    const N = 12, rings = [[30, 44], [46, 60], [62, 76], [78, 92]];
    let svg = '<svg class="mand" viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">';
    svg += '<circle cx="100" cy="100" r="96" fill="#fff" stroke="#EDE3D2"/>';
    rings.forEach((r, ri) => {
      for (let k = 0; k < N; k++) {
        const a0 = (k * 2 * Math.PI) / N, a1 = ((k + 1) * 2 * Math.PI) / N;
        const i = ri * N + k, mir = ri * N + (N - 1 - k);
        svg += '<path d="' + ringPath(r[0], r[1], a0, a1) + '" fill="#fff" stroke="#EDE3D2" stroke-width="1"' +
          ' data-act="petal" data-i="' + i + '" data-mir="' + mir + '"/>';
      }
    });
    svg += '<circle cx="100" cy="100" r="26" fill="#FBF6EC" stroke="#EDE3D2"/></svg>';
    let html = header("#/games");
    html += '<h1 class="pagetitle">🌸 الماندالا</h1>';
    html += '<p class="lead">دوس على أي جزء، وهيتلوّن هو والجزء المقابل ليه.</p>';
    html += '<div class="card block">' + paletteHTML() + svg +
      '<div class="row"><button class="btn ghost" data-act="clearmand">امسح الكل</button>' +
      '<span class="grow"></span><a class="btn" href="#/games">خلّصت</a></div></div>';
    return html;
  }

  function viewBubbles() {
    const r = rng((Date.now() & 0xffff) + 7);
    let html = header("#/games");
    html += '<h1 class="pagetitle">🫧 فقاقيع</h1>';
    html += '<p class="lead">دوس على الفقاعة تفرقع. في ٢٤ فقاعة.</p>';
    html += '<div class="card block"><div class="bubfield" id="bubfield">';
    for (let i = 0; i < 24; i++) {
      const size = 36 + Math.floor(r() * 26);
      html += '<button class="bub" data-act="pop" style="width:' + size + 'px;height:' + size + 'px;left:' +
        (4 + r() * 82).toFixed(1) + '%;top:' + (4 + r() * 76).toFixed(1) + '%;animation-duration:' +
        (4 + r() * 5).toFixed(1) + 's;animation-delay:-' + (r() * 5).toFixed(1) + 's" aria-label="فقاعة"></button>';
    }
    html += '</div><div class="row"><b id="bubscore">' + ar(bubbleHits) + ' من ٢٤</b>' +
      '<span class="grow"></span><button class="btn ghost" data-act="bubagain">من الأول</button>' +
      '<a class="btn" href="#/games">خلّصت</a></div></div>';
    return html;
  }

  /* ---------------- الراوتر ----------------
     كل شاشة سطر في ROUTES. شاشة جديدة = سطر جديد هنا. */
  const ROUTES = {
    "": () => viewHome(),
    g: p => viewGrade(p[1]),
    s: p => viewSubject(p[1], p[2]),
    l: p => viewLesson(p[1]),
    album: p => (F.album ? viewAlbum(p[1]) : viewMissing()),
    certs: () => viewCerts(),
    cert: p => viewCert(p[1], p[2]),
    journal: () => viewJournal(),
    games: () => viewGames(),
    game: p => (p[1] === "color" ? viewColor() : p[1] === "mandala" ? viewMandala() : p[1] === "bubbles" ? viewBubbles() : viewGames()),
    board: () => (F.board ? viewBoard() : viewMissing()),
    q: p => { app.innerHTML = ""; if (!F.quiz) { app.innerHTML = viewMissing(); return null; } startQuiz(p[1], parseInt(p[2], 10) || 0, "level"); return null; },
    a: p => { app.innerHTML = ""; if (!F.activity) { app.innerHTML = viewMissing(); return null; } startQuiz(p[1], 0, "act"); return null; }
  };

  function route() {
    const parts = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
    run = null;
    window.scrollTo(0, 0);
    const fn = ROUTES[parts[0] || ""];
    if (!fn) { app.innerHTML = viewMissing(); return; }
    const html = fn(parts);
    if (typeof html === "string") app.innerHTML = html;
  }

  /* ---------------- الأحداث ---------------- */
  document.addEventListener("click", e => {
    const play = e.target.closest("[data-play]");
    if (play) {
      const id = play.getAttribute("data-play");
      if (DB.kids[id]) { DB.cur = id; S = DB.kids[id]; save(); location.hash = "#/"; route(); }
      return;
    }
    const say = e.target.closest("[data-say]");
    if (say) { sayWord(say.getAttribute("data-say"), say); return; }
    const opt = e.target.closest("[data-opt]");
    if (opt) { answer(+opt.dataset.opt); return; }
    const el = e.target.closest("[data-act]");
    if (!el) return;
    const a = el.dataset.act;
    if (a === "print") { window.print(); return; }
    if (a === "certname") {
      const inp = document.getElementById("certname");
      const n = (inp && inp.value || "").trim();
      if (n.length < 2) { const m = document.getElementById("certmsg"); if (m) m.textContent = "اكتب اسم من حرفين على الأقل."; return; }
      S.name = n; save(); route(); return;
    }
    if (a === "jadd") {
      const t = document.getElementById("jtext");
      const v = (t && t.value || "").trim();
      if (v.length < 3) { const m = document.getElementById("jmsg"); if (m) m.textContent = "اكتب سطر واحد على الأقل."; return; }
      S.journal = S.journal || [];
      S.journal.unshift({ t: Date.now(), x: v.slice(0, 500) });
      if (S.journal.length > 200) S.journal.length = 200;
      save(); route();
      const m2 = document.getElementById("jmsg"); if (m2) m2.textContent = "اتكتب ✓";
      return;
    }
    if (a === "jdel") { S.journal = S.journal || []; S.journal.splice(+el.dataset.i, 1); save(); route(); return; }
    if (a === "pick") {
      gridColor = +el.dataset.i;
      Array.prototype.forEach.call(document.querySelectorAll(".sw"), function (x) { x.classList.remove("on"); });
      el.classList.add("on"); return;
    }
    if (a === "paint") { gridCells[+el.dataset.i] = PALETTE[gridColor]; el.style.background = PALETTE[gridColor]; return; }
    if (a === "cleargrid") { gridCells = {}; route(); return; }
    if (a === "petal") {
      const c = PALETTE[gridColor];
      el.setAttribute("fill", c);
      const m = document.querySelector('[data-i="' + el.dataset.mir + '"]');
      if (m) m.setAttribute("fill", c);
      return;
    }
    if (a === "clearmand") { route(); return; }
    if (a === "pop") {
      if (el.getAttribute("data-gone")) return;
      el.setAttribute("data-gone", "1");
      el.style.display = "none";
      bubbleHits++;
      const sc = document.getElementById("bubscore");
      if (sc) sc.textContent = ar(bubbleHits) + " من ٢٤";
      if (S.sound) tone(520 + bubbleHits * 14, .06);
      return;
    }
    if (a === "bubagain") { bubbleHits = 0; route(); return; }
    if (a === "sound") { S.sound = !S.sound; save(); el.textContent = S.sound ? "🔊" : "🔇"; refreshVoiceUI(); }
    if (a === "quit") { if (run) location.hash = run.mode === "act" ? "#/l/" + run.lid : "#/l/" + run.lid; }
    if (a === "again") { if (run) startQuiz(run.lid, run.levelIdx, run.mode); }
    if (a === "checkin") {
      const lid = el.getAttribute("data-lid");
      const st = actState(lid);
      const t = todayKey();
      const f = findLesson(lid);
      const days = (f && f.lesson.days) || 7;
      if (!st.days[t] && Object.keys(st.days).length < days) {
        st.days[t] = true;
        S.st = (S.st || 0) + 1;
        if (Object.keys(st.days).length >= days && f) S.stickers[lid] = true;
        save();
        if (S.sound) { tone(660, .09); setTimeout(() => tone(880, .13), 110); }
        route();
      }
      return;
    }
    if (a === "setname") {
      const inp = document.getElementById("kidname");
      const n = (inp && inp.value || "").trim();
      if (n.length < 2) { const m = document.getElementById("kidmsg"); if (m) m.textContent = "اكتب اسم من حرفين على الأقل."; return; }
      S.name = n; save(); route();
    }
    if (a === "addkid") {
      const inp = document.getElementById("newkid");
      const n = (inp && inp.value || "").trim();
      if (n.length < 2) { const m = document.getElementById("kidmsg"); if (m) m.textContent = "اكتب اسم من حرفين على الأقل."; return; }
      DB.cur = newKid(n); S = DB.kids[DB.cur]; save(); location.hash = "#/"; route();
    }
    if (a === "code-out") codeOut();
    if (a === "code-in") codeIn();
  });
  window.addEventListener("hashchange", () => { route(); });

  /* ---------------- تشغيل ---------------- */
  document.title = SCH.name + " — " + SCH.tagline;
  route();
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
  }
})();
