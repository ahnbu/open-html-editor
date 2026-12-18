// 발표 보기 창과 발표자 노트
// 이 파일은 단독 모듈이 아니다. build-single.mjs가 src/core·src/save 조각을 정해진 순서로 한 함수 안에 이어 붙인다(같은 범위를 쓴다).
function toggleSteps() { S.stepsOpen = !S.stepsOpen; const st = S.doc.getElementById('he-style'); if (st) st.textContent = stepCss(); ui().onSlide(); }
// 편집기가 알아본 장에 표시를 달아 청중 창도 같은 장 목록을 쓰게 한다(이 창에 띄우는 사본에만 붙고 저장본에는 없다)
function markUnits(d) {
  const found = slides().map((s) => { const id = s.getAttribute(ID); return id && d.querySelector(`[${ID}="${id}"]`); });
  if (found.every(Boolean)) found.forEach((e) => e.setAttribute('data-he-unit', ''));
}
function presentationStart(from = S.cur) {
  const visible = slides().flatMap((slide, i) => slide.hasAttribute('data-deck-skip') ? [] : [i]);
  return visible.find((i) => i >= from) ?? visible.at(-1) ?? -1;
}
api.presentationStart = presentationStart;
function presentView(from = S.cur) {
  const index = presentationStart(from);
  if (index < 0) return;
  if (S.course) { presentCourse(index); return; }
  const d = buildPatched(); markUnits(d); stripDoc(d); rewriteView(d); const t = ser(d);
  const html = (S.bundle ? joinBundle(S.bundle, t) : t)
    .replace(/<\/head>/i, '<style id="he-start-cover">body{opacity:0!important}</style></head>')
    .replace(/<\/body>(?![\s\S]*<\/body>)/i, PRESENT_KIT + PRESENT_NAV.replace('__HE_START__', String(index)) + '</body>');
  const u = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
  // 탭이 아니라 화면 크기의 새 창으로 연다. 바깥 화면(프로젝터·보조 모니터)이 있고 화면 배치 권한을 받았으면
  // 그 화면에 전체 화면 창으로 바로 띄운다(크롬의 fullscreen 팝업. 지원하지 않으면 그 화면에 꽉 찬 창).
  // 그 밖에는 지금 화면 크기의 창을 열고, 새 창에서 첫 클릭(또는 아무 키)에 전체 화면으로 바꾼다.
  const ts = otherScreen(screens);
  const r = ts ? [ts.availLeft, ts.availTop, ts.availWidth, ts.availHeight]
    : [screen.availLeft || 0, screen.availTop || 0, screen.availWidth || screen.width, screen.availHeight || screen.height];
  const w = window.open(u, 'he-present', `popup=yes,left=${r[0]},top=${r[1]},width=${r[2]},height=${r[3]}` + (ts ? ',fullscreen' : ''));
  if (!w) { window.open(u, '_blank'); return; }
  try { w.focus(); } catch (e) { /* 창이 막힘 */ }
  // 이 편집기 창은 발표자 창이 된다. 새 창을 하나 더 열면 크롬이 막으므로(한 번 누름에 창 하나) 따로 띄우지 않는다.
  ui().onPresent(w, false, index);
  // 바깥 화면이 붙어 있는데 아직 권한을 받지 않았다: 창은 이미 열었으니(팝업 차단을 피하려고 먼저 연다)
  // 권한을 물은 뒤 그 창을 바깥 화면으로 옮긴다. 다음부터는 처음부터 바깥 화면에 뜬다.
  if (!ts && screen.isExtended && 'getScreenDetails' in window) {
    loadScreens(true).then((sd) => {
      const o = otherScreen(sd); if (!o || w.closed) return;
      try { w.moveTo(o.availLeft, o.availTop); w.resizeTo(o.availWidth, o.availHeight); } catch (e) { /* 옮기기 막힘: 그 자리에 둔다 */ }
    });
  }
}
// 화면 배치 정보(Window Management API). 권한을 이미 받았으면 미리 받아 둔다 — 발표 보기를 누른 순간
// 기다리지 않고 바로 창을 열어야 팝업 차단에 걸리지 않는다. 권한 묻기는 바깥 화면이 있을 때만 한다.
let screens = null;
async function loadScreens(ask) {
  if (!('getScreenDetails' in window)) return null;
  try {
    if (!ask) { const st = await navigator.permissions.query({ name: 'window-management' }); if (st.state !== 'granted') return null; }
    screens = await window.getScreenDetails(); return screens;
  } catch (e) { return null; } // 거부·미지원: 지금 화면에 연다
}
function otherScreen(sd) {
  if (!sd || !sd.screens || sd.screens.length < 2) return null;
  const c = sd.currentScreen;
  return sd.screens.find((s) => s !== c && (s.left !== c.left || s.top !== c.top)) || null;
}
if (!window.HE_COURSE_DECK) loadScreens(false);

// Local lecture decks keep the editor in its own window. Both viewers use the
// kit's original navigation and receive only edits and position via the editor.
let courseSession = null;
function courseEdits(doc) {
  return new Map([...doc.querySelectorAll('deck-stage > section[data-slide-id]')]
    .map(section => [section.dataset.slideId, { id: section.dataset.slideId, html: section.outerHTML }])
    .filter(([id, section]) => S.course.sections.has(id) ? S.course.sections.get(id) !== section.html
      : NEW_SLIDE.test(id) && /\bdata-ohe-new-slide="1"/.test(section.html.match(COURSE_OPEN)?.[0] || '')));
}
function tellCourse(win, msg) {
  if (win && !win.closed) win.postMessage({ channel: 'deck-sync', ...msg }, '*');
}
// 지금 장 순서와 숨긴 장. 원본 파일과 같으면 빈 글자 — 발표 창은 원본 파일을 읽으므로 다를 때만 주소에 실어 보낸다.
function courseArrange() {
  const value = (list) => list.map((s) => s.id).join(',') + '!' + list.filter((s) => s.hidden).map((s) => s.id).join(',');
  const now = value(courseOrder());
  const was = value([...S.course.sections].map(([id, html]) => ({ id, hidden: /\sdata-deck-skip(=|\s|>)/.test(html.match(/^<section\b(?:[^>"']|"[^"]*"|'[^']*')*>/)[0].replace(/="[^"]*"/g, '=""')) })));
  return now === was ? '' : now;
}
function courseOrder(){
  const list=slides().map(s=>({id:s.dataset.slideId,hidden:s.hasAttribute('data-deck-skip')}));
  const known=new Set(list.map(s=>s.id));
  // 발표 창은 기존 HTML을 읽으므로 삭제된 원본 장은 숨겨 뒤에 둔다.
  for(const id of S.course.sections.keys())if(!known.has(id))list.push({id,hidden:true});
  return list;
}
const courseIds = () => courseOrder().map(s=>s.id);
const courseRetryDelays = [250, 500, 900];
function clearCourseMove(session) {
  clearTimeout(session.moveTimer);
  session.pendingMove = null;
}
function moveCourseAudience(session, index, step) {
  clearCourseMove(session);
  session.index = index;
  session.step = step;
  const move = { id: session.ids[index], step };
  session.pendingMove = move;
  let attempt = 0;
  const send = () => {
    if (courseSession !== session || session.pendingMove !== move || session.audience.closed) return;
    const index = session.ids.indexOf(move.id);
    if (index < 0) { clearCourseMove(session); return; }
    tellCourse(session.audience, { type: 'go', id: move.id, index, step: move.step });
    // 이미 같은 장·단계이면 예전 청중 창은 go에 답하지 않으므로 재전송 때 위치도 묻는다.
    if (attempt > 0) tellCourse(session.audience, { type: 'ask' });
    const delay = courseRetryDelays[attempt++];
    session.moveTimer = setTimeout(delay === undefined ? () => clearCourseMove(session) : send, delay ?? 900);
  };
  send();
}
function endCourse() {
  const session = courseSession;
  if (!session) return;
  courseSession = null;
  clearInterval(session.timer);
  clearCourseMove(session);
  session.audience.close();
  session.presenter?.close();
  if (session.presenter) goTo(session.index);
  window.focus();
}
function presentCourse(index) {
  if (courseSession && !courseSession.audience.closed) {
    courseSession.presenter?.focus();
    return;
  }
  endCourse();
  const list = slides();
  if (!list.length) return;
  finishText();
  const start = new URL(location.href);
  start.search = '';
  start.hash = list[index]?.id || '';
  const screenWidth = screen.availWidth || screen.width;
  const screenHeight = screen.availHeight || screen.height;
  const left = screen.availLeft || 0;
  const top = screen.availTop || 0;
  const width = Math.min(1280, screenWidth - Math.min(96, Math.floor(screenWidth / 8)));
  const height = Math.min(800, screenHeight - Math.min(96, Math.floor(screenHeight / 8)));
  const features = (x, y) => `popup,width=${width},height=${height},left=${x},top=${y}`;
  const arrange = courseArrange();
  if (arrange) start.searchParams.set('arrange', arrange);
  start.searchParams.set('mode', 'audience');
  const audience = window.open(start, 'he-course-audience', features(left, top));
  if (!audience) return;
  start.searchParams.set('mode', 'presenter');
  const presenter = window.open(start, 'he-course-presenter', features(left + screenWidth - width, top + screenHeight - height));
  const session = { audience, presenter, index, step: 0, patches: new Map(), timer: 0,
    arrange, ids: courseIds(), key: crypto.randomUUID?.() || String(performance.now()), sequence: 0, versions: new Map(),
    pendingMove: null, moveTimer: 0 };
  courseSession = session;
  if (!presenter) ui().onPresent(audience, true, index);
  session.timer = setInterval(() => {
    if (audience.closed || (presenter && presenter.closed)) endCourse();
  }, 300);
  if (isDirty() || S.courseChanged) api.courseChange();
}
let courseRefreshQueued = false;
let courseContentQueued = false;
api.courseChange = (orderOnly = false) => {
  if (!S.course) return;
  S.courseChanged = true;
  if (!orderOnly) { courseContentQueued = true; S.course.patchCache = null; }
  if (!courseSession || courseRefreshQueued) return;
  courseRefreshQueued = true;
  queueMicrotask(() => {
    courseRefreshQueued = false;
    const session = courseSession;
    if (!session || !S.course) return;
    // 순서·숨김이 바뀌었으면 두 창이 새 차례로 다시 읽는다. 읽고 나면 ready를 보내 고친 글과 장 자리를 다시 받는다.
    const content = courseContentQueued;
    courseContentQueued = false;
    const arrange = courseArrange();
    const rearranged = arrange !== session.arrange;
    if (rearranged) {
      const current = session.ids[session.index], ids = courseIds();
      session.arrange = arrange; session.ids = ids;
      if (ids.includes(current)) session.index = ids.indexOf(current);
    }
    const changes = [];
    if (content) {
      const patches = currentCoursePatches();
      for (const patch of patches.values()) {
        if (session.patches.get(patch.id)?.html !== patch.html) changes.push(patch);
      }
      for (const id of session.patches.keys()) {
        if (!patches.has(id)) changes.push({ id, html: S.course.sections.get(id) });
      }
      session.patches = patches;
    }
    const order = rearranged && { type: 'order', key: session.key, sequence: ++session.sequence,
      order: session.ids, hidden: courseOrder().filter(s=>s.hidden).map(s=>s.id),
      arrange, changes };
    for (const win of [session.audience, session.presenter]) {
      if (rearranged) tellCourse(win, session.versions.get(win) === 1 ? order : { type: 'arrange', arrange });
      else if (changes.length) tellCourse(win, { type: 'patch', changes });
    }
  });
};
api.courseEnd = endCourse;
api.courseSend = (msg) => {
  if (!courseSession) return;
  if (msg.he === 'key') {
    clearCourseMove(courseSession);
    tellCourse(courseSession.audience, { type: 'key', key: msg.k });
  }
  if (msg.he === 'go' && courseSession.ids[msg.i]) moveCourseAudience(courseSession, msg.i, 0);
  if (msg.he === 'hello') tellCourse(courseSession.audience, { type: 'ask' });
};
addEventListener('message', ({ source, data }) => {
  const session = courseSession;
  if (!session || data?.channel !== 'deck-sync') return;
  if (source === session.audience) {
    if (data.type === 'at') {
      const index = data.id ? session.ids.indexOf(data.id) : data.index;
      if (index < 0 || index >= session.ids.length
        || (session.versions.get(source) === 1 && data.sequence < session.sequence)) return;
      const step = data.step ?? 0;
      const move = session.pendingMove;
      if (move) {
        if (move.id !== session.ids[index] || move.step !== step) return;
        clearCourseMove(session);
      }
      session.index = index;
      session.step = step;
      tellCourse(session.presenter, { ...data, index, step });
      if (!session.presenter) ui().onCourseAt?.(index, step);
    }
    if (data.type === 'focus-presenter') (session.presenter || window).focus();
  } else if (source === session.presenter && data.type === 'go') {
    const index = data.id ? session.ids.indexOf(data.id) : data.index;
    if (Number.isInteger(index) && index >= 0 && index < session.ids.length) moveCourseAudience(session, index, data.step ?? 0);
  }
  if ((source === session.audience || source === session.presenter) && data.type === 'ready') {
    session.versions.set(source, data.orderVersion);
    if (data.orderVersion === 1) tellCourse(source, { type: 'order-session', key: session.key, sequence: session.sequence });
    tellCourse(source, { type: 'patch', changes: [...session.patches.values()] });
    tellCourse(source, { type: source === session.audience ? 'go' : 'at', index: session.index, step: session.step });
  }
});
addEventListener('pagehide', endCourse);
// 청중 창이 발표자 창(이 편집기 창)과 주고받는 작은 장치. 장 찾기·이동은 편집기의 slides·curIndex·goTo와 같은 규칙이다.
// 받는 말: go(그 장으로), key(덱에 방향키를 보낸다 — 클릭 단계도 덱이 처리한다), hello(지금 장을 다시 알려 달라).
// 보내는 말: at(지금 장 번호와 장 수). 파일로 연 편집기는 주소 출처가 없어 '*'로 보낸다. 장 번호 말고는 보내지 않는다.
const PRESENT_NAV = '<script>(function(){var Q=["[data-he-unit]","deck-stage > section","#deck > section.slide","section.slide",".slide","main > section","body > section","section"];'
  + 'function L(){for(var i=0;i<Q.length;i++){var r=document.querySelectorAll(Q[i]);if(r.length)return [].slice.call(r)}return []}'
  + 'function cur(){var l=L(),ds=document.querySelector("deck-stage");if(ds&&typeof ds.index==="number")return ds.index;'
  + 'for(var i=0;i<l.length;i++){var c=l[i].classList;if(c.contains("is-active")||c.contains("active")||l[i].hasAttribute("data-deck-active")||c.contains("present"))return i}'
  + 'var b=0,a=-1;l.forEach(function(e,i){var r=e.getBoundingClientRect(),w=Math.min(r.right,innerWidth)-Math.max(r.left,0),h=Math.min(r.bottom,innerHeight)-Math.max(r.top,0),v=getComputedStyle(e),s=w>0&&h>0&&v.display!=="none"&&v.visibility!=="hidden"&&+v.opacity>.05?w*h:0;if(s>a){a=s;b=i}});return b}'
  // 덱 코드가 없어 장이 위아래로 늘어선 덱(스크롤 문서)은 방향키가 듣지 않는다. 그때는 그 장으로 스크롤한다.
  + 'function tall(){var e=document.scrollingElement||document.documentElement;return e.scrollHeight>innerHeight*1.5}'
  // 가로로 나란히 놓고 옆으로 미는 덱도 방향키 코드가 없으면 그 장으로 민다
  + 'function side(){var l=L();if(l.length<2)return false;var p=l[0].parentElement,o=getComputedStyle(p).overflowX;return(o==="auto"||o==="scroll")&&p.scrollWidth>p.clientWidth+4&&l[1].getBoundingClientRect().left>=l[0].getBoundingClientRect().right-2}'
  + 'function show(t){t.scrollIntoView({block:"start",inline:side()&&t.offsetWidth<=innerWidth?"center":"nearest"})}'
  + 'function key(k){if(tall()||side()){var l=L(),t=l[Math.max(0,Math.min(l.length-1,cur()+(k==="ArrowLeft"?-1:1)))];if(t)show(t);return}document.body.dispatchEvent(new KeyboardEvent("keydown",{key:k,code:k,bubbles:true,cancelable:true}))}'
  + 'function go(i,done){var l=L();if(!l.length){if(done)done();return}i=Math.max(0,Math.min(l.length-1,i));var ds=document.querySelector("deck-stage");if(ds&&ds.goTo){ds.goTo(i);if(done)requestAnimationFrame(done);return}'
  + 'if(tall()||side()){show(l[i]);if(done)requestAnimationFrame(done);return}'
  + 'if(cur()!==i&&l[i].dataset.label&&/^\\d/.test(l[i].dataset.label))location.hash="#"+l[i].dataset.label;'
  + 'var n=0;(function st(){var c=cur();if(c===i||n++>l.length*3){if(done)done();return}key(c<i?"ArrowRight":"ArrowLeft");setTimeout(st,40)})()}'
  + 'var ready=false,last=-1;function tell(){var o=window.opener;if(!ready||!o||o.closed)return;var i=cur();if(i!==last){last=i;o.postMessage({he:"at",i:i,n:L().length},"*")}}'
  + 'addEventListener("message",function(e){if(!e.source||e.source!==window.opener)return;var d=e.data||{};if(d.he==="go")go(+d.i);if(d.he==="key")key(String(d.k));if(d.he==="hello"){last=-1;tell()}});'
  + 'function init(){go(__HE_START__,function(){var cover=document.getElementById("he-start-cover");if(cover)cover.remove();ready=true;tell()})}'
  + 'setInterval(tell,250);if(document.readyState==="complete")init();else addEventListener("load",init,{once:true});})();<\/script>';
// 발표자 노트. 장(section)마다 data-speaker-notes에 둔다(강의 키트 덱과 같은 자리). 이 값이 없고 덱에
// <script id="speaker-notes"> 배열이 있으면 그 배열의 같은 순번을 읽는다(예전 방식 덱). 고치면 장에 적는다.
function oldNote(i) {
  try { const t = S.doc.getElementById('speaker-notes'); const a = t ? JSON.parse(t.textContent) : null; return Array.isArray(a) && typeof a[i] === 'string' ? a[i] : ''; } catch (e) { return ''; }
}
function noteOf(i) {
  const s = slides()[i]; if (!s) return '';
  if (s.hasAttribute('data-speaker-notes')) return s.getAttribute('data-speaker-notes');
  return S.course && s.hasAttribute('data-notes') ? s.getAttribute('data-notes') : oldNote(i);
}
function setNote(i, text) {
  const s = slides()[i]; if (!s || text === noteOf(i)) return;
  // 예전 방식 노트를 비울 때는 빈 값을 남긴다. 지우면 배열의 노트가 다시 보인다.
  op(T('op.notes'), () => { if (text || oldNote(i)) s.setAttribute('data-speaker-notes', text); else s.removeAttribute('data-speaker-notes'); }, [s]);
}
// 발표 창에 넣는 작은 안내. 첫 입력은 전체 화면 전환에만 쓰고 덱으로 넘기지 않는다.
const PRESENT_KIT = '<div id="he-fs" style="position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;background:rgba(10,37,72,.55);font:600 20px/1.5 Pretendard,-apple-system,sans-serif;color:#fff;cursor:pointer;text-align:center">'
  + '<div style="background:#16110E;padding:28px 36px;border-radius:12px;box-shadow:0 12px 40px rgba(0,0,0,.35)">' + T('pv.fsStart') + '<br><span style="font-weight:400;font-size:15px;opacity:.8">' + T('pv.fsEnd') + '</span></div></div>'
  + '<script>(function(){var o=document.getElementById("he-fs");function go(e){if(!o||!e.isTrusted)return;e.preventDefault();e.stopImmediatePropagation();o.remove();o=null;var d=document.documentElement;(d.requestFullscreen||d.webkitRequestFullscreen||function(){}).call(d);removeEventListener("keydown",go,true);removeEventListener("pointerdown",go,true)}addEventListener("keydown",go,true);addEventListener("pointerdown",go,true);function done(){if(o&&document.fullscreenElement){o.remove();o=null;removeEventListener("keydown",go,true);removeEventListener("pointerdown",go,true)}}document.addEventListener("fullscreenchange",done);done();})();<\/script>';
// 발표 중 편집기 창을 닫고 발표자 창으로 돌아간다. 저장 안 한 변경이 있으면 브라우저가 묻는다.
function backToDeck() {
  if (window.parent !== window) { location.href = 'about:blank'; return; } // 발표자 창 안에 뜬 경우. 발표자 창이 이 틀을 걷는다.
  try { if (window.opener) window.opener.focus(); } catch (e) { /* 창이 이미 닫힘 */ }
  window.close();
}
