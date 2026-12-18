// The build saves a separate, recoverable copy. The original presentation stays open.
const buildRequest = (() => {
  const validId = /^[a-f0-9-]{36}$/;
  let active, revision = 0, changedAt = null;
  const names = new Set();
  function mark(index = S.cur) {
    if (!S.course) return;
    revision++;
    changedAt = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().replace('Z', '+09:00');
    if (!isDirty() && !S.commentChanged) {
      names.clear();
      return;
    }
    const slide = slides()[index];
    const name = slide?.querySelector('h1,h2,[data-slide-title]')?.textContent?.trim();
    names.add(name || slide?.id || String(index + 1));
  }
  function reset() {
    active = null;
    revision++;
    changedAt = null;
    names.clear();
  }
  async function read(dir, file) {
    try {
      const blob = await (await dir.getFileHandle(file)).getFile();
      if (blob.size < 131072) return JSON.parse(await blob.text());
    } catch (err) {
      if (err.name !== 'NotFoundError' && !(err instanceof SyntaxError)) throw err;
    }
    return null;
  }
  async function write(dir, file, value) {
    const handle = await dir.getFileHandle(file, { create: true });
    const writer = await handle.createWritable();
    try {
      await writer.write(value);
      await writer.close();
    } catch (err) {
      await writer.abort().catch(() => {});
      throw err;
    }
  }
  async function publish(run) {
    const count = isDirty() ? api.unsavedCount() : Number(Boolean(S.commentChanged));
    const state = JSON.stringify({ deck: run.deck, count, slides: count ? [...names] : [], changedAt,
      revision, saved: run.saved, response: run.response });
    if (active === run && state !== run.record) {
      await write(run.dir, run.prefix + '.status.json', state);
      run.record = state;
    }
  }
  async function tick(run) {
    const { dir, deck, prefix } = run;
    try {
      if (await dir.queryPermission({ mode: 'readwrite' }) !== 'granted') {
        if (active === run) {
          active = null;
          run.release?.();
        }
        return;
      }
      const request = await read(dir, prefix + '.request.json');
      if (active !== run) return;
      if (request?.deck === deck && validId.test(request.id) && request.id !== run.response?.id) {
        if (S.rendering || (S.opOpen && !S.editing)) return;
        finishText();
        if (request.applied && request.applied === run.saved?.file) run.saved = null;
        if (request.take && (isDirty() || S.commentChanged)) {
          const savedRevision = revision;
          const file = prefix + '.' + request.id + '.html';
          await write(dir, file, withComments(exportText()));
          if (active !== run) return;
          // If an edit arrived while the file was writing, the following request must capture it.
          run.saved = { file, snapshotRevision: savedRevision };
          await publish(run);
          if (active !== run) return;
          if (savedRevision === revision && !S.opOpen) {
            savedNow();
            ui().onSaved({ file, inPlace: true });
          }
        }
        run.response = { id: request.id, ...(request.take ? run.saved : null) };
      }
      await publish(run);
    } catch (err) {
      if (!run.error) console.warn('Build request folder:', err);
      run.error = err;
    } finally {
      if (active === run) setTimeout(() => tick(run), 1000);
    }
  }
  async function connect(dir) {
    if (!S.course || !navigator.locks || await dir.queryPermission({ mode: 'readwrite' }) !== 'granted') return false;
    if (active) return active.deck === S.name && await dir.isSameEntry(active.dir);
    const deck = S.name, course = S.course;
    const prefix = deck + '.build';
    return new Promise(resolve => {
      navigator.locks.request(prefix, { ifAvailable: true }, async lock => {
        if (!lock || S.course !== course || deck !== S.name) return resolve(false);
        const run = { dir, deck, prefix };
        active = run;
        // A newly connected tab must not carry out a request left by a previous tab.
        try {
          const old = await read(dir, prefix + '.request.json');
          const state = await read(dir, prefix + '.status.json');
          const file = state?.saved?.file;
          if (state?.deck === deck && typeof file === 'string' && file.startsWith(prefix + '.')
            && validId.test(file.slice(prefix.length + 1, -5)) && file.endsWith('.html')) run.saved = state.saved;
          if (old?.id) run.response = { id: old.id, expired: true };
        } catch (err) {
          if (active === run) active = null;
          console.warn('Build request folder:', err);
          return resolve(false);
        }
        const released = new Promise(release => { run.release = release; });
        resolve(active === run);
        if (active !== run) return;
        tick(run);
        await released;
      }).catch(() => resolve(false));
    });
  }
  return { mark, connect, clearNames() { if (!isDirty() && !S.commentChanged) names.clear(); },
    close() { active?.release?.(); reset(); } };
})();
api.connectBuildRequest = buildRequest.connect;
api.markBuildEdit = buildRequest.mark;
api.clearBuildEditNames = buildRequest.clearNames;
