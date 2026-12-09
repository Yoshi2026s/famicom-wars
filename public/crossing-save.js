const crossingSaveKey = 'famicom-wars:crossing-save';
const crossingSaveVersion = 1;

function createCrossingSave(getStorage, key = crossingSaveKey) {
  let knownSave;
  let status = 'ready';

  return {
    get status() { return status; },
    get hasSave() { return knownSave != null; },
    load(restore) {
      try {
        knownSave = getStorage().getItem(key);
      } catch {
        status = 'unavailable';
        return null;
      }
      if (knownSave === null) return null;
      try {
        const data = JSON.parse(knownSave);
        if (data?.version === crossingSaveVersion) {
          const game = restore(data.state);
          if (game) {
            status = 'restored';
            return game;
          }
        }
      } catch {
        // Keep the existing save intact if it cannot be understood.
      }
      status = 'unreadable';
      return null;
    },
    noticeChange(event) {
      if ((event.key !== key && event.key !== null) || status === 'changed-elsewhere') return false;
      try {
        const storage = getStorage();
        // Read the current value in case a queued notification describes an older write.
        if (event.storageArea !== storage || storage.getItem(key) === (knownSave ?? null)) return false;
        status = 'changed-elsewhere';
        return true;
      } catch {
        return false;
      }
    },
    // Lets a new match replace a save that could not be read.
    discardUnreadable() {
      if (status === 'unreadable') status = 'ready';
    },
    write(state) {
      if (status === 'unreadable' || status === 'changed-elsewhere') return false;
      try {
        const storage = getStorage();
        const current = storage.getItem(key);
        if (current !== (knownSave ?? null)) {
          status = 'changed-elsewhere';
          return false;
        }
        const data = JSON.stringify({version: crossingSaveVersion, state});
        if (data !== current) {
          storage.setItem(key, data);
          const written = storage.getItem(key);
          if (written !== data) {
            status = written === current ? 'unavailable' : 'changed-elsewhere';
            return false;
          }
          knownSave = data;
          status = 'saved';
        } else if (status === 'unavailable') status = 'saved';
        return true;
      } catch {
        status = 'unavailable';
        return false;
      }
    },
  };
}

if (typeof module !== 'undefined') module.exports = {createCrossingSave, crossingSaveKey};
