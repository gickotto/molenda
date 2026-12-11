import {
  addDefaultContexts, headsKey, initialRecords, mergeRecords, normalizeRecordDefaults, recordKey, recordKinds,
  revised, revisionClock,
} from './modello.mjs';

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
        const stored = request.result ?? {
          device: crypto.randomUUID(), archiveIds: [crypto.randomUUID()],
          pristine: true, records: initialRecords(),
        };
        const migrated = normalizeRecordDefaults(stored.records);
        result = callback(migrated === stored.records ? stored : { ...stored, records: migrated });
        if (!result.suppressDefaultContexts) {
          const records = addDefaultContexts(result.records);
          if (records !== result.records) result = { ...result, records };
        }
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
    const removed = state.transferred?.[key];
    const ancestry = removed ? { versions: [...(current?.versions ?? []), removed] } : current;
    const change = revised(ancestry, kind, id, data, state.device);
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
    const incoming = file.records.map(record => {
      const tombstones = state.transferred?.[recordKey(record)]?.tombstones;
      return tombstones?.length ? mergeRecords([{ ...record, versions: tombstones }], [record])[0] : record;
    });
    return {
      ...state, pristine: false,
      archiveIds: [...new Set([...(state.pristine ? [] : state.archiveIds), ...file.archiveIds])].sort(),
      records: mergeRecords(state.pristine && isFullBackup ? [] : state.records, incoming),
    };
  });
}

export async function removeExported(db, snapshot) {
  const exported = new Map(snapshot.records.map(record => [recordKey(record), headsKey(record)]));
  let removed = 0;
  const state = await update(db, state => {
    const transferred = { ...state.transferred };
    let suppressDefaultContexts = state.suppressDefaultContexts;
    const records = state.records.filter(record => {
      const key = recordKey(record);
      if (exported.get(key) !== headsKey(record)) return true;

      const previous = transferred[key];
      const versions = [...(previous?.tombstones ?? []), ...record.versions.filter(head => head.data === null)];
      // I dati vengono rimossi. I contatori e le cancellazioni pregresse preservano la storia delle revisioni.
      transferred[key] = {
        clock: revisionClock(previous ? [...record.versions, previous] : record.versions),
        tombstones: versions.length ? mergeRecords([], [{ ...record, versions }])[0].versions : [],
      };
      if (record.kind === 'category') suppressDefaultContexts = true;
      removed += 1;
      return false;
    });
    return removed ? { ...state, pristine: false, records, transferred, suppressDefaultContexts } : state;
  });
  return { state, removed };
}
