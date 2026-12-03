// 채점: 대본의 굵은 핵심 표현과 내가 말한 내용을 비교한다.  화면 코드 없음.
const STOP = new Set(('a an the and or but so to of in on at for with from by as is are was were be been am i me my we our you your he she it they them their his her its this that these those '
  + 'do does did have has had will would can could should may might not no yes if then than too very just also there here what when where which who how why about into up out over after before').split(' '));

function norm(s) {
  return String(s).toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/'(ll|d|ve|re|m|s)\b/g, '')   // i'd -> i, it's -> it
    .replace(/n't\b/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ').trim();
}
function stem(w) {
  if (w.length > 5 && w.endsWith('ing')) return w.slice(0, -3);
  if (w.length > 4 && w.endsWith('ed')) return w.slice(0, -2);
  if (w.length > 4 && w.endsWith('es')) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s')) return w.slice(0, -1);
  return w;
}
function words(s) { return norm(s).split(' ').filter(Boolean); }

function gradeScript(item, spokenText) {
  const spoken = words(spokenText);
  const set = new Set(spoken.map(stem));
  // 핵심 표현: 단어의 75% 이상 말했으면 말한 것으로 본다
  const keys = item.keys.map(k => {
    const ws = words(k).filter(w => w.length > 0);
    const hit = ws.filter(w => set.has(stem(w))).length;
    return { text: k, ok: ws.length > 0 && hit / ws.length >= 0.75 };
  });
  const keyRate = keys.length ? keys.filter(k => k.ok).length / keys.length : 0;
  // 내용 단어: 대본의 의미 있는 단어를 얼마나 말했나
  const content = [...new Set(words(item.plain).filter(w => w.length > 3 && !STOP.has(w)).map(stem))];
  const recall = content.length ? content.filter(w => set.has(w)).length / content.length : 0;
  const score = Math.round((keyRate * 0.6 + recall * 0.4) * 100);
  return { score, keyRate, recall, keys, spokenCount: spoken.length, scriptCount: words(item.plain).length };
}

if (typeof module !== 'undefined') module.exports = { gradeScript, norm, words };
