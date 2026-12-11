export const version = 3;
export const lists = {
  inbox: 'Inbox', next: 'Next Actions', tickler: 'Tickler',
  waiting: 'Waiting For', someday: 'Someday',
};
export const dimensions = { context: 'Contesto', time: 'Tempo', energy: 'Energia' };
export const priorities = {
  P1: 'Importante · Urgente', P2: 'Importante · Non urgente',
  P3: 'Non importante · Urgente', P4: 'Non importante · Non urgente',
};
export const planningTags = { today: 'Today', thisWeek: 'This week' };
export const exportGroups = [
  ['Azioni', ['action']], ['Progetti', ['project']], ['Goal e cicli', ['goal', 'cycle']],
  ['Piano settimanale', ['plan']], ['Ruoli', ['role']], ['Visione e scopo', ['vision']],
  ['Configurazioni generali', ['category']],
];
export const recordKinds = exportGroups.flatMap(([, kinds]) => kinds);

const uuidPattern = '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
const id = { type: 'string', pattern: uuidPattern };
const optionalId = { anyOf: [id, { const: '' }] };
const planId = { type: 'string', pattern: '^plan:[0-9a-f-]{36}:[1-9][0-9]{0,5}:[0-9a-f-]{36}$' };
const date = { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$', format: 'date' };
const optionalDate = { anyOf: [date, { const: '' }] };
const timestamp = { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\.\\d{3}Z$', format: 'date-time' };
const short = { type: 'string', maxLength: 180 };
const title = { ...short, minLength: 1, pattern: '\\S' };
const memo = { type: 'string', maxLength: 12000 };
const flag = { type: 'boolean' };
const week = { type: 'integer', minimum: 1, maximum: 521775 };

function object(properties) {
  return { type: 'object', properties, required: Object.keys(properties), additionalProperties: false };
}
function array(items, extra = {}) {
  return { type: 'array', items, ...extra };
}

const payloads = {
  action: object({
    title, notes: memo, list: { enum: Object.keys(lists) },
    contexts: array(id, { uniqueItems: true }), time: optionalId, energy: optionalId,
    project: optionalId, goal: optionalId, ticklerOn: optionalDate, entity: short,
    followUpOn: optionalDate, completedOn: optionalDate,
  }),
  project: object({
    title, outcome: memo, role: optionalId, goal: optionalId, archived: flag,
    checklist: array(object({ id, title, done: flag })),
  }),
  role: object({ title, description: memo, archived: flag }),
  goal: object({
    title, cycle: id, role: optionalId, why: memo, baseline: memo, outcome: memo,
    measure: memo, tactics: memo, progress: memo, archived: flag,
  }),
  cycle: object({
    title: { type: 'string', pattern: '^[A-E][0-9]{2}$' }, start: date, end: date,
  }),
  vision: object({ purpose: memo, vision: memo }),
  category: object({ title, dimension: { enum: Object.keys(dimensions) }, archived: flag }),
  plan: object({ cycle: id, week, action: id }),
};
payloads.action.properties.priority = { enum: ['', ...Object.keys(priorities)] };
payloads.action.properties.tags = array({ enum: Object.keys(planningTags) }, { uniqueItems: true });
payloads.action.allOf = [
  { if: { properties: { list: { const: 'tickler' } } }, then: { properties: { ticklerOn: date } } },
  { if: { properties: { list: { const: 'waiting' } } }, then: { properties: { entity: title } } },
];

export const visionId = '00000000-0000-4000-8000-000000000001';
const seedDevice = '00000000-0000-4000-8000-000000000002';
const clock = {
  type: 'object', minProperties: 1, propertyNames: id,
  additionalProperties: { type: 'integer', minimum: 1, maximum: Number.MAX_SAFE_INTEGER },
};
const recordSchemas = Object.entries(payloads).map(([kind, data]) => object({
  kind: { const: kind }, id: kind === 'plan' ? planId : kind === 'vision' ? { const: visionId } : id,
  versions: array(object({
    clock, modifiedAt: timestamp, data: { anyOf: [data, { type: 'null' }] },
  }), { minItems: 1 }),
}));
const backup = object({
  format: { const: 'gestione-personale' }, schemaVersion: { const: version }, exportedAt: timestamp,
  archiveIds: array(id, { uniqueItems: true, minItems: 1 }),
  includedKinds: array({ enum: recordKinds }, { minItems: 1, uniqueItems: true }),
  records: array({ oneOf: recordSchemas }),
});

export const jsonSchema = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  title: 'Archivio Gestione Personale', ...backup,
};

export const dateFormatter = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
export function today() {
  const local = new Date();
  return [local.getFullYear(), local.getMonth() + 1, local.getDate()].map(part => String(part).padStart(2, '0')).join('-');
}
export function shiftDay(day, amount) {
  const value = new Date(day + 'T00:00:00Z');
  value.setUTCDate(value.getUTCDate() + amount);
  return value.toISOString().slice(0, 10);
}
export function monday(day) {
  return shiftDay(day, -((new Date(day + 'T00:00:00Z').getUTCDay() + 6) % 7));
}
export function displayDate(day) {
  return dateFormatter.format(new Date(day + 'T00:00:00Z'));
}
export function weekCount(cycle) {
  return Math.ceil(((Date.parse(cycle.end) - Date.parse(cycle.start)) / 86400000 + 1) / 7);
}
export function weekRange(cycle, number) {
  const start = shiftDay(cycle.start, (number - 1) * 7);
  const end = shiftDay(start, 6);
  return { start, end: end < cycle.end ? end : cycle.end };
}

export function newAction(name = '') {
  return {
    title: name, notes: '', list: 'inbox', contexts: [], time: '', energy: '', priority: '', tags: [],
    project: '', goal: '', ticklerOn: '', entity: '', followUpOn: '', completedOn: '',
  };
}

function check(schema, value, path) {
  const fail = () => { throw new Error('Valore non valido in ' + path + '.'); };
  if (schema.anyOf || schema.oneOf) {
    for (const option of schema.anyOf || schema.oneOf) {
      try { check(option, value, path); return; } catch { /* try alternative */ }
    }
    fail();
  }
  if ('const' in schema && value !== schema.const) fail();
  if (schema.enum && !schema.enum.includes(value)) fail();
  if (schema.type === 'null' && value !== null) fail();
  if (schema.type === 'boolean' && typeof value !== 'boolean') fail();
  if (schema.type === 'integer' && (!Number.isSafeInteger(value) || value < schema.minimum || value > schema.maximum)) fail();
  if (schema.type === 'string') {
    if (typeof value !== 'string' || value.length < schema.minLength || value.length > schema.maxLength) fail();
    if (schema.pattern && !new RegExp(schema.pattern, 'u').test(value)) fail();
    if (schema.format === 'date' && (!Number.isFinite(Date.parse(value)) || shiftDay(value, 0) !== value)) fail();
    if (schema.format === 'date-time' && (!Number.isFinite(Date.parse(value)) || new Date(value).toISOString() !== value)) fail();
  }
  if (schema.type === 'array') {
    if (!Array.isArray(value) || value.length < schema.minItems) fail();
    if (schema.uniqueItems && new Set(value).size !== value.length) fail();
    value.forEach((item, index) => check(schema.items, item, path + '[' + index + ']'));
  }
  if (schema.type === 'object') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) fail();
    for (const key of schema.required || []) {
      if (!Object.hasOwn(value, key)) throw new Error('Campo mancante ' + path + '.' + key + '.');
    }
    if (Object.keys(value).length < schema.minProperties) fail();
    for (const [key, item] of Object.entries(value)) {
      if (schema.propertyNames) check(schema.propertyNames, key, path + '.chiavi');
      const property = schema.properties && Object.hasOwn(schema.properties, key) ? schema.properties[key] : schema.additionalProperties;
      if (!property) fail();
      check(property, item, path + '.' + key);
    }
    for (const condition of schema.allOf || []) {
      try { check({ type: 'object', ...condition.if, additionalProperties: {} }, value, path); }
      catch { continue; }
      check({ type: 'object', ...condition.then, additionalProperties: {} }, value, path);
    }
  }
}

function dominates(a, b) {
  return Object.entries(b).every(([device, count]) => (a[device] || 0) >= count);
}
function sortedObject(value) {
  if (Array.isArray(value)) return value.map(sortedObject);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.keys(value).sort().map(key => [key, sortedObject(value[key])]));
}
const signature = value => JSON.stringify(sortedObject(value));
export const recordKey = record => record.kind + '/' + record.id;
export const headsKey = record => signature(record?.versions ?? []);
export const dataOf = record => record?.versions[0]?.data ?? null;
export const hasConflict = record => new Set(record.versions.map(head => signature(head.data))).size > 1;
export const planningId = (cycle, weekNumber, action) => 'plan:' + cycle + ':' + weekNumber + ':' + action;

function validateDomain(entry) {
  for (const { data } of entry.versions) {
    if (!data) continue;
    if (entry.kind === 'project' && new Set(data.checklist.map(step => step.id)).size !== data.checklist.length) {
      throw new Error('La checklist contiene identificativi duplicati.');
    }
    if (entry.kind === 'cycle' && data.start > data.end) {
      throw new Error('Le date del ciclo non sono valide.');
    }
    if (entry.kind === 'plan' && entry.id !== planningId(data.cycle, data.week, data.action)) {
      throw new Error('L’identificativo di una voce del piano non corrisponde al suo contenuto.');
    }
  }
}

export function normalizeRecordDefaults(records) {
  let migrated = false;
  const updated = records.map(record => {
    if (!['action', 'project'].includes(record?.kind) || !Array.isArray(record.versions)) return record;
    let changed = false;
    const versions = record.versions.map(head => {
      const data = head?.data;
      if (!data || typeof data !== 'object' || Array.isArray(data)) return head;
      if (record.kind === 'project') {
        if (Object.hasOwn(data, 'checklist')) return head;
        changed = true;
        return { ...head, data: { ...data, checklist: [] } };
      }
      if (Object.hasOwn(data, 'priority') && Object.hasOwn(data, 'tags')) return head;
      changed = true;
      return { ...head, data: { priority: '', tags: [], ...data } };
    });
    if (!changed) return record;
    migrated = true;
    return { ...record, versions };
  });
  return migrated ? updated : records;
}

export function parseBackup(source) {
  const file = JSON.parse(source);
  if (file?.format === 'gestione-personale') {
    if (file.schemaVersion === 1 && !Object.hasOwn(file, 'includedKinds')) {
      file.schemaVersion = version;
      file.includedKinds = [...recordKinds];
    } else if (file.schemaVersion === 2) {
      file.schemaVersion = version;
    } else if (file.schemaVersion !== version) {
      throw new Error('Versione del JSON non supportata.');
    }
    if (Array.isArray(file.records)) file.records = normalizeRecordDefaults(file.records);
  }
  check(backup, file, 'archivio');
  const keys = new Set();
  for (const entry of file.records) {
    if (!file.includedKinds.includes(entry.kind)) throw new Error('Il JSON contiene dati fuori dalla selezione dichiarata.');
    const key = recordKey(entry);
    if (keys.has(key)) throw new Error('L’archivio contiene un identificativo duplicato.');
    keys.add(key);
    validateDomain(entry);
    const normalized = mergeHeads([], entry.versions);
    if (normalized.length !== entry.versions.length) throw new Error('L’archivio include revisioni duplicate o superate.');
    entry.versions = normalized;
  }
  return file;
}

function mergeHeads(first, second) {
  const unique = new Map();
  for (const candidate of [...first, ...second]) {
    const key = signature(candidate.clock);
    const other = unique.get(key);
    if (other && signature(other) !== signature(candidate)) {
      throw new Error('Due versioni condividono la stessa revisione ma contengono dati diversi.');
    }
    unique.set(key, sortedObject(candidate));
  }
  const heads = [...unique.entries()].sort(([a], [b]) => a.localeCompare(b));
  return heads.filter(([, head], index) =>
    !heads.some(([, other], otherIndex) => index !== otherIndex && dominates(other.clock, head.clock))
  ).map(([, head]) => head);
}

export function mergeRecords(local, incoming) {
  const byKey = new Map(local.map(entry => [recordKey(entry), entry]));
  for (const entry of incoming) {
    const key = recordKey(entry);
    const current = byKey.get(key);
    byKey.set(key, { kind: entry.kind, id: entry.id, versions: mergeHeads(current?.versions ?? [], entry.versions) });
  }
  return [...byKey.values()].sort((a, b) => recordKey(a).localeCompare(recordKey(b)));
}

export function revisionClock(heads) {
  const ancestry = {};
  for (const head of heads) {
    for (const [replica, count] of Object.entries(head.clock)) {
      ancestry[replica] = Math.max(ancestry[replica] ?? 0, count);
    }
  }
  return ancestry;
}

export function revised(record, kind, key, data, device, modifiedAt = new Date().toISOString()) {
  const ancestry = revisionClock(record?.versions ?? []);
  ancestry[device] = (ancestry[device] ?? 0) + 1;
  const entry = { kind, id: key, versions: [sortedObject({ clock: ancestry, modifiedAt, data })] };
  check(recordSchemas[Object.keys(payloads).indexOf(kind)], entry, 'record');
  validateDomain(entry);
  return entry;
}

const defaultCategories = {
  context: ['Sera', 'Weekend', 'Casa', 'Ufficio', 'Viaggio'],
  time: ['15m', '1h', '4h', '1g'], energy: ['Bassa', 'Media', 'Alta'],
};
const categorySeeds = Object.entries(defaultCategories).flatMap(([dimension, names]) =>
  names.map(title => ({ title, dimension, archived: false }))
).map((data, index) => ({
  id: '00000000-0000-4000-8000-' + String(index + 100).padStart(12, '0'), data,
}));
// Gli ID dei valori della 1.1 restano invariati per preservare i riferimenti.
const extraContexts = ['PC', 'Telefono'].map((title, index) => ({
  id: '00000000-0000-4000-8000-' + String(index + 112).padStart(12, '0'),
  data: { title, dimension: 'context', archived: false },
}));
categorySeeds.push(...extraContexts);
const defaultPosition = new Map(categorySeeds.map(({ id }, index) => [id, index]));
const contextKey = title => title.trim().toLocaleLowerCase('it-IT');
const addedContextPositions = new Map(extraContexts.map(({ id, data }) => [contextKey(data.title), defaultPosition.get(id)]));

function seedCategory({ id, data }) {
  return revised(undefined, 'category', id, data, seedDevice, '2000-01-01T00:00:00.000Z');
}

export function initialRecords() {
  return categorySeeds.map(seedCategory);
}

export function addDefaultContexts(records) {
  const hasContext = ({ id, data }) => records.some(record => record.kind === 'category' && (
    record.id === id || record.versions.some(({ data: value }) =>
      value?.dimension === 'context' && contextKey(value.title) === contextKey(data.title))
  ));
  const missing = extraContexts.filter(entry => !hasContext(entry));
  return missing.length ? mergeRecords(records, missing.map(seedCategory)) : records;
}

export function contextAliases(categories) {
  // Due dispositivi possono avere sia il valore predefinito sia quello creato a mano.
  const aliases = new Map();
  for (const { id, data } of extraContexts) {
    const seed = categories.find(item => item.id === id && contextKey(item.title) === contextKey(data.title));
    if (!seed) continue;
    const custom = categories.filter(item => item.id !== id && item.dimension === 'context' &&
      contextKey(item.title) === contextKey(data.title));
    const replacement = custom.find(item => !item.archived) || custom[0];
    if (replacement) aliases.set(id, replacement.id);
  }
  return aliases;
}

// UUIDv7 conserva l’ordine di creazione anche dopo modifiche ed export.
const timedCategory = id => id[14] === '7';
export function newCategoryId(records) {
  let millis = Date.now();
  for (const { kind, id } of records) {
    if (kind === 'category' && timedCategory(id)) {
      millis = Math.max(millis, parseInt(id.slice(0, 13).replace('-', ''), 16) + 1);
    }
  }
  if (millis >= 2 ** 48) throw new Error('Impossibile ordinare i valori. Controlla la data del dispositivo.');
  const time = millis.toString(16).padStart(12, '0');
  return time.slice(0, 8) + '-' + time.slice(8) + '-7' + crypto.randomUUID().slice(15);
}
export function compareCategory(a, b, byTitle) {
  const position = item => defaultPosition.get(item.id) ??
    (item.dimension === 'context' ? addedContextPositions.get(contextKey(item.title)) : undefined) ?? Infinity;
  const first = position(a);
  const second = position(b);
  if (first !== second) return first - second;
  if (timedCategory(a.id) && timedCategory(b.id)) return a.id.localeCompare(b.id);
  if (timedCategory(a.id) !== timedCategory(b.id)) return timedCategory(a.id) ? 1 : -1;
  return byTitle(a, b) || a.id.localeCompare(b.id);
}

export function exportSnapshot(state, exportedAt = new Date().toISOString(), includedKinds = recordKinds, inboxOnly = false) {
  const selection = recordKinds.filter(kind => includedKinds.includes(kind));
  if (!inboxOnly && !selection.length) throw new Error('Seleziona almeno un tipo di dati da esportare.');
  const records = state.records.filter(record => {
    if (!inboxOnly) return selection.includes(record.kind);
    if (record.kind !== 'action') return false;
    const action = dataOf(record);
    return action?.list === 'inbox' && !action.completedOn && !hasConflict(record);
  });
  return {
    format: 'gestione-personale', schemaVersion: version, exportedAt,
    archiveIds: [...state.archiveIds].sort(), includedKinds: inboxOnly ? ['action'] : selection,
    records: mergeRecords([], records),
  };
}

export function serialize(state, exportedAt, includedKinds) {
  return JSON.stringify(exportSnapshot(state, exportedAt, includedKinds), null, 2);
}

export function collect(records, kind) {
  return records.filter(entry => entry.kind === kind && dataOf(entry) && !hasConflict(entry))
    .map(entry => ({ ...dataOf(entry), id: entry.id, record: entry }));
}

export function effectiveGoal(action, projects) {
  return action.goal || projects.find(project => project.id === action.project)?.goal || '';
}

export function actionInList(action, list, asOf) {
  return action.list === list || (list === 'inbox' && action.list === 'tickler' && action.ticklerOn <= asOf);
}
export function projectNext(actions, projectId) {
  return actions.filter(action => action.project === projectId && action.list === 'next' && !action.completedOn);
}
export function groupActions(actions, list) {
  const groups = new Map();
  for (const action of actions) {
    const label = list === 'tickler' ? monday(action.ticklerOn) : action.entity.trim().replace(/\s+/gu, ' ');
    const key = list === 'tickler' ? label : label.toLocaleLowerCase('it-IT');
    if (!groups.has(key)) groups.set(key, { label, actions: [] });
    groups.get(key).actions.push(action);
  }
  return [...groups.values()].sort((a, b) => a.label.localeCompare(b.label, 'it'));
}
