// 화면: 목록 → 연습(힌트·말하기·채점). 채점은 score.js 의 gradeScript 를 쓴다.
// 오류가 나면 폰 화면 맨 위에 빨간 줄로 보여 준다 (원인 찾기용)
window.addEventListener('error', e => {
  let bar = document.getElementById('errBar');
  if (!bar) { bar = document.createElement('div'); bar.id = 'errBar'; bar.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:9;padding:8px 12px;background:#c92a2a;color:#fff;font-size:13px;word-break:break-all'; document.body.appendChild(bar); }
  bar.textContent = '오류: ' + e.message + ' (' + String(e.filename || '').split('/').pop() + ':' + e.lineno + ')';
});
const $ = id => document.getElementById(id);
const esc = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const BEST_KEY = 'opicBest.v1';
let best = {};
try { best = JSON.parse(localStorage.getItem(BEST_KEY) || '{}'); } catch (e) { best = {}; }

let cur = null, mode = 'full';
let rec = null, recording = false, finalText = '', t0 = 0, tick = null;

/* ---------- 목록 ---------- */
function drawList() {
  let html = '', last = '';
  for (const it of SCRIPTS) {
    const same = SCRIPTS.filter(x => x.group === it.group).length;
    const label = it.title.replace(it.group + ' · ', '');
    // 대본이 하나뿐이고 제목이 같으면 소제목 없이 버튼만 보여 준다 (소제목을 눌러도 반응이 없어 헷갈리므로)
    if (it.group !== last && !(same === 1 && label === it.group)) { html += `<div class="group">${esc(it.group)}</div>`; }
    last = it.group;
    const b = best[it.id];
    html += `<button class="item" data-id="${it.id}"><span>${esc(label)}</span>${b != null ? `<span class="best">최고 ${b}점</span>` : '<span class="best go">연습 ›</span>'}</button>`;
  }
  $('listBox').innerHTML = html;
}
$('listBox').addEventListener('click', e => {
  const b = e.target.closest('.item'); if (!b) return;
  openItem(SCRIPTS.find(x => x.id === +b.dataset.id));
});

/* ---------- 연습 화면 ---------- */
function openItem(it) {
  cur = it; mode = 'full';
  $('listScreen').hidden = true; $('practiceScreen').hidden = false;
  $('pTitle').textContent = it.title;
  $('spoken').value = ''; finalText = '';
  $('result').hidden = true; $('timeTxt').textContent = '0:00';
  $('micNote').textContent = SR ? '' : '이 브라우저는 음성 인식이 안 됩니다. 안드로이드 크롬을 쓰거나, 아래 칸에 직접 써서 채점하세요.';
  setMode('full');
  window.scrollTo(0, 0);
}
function setMode(m) {
  mode = m;
  [...$('modes').children].forEach(b => b.classList.toggle('on', b.dataset.mode === m));
  let html;
  if (m === 'full' || m === 'first') html = buildTokens(m);
  else if (m === 'keys') html = cur.keys.map(k => `<b>${esc(k)}</b>`).join(' &nbsp;/&nbsp; ');
  else html = '<span class="hid">(가려졌습니다. 기억나는 대로 말해 보세요)</span>';
  $('scriptBox').innerHTML = html;
  $('kwBox').textContent = m === 'hide' && cur.kw ? '힌트: ' + cur.kw : '';
  markProgress();
}

/* ---------- 읽는 위치 표시 ---------- */
// 대본을 단어마다 <span> 으로 나눠 두고, 말한 내용과 맞춰 보며 읽은 단어를 초록으로 바꾼다.
let tokKeys = [];   // 단어마다 비교용 어간 ('' 이면 건너뜀)
function buildTokens(m) {
  tokKeys = [];
  let bold = false, html = '';
  cur.text.split(/(\*\*)/).forEach(part => {
    if (part === '**') { bold = !bold; return; }
    part.split(/\s+/).filter(Boolean).forEach(tok => {
      const i = tokKeys.length;
      const w = words(tok);
      tokKeys.push(w.length ? stem(w[0]) : '');
      const hint = tok.replace(/[A-Za-z']+/g, x => x[0] + '_'.repeat(Math.min(x.length - 1, 4)));
      html += `<span class="w${bold ? ' kb' : ''}" data-i="${i}" data-full="${esc(tok)}" data-hint="${esc(hint)}">${esc(m === 'first' ? hint : tok)}</span> `;
    });
  });
  return html;
}
function markProgress() {
  const spans = $('scriptBox').querySelectorAll('.w');
  if (!spans.length) return;
  const sp = words($('spoken').value).map(stem);
  let p = 0;                                  // 지금까지 읽은 대본 단어 수
  for (const w of sp) {
    for (let k = p; k < Math.min(p + 6, tokKeys.length); k++) {   // 앞쪽 6단어 안에서만 찾는다
      if (tokKeys[k] && tokKeys[k] === w) { p = k + 1; break; }
    }
  }
  spans.forEach((s, i) => {
    s.classList.toggle('read', i < p);
    s.classList.toggle('now', i === p);
    if (mode === 'first') s.textContent = i < p ? s.dataset.full : s.dataset.hint;
  });
  const now = $('scriptBox').querySelector('.now');
  if (now && recording) { const r = now.getBoundingClientRect(); if (r.top < 60 || r.bottom > innerHeight - 60) now.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
}
$('spoken').addEventListener('input', markProgress);
$('modes').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setMode(b.dataset.mode); });
$('backBtn').addEventListener('click', () => { stopRec(); speechSynthesis && speechSynthesis.cancel(); $('practiceScreen').hidden = true; $('listScreen').hidden = false; drawList(); });

/* ---------- 듣기 ---------- */
$('listenBtn').addEventListener('click', () => {
  if (!window.speechSynthesis) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(cur.plain); u.lang = 'en-US'; u.rate = 0.9;
  speechSynthesis.speak(u);
});

/* ---------- 말하기 ---------- */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
function fmt(s) { return Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0'); }
function startRec() {
  if (!SR) { $('micNote').textContent = '음성 인식을 쓸 수 없습니다. 아래 칸에 직접 써서 채점하세요.'; return; }
  speechSynthesis && speechSynthesis.cancel();
  finalText = ''; $('spoken').value = ''; markProgress();    // 새로 말할 때마다 처음부터
  rec = new SR(); rec.lang = 'en-US'; rec.continuous = true; rec.interimResults = true;
  rec.onresult = e => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) finalText += r[0].transcript + ' '; else interim += r[0].transcript;
    }
    $('spoken').value = finalText + interim;
    markProgress();
  };
  rec.onerror = e => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { $('micNote').textContent = '마이크 권한이 필요합니다. 주소창 옆 자물쇠에서 허용해 주세요.'; recording = false; ui(); } };
  rec.onend = () => { if (recording) { try { rec.start(); } catch (e) {} } };   // 쉬는 사이 끊기면 다시 시작
  recording = true; t0 = Date.now(); ui();
  tick = setInterval(() => { $('timeTxt').textContent = fmt((Date.now() - t0) / 1000); }, 500);
  try { rec.start(); } catch (e) {}
}
function stopRec() {
  recording = false; clearInterval(tick);
  if (rec) { try { rec.stop(); } catch (e) {} }
  ui();
}
function ui() {
  $('micBtn').textContent = recording ? '■ 멈추기' : '🎤 말하기 시작';
  $('micBtn').classList.toggle('rec', recording);
}
$('micBtn').addEventListener('click', () => { recording ? stopRec() : startRec(); });

/* ---------- 채점 ---------- */
$('checkBtn').addEventListener('click', () => {
  if (recording) stopRec();
  const text = $('spoken').value.trim();
  if (!text) { $('micNote').textContent = '먼저 말하거나 내용을 써 주세요.'; return; }
  const g = gradeScript(cur, text);
  const secs = parseTime($('timeTxt').textContent);
  $('scoreNum').textContent = g.score;
  $('scoreMsg').textContent = g.score >= 80 ? '아주 좋아요! 대본을 거의 살렸어요.' : g.score >= 60 ? '좋아요. 빨간 표현을 한 번 더 연습해 보세요.' : g.score >= 40 ? '절반쯤 말했어요. 키워드 모드로 다시 해 보세요.' : '아직 낯설어요. 전체 보기로 소리 내어 읽고 다시 해 보세요.';
  const hit = g.keys.filter(k => k.ok).length;
  const lenMsg = g.spokenCount < g.scriptCount * 0.6 ? '짧은 편이에요 (AL은 8~12문장)' : g.spokenCount > g.scriptCount * 1.6 ? '아주 길어요' : '알맞은 길이예요';
  const timeMsg = secs ? ` · 말한 시간 ${fmt(secs)}` + (secs < 75 ? ' (조금 짧아요)' : secs > 130 ? ' (조금 길어요)' : ' (좋아요)') : '';
  $('stats').innerHTML =
    `<li>핵심 표현 ${hit} / ${g.keys.length}개</li>` +
    `<li>내용 단어 ${Math.round(g.recall * 100)}% 말함</li>` +
    `<li>단어 수 ${g.spokenCount}개 (대본 ${g.scriptCount}개) · ${lenMsg}${timeMsg}</li>`;
  $('keyList').innerHTML = g.keys.map(k => `<span class="${k.ok ? 'ok' : 'no'}">${esc(k.text)}</span>`).join('');
  if (best[cur.id] == null || g.score > best[cur.id]) {
    best[cur.id] = g.score;
    try { localStorage.setItem(BEST_KEY, JSON.stringify(best)); } catch (e) {}
    $('best').textContent = '새 최고 점수예요!';
  } else $('best').textContent = `최고 점수 ${best[cur.id]}점`;
  $('result').hidden = false;
  $('result').scrollIntoView({ behavior: 'smooth' });
});
function parseTime(s) { const [m, x] = s.split(':').map(Number); return m * 60 + x; }

drawList();
