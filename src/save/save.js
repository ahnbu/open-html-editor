// 저장: 고친 곳만 원문에 입혀 내보내기, 파일 쓰기
// 이 파일은 단독 모듈이 아니다. build-single.mjs가 src/core·src/save 조각을 정해진 순서로 한 함수 안에 이어 붙인다(같은 범위를 쓴다).
// ---------- 저장 ----------
function clean(html) { return unblob(html).replace(/ data-he(?:-new|-sel)?="[^"]*"/g, '').replace(/ contenteditable="[^"]*"/g, ''); }
function buildPatched(source, out) {
  finishText();
  out ??= parse(source ?? ser(S.orig));
  const live = (id) => S.doc.querySelector(`[${ID}="${id}"]`), oOf = (id) => out.querySelector(`[${ID}="${id}"]`);
  // 1 스타일: 고친 속성만
  for (const [id, props] of S.styleTouched) {
    const l = live(id), o = oOf(id); if (!l || !o) continue;
    for (const p of props) { const v = l.style.getPropertyValue(p); if (v) o.style.setProperty(p, unblob(v), l.style.getPropertyPriority(p)); else o.style.removeProperty(p); }
  }
  // 2 속성(그림 주소 등)
  for (const [id, t] of S.touched) {
    const l = live(id), o = oOf(id); if (!l || !o || !t.attrs) continue;
    for (const a of t.attrs) if (ALLOW_ATTR.has(a)) { const v = l.getAttribute(a); if (v == null) o.removeAttribute(a); else o.setAttribute(a, unblob(v)); }
  }
  // 3 새로 넣은 요소
  S.doc.querySelectorAll(`[${NEW}]`).forEach((n) => {
    if (n.parentElement.closest(`[${NEW}]`)) return;
    const parentLive = n.parentElement.closest(`[${ID}]`); if (!parentLive) return;
    const p = oOf(parentLive.getAttribute(ID)); if (!p) return;
    const tmp = out.createElement(p.tagName === 'TR' ? 'tbody' : 'div');
    tmp.innerHTML = n.tagName === 'TR' ? `<table><tbody>${clean(n.outerHTML)}</tbody></table>` : clean(n.outerHTML);
    const node = n.tagName === 'TR' ? tmp.querySelector('tr') : (n.tagName === 'TD' || n.tagName === 'TH') ? null : tmp.firstElementChild;
    let inserted = node;
    if (n.tagName === 'TD' || n.tagName === 'TH') { const r = out.createElement('tr'); r.innerHTML = clean(n.outerHTML); inserted = r.firstElementChild; }
    let next = n.nextElementSibling; while (next && !next.hasAttribute(ID)) next = next.nextElementSibling;
    const anchor = next ? oOf(next.getAttribute(ID)) : null;
    if (anchor && anchor.parentNode === p) p.insertBefore(inserted, anchor); else p.appendChild(inserted);
  });
  // 4 내용: 바깥 요소가 안쪽을 덮으므로 깊은 것부터
  const content = [...S.touched].filter(([, t]) => t.content).map(([id]) => id).filter((id) => live(id));
  content.map((id) => [id, depth(live(id))]).sort((a, b) => b[1] - a[1]).forEach(([id]) => {
    const o = oOf(id); if (!o) return; const had = o.innerHTML.includes('&nbsp;'); let v = clean(live(id).innerHTML);
    if (!had) v = v.replace(/&nbsp;/g, ' '); // 입력 칸이 넣은 줄바꿈 금지 공백을 원문대로 되돌린다
    o.innerHTML = v;
  });
  // 5 지운 요소
  for (const [id, t] of S.touched) if (t.removed && !live(id)) { const o = oOf(id); if (o) o.remove(); }
  return out;
}
const depth = (e) => { let n = 0; while (e) { n += 1; e = e.parentElement; } return n; };
function exportText(doc) {
  if (S.course && !doc) return courseText(S.orig, currentCoursePatches());
  const d = stripDoc(doc || buildPatched());
  if (S.course) return courseText(d);
  const t = ser(d);
  return S.bundle ? joinBundle(S.bundle, t) : t;
}
api.exportText = () => exportText();
function currentCoursePatches() {
  finishText();
  if (S.course.patchCache) return S.course.patchCache;
  const initial = S.course.openPatches;
  if (!initial) return (S.course.patchCache = courseEdits(stripDoc(buildPatched())));
  const ids = new Set([...S.touched.keys(), ...S.styleTouched.keys()]);
  if (!ids.size) return initial;
  const sections = new Set();
  for (const id of ids) {
    const selector = `[${ID}="${id}"]`;
    const node = S.orig.querySelector(selector);
    const section = node?.closest('deck-stage > section[data-slide-id]');
    if (section) sections.add(section);
  }
  const out = parse('<deck-stage>' + [...sections].map(s => s.outerHTML).join('') + '</deck-stage>');
  buildPatched(null, out);
  const changed = courseEdits(stripDoc(out)), result = new Map(initial);
  for (const section of sections) {
    const id = section.dataset.slideId;
    if (changed.has(id)) result.set(id, changed.get(id));
    else result.delete(id);
  }
  S.course.patchCache = result;
  return result;
}
// 강의 발표 파일: 원래 덱 글자에서 장 자리마다 지금 순서의 장을 넣는다. 안 고친 장은 원문 그대로 둔다.
// 장 안쪽을 안 고치고 여는 태그만 바뀐 장(숨김 등)은 여는 태그만 바꾼다 — 브라우저가 다시 쓴 글자(SVG 등)를 「글 편집」으로 읽지 않게.
function courseSource(html) {
  const SECTION = /<section\b(?:[^>"']|"[^"]*"|'[^']*')*>[\s\S]*?<\/section>/g;
  const parts = [], originals = new Map();
  let start = 0;
  for (const match of html.matchAll(SECTION)) {
    const id = match[0].match(COURSE_OPEN)?.[0].match(/\sdata-slide-id="([^"]+)"/)?.[1];
    if (!id) continue;
    parts.push(html.slice(start, match.index));
    start = match.index + match[0].length;
    originals.set(id, match[0]);
  }
  parts.push(html.slice(start));
  return { parts, originals, hasComments: /id="he-comments"/i.test(html) };
}
const COURSE_OPEN = /^<section\b(?:[^>"']|"[^"]*"|'[^']*')*>/;
function courseText(d, patches = courseEdits(d), comments = false) {
  return courseTextParts(d, patches, comments).join('');
}
function courseTextParts(d, patches, comments) {
  const { parts, originals, hasComments } = S.course.source;
  const inner = (s) => s.replace(COURSE_OPEN, '').replace(/<\/section>$/, '');
  const slides = [...d.querySelectorAll('deck-stage > section[data-slide-id]')];
  const now = slides.map(s=>s.dataset.slideId), seen = new Set(now);
  const order = seen.size === now.length
    && slides.every(slide=>originals.has(slide.dataset.slideId)||(NEW_SLIDE.test(slide.dataset.slideId)&&slide.dataset.oheNewSlide==='1'))
    ? now : [...originals.keys()];
  const layout = d.getElementById(SECTION_LAYOUT);
  const layoutPattern = /<script\b[^>]*\bid="he-section-layout"[^>]*>[\s\S]*?<\/script>/g;
  const output = [parts[0].replace(layoutPattern,'')];
  let originalIndex=0;
  for (const id of order) {
    const patch=patches.get(id),source=originals.get(id);
    if(!source){if(patch)output.push(patch.html);continue}
    output.push(!patch ? source : inner(patch.html) === inner(S.course.sections.get(id))
      ? patch.html.match(COURSE_OPEN)[0] + inner(source) + '</section>' : patch.html);
    originalIndex++;
    if(originalIndex<originals.size)output.push(parts[originalIndex].replace(layoutPattern,''));
  }
  for(let i=originalIndex+1;i<originals.size;i++)output.push(parts[i].replace(layoutPattern,''));
  let tail=parts.at(-1).replace(layoutPattern,'');
  if(layout)tail=tail.replace(/<\/body>(?![\s\S]*<\/body>)/i,()=>layout.outerHTML+'</body>');
  output.push(comments && !hasComments ? withComments(tail) : tail);
  return comments && hasComments ? [withComments(output.join(''))] : output;
}
// 장 파일 반영에 쓰는 장별 값. 키트 canvas 장만 해당한다.
function chapterData(doc) {
  const out = [];
  doc.querySelectorAll('section.slide').forEach((s) => {
    const body = s.querySelector(':scope > .s-body'); if (!body) { out.push({ id: s.id, skip: true }); return; }
    const b = body.cloneNode(true); const h1 = b.querySelector(':scope > h1.s-title'), msg = b.querySelector(':scope > .s-msg');
    const runs = (x) => { const inner = x && x.querySelector(':scope > span'); return inner ? [...inner.childNodes].map((n) => (n.nodeType === 3 ? { t: n.data } : { t: n.textContent, size: n.style && n.style.fontSize, color: n.style && n.style.color, cls: n.className || '' })) : null; };
    const ti = runs(h1), me = runs(msg);
    const hs = h1 && h1.getAttribute('style');
    if (h1) h1.remove(); if (msg) msg.remove();
    out.push({ id: s.id, cls: s.className, title: ti, titleStyle: hs, message: me, body: unblob(b.innerHTML).replace(/ data-he(?:-new|-sel)?="[^"]*"/g, '').trim(), bg: s.getAttribute('style') || '' });
  });
  return out;
}
// 주소로 받는 값. 사이트는 아무것도 받지 않으므로 지금과 같다. deck은 저장 뒤 알릴 발표 창의 주소다.
const params = new URLSearchParams(location.search);
S.live = params.get('live') === '1'; S.startSlide = params.get('slide'); S.deckPath = params.get('deck');
function announceSaved(j) {
  if (!S.deckPath || typeof BroadcastChannel === 'undefined') return;
  const c = new BroadcastChannel('deck-sync:' + S.deckPath);
  c.postMessage({ type: 'deck-updated', live: S.live, changed: j.changedIds || [], orderChanged: !!j.orderChanged }); c.close();
}
// 저장이 실제로 끝났을 때만 변경 표시(편집·코멘트)를 끈다. 취소·실패면 그대로 남겨 닫기 경고가 계속 듣게 한다.
const savedNow = () => { S.dirty = 0; S.saveLost = false; S.commentChanged = false; };
async function save() {
  const d = buildPatched();
  const clone = parse(ser(d)); stripDoc(clone);
  const text = exportText(d);
  S.lastSaved = text;
  if (S.server) {
    // 실패를 완료로 보이면 고친 내용을 잃는다. 변경 표시를 남기고 갱신 알림을 보내지 않는다.
    let j, ok = false;
    try { const res = await fetch('/api/save', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ html: text, chapters: chapterData(clone) }) }); j = await res.json(); ok = res.ok && !j.error; }
    catch (e) { j = { error: e.message }; }
    if (!ok) { ui().onSaveFailed(j.error || ''); return j; }
    savedNow(); if (api.draftNow) api.draftNow(); ui().onSaved(j); announceSaved(j); return j;
  }
  return saveLocal(await withHandoff(withComments(text), false), false);
}
// 공유용 파일: 공유 메뉴 토글이 켜져 있으면 받는 분 버튼을 넣어 <이름>_공유.html로 내려받는다.
// 원본 저장과 따로다 — 같은 파일 덮어쓰기·저장 상태·파일 이름은 바꾸지 않는다.
async function shareSave() {
  const text = await withHandoff(withComments(exportText()), S.shareEdit);
  const name = (S.saveName || S.name.replace(/\.html?$/i, '')) + T('file.shareSuffix') + '.html';
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/html' })); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  // 마지막 공유 파일에 버튼이 들어갔는지는 따로 둔다 — 그 뒤 일반 저장이 lastSaveHandoff를 바꿔도 「안내문만 복사」가 공유 파일에 맞게(완료 검수 1차 지적)
  S.lastShareText = text; S.lastShareHandoff = S.lastSaveHandoff;
  return { file: name, handoff: S.lastShareHandoff };
}
api.shareSave = shareSave;
// 저장할 파일 이름. 원본 이름 뒤에 저장 시각(_YYYYMMDD_HHMM, 내 컴퓨터 시각)을 붙여 원본을 덮지 않고 언제 저장한 판인지 남긴다(2026-11-25 사장님 결정).
// 다시 열어 고친 파일은 붙어 있던 시각·예전 _수정·브라우저가 붙인 (1)을 떼고 새 시각을 붙인다 — 겹겹이 쌓이지 않게. 제목 막대에서 직접 정한 이름은 그대로 쓴다.
const saveStamp = (d = new Date()) => { const z = (n) => String(n).padStart(2, '0'); return '' + d.getFullYear() + z(d.getMonth() + 1) + z(d.getDate()) + '_' + z(d.getHours()) + z(d.getMinutes()); };
function baseName() {
  const old = ['_edit', T('file.suffix')]; let n = S.name.replace(/\.html?$/i, ''), prev;
  do { prev = n; n = n.replace(/\s*\(\d+\)$/, '').replace(/_\d{8}_\d{4}$/, ''); for (const s of old) if (s && n.endsWith(s) && n.length > s.length) n = n.slice(0, -s.length); } while (n !== prev);
  const dated = n.match(/^(.*)_\d{8}$/);
  if (dated && isSample(dated[1])) n = dated[1];
  return n || 'document';
}
// 첫 화면의 공개 샘플은 시각 없이 날짜만 붙인다(사장 2026-12-13). 내 파일의 이름 규칙(날짜_시각)은 그대로다.
const isSample = (n) => Object.values(window.HE_I18N || {}).some((d) => String(d['land.exName'] || '').replace(/\.html?$/i, '') === n);
const autoName = () => { const n = baseName(); return n + '_' + (isSample(n) ? saveStamp().slice(0, 8) : saveStamp()); };
const fileName = () => (S.saveName || autoName()).replace(/\.html?$/i, '') + '.html';
api.saveStamp = saveStamp;
api.fileName = fileName;
api.rename = (n) => { n = String(n || '').trim().replace(/[\\/:*?"<>|]/g, '').replace(/\.html?$/i, ''); if (!n) return fileName(); S.saveName = n; if (S.handle && S.handle.name !== n + '.html') { S.handle = null; S.handleStamp = 0; } return fileName(); };
// 다른 이름으로 저장으로 고른 파일이 있으면 그 파일에 바로 쓰고, 없으면 내려받는다.
async function saveLocal(text, ask) {
  if (ask && window.showSaveFilePicker) {
    try { S.handle = await window.showSaveFilePicker({ suggestedName: fileName(), types: [{ description: 'HTML', accept: { 'text/html': ['.html', '.htm'] } }] }); S.saveName = S.handle.name.replace(/\.html?$/i, ''); }
    catch (e) { if (e.name === 'AbortError') { ui().onSaveFailed(T('msg.saveCanceled')); return { canceled: true }; } S.handle = null; }
    if (S.course && S.handle?.name === S.name) {
      S.handle = null;
      S.saveName = '';
      ui().onSaveFailed(T('msg.saveCanceled'));
      return { canceled: true };
    }
  }
  if (S.handle) {
    // ③e 덮어쓰기 보호: 이 파일에 마지막으로 쓴 뒤 디스크의 파일이 바뀌었으면(AI가 고친 경우 등) 덮어쓰기 전에 묻는다
    if (!ask && S.handleStamp) {
      let now = 0; try { now = (await S.handle.getFile()).lastModified; } catch (e) { /* 읽기 권한이 없으면 묻지 않고 진행 */ }
      if (now && now !== S.handleStamp) {
        const how = await ui().askConflict();
        if (how === 'as') return saveAs();
        if (how !== 'go') { ui().onSaveFailed(T('msg.saveCanceled')); return { canceled: true }; }
      }
    }
    try { const w = await S.handle.createWritable(); await w.write(text); await w.close(); try { S.handleStamp = (await S.handle.getFile()).lastModified; } catch (e) { S.handleStamp = 0; } savedNow(); ui().onSaved({ file: S.handle.name, inPlace: true }); return { file: S.handle.name }; }
    catch (e) { S.handle = null; S.handleStamp = 0; /* 권한이 사라졌으면 내려받기로 */ }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/html' })); a.download = fileName(); document.body.appendChild(a); a.click(); a.remove();
  savedNow(); ui().onSaved({ file: a.download }); return { file: a.download };
}
async function saveAs() {
  if (!window.showSaveFilePicker) { const n = await ui().askName(fileName()); if (n == null) return { canceled: true }; api.rename(n); }
  return saveLocal(await withHandoff(withComments(exportText()), false), true);
}
