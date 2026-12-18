// 새로고침해도 편집을 잇는다: 탭마다 지금 문서 상태(편집·코멘트 포함)를 이 브라우저의 IndexedDB에 둔다. 어디에도 보내지 않는다.
// 탭 구분은 sessionStorage의 탭 번호 — 새로고침에는 남고 새 탭·새 창에는 없다. 그래서 다른 탭의 작업을 엉뚱하게 열지 않는다.
// 실행 취소 기록과 「같은 파일에 덮어쓰기」 권한(파일 핸들)은 되살리지 않는다. 저장 안 한 변경이 있었으면 되살린 뒤에도 변경 있음으로 둔다.
// 이 파일은 단독 모듈이 아니다. build-single.mjs가 src/core·src/save 조각을 정해진 순서로 한 함수 안에 이어 붙인다(같은 범위를 쓴다).
const DRAFT_DB = 'openditor', DRAFT_STORE = 'drafts', DRAFT_KEEP_MS = 3 * 864e5;
function draftTab() {
  try { let id = sessionStorage.getItem('he-tab'); if (!id) { id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8); sessionStorage.setItem('he-tab', id); } return id; }
  catch (e) { return null; }
}
function draftDb() {
  return new Promise((res, rej) => {
    if (typeof indexedDB === 'undefined') { rej(new Error('no indexedDB')); return; }
    const r = indexedDB.open(DRAFT_DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(DRAFT_STORE);
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function draftTx(mode, fn) {
  const db = await draftDb();
  return new Promise((res, rej) => {
    const tx = db.transaction(DRAFT_STORE, mode); let out;
    const r = fn(tx.objectStore(DRAFT_STORE)); if (r) r.onsuccess = () => { out = r.result; };
    tx.oncomplete = () => { db.close(); res(out); }; tx.onerror = () => { db.close(); rej(tx.error); };
  });
}
let draftTimer = 0, draftOff = false, draftWorker = null, draftQueue = Promise.resolve();
function draftMeasure(name, start) {
  const end = performance.now();
  performance.clearMeasures(name);
  performance.measure(name, { start, end });
}
// The worker receives a Blob to keep cloning the large HTML string off the
// editor thread. The stored record still uses the v1 text string.
function draftWorkerMain(dbName, storeName) {
  self.onmessage = async ({ data: { id, rec } }) => {
    let db;
    try {
      rec.text = await rec.text.text();
      db = await new Promise((resolve, reject) => {
        const request = indexedDB.open(dbName, 1);
        request.onupgradeneeded = () => request.result.createObjectStore(storeName);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      await new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).put(rec, id);
        tx.oncomplete = resolve;
        tx.onabort = () => reject(tx.error);
      });
      self.postMessage(true);
    } catch {
      self.postMessage(false);
    } finally {
      db?.close();
    }
  };
}
async function putCourseDraft(rec, id) {
  if (!draftWorker) {
    const script = `(${draftWorkerMain})(${JSON.stringify(DRAFT_DB)}, ${JSON.stringify(DRAFT_STORE)})`;
    const url = URL.createObjectURL(new Blob([script], { type: 'text/javascript' }));
    try { draftWorker = new Worker(url); } finally { URL.revokeObjectURL(url); }
  }
  await new Promise((resolve, reject) => {
    const worker = draftWorker;
    const finish = (ok) => {
      clearTimeout(timer);
      worker.onmessage = worker.onerror = worker.onmessageerror = null;
      if (ok) resolve();
      else { worker.terminate(); draftWorker = null; reject(new Error('draft worker')); }
    };
    const timer = setTimeout(() => finish(false), 15000);
    worker.onmessage = e => finish(e.data === true);
    worker.onerror = worker.onmessageerror = () => finish(false);
    const start = performance.now();
    try {
      worker.postMessage({ id, rec });
      draftMeasure('he:draft-transfer', start);
    } catch {
      finish(false);
    }
  });
}
async function packCourseDraft(parts) {
  const blobs = [], chunkSize = 256 * 1024;
  const yieldTask = () => new Promise(resolve => setTimeout(resolve, 0));
  let longest = { start: 0, duration: 0 };
  await yieldTask();
  let start = performance.now();
  for (const part of parts) {
    let at = 0;
    while (at < part.length) {
      // A boundary inside a surrogate pair would change the saved text.
      let end = Math.min(part.length, at + chunkSize);
      if (end < part.length && /[\uD800-\uDBFF]/.test(part[end - 1])) end--;
      blobs.push(new Blob([part.slice(at, end)]));
      at = end;
      const duration = performance.now() - start;
      if (duration > longest.duration) longest = { start, duration };
      if (duration >= 8) { await yieldTask(); start = performance.now(); }
    }
  }
  await yieldTask();
  performance.clearMeasures('he:draft-pack');
  performance.measure('he:draft-pack', longest);
  return new Blob(blobs);
}
// 저장 대상 밖: 발표 창은 원본이 따로 있다. 내 맥 연결(서버 모드)도 보관한다 — 서버 저장 전에 창이 닫혀도 수정이 남게(modes.js가 같은 주소일 때만 되살린다)
const draftable = () => !!S.orig && !S.live;
async function draftWrite(useWorker) {
  const id = draftTab(); if (!id || !draftable()) return;
  if (S.editing) return; // 입력 중인 글자는 확정된 뒤(변경 기록) 다시 불린다
  const files = [...S.files].map(([p, v]) => [p, v && v.file ? v.file : v]).filter(([, f]) => f instanceof Blob);
  const start = performance.now(), threaded = S.course && useWorker;
  const parts = threaded ? courseTextParts(S.orig, currentCoursePatches(), true) : null;
  const text = parts ? '' : S.course ? courseText(S.orig, currentCoursePatches(), true) : withComments(exportText());
  draftMeasure('he:draft-html', start);
  const rec = { v: 1, time: Date.now(), path: location.pathname, name: S.name, saveName: S.saveName || '', dirty: isDirty() || !!S.commentChanged, text, files };
  const put = () => draftTx('readwrite', (st) => {
    const start = performance.now(), request = st.put(rec, id);
    draftMeasure('he:draft-put', start);
    return request;
  });
  if (parts) {
    try { await putCourseDraft({ ...rec, text: await packCourseDraft(parts) }, id); }
    catch { rec.text = parts.join(''); await put(); }
  } else await put();
  // 새로고침 때 editor.html 머리가 IndexedDB를 기다리지 않고 첫 화면을 건너뛸지 정하는 표시
  try { sessionStorage.setItem('he-draft', '1'); } catch (e) { /* 표시를 못 남기면 예전처럼 첫 화면이 잠깐 보인다 */ }
  // 오래된 다른 탭의 기록은 지운다(탭을 닫으면 sessionStorage가 사라져 다시 쓰이지 않는다)
  draftTx('readwrite', (st) => { const c = st.openCursor(); c.onsuccess = () => { const cur = c.result; if (!cur) return; if (cur.key !== id && Date.now() - (cur.value && cur.value.time || 0) > DRAFT_KEEP_MS) cur.delete(); cur.continue(); }; return null; }).catch(() => {});
}
function queueDraft(useWorker) {
  draftQueue = draftQueue.then(() => { if (!draftOff) return draftWrite(useWorker); }).catch(() => {});
  return draftQueue;
}
api.draftSoon = () => { if (draftOff || !draftable()) return; clearTimeout(draftTimer); draftTimer = setTimeout(() => { queueDraft(true); }, 500); };
api.draftNow = () => { clearTimeout(draftTimer); if (draftOff) return Promise.resolve(); return queueDraft(false); };
// 첫 화면으로 나갈 때 — 새로고침이 다시 편집기를 열지 않게 지운다
api.draftClear = async () => {
  draftOff = true; clearTimeout(draftTimer); try { sessionStorage.removeItem('he-draft'); } catch (e) { /* 없음 */ }
  await draftQueue;
  const id = draftTab(); if (!id) return;
  try { await draftTx('readwrite', (st) => st.delete(id)); } catch (e) { /* 저장소를 못 쓰면 지울 것도 없다 */ }
};
api.draftRead = async () => {
  const id = draftTab(); if (!id) return null;
  try { const rec = await draftTx('readonly', (st) => st.get(id)); return rec && rec.v === 1 && Date.now() - rec.time <= DRAFT_KEEP_MS ? rec : null; }
  catch (e) { return null; }
};
api.draftRestore = async (rec) => {
  const r = await openText(rec.text, rec.name, new Map(rec.files || []));
  S.saveName = rec.saveName || ''; if (rec.dirty) S.saveLost = true;
  return r;
};
