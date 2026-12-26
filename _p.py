# -*- coding: utf-8 -*-
import io

def rw(path, subs):
    s = io.open(path, encoding='utf-8').read()
    for a, b in subs:
        assert s.count(a) == 1, (path, a[:60], s.count(a))
        s = s.replace(a, b)
    io.open(path, 'w', encoding='utf-8').write(s)

A = 'app.js'
D = 'data.js'
C = 'style.css'

# ---------- data.js: مفاتيح الميزات ----------
rw(D, [
 ('    speak: true,       /* نطق الكلمة لما تتضغط */\n',
  '    speak: true,       /* نطق الكلمة لما تتضغط */\n'
  '    stars_total: true, /* نجمة على كل إجابة صح في الشريط العلوي */\n'
  '    board: true,       /* لوحة النجوم على الجهاز */\n'),
])

# ---------- app.js: التخزين بملفات أطفال ----------
old_state = '''  const blank = () => ({ pts: 0, levels: {}, act: {}, stickers: {}, sound: true, last: null });
  let S;
  try { S = Object.assign(blank(), JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) { S = blank(); }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
'''
new_state = '''  /* كل طفل على الجهاز ليه ملف باسمه ونجومه. مفيش حساب ولا نت ولا رقم تليفون. */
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
'''
rw(A, [(old_state, new_state)])

# ---------- header: نجمة الطفل + لينك اللوحة ----------
old_pill = '''        (F.points ? '<span class="pill pts" title="نقطك">⭐ <b id="pts">' + ar(S.pts) + "</b></span>" : "") +'''
new_pill = '''        (F.stars_total
          ? '<a class="pill pts" href="#/board" title="نجومك ولوحة الترتيب">⭐ <b id="pts">' + ar(S.st || 0) + "</b></a>"
          : (F.points ? '<span class="pill pts" title="نقطك">⭐ <b id="pts">' + ar(S.pts) + "</b></span>" : "")) +'''
rw(A, [(old_pill, new_pill)])

# ---------- نجمة على كل إجابة صح ----------
old_ans = '''    if (ok) { run.score++; sndGood(); feed.className = "qfeed show good"; feed.textContent = "أحسنت! ✅"; }'''
new_ans = '''    if (ok) {
      run.score++; sndGood();
      S.st = (S.st || 0) + 1; save();
      const pel = document.getElementById("pts");
      if (pel) pel.textContent = ar(S.st);
      feed.className = "qfeed show good";
      feed.textContent = "أحسنت! ⭐ نجمة";
      starFly();
    }'''
rw(A, [(old_ans, new_ans)])

# ---------- دالة النجمة الطايرة ----------
anchor = '''  function confetti() {'''
star = '''  /* نجمة بتطير لفوق لما الطفل يجاوب صح */
  function starFly() {
    if (!F.stars_total) return;
    const s = document.createElement("div");
    s.className = "starfly";
    s.textContent = "⭐";
    document.body.appendChild(s);
    setTimeout(() => { try { s.remove(); } catch (e) {} }, 1100);
  }

  function confetti() {'''
rw(A, [(anchor, star)])

# ---------- كارت الاسم في الرئيسية ----------
old_home = "    if (last) {\n      html += '<a class=\"card continue\""
new_home = ("    if (F.board) {\n"
            "      if (!S.name) {\n"
            "        html += '<div class=\"card block namebox\"><b>اسمك إيه؟</b>' +\n"
            "          '<small>اكتب اسمك مرة واحدة، وكل نجمة تاخدها هتتحسب ليك.</small>' +\n"
            "          '<div class=\"row\"><input id=\"kidname\" class=\"field\" maxlength=\"14\" placeholder=\"اكتب اسمك\">' +\n"
            "          '<button class=\"btn\" data-act=\"setname\">يلا نبدأ</button></div>' +\n"
            "          '<p id=\"kidmsg\" class=\"msg\" role=\"status\"></p></div>';\n"
            "      } else {\n"
            "        const rank = boardList().findIndex(x => x.id === DB.cur) + 1;\n"
            "        html += '<a class=\"card boardcard\" href=\"#/board\"><span class=\"board-ico\">🏆</span>' +\n"
            "          '<span class=\"grow\"><b>أهلاً ' + esc(S.name) + '</b><small>⭐ ' + ar(S.st || 0) +\n"
            "          ' نجمة · ترتيبك ' + ar(rank) + '</small></span><span class=\"chev\">‹</span></a>';\n"
            "      }\n"
            "    }\n\n"
            "    if (last) {\n      html += '<a class=\"card continue\"")
rw(A, [(old_home, new_home)])

# ---------- شاشة اللوحة ----------
anchor2 = '''  function viewMissing() {'''
board = '''  function viewBoard() {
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

  function viewMissing() {'''
rw(A, [(anchor2, board)])

# ---------- راوتر ----------
old_route = '''    album: p => (F.album ? viewAlbum(p[1]) : viewMissing()),'''
new_route = '''    album: p => (F.album ? viewAlbum(p[1]) : viewMissing()),
    board: () => (F.board ? viewBoard() : viewMissing()),'''
rw(A, [(old_route, new_route)])

# ---------- الأحداث ----------
old_click = '''    if (a === "code-out") codeOut();'''
new_click = '''    if (a === "setname") {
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
    if (a === "code-out") codeOut();'''
rw(A, [(old_click, new_click)])

old_click2 = '''  document.addEventListener("click", e => {
    const say = e.target.closest("[data-say]");'''
new_click2 = '''  document.addEventListener("click", e => {
    const play = e.target.closest("[data-play]");
    if (play) {
      const id = play.getAttribute("data-play");
      if (DB.kids[id]) { DB.cur = id; S = DB.kids[id]; save(); location.hash = "#/"; route(); }
      return;
    }
    const say = e.target.closest("[data-say]");'''
rw(A, [(old_click2, new_click2)])

# ---------- استرجاع كود النقل ----------
old_code = '''      S = Object.assign(blank(), obj);
      save();
      route();'''
new_code = '''      const keepName = S.name;
      Object.assign(DB.kids[DB.cur], blank(), obj, { name: keepName });
      S = DB.kids[DB.cur];
      save();
      route();'''
rw(A, [(old_code, new_code)])

# ---------- CSS ----------
css_add = '''
/* لوحة النجوم ونجمة السؤال */
a.pill { text-decoration: none; }
.starfly {
  position: fixed; left: 50%; bottom: 96px; z-index: 80; font-size: 34px;
  pointer-events: none; transform: translateX(-50%);
  animation: starup 1s ease-out forwards;
}
@keyframes starup {
  0% { opacity: 0; transform: translate(-50%, 0) scale(.6); }
  25% { opacity: 1; transform: translate(-50%, -16px) scale(1.15); }
  100% { opacity: 0; transform: translate(-50%, -96px) scale(.9); }
}
.namebox b, .addkid b { display: block; font-size: 16px; margin-bottom: 3px; }
.namebox small, .addkid small { display: block; color: var(--muted); font-size: 12.5px; line-height: 1.8; margin-bottom: 10px; }
.boardcard { display: flex; align-items: center; gap: 12px; padding: 14px 16px; margin-top: 14px; }
.board-ico { font-size: 26px; }
.boardcard b { display: block; font-size: 15px; }
.boardcard small { color: var(--muted); font-size: 12.5px; }
.boardlist { display: grid; gap: 8px; margin: 4px 0 18px; }
.boardrow {
  display: flex; align-items: center; gap: 10px; padding: 12px 14px;
  background: var(--card); border: 1px solid var(--line); border-radius: var(--radius);
}
.boardrow.me { border-color: var(--brand); box-shadow: 0 0 0 2px rgba(13, 90, 70, .12); }
.boardrow .medal { width: 26px; text-align: center; font-size: 17px; font-weight: 700; color: var(--muted); }
.boardrow b { display: block; font-size: 15px; }
.boardrow small { color: var(--muted); font-size: 12.5px; }
.boardrow .here { font-size: 11px; color: var(--brand); font-weight: 700; }
.btn.mini { padding: 7px 12px; font-size: 12.5px; border-radius: 12px; }
'''
s = io.open(C, encoding='utf-8').read()
io.open(C, 'w', encoding='utf-8').write(s + css_add)

# ---------- نسخة الكاش ----------
rw('index.html', [('?v=14', '?v=15')])
rw('sw.js', [('bostan-v14', 'bostan-v15')])
print('patched')
