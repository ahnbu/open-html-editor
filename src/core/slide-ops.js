// 장 단위 작업(복제·삭제·순서)
// 이 파일은 단독 모듈이 아니다. build-single.mjs가 src/core·src/save 조각을 정해진 순서로 한 함수 안에 이어 붙인다(같은 범위를 쓴다).
// ---------- 장 단위 작업: 원문에 적용하고 다시 띄운다 ----------
async function docOp(label, fn) {
  if (S.live || isDoc()) return; // 발표 중에는 장을 늘리거나 옮기지 않는다(청중 창과 번호로 맞추는 구조가 흔들린다). 문서는 장 작업이 없다.
  while (S.rendering) await S.rendering;
  ui().beforeSlideOp(); const ids = slideIds();
  const before = ser(S.orig), idx = S.cur, out = buildPatched(before);
  const list = sourceSlides(out); const r = fn(out, list, idx);
  S.undo = S.undo.filter((e) => e.type !== 'dom'); S.undo.push({ type: 'doc', text: before, index: idx, label }); S.redo = [];
  S.orig = out; bumpDirty(); addIds(S.orig);
  if (S.course) S.course.openPatches = null;
  await render(r == null ? idx : r); followComments(ids); ui().onChange(label);
}
// 코멘트는 장 번호(1부터)로 장을 가리킨다. 장 삭제·순서 변경·복제와 그 실행 취소 뒤에도 같은 장을 따라간다.
function slideIds() { return S.unitsPartial ? null : slides().map((s) => s.getAttribute(ID)); }
// 지워진 장의 코멘트는 따로 두었다가(저장에는 안 들어간다) 실행 취소로 장이 돌아오면 제자리에 되살린다.
function followComments(before) {
  const positions = new Map(slides().map((s, i) => [s.getAttribute(ID), i]));
  let present;
  const has = (id) => {
    present ??= new Set([...S.doc.querySelectorAll(`[${ID}]`)].map((s) => s.getAttribute(ID)));
    return present.has(id);
  };
  const kept = []; let changed = false;
  // 작업 뒤 덱 판정이 바뀌어 남아 있는 장이 목록에 다 안 잡히면(첫 장 복제 뒤 「구역」으로 바뀌는 덱) 번호를 건드리지 않는다
  S.unitsPartial = !!before && before.some((id) => id && !positions.has(id) && has(id));
  if (S.unitsPartial) { ui().onComments(); return; }
  S.comments.forEach((c, at) => {
    const id = before && before[c.slide - 1], k = positions.get(id) ?? -1;
    if (k >= 0) { if (c.slide !== k + 1) { c.slide = k + 1; changed = true; } kept.push(c); }
    else if (id && !has(id)) { S.parked.push({ c, id, at }); changed = true; }
    else kept.push(c); // 가리키는 장을 알 수 없으면 그대로 둔다
  });
  S.parked = S.parked.filter((p) => { const k = positions.get(p.id); if (k === undefined) return true; p.c.slide = k + 1; kept.splice(Math.min(p.at, kept.length), 0, p.c); changed = true; return false; });
  S.comments = kept; if (changed) S.commentChanged = true;
  ui().onComments();
}
function sourceSlides(d) {
  const ids = slides().map((s) => s.getAttribute(ID)).filter(Boolean);
  if (ids.length) {
    const byId = new Map([...d.querySelectorAll(`[${ID}]`)].map((s) => [s.getAttribute(ID), s]));
    return ids.map((id) => byId.get(id)).filter(Boolean);
  }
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
api.deleteGridSlides = (indices) => {
  const count=slides().length, selected=new Set(indices);
  if(S.live || !selected.size || selected.size>=count)return;
  return docOp(T('op.slideDel'),(doc,list,current)=>{
    const groups=sectionData(doc,list),ids=new Set(indices.map(i=>list[i]).filter(Boolean).map(sectionKey));
    const hasLayout=!!doc.getElementById(SECTION_LAYOUT);
    const left=list.filter((slide,i)=>!selected.has(i));
    for(const i of selected)list[i]?.remove();
    if(hasLayout){
      for(const group of groups)group.ids=group.ids.filter(id=>!ids.has(id));
      groups.forEach((group,i)=>{
        if(!group.ids.length)group.before=groups.slice(i+1).find(next=>next.ids.length)?.ids[0]??null;
      });
      putSectionData(doc,left,groups,doc.getElementById(SECTION_LAYOUT).dataset.layoutMode==='automatic');
    }
    const next=left.indexOf(list[current]);
    return next>=0?next:Math.min(current-indices.filter(i=>i<current).length,left.length-1);
  });
};
// 숨기기: 덱의 「건너뛰기」 표시(data-deck-skip)를 달고 뗀다. 장은 그대로 남는다.
function toggleHide(indices=[S.cur]) {
  if (S.live || isDoc()) return;
  finishText();
  const list=slides(), selected=indices.map(i=>list[i]).filter(Boolean);
  if(!selected.length)return;
  const off=selected.every(s=>s.hasAttribute('data-deck-skip'));
  op(T(off?'op.slideShow':'op.slideHide'),()=>{
    selected.forEach(s=>s.toggleAttribute('data-deck-skip',!off));
  },selected);
}
const putSlide = (list, from, to) => {
  if (from < to) list[to].after(list[from]);
  else if (from > to) list[to].before(list[from]);
};
function orderSlides(id, anchor, after, active) {
  if (!S.course || S.live || isDoc()) return null;
  const list = slides(), stage = list[0]?.parentElement;
  const source = [...S.orig.querySelectorAll('deck-stage > section')];
  const ids = list.map((slide) => slide.dataset.slideId);
  if (stage?.localName !== 'deck-stage' || list.length !== source.length
      || new Set(ids).size !== ids.length
      || !list.every((slide, i) => slide.parentElement === stage && /^[\w-]+$/.test(ids[i] || '')
        && ids[i] === source[i].dataset.slideId && S.course.sections.has(ids[i]))
      || !source.every((slide) => slide.parentElement === source[0].parentElement)) return null;
  const from = ids.indexOf(id), target = ids.indexOf(anchor), current = ids.indexOf(active);
  if (from < 0 || target < 0 || from === target || current < 0) return null;
  const to = target + Number(after) - Number(from < target);
  if (from === to) return null;
  const before = S.comments.length || S.parked.length ? slideIds() : null;
  const oldNext = source[from].nextSibling, liveNext = list[from].nextSibling;
  ui().beforeSlideOp();
  try {
    putSlide(source, from, to);
    const before = from < to ? list[to].nextSibling : list[to];
    if (stage.moveBefore) stage.moveBefore(list[from], before);
    else putSlide(list, from, to);
    stage.refreshSlideOrder?.(list[current]);
  } catch (error) {
    source[0].parentElement.insertBefore(source[from], oldNext);
    stage.insertBefore(list[from], liveNext);
    return null;
  }
  S.mo?.takeRecords();
  const finish = () => {
    const ordered = slides(), index = ordered.indexOf(list[current]);
    if (stage.index !== index) stage.goTo(index);
    S.cur = index;
    if (before) followComments(before);
    ui().onOrder(from, to);
  };
  return finish;
}
async function reorderSlides(from, to, label = T('op.slideOrder')) {
  const held = slides(), source = S.orig;
  const id = held[from]?.dataset.slideId, anchor = held[to]?.dataset.slideId;
  while (S.rendering) await S.rendering;
  if (source !== S.orig) return;
  const list = slides();
  if (!list[from] || !list[to] || from === to) return;
  if (id && anchor) {
    from = list.findIndex((s) => s.dataset.slideId === id);
    to = list.findIndex((s) => s.dataset.slideId === anchor);
    if (from < 0 || to < 0 || from === to) return;
    finishText();
    const active = list[S.cur]?.dataset.slideId;
    const previous = list[from < to ? from + 1 : from - 1].dataset.slideId;
    const forward = { anchor, after: from < to }, backward = { anchor: previous, after: from > to };
    const finish = orderSlides(id, anchor, forward.after, active);
    if (finish) {
      S.undo.push({ type: 'order', label, id, active, forward, backward });
      S.redo = []; bumpDirty();
      // Legacy stages collect moved elements during slotchange.
      if (!list[0].parentElement.refreshSlideOrder) await Promise.resolve();
      finish(); return;
    }
  }
  return docOp(label, (d, l) => { putSlide(l, from, to); return to; });
}
const moveSlide = (dir) => reorderSlides(S.cur, S.cur + dir, T(dir < 0 ? 'op.slidePrev' : 'op.slideNext'));
