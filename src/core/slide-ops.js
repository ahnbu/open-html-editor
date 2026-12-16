// 장 단위 작업(복제·삭제·순서)
// 이 파일은 단독 모듈이 아니다. build-single.mjs가 src/core·src/save 조각을 정해진 순서로 한 함수 안에 이어 붙인다(같은 범위를 쓴다).
// ---------- 장 단위 작업: 원문에 적용하고 다시 띄운다 ----------
async function docOp(label, fn) {
  if (S.live || isDoc()) return; // 발표 중에는 장을 늘리거나 옮기지 않는다(청중 창과 번호로 맞추는 구조가 흔들린다). 문서는 장 작업이 없다.
  while (S.rendering) await S.rendering;
  ui().beforeSlideOp(); const ids = slideIds();
  const before = ser(S.orig), idx = S.cur, out = buildPatched();
  const list = sourceSlides(out); const r = fn(out, list, idx);
  S.undo = S.undo.filter((e) => e.type === 'doc'); S.undo.push({ type: 'doc', text: before, index: idx, label }); S.redo = [];
  S.orig = out; bumpDirty(); addIds(S.orig);
  await render(r == null ? idx : r); followComments(ids); ui().onChange(label);
}
// 코멘트는 장 번호(1부터)로 장을 가리킨다. 장 삭제·순서 변경·복제와 그 실행 취소 뒤에도 같은 장을 따라간다.
function slideIds() { return S.unitsPartial ? null : slides().map((s) => s.getAttribute(ID)); }
// 지워진 장의 코멘트는 따로 두었다가(저장에는 안 들어간다) 실행 취소로 장이 돌아오면 제자리에 되살린다.
function followComments(before) {
  const after = slides().map((s) => s.getAttribute(ID)), has = (id) => !!S.doc.querySelector(`[${ID}="${id}"]`), kept = []; let changed = false;
  // 작업 뒤 덱 판정이 바뀌어 남아 있는 장이 목록에 다 안 잡히면(첫 장 복제 뒤 「구역」으로 바뀌는 덱) 번호를 건드리지 않는다
  S.unitsPartial = !!before && before.some((id) => id && !after.includes(id) && has(id));
  if (S.unitsPartial) { ui().onComments(); return; }
  S.comments.forEach((c, at) => {
    const id = before && before[c.slide - 1], k = id ? after.indexOf(id) : -1;
    if (k >= 0) { if (c.slide !== k + 1) { c.slide = k + 1; changed = true; } kept.push(c); }
    else if (id && !has(id)) { S.parked.push({ c, id, at }); changed = true; }
    else kept.push(c); // 가리키는 장을 알 수 없으면 그대로 둔다
  });
  S.parked = S.parked.filter((p) => { const k = after.indexOf(p.id); if (k < 0) return true; p.c.slide = k + 1; kept.splice(Math.min(p.at, kept.length), 0, p.c); changed = true; return false; });
  S.comments = kept; if (changed) S.commentChanged = true;
  ui().onComments();
}
function sourceSlides(d) {
  const ids = slides().map((s) => s.getAttribute(ID)).filter(Boolean);
  if (ids.length) return ids.map((i) => d.querySelector(`[${ID}="${i}"]`)).filter(Boolean);
  return [...d.querySelectorAll('section')];
}
// 한 장씩 보는 덱에서 「지금 보이는 장」 표시(덱 코드가 붙이는 이름 + 파일에 고정된 `on` 같은 표시). 복제본에 남으면 두 장이 함께 보여
// 덱 판정이 「구역」으로 바뀐다. 다른 장에 없는 클래스를 살아 있는 장에서 잠깐 떼어 보고, 장이 숨겨지는 것만 고른다(표지 전용 같은 디자인 클래스는 남긴다).
function shownMarks(src, sibs) {
  const live = S.flow ? null : S.doc.querySelector(`[${ID}="${src.getAttribute(ID)}"]`), marks = ['is-active', 'is-prev', 'active', 'present'];
  const hid = () => { const cs = CS(live); return cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.05; };
  if (!live || hid()) return marks;
  const own = [...src.classList].filter((k) => !marks.includes(k) && live.classList.contains(k) && sibs.some((s) => s !== src && !s.classList.contains(k)));
  const cls = live.getAttribute('class'), st = live.getAttribute('style'); live.style.setProperty('transition', 'none', 'important');
  own.forEach((k) => { live.classList.remove(k); if (hid()) marks.push(k); live.setAttribute('class', cls); });
  if (st == null) live.removeAttribute('style'); else live.setAttribute('style', st); if (S.mo) S.mo.takeRecords();
  return marks;
}
// 강의 발표 파일은 저장본을 원본 교안에 되돌려 넣는다. 새 장은 되돌릴 자리가 없어 복제하지 않고, 지우는 대신 숨긴다. 순서는 옮길 수 있다.
const dupSlide = () => { if (S.course) return; return docOp(T('op.slideDup'), (d, l, i) => {
  const c = l[i].cloneNode(true); c.querySelectorAll(`[${ID}]`).forEach((e) => e.removeAttribute(ID)); c.removeAttribute(ID);
  c.classList.remove(...shownMarks(l[i], l)); if (c.id) c.id = c.id + '-copy' + (S.nextId++);
  l[i].after(c); return i + 1;
}); };
const delSlide = () => { if (S.course || slides().length < 2) return; return docOp(T('op.slideDel'), (d, l, i) => { l[i].remove(); return Math.max(0, i - (i === l.length - 1 ? 1 : 0)); }); };
// 숨기기: 덱의 「건너뛰기」 표시(data-deck-skip)를 달고 뗀다. 장은 그대로 남는다.
function toggleHide() {
  if (S.live || isDoc()) return;
  finishText();
  const s = slides()[S.cur]; if (!s) return;
  const off = s.hasAttribute('data-deck-skip');
  op(T(off ? 'op.slideShow' : 'op.slideHide'), () => { if (off) s.removeAttribute('data-deck-skip'); else s.setAttribute('data-deck-skip', ''); }, [s]);
}
const moveSlide = (dir) => docOp(dir < 0 ? T('op.slidePrev') : T('op.slideNext'), (d, l, i) => {
  const j = i + dir; if (j < 0 || j >= l.length) return i;
  if (dir < 0) l[j].before(l[i]); else l[j].after(l[i]); return j;
});
const reorderSlides = (from, to) => docOp(T('op.slideOrder'), (d, l) => { if (from === to) return to; if (from < to) l[to].after(l[from]); else l[to].before(l[from]); return to; });
