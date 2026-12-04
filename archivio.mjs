import { addDefaultContexts, headsKey, initialRecords, mergeRecords, recordKey, recordKinds, revised } from './modello.mjs';

export function openArchive() {
  return new Promise((resolve, reject) => {
    const path = new URL('.', location.href).pathname;
    const request = indexedDB.open('gestione-personale:' + path, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('state');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function update(db, callback) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('state', 'readwrite');
    const storage = transaction.objectStore('state');
    const request = storage.get('archive');
    let result;
    let failure;
    request.onsuccess = () => {
      try {
        result = callback(request.result ?? {
          device: crypto.randomUUID(), archiveIds: [crypto.randomUUID()],
          pristine: true, records: initialRecords(),
        });
        const records = addDefaultContexts(result.records);
        if (records !== result.records) result = { ...result, records };
        storage.put(result, 'archive');
      } catch (error) {
        failure = error;
        transaction.abort();
      }
    };
    transaction.oncomplete = () => resolve(result);
    transaction.onabort = () => reject(failure || transaction.error || new Error('Salvataggio interrotto.'));
  });
}

export const load = db => update(db, state => state);

export function save(db, { kind, id, data, expected }) {
  return update(db, state => {
    const key = recordKey({ kind, id });
    const current = state.records.find(entry => recordKey(entry) === key);
    if (headsKey(current) !== expected) {
      throw new Error('Questa voce è cambiata in un’altra scheda. Riaprila per riprovare.');
    }
    const change = revised(current, kind, id, data, state.device);
    return { ...state, pristine: false, records: mergeRecords(state.records, [change]) };
  });
}

export function importArchive(db, file, allowForeign) {
  return update(db, state => {
    const shared = file.archiveIds.some(id => state.archiveIds.includes(id));
    if (!state.pristine && !shared && !allowForeign) {
      const error = new Error('Il file proviene da un archivio diverso. Vuoi unire i due archivi?');
      error.name = 'DifferentArchive';
      throw error;
    }
    const isFullBackup = recordKinds.every(kind => file.includedKinds.includes(kind));
    return {
      ...state, pristine: false,
      archiveIds: [...new Set([...(state.pristine ? [] : state.archiveIds), ...file.archiveIds])].sort(),
      records: mergeRecords(state.pristine && isFullBackup ? [] : state.records, file.records),
    };
  });
}
