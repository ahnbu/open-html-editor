// 보기 종류 자동 인식(계획 ②a). 사람이 고르는 버튼은 없다. 파일을 연 뒤 모양을 보고 정한다.
//   deck : 크기가 고정된 장을 한 장씩 보는 덱(지금까지의 슬라이드 동작). 장이 모두 펼쳐진 채 늘어선 덱(S.flow)은 장 작업은 덱처럼,
//          확대·축소·장 이동·코멘트 위치는 문서처럼 다룬다.
//   a4   : 세로 쪽(A4 비율)이 이어지는 문서 — 왼쪽 목록은 쪽
//   page : 높이가 제각각인 구역이 이어지는 문서(랜딩·보고서) — 왼쪽 목록은 구역
// 문서(a4·page)는 원래 모양 그대로 세로로 스크롤하고, 편집 동작은 덱과 같은 엔진을 쓴다. 장 복제·순서·발표만 끈다.
// 이 파일은 단독 모듈이 아니다. build-single.mjs가 src/core·src/save 조각을 정해진 순서로 한 함수 안에 이어 붙인다(같은 범위를 쓴다).
const DECK_Q = ['deck-stage > section', '#deck > section.slide', 'section.slide', '.slide', 'main > section', 'body > section', 'section'];
S.view = 'deck'; S.units = null; S.flow = false;
function deckCandidates(d) {
  for (const q of DECK_Q) { const r = [...d.querySelectorAll(q)]; if (r.length) return r; }
  return [];
}
const SKIP_TAG = /^(SCRIPT|STYLE|LINK|META|TEMPLATE|NOSCRIPT|BR)$/;
// 문서의 큰 덩어리: body 바로 아래(겉 틀 하나뿐이면 그 안) 보이는 블록들
function topBlocks(d) {
  let root = d.body;
  const kids = (r) => [...r.children].filter((e) => !SKIP_TAG.test(e.tagName) && e.offsetHeight > 8 && e.offsetWidth > 8);
  for (let k = 0; k < 3; k++) { const c = kids(root); if (c.length === 1 && kids(c[0]).length > 1) root = c[0]; else break; }
  return kids(root);
}
const ratioOf = (e) => e.offsetWidth / (e.offsetHeight || 1);
const sameSize = (list) => { const w0 = list[0].offsetWidth, h0 = list[0].offsetHeight; return list.every((e) => Math.abs(e.offsetWidth - w0) <= w0 * 0.02 && Math.abs(e.offsetHeight - h0) <= Math.max(2, h0 * 0.02)); };
const portrait = (list) => list.length > 0 && list.every((e) => { const r = ratioOf(e); return r > 0.6 && r < 0.8 && e.offsetWidth >= 400; });
const isShown = (e) => { const cs = S.win.getComputedStyle(e); return cs.display !== 'none' && cs.visibility !== 'hidden' && e.offsetHeight > 0; };
// 장이 모두 펼쳐진 채 늘어선 덱(스크롤해서 넘겨 보는 HTML)인가: 장끼리 겹치지 않고, 넘친 장을 잘라 감추는 틀이 없다.
// 한 장씩 넘기는 덱(숨김·겹쳐 쌓기·감춘 틀 안에서 밀어 옮기기)은 여기에 걸리지 않는다.
function flows(list) {
  if (list.length < 2) return false;
  const r = list.map((e) => e.getBoundingClientRect());
  if (r.some((x) => x.width < 1 || x.height < 1)) return false;
  if (!r.every((x, i) => !i || x.top >= r[i - 1].bottom - 2 || x.left >= r[i - 1].right - 2)) return false;
  const d = S.doc, root = d.documentElement;
  const clips = (e) => { const cs = S.win.getComputedStyle(e); return [/hidden|clip/.test(cs.overflowX), /hidden|clip/.test(cs.overflowY)]; };
  const cut = (box, x, y) => (x && box.scrollWidth > box.clientWidth + 4) || (y && box.scrollHeight > box.clientHeight + 4);
  for (let a = list[0].parentElement; a && a !== d.body && a !== root; a = a.parentElement) if (cut(a, ...clips(a))) return false;
  const [hx, hy] = clips(root), [bx, by] = clips(d.body);
  return !cut(root, hx || bx, hy || by);
}
// 위 DECK_Q에 안 걸리는, 한 장씩 넘기는 흔한 구조. 스크롤 없는 화면에 같은 틀의 형제 중 하나만 크게 보일 때만 장으로 본다
// (탭·작은 회전 배너를 덱으로 잡지 않게).
const HIDDEN_Q = ['.slides > div', '.deck > div', '#deck > div', '.slideshow > div', '.presentation > div', 'div.page', 'div.slide-page', 'div.ppt-slide', 'article'];
function hiddenDeck(d) {
  const W = S.win.innerWidth, Hh = S.win.innerHeight;
  if (d.documentElement.scrollHeight > Hh * 1.2) return null;
  for (const q of HIDDEN_Q) {
    const r = [...d.querySelectorAll(q)]; if (r.length < 2 || r.some((e) => e.parentElement !== r[0].parentElement)) continue;
    const shown = r.filter(isShown);
    if (shown.length === 1 && shown[0].offsetWidth >= W * 0.5 && shown[0].offsetHeight >= Hh * 0.4) return r;
  }
  return null;
}
// 태그·클래스 이름과 상관없이, 같은 크기의 가로 장(4:3~2.4:1)이 셋 이상 늘어서 있으면 덱이다(div.page·article 등)
const slideLike = (list) => list.length >= 3 && list[0].offsetWidth >= 480 && sameSize(list) && ratioOf(list[0]) >= 1.25 && ratioOf(list[0]) <= 2.4 && flows(list);
function detectView() {
  const d = S.doc; S.view = 'deck'; S.units = null; S.flow = false; if (!d || !d.body) return S.view;
  const list = deckCandidates(d);
  if (list.length) {
    if (d.querySelector('deck-stage')) return S.view;
    const shown = list.filter(isShown);
    if (list.length > 1 && shown.length <= 1) return S.view; // 한 장만 보이고 나머지는 숨긴 덱
    const r = ratioOf(list[0]);
    if (sameSize(list) && r >= 1.2 && r <= 2.4) { S.flow = flows(list); return S.view; } // 같은 크기의 가로 장이 늘어선 덱
    if (sameSize(list) && portrait(list)) { S.view = 'a4'; S.units = list; return S.view; }
  } else {
    const hidden = hiddenDeck(d); if (hidden) { S.units = hidden; return S.view; }
  }
  const blocks = topBlocks(d);
  if (slideLike(blocks)) { S.units = blocks; S.flow = true; return S.view; }
  S.view = portrait(blocks) ? 'a4' : 'page';
  S.units = blocks.length ? blocks : [d.body];
  return S.view;
}
const isDoc = () => S.view !== 'deck';
// 스크롤해서 보는 화면(문서, 늘어선 덱). 확대·축소는 문서 안에 주고, 장 이동은 스크롤로 한다.
const scrolls = () => isDoc() || !!S.flow;
// 장 크기가 고정된 덱인가(계획 _docs/20261105_04 1e): 첫 장의 width·height가 px로 선언됐으면 그 비율을 돌려준다.
// vw·%·선언 없음(창을 따라 변하는 덱)이나 읽을 수 없는 스타일이면 0 — 무대를 지금처럼 남은 칸에 맞춘다.
const PX = /^\d+(\.\d+)?px$/;
function declared(el, prop) {
  let v = el.style.getPropertyValue(prop).trim();
  if (!v) for (const sh of el.ownerDocument.styleSheets) {
    let rs; try { rs = sh.cssRules; } catch (e) { continue; }
    for (const r of rs) { if (!r.style || !r.selectorText) continue; let m = false; try { m = el.matches(r.selectorText); } catch (e) { m = false; } if (m) { const x = r.style.getPropertyValue(prop).trim(); if (x) v = x; } }
  }
  return v;
}
function slideRatio() {
  if (scrolls() || !S.doc) return 0; // 늘어선 덱은 작업 영역을 다 쓴다
  // deck-stage는 정해진 크기(기본 1920×1080)를 틀에 맞춰 줄이고 남는 자리를 검게 칠한다. 틀을 그 비율로 맞춰야 검은 띠가 없다.
  const stage = S.doc.querySelector('deck-stage');
  if (stage) return stage.hasAttribute('noscale') ? 0 : (+stage.getAttribute('width') || 1920) / (+stage.getAttribute('height') || 1080);
  const s = slides()[0]; if (!s) return 0;
  const w = declared(s, 'width'), h = declared(s, 'height');
  if (!PX.test(w) || !PX.test(h)) return 0;
  const r = parseFloat(w) / parseFloat(h); return r > 0.3 && r < 4 ? r : 0;
}
api.slideRatio = slideRatio;
api.viewKind = () => S.view;
api.isDoc = isDoc;
api.scrolls = scrolls;
// 문서에서 지금 보고 있는 덩어리: 화면 위쪽 1/3 지점을 덮는 것
function docIndex() {
  const l = S.units || []; const y = S.win.innerHeight / 3; let best = 0;
  l.forEach((e, i) => { const r = e.getBoundingClientRect(); if (r.top <= y) best = i; });
  return best;
}
// 누른 자리 (x,y)의 덩어리(코멘트·지금 장 판정용). 늘어선 덱은 장 사이 틈·설명 글을 눌러도 가장 가까운 장이다.
function unitAt(x, y) {
  const l = slides();
  if (S.flow) {
    let best = S.cur, min = Infinity;
    l.forEach((e, i) => { const r = e.getBoundingClientRect(); if (!r.width) return; const d = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom)); if (d < min) { min = d; best = i; } });
    return best;
  }
  const i = l.findIndex((e) => { const r = e.getBoundingClientRect(); return y >= r.top && y <= r.bottom; }); return i >= 0 ? i : (isDoc() ? docIndex() : S.cur);
}
