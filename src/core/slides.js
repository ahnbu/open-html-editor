// 장(슬라이드) 찾기와 이동
// 이 파일은 단독 모듈이 아니다. build-single.mjs가 src/core·src/save 조각을 정해진 순서로 한 함수 안에 이어 붙인다(같은 범위를 쓴다).
// ---------- 장 찾기와 이동 ----------
// 덱이면 장, 문서(view-mode.js)면 쪽·구역을 돌려준다. 이후 목록·이동·코멘트는 모두 이 목록을 쓴다.
function slides() {
  const d = S.doc; if (!d) return [];
  if (S.units) return S.units.filter((e) => e.isConnected);
  return deckCandidates(d);
}
function curIndex() {
  if (isDoc()) return docIndex();
  const list = slides(), d = S.doc, ds = d.querySelector('deck-stage');
  if (ds && typeof ds.index === 'number') return ds.index;
  if (S.flow) return mostVisible(list);
  const a = list.findIndex((e) => e.classList.contains('is-active') || e.classList.contains('active') || e.hasAttribute('data-deck-active') || e.classList.contains('present'));
  if (a >= 0) return a;
  return mostVisible(list);
}
function mostVisible(list) {
  let best = 0, area = -1;
  list.forEach((e, i) => { const r = e.getBoundingClientRect(), w = Math.min(r.right, S.win.innerWidth) - Math.max(r.left, 0), h = Math.min(r.bottom, S.win.innerHeight) - Math.max(r.top, 0), v = getComputedStyle(e); const s = w > 0 && h > 0 && v.display !== 'none' && v.visibility !== 'hidden' && +v.opacity > 0.05 ? w * h : 0; if (s > area + 1) { area = s; best = i; } });
  return best;
}
// 이동·누름으로 정한 「지금 장」을 붙잡아 두는 기준. 사용자가 직접 굴려 자리가 달라지면 풀린다(open.js onDocScroll).
function pinAt(i) { const r = slides()[i].getBoundingClientRect(); return { i, x: r.left, y: S.flow ? r.top : S.win.scrollY }; }
function pinHeld(p) {
  if (!S.flow) return Math.abs(S.win.scrollY - p.y) <= 2;
  const e = slides()[p.i]; if (!e) return false; const r = e.getBoundingClientRect(); return Math.abs(r.left - p.x) <= 2 && Math.abs(r.top - p.y) <= 2;
}
// 늘어선 덱은 여러 장이 함께 보인다. 누른 장을 지금 장으로 삼아야 장 삭제·노트·글상자가 그 장에 간다.
function followUnit(x, y) { const k = unitAt(x, y); if (k === S.cur) return; S.cur = k; S.docPin = pinAt(k); ui().onSlide(); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function pressRaw(code, key) { S.bypass = true; S.doc.body.dispatchEvent(new S.win.KeyboardEvent('keydown', { key, code, bubbles: true, cancelable: true })); S.bypass = false; }
// 늘어선 덱의 장은 창에 들어오면 가운데, 창보다 크면 왼쪽 위부터(가운데로 맞추면 제목이 잘린다)
function flowAlign(e) { const r = e.getBoundingClientRect(); return { block: r.height <= S.win.innerHeight ? 'center' : 'start', inline: r.width <= S.win.innerWidth ? 'center' : 'start', behavior: 'instant' }; }
async function goTo(i) { while (S.rendering) await S.rendering; return goToNow(i); }
async function goToNow(i) {
  const list = slides(); if (!list.length) return;
  i = Math.max(0, Math.min(list.length - 1, i));
  const ds = S.doc.querySelector('deck-stage');
  // 문서·늘어선 덱: 바로(부드러운 스크롤 없이) 옮기고, 그 위치를 고정 기준(S.docPin)으로 둔다 — 스크롤 처리가 번호를 덮어쓰지 않게(계획 _docs/20261110_01 2번)
  if (scrolls()) { list[i].scrollIntoView(S.flow ? flowAlign(list[i]) : { block: 'start', behavior: 'instant' }); S.cur = i; S.docPin = pinAt(i); if (S.mo) S.mo.takeRecords(); clearSel(); ui().onSlide(); return; }
  // 장 넘기기는 덱 코드가 한다. 멈춰 둔 움직임을 잠깐 풀고 넘긴 뒤 조용해지면 다시 멈춘다(계획 _docs/20261107_02 ⓐ).
  const wasFrozen = api.freezeState(); if (wasFrozen) thaw();
  try { await navTo(i, ds, list); } finally { if (wasFrozen) freezeWhenQuiet(1500); }
  S.cur = curIndex();
  slides().forEach((s, n) => s.classList.toggle('he-cur', n === S.cur)); if (S.mo) S.mo.takeRecords();
  clearSel(); ui().onSlide();
}
async function navTo(i, ds, list) {
  if (ds && ds.goTo) { ds.goTo(i); await sleep(30); }
  else {
    if (curIndex() !== i && list[i].dataset.label && /^\d/.test(list[i].dataset.label)) { S.win.location.hash = '#' + list[i].dataset.label; await sleep(60); }
    for (let n = 0; n < list.length * 3 && curIndex() !== i; n++) { const c = curIndex(); pressRaw(c < i ? 'ArrowRight' : 'ArrowLeft', c < i ? 'ArrowRight' : 'ArrowLeft'); await sleep(40); }
  }
}
const sectionOf = (el) => { const l = slides(); return l.find((s) => s.contains(el)) || null; };
// 요소의 「보이는」 위치. 쪽 나누기 문서(Paged.js 스냅숏)는 쪽 안을 다단으로 채워, 글자 폭이 조금만 달라져도(배율·운영체제)
// 문단 끝줄이 쪽 밖 보이지 않는 다음 단으로 밀린다. 이때 getBoundingClientRect는 두 조각을 함께 감싸 선택 상자가 쪽 밖까지 커진다.
// 조각이 둘 이상이면 보이는 범위 안 조각만 합친다 — 범위는 가장 가까운 다단 칸(넘친 단은 그 칸 밖에 놓인다), 없으면 넘침을 감추는 조상, 없으면 그 장·쪽. 조각이 하나면 그대로다.
function visRect(el) {
  const r = el.getBoundingClientRect();
  if (el.tagName === 'IMG') {
    const [t, rgt, b, l] = cropInsets(el);
    if (t || rgt || b || l) return boxOf(r.left + r.width*l/100, r.top + r.height*t/100,
      r.right - r.width*rgt/100, r.bottom - r.height*b/100);
  }
  if (!el.getClientRects) return r;
  const parts = [...el.getClientRects()]; if (parts.length < 2) return r;
  const unit = sectionOf(el); let col = null, hid = null;
  for (let a = el.parentElement; a && a !== S.doc.body && a !== S.doc.documentElement; a = a.parentElement) {
    const cs = CS(a); if (cs.columnWidth !== 'auto' || cs.columnCount !== 'auto') { col = a; break; }
    if (!hid && (cs.overflowX !== 'visible' || cs.overflowY !== 'visible')) hid = a; if (a === unit) break;
  }
  const clip = (col || hid || unit || S.doc.body).getBoundingClientRect();
  const box = parts.map((q) => ({ l: Math.max(q.left, clip.left), t: Math.max(q.top, clip.top), r: Math.min(q.right, clip.right), b: Math.min(q.bottom, clip.bottom) })).filter((q) => q.r - q.l > 0.5 && q.b - q.t > 0.5);
  if (!box.length) return r;
  const l = Math.min(...box.map((q) => q.l)), t = Math.min(...box.map((q) => q.t)), rr = Math.max(...box.map((q) => q.r)), b = Math.max(...box.map((q) => q.b));
  return { left: l, top: t, right: rr, bottom: b, width: rr - l, height: b - t, x: l, y: t };
}
api.visRect = visRect;
const scaleOf = (el) => { const s = sectionOf(el) || S.doc.body; const r = s.getBoundingClientRect(); return (r.width / (s.offsetWidth || r.width)) || 1; };
