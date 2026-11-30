// One loaded value per key, shared by every caller on this server instance.
//
// The api function serves many requests at once. Without this, each caller
// that needs a big file (the scoreboard snapshot, every full poem) loads and
// unpacks its own copy, so a few at once can run the instance out of memory
// (2026-11-20 OOMs). Callers asking for the same key while a load is running
// wait for that load; once loaded, the value is reused until the key changes
// or it is older than maxAgeMs.
export function createSharedLoad({ maxAgeMs = Infinity, now = () => Date.now() } = {}) {
  let loaded = null; // { key, value, loadedAtMs }
  let pending = null; // { key, promise }

  return {
    async get(key, load) {
      if (loaded && loaded.key === key && (now() - loaded.loadedAtMs) < maxAgeMs) return loaded.value;
      if (pending && pending.key === key) return pending.promise;
      const promise = Promise.resolve().then(load);
      pending = { key, promise };
      try {
        const value = await promise;
        loaded = { key, value, loadedAtMs: now() };
        return value;
      } finally {
        if (pending && pending.promise === promise) pending = null;
      }
    },
    clear() {
      loaded = null;
      pending = null;
    },
  };
}

// Requests asking for exactly the same thing while one is still being worked
// out share that one result instead of each starting their own. Nothing is
// kept once the work finishes.
export function createInFlightShare() {
  const running = new Map();
  return (key, work) => {
    if (running.has(key)) return running.get(key);
    const promise = Promise.resolve().then(work).finally(() => running.delete(key));
    running.set(key, promise);
    return promise;
  };
}
