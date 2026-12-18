// The PM opens #build-setup in the existing editor tab. #build-check only reports
// browser permission in the tab title, so the PM can diagnose a blocked disk channel.
const buildSetup = (() => {
  const setup = '#build-setup', check = '#build-check', mode = { mode: 'readwrite' };
  let opened, folder, control, oldTitle, generation = 0;
  const special = () => location.hash === setup || location.hash === check;
  const eligible = () => location.protocol === 'file:' && S.course && !S.live && !S.server;

  function stored(path, newFolder) {
    return new Promise((resolve, reject) => {
      const open = indexedDB.open('he-build-folders', 1);
      open.onupgradeneeded = () => open.result.createObjectStore('folders');
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result, tx = db.transaction('folders', newFolder ? 'readwrite' : 'readonly');
        const store = tx.objectStore('folders');
        const op = newFolder ? store.put(newFolder, path) : store.get(path);
        tx.oncomplete = () => { db.close(); resolve(op.result); };
        tx.onabort = () => { db.close(); reject(tx.error); };
      };
    });
  }
  function announce(state) {
    if (special()) {
      oldTitle ??= document.title;
      document.title = 'Open Editor build: ' + state;
    }
  }
  function closeControl() {
    control?.remove();
    control = null;
    if (oldTitle != null) document.title = oldTitle;
    oldTitle = null;
  }
  function exit() {
    if (!special()) return;
    generation++;
    closeControl();
    // Clear only the setup fragment without reopening the file or disturbing drafts.
    const url = new URL(location.href);
    url.hash = '';
    try { history.replaceState(history.state, '', url.href); }
    catch (_) { location.hash = ''; }
  }
  function show(state) {
    control?.remove();
    control = null;
    announce(state);
    if (location.hash !== setup || state === 'connected' || state === 'busy') return;
    const path = location.pathname, course = S.course;
    const dialog = document.createElement('dialog');
    const button = document.createElement('button');
    control = dialog;
    button.type = 'button';
    button.id = 'he-build-permission';
    button.textContent = folder && state !== 'error' ? 'Allow build folder' : 'Choose build folder';
    dialog.setAttribute('aria-label', 'Build folder');
    dialog.append(button);
    dialog.addEventListener('cancel', event => { event.preventDefault(); exit(); });
    button.onclick = async () => {
      button.disabled = true;
      try {
        const old = state !== 'error' && folder;
        // Invoke the picker or permission request in the click's activation.
        const picked = old || await window.showDirectoryPicker(mode);
        if (old && await picked.requestPermission(mode) !== 'granted') {
          if (control === dialog) show('denied');
          return;
        }
        if (S.course !== course || control !== dialog) return;
        if (!old) {
          await picked.getFileHandle(S.name);
          await stored(path, picked);
        }
        if (S.course !== course || control !== dialog) return;
        folder = picked;
        opened = Promise.resolve(picked);
        const connected = await H.connectBuildRequest(folder);
        if (control === dialog) show(connected ? 'connected' : 'busy');
      } catch (error) {
        console.warn('Build folder setup:', error);
        if (control === dialog) show('error');
      }
    };
    document.body.append(dialog);
    dialog.showModal();
  }
  async function refresh() {
    const current = ++generation;
    closeControl();
    if (!eligible()) return;
    const course = S.course;
    if (special()) announce('checking');
    try {
      folder = await (opened ??= stored(location.pathname));
      if (current !== generation || S.course !== course) return;
      if (!folder) {
        if (special()) show('unconfigured');
        return;
      }
      const permission = await folder.queryPermission(mode);
      if (current !== generation || S.course !== course) return;
      const connected = permission === 'granted' && await H.connectBuildRequest(folder);
      if (current === generation && special()) show(connected ? 'connected' : permission === 'granted' ? 'busy' : permission);
    } catch (error) {
      console.warn('Build folder status:', error);
      if (current === generation && special()) show('error');
    }
  }
  addEventListener('hashchange', refresh);
  addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !special()) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    exit();
  }, true);
  return { open() { opened = null; folder = null; refresh(); } };
})();
