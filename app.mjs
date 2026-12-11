import {
  actionInList, collect, compareCategory, contextAliases, dataOf, dimensions, displayDate, effectiveGoal, exportGroups, exportSnapshot, groupActions, hasConflict,
  headsKey, lists, newAction, newCategoryId, parseBackup, planningId, planningTags, priorities, projectNext, recordKinds, shiftDay,
  today, visionId, weekCount, weekRange,
} from './modello.mjs';
import { importArchive, load, openArchive, removeExported, save } from './archivio.mjs';

const $ = selector => document.querySelector(selector);
const view = $('#view');
const dialog = $('#dialog');
const collator = new Intl.Collator('it-IT', { numeric: true, sensitivity: 'base' });
const sections = [
  ['inbox', 'Inbox'], ['next', 'Next Actions'], ['tickler', 'Tickler'],
  ['waiting', 'Waiting For'], ['someday', 'Someday'], ['projects', 'Projects'],
  ['roles', 'Roles'], ['goals', 'Goals'], ['vision', 'Vision & Purpose'],
  ['settings', 'Impostazioni'], ['archive', 'Archivio JSON'],
];
const mobileLabels = { inbox: 'Inbox', next: 'Azioni', tickler: 'Tickler', waiting: 'Attese', projects: 'Progetti' };
const iconPaths = {
  inbox: '<path d="M5 5h14l2 9v5H3v-5l2-9Z"/><path d="M3 14h5l2 2h4l2-2h5"/>',
  next: '<circle cx="12" cy="12" r="8.5"/><path d="m8 12 2.5 2.5L16 9"/>',
  tickler: '<rect x="4" y="6" width="16" height="14" rx="3"/><path d="M8 4v4m8-4v4M4 10h16m-12 5h3m3 0h2"/>',
  waiting: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  someday: '<path d="M20 15.5v3a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-3m1-7h14m-12-4h10M4 12h16"/>',
  projects: '<rect x="4" y="7" width="16" height="13" rx="2.5"/><path d="M8.5 7V5.5A1.5 1.5 0 0 1 10 4h4a1.5 1.5 0 0 1 1.5 1.5V7M4 12h16M10 12v2h4v-2"/>',
  roles: '<circle cx="12" cy="8" r="3.2"/><path d="M5 19v-1a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v1"/>',
  goals: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><path d="M12 12 20 4"/>',
  vision: '<path d="M3 12s3.2-6 9-6 9 6 9 6-3.2 6-9 6-9-6-9-6Z"/><circle cx="12" cy="12" r="2.3"/>',
  settings: '<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2.3"/><circle cx="15" cy="17" r="2.3"/>',
  archive: '<path d="m7 3-4 4 4 4M3 7h16m-2 6 4 4-4 4m4-4H5"/>',
  filter: '<path d="M4 6h16M7 12h10m-7 6h4"/>',
  add: '<path d="M12 5v14M5 12h14"/>',
};
const icon = key => '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" ' +
  'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + iconPaths[key] + '</svg>';
const goalFields = {
  why: 'Perché raggiungere questo obiettivo?',
  baseline: 'Qual è la situazione attuale?',
  outcome: 'Quale situazione concreta voglio raggiungere in questo ciclo?',
  measure: 'Come saprò oggettivamente di aver raggiunto l’obiettivo?',
  tactics: 'Quali azioni sotto il mio controllo hanno più probabilità di produrre il risultato?',
};
const labels = {
  action: 'Azione', project: 'Progetto', role: 'Ruolo', goal: 'Obiettivo',
  cycle: 'Ciclo', category: 'Valore', vision: 'Vision & Purpose', plan: 'Impegno settimanale',
};
const blank = {
  project: { title: '', outcome: '', role: '', goal: '', archived: false, checklist: [] },
  role: { title: '', description: '', archived: false },
  goal: { title: '', cycle: '', role: '', why: '', baseline: '', outcome: '', measure: '', tactics: '', progress: '', archived: false },
  cycle: { title: '', start: '', end: '' },
  category: { title: '', dimension: 'context', archived: false },
  vision: { purpose: '', vision: '' },
};
const ui = { section: 'inbox', detail: '', completed: false, archived: false, filters: {}, filtersExpanded: false, planningFilter: '', unclassified: false, cycle: '', week: 0 };
let db;
let state;
let model;
let categoryAliases = new Map();
let formSession;
let pendingTransfer;
let feedbackTimer;
let renderedToday;
let completedProject = '';
const channel = 'BroadcastChannel' in window ? new BroadcastChannel('gestione-personale:' + new URL('.', location.href).pathname) : null;

function escape(value) {
  return String(value ?? '').replace(/[&<>"']/gu, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}
const e = escape;
const byTitle = (a, b) => collator.compare(a.title ?? '', b.title ?? '');
const get = (kind, id) => state.records.find(record => record.kind === kind && record.id === id);
const items = kind => model[kind] ?? [];
const visibleCategoryId = id => categoryAliases.get(id) ?? id;
const named = (kind, id) => items(kind).find(item => item.id === (kind === 'category' ? visibleCategoryId(id) : id))?.title;
const openActions = actions => actions.filter(action => ui.completed || !action.completedOn);
const active = records => records.filter(item => ui.archived || !item.archived);
const cmd = (name, label, attrs = '', style = '') => '<button type="button" class="' + style + '" data-command="' + name + '" ' + attrs + '>' + label + '</button>';
const idAttr = id => 'data-id="' + e(id) + '"';
const kindAttr = kind => 'data-kind="' + kind + '"';
const editButton = (kind, id, label = 'Modifica') => cmd('edit', label, kindAttr(kind) + ' ' + idAttr(id), 'quiet');
const empty = text => '<p class="empty">' + e(text) + '</p>';
const tag = (text, style = '') => '<span class="tag ' + style + '">' + e(text) + '</span>';
const paragraph = text => '<p class="note">' + e(text || '—') + '</p>';
const option = (value, label, selected) => '<option value="' + e(value) + '"' + (value === selected ? ' selected' : '') + '>' + e(label) + '</option>';

function notify(message, error = false) {
  const box = $('#feedback');
  clearTimeout(feedbackTimer);
  box.textContent = message;
  box.className = 'visible' + (error ? ' error' : '');
  feedbackTimer = setTimeout(() => { box.className = ''; }, error ? 8500 : 3500);
}
function report(error) { notify(error.message || String(error), true); }

function renderNav(entries, inboxCount, compact = false) {
  return entries.map(([key, title]) =>
    '<button type="button" class="nav-item' + (ui.section === key ? ' current' : '') + '" data-command="navigate" data-id="' + key + '"' +
    (ui.section === key ? ' aria-current="page"' : '') + ' aria-label="' + e(title) + '">' +
    '<span class="nav-icon">' + icon(key) +
    (compact && key === 'inbox' && inboxCount ? '<span class="nav-dot" aria-hidden="true"></span>' : '') + '</span>' +
    '<span>' + e(compact ? mobileLabels[key] : title) + '</span>' +
    (!compact && key === 'inbox' && inboxCount ? '<span class="nav-count" aria-hidden="true">' + inboxCount + '</span>' : '') + '</button>'
  ).join('');
}

function render() {
  renderedToday = today();
  model = Object.fromEntries(Object.keys(labels).map(kind => [kind, collect(state.records, kind).sort(
    kind === 'category' ? (a, b) => compareCategory(a, b, byTitle) : byTitle
  )]));
  categoryAliases = contextAliases(model.category);
  model.category = model.category.filter(item => !categoryAliases.has(item.id));
  ui.filters.context = visibleCategoryId(ui.filters.context);
  document.body.dataset.section = ui.section;
  const inboxCount = model.action.filter(action => !action.completedOn && actionInList(action, 'inbox', renderedToday)).length;
  $('#nav').innerHTML = renderNav(sections, inboxCount);
  $('#mobile-nav').innerHTML = renderNav(sections.filter(([key]) => Object.hasOwn(mobileLabels, key)), inboxCount, true);
  $('#more-nav').innerHTML = renderNav(sections.filter(([key]) => !Object.hasOwn(mobileLabels, key)), inboxCount);
  $('#more').classList.toggle('has-current', !Object.hasOwn(mobileLabels, ui.section));
  const conflicts = state.records.filter(hasConflict);
  $('#banner').innerHTML = conflicts.length && ui.section !== 'archive'
    ? '<div class="notice">' + conflicts.length + ' ' + (conflicts.length === 1 ? 'conflitto da risolvere' : 'conflitti da risolvere') +
      cmd('navigate', 'Apri archivio JSON', idAttr('archive'), 'quiet') + '</div>' : '';
  let html;
  if (Object.hasOwn(lists, ui.section)) html = renderList(ui.section);
  else if (ui.section === 'projects') html = renderProjects();
  else if (ui.section === 'roles') html = renderRoles();
  else if (ui.section === 'goals') html = renderGoals();
  else if (ui.section === 'vision') html = renderVision();
  else if (ui.section === 'settings') html = renderSettings();
  else html = renderArchive(conflicts);
  const lastProject = ui.section === 'next' && items('project').find(item => item.id === completedProject && !item.archived);
  view.innerHTML = (lastProject ? '<div class="notice checklist-review">Next action completata · ' +
    e(lastProject.title) + cmd('related', 'Apri progetto e checklist', 'data-section="projects" ' + idAttr(lastProject.id), 'quiet') +
    cmd('checklist-dismiss', '×', 'aria-label="Chiudi suggerimento"', 'quiet') + '</div>' : '') + html;
}

function heading(title, description = '', controls = '', parent = '') {
  const repeatsNavigation = !ui.detail && Object.hasOwn(mobileLabels, ui.section) &&
    sections.some(([key, label]) => key === ui.section && title === label);
  return (parent ? cmd('back', '← ' + e(parent), '', 'back') : '') +
    '<div class="heading' + (repeatsNavigation ? ' compact-heading' : '') + '"><div class="heading-title"><h1 tabindex="-1">' + e(title) + '</h1>' +
    (description ? '<p>' + e(description) + '</p>' : '') + '</div>' +
    (controls ? '<div class="controls">' + controls + '</div>' : '') + '</div>';
}
const toggle = (id, label, checked) => '<label class="toggle"><input id="' + id + '" type="checkbox"' + (checked ? ' checked' : '') + '>' + label + '</label>';
function categoryOptions(dimension, current, includeArchived = false) {
  return items('category').filter(item => item.dimension === dimension && (includeArchived || !item.archived || item.id === current));
}
function selectOptions(records, current, placeholder) {
  return option('', placeholder, current) + records.map(item => option(item.id, item.title + (item.archived ? ' (archiviato)' : ''), current)).join('') +
    (current && !records.some(item => item.id === current) ? option(current, 'Voce non disponibile', current) : '');
}
function filters() {
  return '<div id="action-filters" class="filters' + (ui.filtersExpanded ? ' expanded' : '') + '">' + Object.entries(dimensions).map(([key, label]) => {
    const current = ui.filters[key] || '';
    return '<label>' + label + '<select data-filter="' + key + '">' +
      selectOptions(categoryOptions(key, current, true), current, 'Qualsiasi') + '</select></label>';
  }).join('') + '</div>';
}
function quickCapture() {
  return '<form id="quick" class="quick"><label class="visually-hidden" for="quick-title">Nuova azione</label>' +
    '<input id="quick-title" name="title" placeholder="Nuova azione…" required maxlength="180">' +
    '<button class="primary compact-icon" aria-label="Aggiungi in Inbox">' + icon('add') +
    '<span class="button-label">Aggiungi</span></button></form>';
}

function row(action, { inProject = false, inTickler = false, inWaiting = false, inNext = false } = {}) {
  const { id } = action;
  const project = inProject ? '' : named('project', action.project);
  const goal = named('goal', effectiveGoal(action, items('project')));
  const selectedCategories = new Set([...action.contexts, action.time, action.energy].map(visibleCategoryId));
  const categories = Object.keys(dimensions).flatMap(dimension =>
    categoryOptions(dimension, '', true).filter(category => selectedCategories.has(category.id)).map(category => category.title)
  );
  const source = inProject ? tag(lists[action.list], action.list === 'next' ? 'positive' : '') : '';
  const review = action.list === 'tickler' && action.ticklerOn <= renderedToday && !action.completedOn ? tag('Da rivedere', 'warning') : '';
  const dates = [
    inTickler ? 'Ripresa ' + displayDate(action.ticklerOn) : '',
    inWaiting && action.followUpOn ? 'Sollecito ' + displayDate(action.followUpOn) : '',
    action.completedOn ? 'Completata ' + displayDate(action.completedOn) : '',
  ].filter(Boolean);
  return '<li class="action ' + (action.completedOn ? 'done' : '') + '">' +
    cmd('complete', '<span class="check-mark" aria-hidden="true">' + (action.completedOn ? '✓' : '') + '</span>', idAttr(id) +
      ' aria-pressed="' + Boolean(action.completedOn) + '"' +
      ' title="' + (action.completedOn ? 'Riapri azione' : 'Completa azione') + '" aria-label="' +
      e((action.completedOn ? 'Riapri ' : 'Completa ') + action.title) + '"', 'check') +
    '<div class="action-body">' + cmd('edit', e(action.title), kindAttr('action') + ' ' + idAttr(id), 'action-title') +
    '<div class="row-tags">' + source + review + [...categories, goal].filter(Boolean).map(text => tag(text)).join('') +
    (project ? cmd('related', e(project), 'data-section="projects" ' + idAttr(action.project), 'tag project-link') : '') + '</div>' +
    (dates.length ? '<div class="row-date">' + dates.map(e).join(' · ') + '</div>' : '') + '</div>' +
    (inNext ? planningControls(action) : '') +
    (inProject && !action.completedOn && action.list !== 'next'
      ? cmd('promote', 'Rendi next action', idAttr(id), 'quiet promote') : '') + '</li>';
}
function actionRows(actions, options) {
  return actions.length ? '<ul class="actions">' + actions.map(action => row(action, options)).join('') + '</ul>' : empty('Nessuna azione da mostrare.');
}

function priorityOptions(selected, withDescriptions = false) {
  return option('', withDescriptions ? 'Da classificare' : 'P—', selected) +
    Object.entries(priorities).map(([key, description]) =>
      option(key, withDescriptions ? key + ' · ' + description : key, selected)
    ).join('');
}

function planningControls(action) {
  const toggles = Object.entries(planningTags).map(([key, label]) => {
    const assigned = Boolean(action.tags?.includes(key));
    return cmd('planning-tag', label, idAttr(action.id) + ' data-tag="' + key +
      '" aria-pressed="' + assigned + '" aria-label="' + e(label + ' · ' + action.title) + '"', 'planning-tag');
  }).join('');
  return '<div class="planning-controls">' + toggles +
    '<select data-action-priority="' + e(action.id) + '" aria-label="' + e('Priorità · ' + action.title) +
    '">' + priorityOptions(action.priority ?? '') + '</select></div>';
}

function nextGroups(actions) {
  const unclassified = actions.filter(action => !action.priority);
  const scope = [['', 'Tutte'], ...Object.entries(planningTags)].map(([key, label]) =>
    cmd('planning-filter', label, 'data-tag="' + key + '" aria-pressed="' + (ui.planningFilter === key) + '"', 'planning-filter')
  ).join('');
  const review = unclassified.length || ui.unclassified
    ? cmd('unclassified', ui.unclassified ? '← Priorità P1–P4' : 'Da classificare (' + unclassified.length + ')',
      'aria-pressed="' + ui.unclassified + '"', 'quiet review-priority') : '';
  const toolbar = '<div class="next-toolbar"><div class="planning-filters" role="group" aria-label="Filtra per tag">' + scope +
    '</div>' + review + '</div>';
  if (ui.unclassified) {
    return toolbar + '<section class="priority-section"><h2>Da classificare</h2>' +
      actionRows(unclassified, { inNext: true }) + '</section>';
  }
  return toolbar + Object.entries(priorities).map(([priority, description]) => {
    const matches = actions.filter(action => action.priority === priority);
    return '<section class="priority-section"><div class="group-title"><h2><span class="priority-code ' +
      priority.toLowerCase() + '">' + priority + '</span><span class="priority-description">' + e(description) +
      '</span></h2>' + tag(matches.length) + '</div>' +
      (matches.length ? actionRows(matches, { inNext: true }) : '') + '</section>';
  }).join('');
}

function renderList(list) {
  const filtered = openActions(items('action').filter(action => actionInList(action, list, renderedToday)))
    .filter(action => list !== 'next' || (
      (!ui.planningFilter || action.tags?.includes(ui.planningFilter)) &&
      Object.entries(ui.filters).every(([key, value]) =>
        !value || (key === 'context' ? action.contexts.some(id => visibleCategoryId(id) === value) : action[key] === value))
    ));
  const newButton = list === 'inbox' ? '' : cmd('edit', icon('add') + '<span class="button-label">Nuova azione</span>',
    kindAttr('action') + ' data-list="' + list + '" aria-label="Nuova azione"', 'secondary compact-icon');
  const filterCount = Object.values(ui.filters).filter(Boolean).length;
  const filterButton = list === 'next' ? cmd('filters', icon('filter') + (filterCount ? '<span>' + filterCount + '</span>' : ''),
    'aria-controls="action-filters" aria-label="Filtri' + (filterCount ? ', attivi: ' + filterCount : '') + '" aria-expanded="' + ui.filtersExpanded + '"',
    'secondary mobile-filter compact-icon') : '';
  const showDone = toggle('completed', 'Completate', ui.completed);
  const top = heading(lists[list], '', list === 'inbox' ? '' : filterButton + showDone + newButton);
  if (list === 'tickler' || list === 'waiting') {
    const groups = groupActions(filtered, list);
    return top + (groups.length ? groups.map(({ label, actions }) => {
      const title = list === 'tickler' ? displayDate(label) + ' – ' + displayDate(shiftDay(label, 6)) : label;
      const dateField = list === 'tickler' ? 'ticklerOn' : 'followUpOn';
      actions.sort((a, b) => (a[dateField] || '9999').localeCompare(b[dateField] || '9999') || byTitle(a, b));
      return '<section class="group"><div class="group-title"><h2>' + e(title) + '</h2>' + tag(actions.length) + '</div>' +
        actionRows(actions, { inTickler: list === 'tickler', inWaiting: list === 'waiting' }) + '</section>';
    }).join('') : empty(list === 'tickler' ? 'Nessuna azione programmata nel Tickler.' : 'Nessuna azione in attesa.'));
  }
  if (list === 'next') return top + filters() + nextGroups(filtered);
  return top + (list === 'inbox' ? '<div class="inbox-tools">' + quickCapture() + showDone + '</div>' : '') + actionRows(filtered);
}

function cards(records, kind, describe) {
  if (!records.length) return empty('Nessuna voce da mostrare.');
  return '<div class="cards">' + records.map(item => {
    const { note, badge = '' } = describe(item);
    return '<article class="card"><div class="card-top">' +
      cmd('detail', e(item.title), idAttr(item.id), 'card-title') + badge +
      '</div>' + (note ? paragraph(note) : '') +
      (item.archived ? '<div class="row-tags">' + tag('Archiviato') + '</div>' : '') + '</article>';
  }).join('') + '</div>';
}
function detailFields(fields) {
  return '<dl class="detail-grid">' + fields.map(([label, value]) =>
    '<div><dt>' + e(label) + '</dt><dd>' + paragraph(value) + '</dd></div>').join('') + '</dl>';
}
function subsection(title, html) {
  return '<section class="subsection"><h2>' + e(title) + '</h2>' + html + '</section>';
}
function renderProjects() {
  const project = items('project').find(item => item.id === ui.detail);
  if (!project) {
    return heading('Projects', '',
      cmd('edit', '+ Nuovo progetto', kindAttr('project'), 'primary') + toggle('archived', 'Mostra archiviati', ui.archived)) +
      cards(active(items('project')), 'project', item => {
        const count = projectNext(items('action'), item.id).length;
        return { note: item.outcome, badge: item.archived ? '' : count ? tag(count + (count === 1 ? ' next action' : ' next actions'), 'positive') : tag('Senza next action', 'warning') };
      });
  }
  const actions = items('action').filter(action => action.project === project.id);
  const next = projectNext(actions, project.id);
  return heading(project.title, project.archived ? 'Progetto archiviato' : '', editButton('project', project.id) +
    cmd('edit', '+ Aggiungi azione', kindAttr('action') + ' data-project="' + e(project.id) + '"', 'primary'), 'Projects') +
    (!project.archived && !next.length ? '<div class="notice">Questo progetto è senza next action.</div>' : '') +
    detailFields([['Risultato atteso', project.outcome], ['Ruolo', named('role', project.role)], ['Goal', named('goal', project.goal)]]) +
    '<div class="group-title spaced"><h2>Azioni del progetto</h2>' + toggle('completed', 'Completate', ui.completed) + '</div>' +
    actionRows(openActions(actions).sort((a, b) => Number(b.list === 'next') - Number(a.list === 'next') || byTitle(a, b)), { inProject: true }) + renderChecklist(project);
}
function renderChecklist(project) {
  const steps = project.checklist;
  const done = steps.filter(step => step.done).length;
  const attrs = 'data-project="' + e(project.id) + '"';
  const rows = steps.map((step, index) => {
    const stepAttrs = attrs + ' ' + idAttr(step.id);
    return '<li class="checklist-step' + (step.done ? ' done' : '') + '">' +
      cmd('checklist-toggle', '<span class="step-square" aria-hidden="true">' + (step.done ? '✓' : '') + '</span>',
        stepAttrs + ' aria-pressed="' + step.done + '" aria-label="' + e((step.done ? 'Riapri step ' : 'Completa step ') + step.title) + '"', 'check') +
      '<div class="checklist-body">' +
        cmd('checklist-edit', e(step.title), stepAttrs + ' aria-label="' + e('Modifica step ' + step.title) + '"', 'action-title') +
      '</div><div class="checklist-controls">' +
      (!step.done && !project.archived ? cmd('checklist-action', 'Crea next action', stepAttrs + ' aria-label="' + e('Crea next action: ' + step.title) + '"', 'secondary') : '') +
      cmd('checklist-up', '↑', stepAttrs + ' aria-label="' + e('Sposta su: ' + step.title) + '"' + (index === 0 ? ' disabled' : ''), 'quiet step-move') +
      cmd('checklist-down', '↓', stepAttrs + ' aria-label="' + e('Sposta giù: ' + step.title) + '"' + (index === steps.length - 1 ? ' disabled' : ''), 'quiet step-move') +
      '</div></li>';
  }).join('');
  return '<section class="subsection checklist" aria-labelledby="checklist-heading">' +
    '<div class="group-title"><h2 id="checklist-heading">Checklist ' + tag(done + '/' + steps.length) + '</h2>' +
    cmd('checklist-add', '+ Aggiungi step', attrs, 'secondary') + '</div>' +
    '<p class="muted checklist-help">Step di pianificazione del progetto, separati dalle azioni. Scegli quali trasformare in Next Actions e spunta gli step quando li ritieni conclusi.</p>' +
    (rows ? '<ul class="actions checklist-list">' + rows + '</ul>' : empty('Nessuno step pianificato. Aggiungi uno o più step per orientare le prossime azioni.')) + '</section>';
}
function related(records, section) {
  return records.length ? '<ul class="related">' + records.map(item =>
    '<li>' + cmd('related', e(item.title), 'data-section="' + section + '" ' + idAttr(item.id), 'quiet') + '</li>').join('') + '</ul>' :
    empty('Nessun collegamento.');
}
function renderRoles() {
  const role = items('role').find(item => item.id === ui.detail);
  if (!role) {
    return heading('Roles', '',
      cmd('edit', '+ Nuovo ruolo', kindAttr('role'), 'primary') + toggle('archived', 'Mostra archiviati', ui.archived)) +
      cards(active(items('role')), 'role', item => ({ note: item.description }));
  }
  return heading(role.title, role.archived ? 'Ruolo archiviato' : '', editButton('role', role.id), 'Roles') +
    detailFields([['Responsabilità', role.description]]) +
    subsection('Progetti', related(items('project').filter(item => item.role === role.id), 'projects')) +
    subsection('Goal', related(items('goal').filter(item => item.role === role.id), 'goals'));
}
function selectedCycle() {
  const cycles = items('cycle');
  return cycles.find(item => item.id === ui.cycle) ??
    cycles.find(item => item.start <= renderedToday && renderedToday <= item.end) ??
    [...cycles].sort((a, b) => b.start.localeCompare(a.start))[0];
}
function renderGoals() {
  const goal = items('goal').find(item => item.id === ui.detail);
  if (goal) {
    return heading(goal.title, [named('cycle', goal.cycle), named('role', goal.role), goal.archived ? 'Archiviato' : ''].filter(Boolean).join(' · '),
      editButton('goal', goal.id) + cmd('edit', '+ Aggiungi azione', kindAttr('action') + ' data-goal="' + e(goal.id) + '"', 'primary'), 'Goals') +
      detailFields([...Object.entries(goalFields).map(([key, label]) => [label, goal[key]]), ['Avanzamento del risultato', goal.progress]]) +
      subsection('Progetti collegati', related(items('project').filter(item => item.goal === goal.id), 'projects')) +
      '<div class="group-title spaced"><h2>Azioni collegate</h2>' + toggle('completed', 'Completate', ui.completed) + '</div>' +
      actionRows(openActions(items('action').filter(action => effectiveGoal(action, items('project')) === goal.id)));
  }
  const cycle = selectedCycle();
  const top = heading('Goals', '',
    cmd('edit', '+ Nuovo ciclo', kindAttr('cycle'), 'secondary') + (cycle
      ? cmd('edit', '+ Nuovo goal', kindAttr('goal') + ' data-cycle="' + e(cycle.id) + '"', 'primary') : ''));
  if (!cycle) return top + empty('Crea un ciclo per aggiungere il tuo primo goal. Usa un codice come A27.');
  const selection = '<div class="toolbar"><label>Ciclo<select id="cycle-select">' + [...items('cycle')].sort((a, b) => b.start.localeCompare(a.start))
    .map(item => option(item.id, item.title + ' · ' + displayDate(item.start) + ' – ' + displayDate(item.end), cycle.id)).join('') +
    '</select></label>' + editButton('cycle', cycle.id, 'Modifica ciclo') + toggle('archived', 'Mostra archiviati', ui.archived) + '</div>';
  const allGoals = items('goal').filter(item => item.cycle === cycle.id);
  return top + selection + cards(active(allGoals), 'goal', item => ({ note: item.outcome, badge: named('role', item.role) ? tag(named('role', item.role)) : '' })) +
    renderPlan(cycle, allGoals);
}
function renderPlan(cycle, goals) {
  const weeks = weekCount(cycle);
  const current = Math.floor((Date.parse(renderedToday) - Date.parse(cycle.start)) / (86400000 * 7)) + 1;
  const selected = Math.min(weeks, Math.max(1, ui.week || current));
  const { start, end } = weekRange(cycle, selected);
  const actions = items('action');
  const entries = items('plan').filter(item => item.cycle === cycle.id && item.week === selected);
  const options = actions.filter(action => !action.completedOn && action.list === 'next' &&
    goals.some(goal => !goal.archived && goal.id === effectiveGoal(action, items('project'))) && !entries.some(entry => entry.action === action.id));
  const done = entries.filter(entry => {
    const action = actions.find(item => item.id === entry.action);
    return action?.completedOn >= start && action.completedOn <= end;
  }).length;
  const score = entries.length ? Math.round(done / entries.length * 100) : 0;
  return '<section class="plan"><div class="group-title"><h2>Piano settimanale</h2>' +
    tag(done + ' / ' + entries.length + ' completate in settimana' + (entries.length ? ' · ' + score + '%' : ''), 'positive') + '</div>' +
    (entries.length ? '<progress aria-label="Esecuzione settimanale" max="' + entries.length + '" value="' + done + '"></progress>' : '') +
    '<div class="toolbar"><label>Settimana' + (weeks <= 53 ? '<select id="week-select">' +
    Array.from({ length: weeks }, (_, index) => option(index + 1, 'Settimana ' + (index + 1), selected)).join('') +
    '</select>' : '<input type="number" id="week-select" min="1" max="' + weeks + '" value="' + selected + '">') +
    '</label><span class="muted">' + e(displayDate(start) + ' – ' + displayDate(end)) + '</span></div>' +
    (entries.length ? '<ul class="actions">' + entries.map(entry => {
      const action = actions.find(item => item.id === entry.action);
      return '<li class="plan-row">' + (action ? cmd('edit', e(action.title), kindAttr('action') + ' ' + idAttr(action.id), 'action-title') : '<span>Azione non disponibile</span>') +
        (action?.completedOn ? tag('Completata ' + displayDate(action.completedOn), 'positive') : '') +
        cmd('unplan', 'Rimuovi dal piano', idAttr(entry.id), 'quiet') + '</li>';
    }).join('') + '</ul>' : empty('Nessuna azione pianificata per questa settimana.')) +
    (options.length ? '<form id="plan-form" class="toolbar" data-cycle="' + e(cycle.id) + '" data-week="' + selected + '">' +
      '<label>Azione da pianificare<select name="action" required>' + selectOptions(options, '', 'Scegli una next action') +
      '</select></label><button class="secondary">Aggiungi al piano</button></form>' :
      (entries.length ? '' : '<p class="muted">Collega una next action a un goal attivo di questo ciclo per pianificarla.</p>')) + '</section>';
}
function renderVision() {
  const vision = items('vision')[0];
  return heading('Vision & Purpose', '',
    editButton('vision', visionId)) +
    detailFields([['Scopo', vision?.purpose], ['Visione', vision?.vision]]);
}
function renderSettings() {
  return heading('Impostazioni') +
    Object.entries(dimensions).map(([dimension, label]) => '<section class="group">' +
      '<div class="group-title"><h2>' + label + '</h2>' +
      cmd('edit', '+ Aggiungi valore', kindAttr('category') + ' data-dimension="' + dimension + '"', 'secondary') + '</div>' +
      '<div class="value-list">' + items('category').filter(item => item.dimension === dimension).map(item =>
        editButton('category', item.id, e(item.title) + (item.archived ? ' (archiviato)' : ''))).join('') +
      '</div></section>').join('');
}
function renderArchive(conflicts) {
  return heading('Archivio JSON') +
    '<div class="archive-panel"><div class="controls">' + cmd('export', 'Esporta JSON', '', 'primary') + cmd('import', 'Importa e unisci', '', 'secondary') + '</div></div>' +
    (conflicts.length ? subsection('Conflitti da risolvere', '<ul class="actions">' + conflicts.map(record => {
      const first = record.versions.find(head => head.data)?.data;
      return '<li class="plan-row"><span>' + e(labels[record.kind] + (first?.title ? ' · ' + first.title : '')) +
        '</span>' + cmd('conflict', 'Confronta versioni', kindAttr(record.kind) + ' ' + idAttr(record.id), 'secondary') + '</li>';
    }).join('') + '</ul>') : '');
}

function field(name, label, value, { type = 'text', required = false, extra = '' } = {}) {
  const max = type === 'text' ? ' maxlength="180"' : '';
  return '<label>' + e(label) + '<input name="' + name + '" type="' + type + '" value="' + e(value) + '"' +
    max + (required ? ' required' : '') + ' ' + extra + '></label>';
}
function note(name, label, value) {
  return '<label>' + e(label) + '<textarea name="' + name + '" maxlength="12000" rows="3">' + e(value) + '</textarea></label>';
}
function picker(name, label, options, required = false) {
  return '<label>' + e(label) + '<select name="' + name + '"' + (required ? ' required' : '') + '>' + options + '</select></label>';
}
function reference(name, label, kind, value, placeholder = 'Nessuno', required = false) {
  let records = items(kind).filter(item => !item.archived || item.id === value);
  if (kind === 'goal') records = records.map(item => ({
    ...item, title: [item.title, named('cycle', item.cycle)].filter(Boolean).join(' · '),
  }));
  return picker(name, label, selectOptions(records, value, placeholder), required);
}
const archivedField = record => '<label class="toggle"><input type="checkbox" name="archived"' +
  (record.archived ? ' checked' : '') + '>Archiviato</label>';

function edit(kind, key, defaults = {}) {
  const recordId = key || (kind === 'vision' ? visionId : kind === 'category' ? newCategoryId(state.records) : crypto.randomUUID());
  const record = get(kind, recordId);
  if (record && hasConflict(record)) {
    conflict(kind, recordId);
    return;
  }
  const existing = dataOf(record);
  const data = { ...(kind === 'action' ? newAction() : blank[kind]), ...(existing || defaults) };
  let fields;
  if (kind === 'action') {
    const entities = [...new Set(items('action').map(action => action.entity).filter(Boolean))].sort(collator.compare);
    const selectedContexts = new Set(data.contexts.map(visibleCategoryId));
    const contexts = items('category').filter(item => item.dimension === 'context' && (!item.archived || selectedContexts.has(item.id)));
    fields = field('title', 'Azione', data.title, { required: true }) + note('notes', 'Note', data.notes) +
      '<div class="form-grid">' + picker('list', 'Lista', Object.entries(lists).map(([list, label]) => option(list, label, data.list)).join('')) +
      reference('project', 'Progetto', 'project', data.project) + reference('goal', 'Goal diretto', 'goal', data.goal, 'Nessun goal') + '</div>' +
      '<div data-list-fields="next" class="form-grid">' + picker('priority', 'Priorità', priorityOptions(data.priority, true)) +
      '<fieldset><legend>Tag</legend><div class="value-list">' +
      Object.entries(planningTags).map(([key, label]) =>
        '<label class="toggle"><input type="checkbox" name="tags" value="' + key + '"' +
        (data.tags.includes(key) ? ' checked' : '') + '>' + label + '</label>').join('') + '</div></fieldset></div>' +
      '<div data-list-fields="tickler">' + field('ticklerOn', 'Data di ripresa', data.ticklerOn, { type: 'date' }) + '</div>' +
      '<div data-list-fields="waiting" class="form-grid">' +
      field('entity', 'Persona, team o fornitore', data.entity, { extra: 'list="entities"' }) +
      '<datalist id="entities">' + entities.map(name => option(name, name)).join('') + '</datalist>' +
      field('followUpOn', 'Data di sollecito', data.followUpOn, { type: 'date' }) + '</div>' +
      '<fieldset><legend>Contesto</legend><div class="value-list">' +
      contexts.map(item => '<label class="toggle"><input type="checkbox" name="contexts" value="' + e(item.id) + '"' +
        (selectedContexts.has(item.id) ? ' checked' : '') + '>' + e(item.title) + '</label>').join('') + '</div></fieldset>' +
      '<div class="form-grid">' + ['time', 'energy'].map(dimension =>
        picker(dimension, dimensions[dimension], selectOptions(categoryOptions(dimension, data[dimension]), data[dimension], 'Non specificato'))).join('') + '</div>';
  } else if (kind === 'project') {
    fields = field('title', 'Nome del progetto', data.title, { required: true }) + note('outcome', 'Risultato atteso', data.outcome) +
      '<div class="form-grid">' + reference('role', 'Ruolo', 'role', data.role) + reference('goal', 'Goal', 'goal', data.goal) + '</div>' + archivedField(data);
  } else if (kind === 'role') {
    fields = field('title', 'Nome del ruolo', data.title, { required: true }) + note('description', 'Responsabilità', data.description) + archivedField(data);
  } else if (kind === 'goal') {
    fields = field('title', 'Nome dell’obiettivo', data.title, { required: true }) +
      '<div class="form-grid">' + reference('cycle', 'Ciclo', 'cycle', data.cycle, 'Scegli un ciclo', true) + reference('role', 'Ruolo', 'role', data.role) + '</div>' +
      Object.entries(goalFields).map(([name, label]) => note(name, label, data[name])).join('') +
      note('progress', 'Avanzamento del risultato', data.progress) + archivedField(data);
  } else if (kind === 'cycle') {
    fields = field('title', 'Codice del ciclo', data.title, { required: true, extra: 'pattern="[A-Ea-e][0-9]{2}" placeholder="A27" autocapitalize="characters"' }) +
      '<div class="form-grid">' + field('start', 'Inizio', data.start, { type: 'date', required: true }) +
      field('end', 'Fine', data.end, { type: 'date', required: true }) + '</div>';
  } else if (kind === 'vision') {
    fields = note('purpose', 'Scopo', data.purpose) + note('vision', 'Visione', data.vision);
  } else if (kind === 'category') {
    fields = field('title', dimensions[data.dimension], data.title, { required: true }) + archivedField(data);
  }
  formSession = { kind, id: recordId, initial: data, expected: headsKey(record) };
  $('#dialog-content').innerHTML = '<div class="dialog-heading"><h2 id="dialog-title">' +
    e(kind === 'vision' || existing ? labels[kind] : 'Crea ' + labels[kind].toLocaleLowerCase('it-IT')) + '</h2>' +
    cmd('cancel', '×', 'aria-label="Chiudi"', 'quiet close') + '</div>' +
    '<form id="edit-form">' + fields + '<p id="form-error" class="form-error" role="alert"></p>' +
    '<div class="dialog-footer">' + (kind === 'action' && existing ? cmd('delete', 'Elimina azione', '', 'danger') : '') +
    cmd('cancel', 'Annulla', '', 'quiet') + '<button class="primary">Salva</button></div></form>';
  const form = $('#edit-form');
  if (kind === 'action') showActionFields(form);
  if (!dialog.open) dialog.showModal();
  form.querySelector('input:not([type=hidden]), textarea')?.focus();
}

function checklistProject(projectId) {
  const record = get('project', projectId);
  if (!record || !dataOf(record) || hasConflict(record)) throw new Error('Il progetto è cambiato. Riaprilo e risolvi eventuali conflitti.');
  return record;
}
function checklistEditor(projectId, stepId = '') {
  const record = checklistProject(projectId);
  const initial = dataOf(record);
  const step = initial.checklist.find(item => item.id === stepId);
  if (stepId && !step) throw new Error('Lo step non è più disponibile.');
  formSession = { kind: 'project', id: projectId, initial, expected: headsKey(record), stepId };
  $('#dialog-content').innerHTML = '<div class="dialog-heading"><h2 id="dialog-title">' +
    (step ? 'Modifica step' : 'Aggiungi step alla checklist') + '</h2>' +
    cmd('cancel', '×', 'aria-label="Chiudi"', 'quiet close') + '</div>' +
    '<form id="checklist-form">' +
    (step ? field('title', 'Step', step.title, { required: true }) :
      '<label>Uno step per riga<textarea name="steps" rows="6" maxlength="12000" required placeholder="Definire il risultato atteso…"></textarea></label>') +
    '<p id="checklist-error" class="form-error" role="alert"></p>' +
    '<div class="dialog-footer">' + (step ? cmd('checklist-delete', 'Elimina step', '', 'danger') : '') +
    cmd('cancel', 'Annulla', '', 'quiet') + '<button class="primary">Salva</button></div></form>';
  if (!dialog.open) dialog.showModal();
  $('#checklist-form input, #checklist-form textarea')?.focus();
}
async function saveChecklistEditor(form) {
  const { id, expected, initial, stepId } = formSession;
  const values = new FormData(form);
  const titles = stepId ? [values.get('title').trim()] :
    values.get('steps').split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  if (!titles.length || titles.some(title => !title || title.length > 180)) {
    throw new Error('Inserisci almeno uno step, da 1 a 180 caratteri per riga.');
  }
  const checklist = stepId ? initial.checklist.map(step => step.id === stepId ? { ...step, title: titles[0] } : step) :
    [...initial.checklist, ...titles.map(title => ({ id: crypto.randomUUID(), title, done: false }))];
  await commit({ kind: 'project', id, expected, data: { ...initial, checklist } }, 'Checklist aggiornata.');
  dialog.close();
}
async function changeChecklist(projectId, stepId, operation) {
  const record = checklistProject(projectId);
  const data = dataOf(record);
  const checklist = [...data.checklist];
  const index = checklist.findIndex(step => step.id === stepId);
  if (index < 0) throw new Error('Lo step non è più disponibile.');
  if (operation === 'toggle') checklist[index] = { ...checklist[index], done: !checklist[index].done };
  else {
    const target = index + (operation === 'up' ? -1 : 1);
    if (target < 0 || target >= checklist.length) return;
    [checklist[index], checklist[target]] = [checklist[target], checklist[index]];
  }
  await commit(changeFor(record, { ...data, checklist }));
  const command = 'checklist-' + operation;
  const selector = '[data-command="' + command + '"][data-id="' + stepId + '"]';
  (view.querySelector(selector + ':not(:disabled)') ||
    view.querySelector('[data-command="checklist-edit"][data-id="' + stepId + '"]'))?.focus({ preventScroll: true });
}

function showActionFields(form) {
  const list = form.elements.list.value;
  form.querySelectorAll('[data-list-fields]').forEach(section => {
    section.hidden = section.dataset.listFields !== list;
    for (const input of section.querySelectorAll('input, select')) input.disabled = section.hidden;
  });
  form.elements.ticklerOn.required = list === 'tickler';
  form.elements.entity.required = list === 'waiting';
  describeGoalInheritance(form);
}

function describeGoalInheritance(form) {
  const goal = named('goal', items('project').find(item => item.id === form.elements.project.value)?.goal);
  form.elements.goal.options[0].textContent = goal ? 'Eredita: ' + goal : 'Nessun goal';
}

function conflict(kind, key) {
  const record = get(kind, key);
  if (!record || !hasConflict(record)) return;
  formSession = { kind, id: key, expected: headsKey(record), versions: record.versions };
  const names = {
    title: 'Titolo', notes: 'Note', list: 'Lista', contexts: 'Contesti', time: 'Tempo', energy: 'Energia',
    priority: 'Priorità', tags: 'Tag',
    project: 'Progetto', goal: 'Goal', ticklerOn: 'Data di ripresa', entity: 'In attesa da',
    followUpOn: 'Sollecito', completedOn: 'Completamento', role: 'Ruolo', outcome: 'Risultato',
    cycle: 'Ciclo', why: 'Perché', baseline: 'Situazione attuale', measure: 'Misura', tactics: 'Azioni sotto controllo',
    progress: 'Avanzamento', archived: 'Archiviato', start: 'Inizio', end: 'Fine', purpose: 'Scopo', vision: 'Visione',
    dimension: 'Categoria', description: 'Descrizione', week: 'Settimana', action: 'Azione', checklist: 'Checklist',
  };
  const referent = { time: 'category', energy: 'category', project: 'project', goal: 'goal', role: 'role', cycle: 'cycle', action: 'action' };
  const diff = new Set(Object.keys(names).filter(field =>
    new Set(record.versions.map(head => JSON.stringify(head.data?.[field]))).size > 1));
  function displayValue(field, value) {
    if (field === 'list') return lists[value];
    if (field === 'tags') return value.map(key => planningTags[key]).join(', ');
    if (field === 'checklist') return value.map(step => (step.done ? '☑ ' : '☐ ') + step.title).join('\n') || 'Nessuno step';
    if (Array.isArray(value)) return value.map(id => named('category', id) || 'Valore non disponibile').join(', ');
    if (referent[field] && value) return named(referent[field], value) || 'Voce non disponibile';
    if (typeof value === 'boolean') return value ? 'Sì' : 'No';
    return value;
  }
  const versions = record.versions.map((head, index) => {
    const display = head.data ? detailFields(Object.entries(head.data).filter(([field]) =>
      field === 'title' || diff.has(field)).map(([field, value]) => [names[field] || field, displayValue(field, value)])) : paragraph('Voce eliminata');
    const changed = new Date(head.modifiedAt).toLocaleString('it-IT', { dateStyle: 'medium', timeStyle: 'short' });
    return '<article class="card"><h3>Versione ' + (index + 1) + '</h3><p class="muted">' + e(changed) + '</p>' + display +
      cmd('resolve', head.data ? 'Mantieni questa versione' : 'Mantieni l’eliminazione', 'data-index="' + index + '"', 'secondary') + '</article>';
  });
  $('#dialog-content').innerHTML = '<div class="dialog-heading"><h2 id="dialog-title">Conflitto · ' + e(labels[kind]) + '</h2>' +
    cmd('cancel', '×', 'aria-label="Chiudi"', 'quiet close') + '</div>' +
    '<p>Scegli la versione da mantenere. Il prossimo export includerà la risoluzione.</p><div class="conflicts">' +
    versions.join('') + '</div>';
  if (!dialog.open) dialog.showModal();
}

async function commit(change, message) {
  state = await save(db, change);
  channel?.postMessage('changed');
  render();
  if (message) notify(message);
}
function changeFor(record, value) {
  return { kind: record.kind, id: record.id, expected: headsKey(record), data: value };
}

async function handleEdit(form) {
  const { kind, id, initial, expected } = formSession;
  const values = new FormData(form);
  const data = { ...initial };
  for (const key of Object.keys(initial)) {
    if (key === 'contexts' || key === 'tags' || key === 'dimension' || key === 'completedOn') continue;
    if (key === 'archived') data.archived = values.has('archived');
    else if (values.has(key)) data[key] = values.get(key).trim();
  }
  if (kind === 'action') {
    const availableContexts = new Set([...form.querySelectorAll('[name=contexts]')].map(input => input.value));
    data.contexts = [...new Set([...values.getAll('contexts'), ...initial.contexts.filter(id =>
      !availableContexts.has(visibleCategoryId(id)))])].sort();
    if (data.list === 'next') data.tags = values.getAll('tags');
  }
  if (kind === 'cycle') {
    data.title = data.title.toUpperCase();
    if (items('cycle').some(item => item.id !== id && item.title === data.title)) throw new Error('Esiste già un ciclo con questo codice.');
    if (data.end < data.start) throw new Error('La fine del ciclo deve essere successiva o uguale all’inizio.');
    const weeks = weekCount(data);
    if (items('plan').some(item => item.cycle === id && (item.week > weeks || data.start !== initial.start))) {
      throw new Error('Il ciclo ha già un piano. Mantieni la data di inizio e includi le settimane pianificate.');
    }
  }
  if (kind === 'category' && items('category').some(item => item.id !== id && item.dimension === data.dimension &&
    collator.compare(item.title, data.title) === 0)) throw new Error('Esiste già un valore con questo nome.');
  await commit({ kind, id, expected, data }, 'Salvato.');
  if (kind === 'cycle' && ui.section === 'goals') {
    ui.cycle = id;
    ui.week = 0;
    render();
  }
  dialog.close();
}

function go(section, id = '') {
  $('#more').open = false;
  completedProject = '';
  ui.section = section;
  ui.detail = id;
  ui.completed = false;
  ui.archived = false;
  render();
  view.querySelector('h1')?.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}
function chooseExport() {
  $('#dialog-content').innerHTML = '<div class="dialog-heading"><h2 id="dialog-title">Esporta JSON</h2>' +
    cmd('cancel', '×', 'aria-label="Chiudi"', 'quiet close') + '</div>' +
    '<form id="export-form"><fieldset><legend>Modalità</legend><div class="value-list">' +
    '<label class="toggle"><input type="radio" name="export-mode" value="selection" checked>Per tipo di dato</label>' +
    '<label class="toggle"><input type="radio" name="export-mode" value="inbox">Solo Inbox</label></div></fieldset>' +
    '<fieldset id="export-selection"><legend>Dati da includere</legend>' +
    '<label class="toggle export-all"><input id="export-all" type="checkbox" checked>Backup completo</label>' +
    '<div class="export-options">' + exportGroups.map(([label, kinds], index) =>
      '<label class="toggle"><input name="export-group" type="checkbox" value="' + index + '" checked>' + e(label) + '</label>'
    ).join('') + '</div></fieldset>' +
    '<label class="toggle"><input name="remove-exported" type="checkbox">Rimuovi da questo dispositivo dopo l’esportazione</label>' +
    '<p id="export-error" class="form-error" role="alert"></p>' +
    '<div class="dialog-footer">' + cmd('cancel', 'Annulla', '', 'quiet') +
    '<button class="primary">Scarica JSON</button></div></form>';
  dialog.showModal();
}

function confirmTransfer(snapshot, filename) {
  pendingTransfer = snapshot;
  const count = snapshot.records.length;
  const summary = count === 1 ? '1 voce esportata' : count + ' voci esportate';
  $('#dialog-content').innerHTML = '<div class="dialog-heading"><h2 id="dialog-title">Rimuovi le voci esportate?</h2>' +
    cmd('cancel', '×', 'aria-label="Chiudi"', 'quiet close') + '</div>' +
    '<p>Verifica di aver salvato <strong>' + e(filename) + '</strong> (' + summary + ').</p>' +
    '<p>La rimozione vale solo per questo dispositivo. Le voci modificate dopo l’esportazione restano qui.</p>' +
    '<div class="dialog-footer">' + cmd('cancel', 'Mantieni le voci', '', 'secondary') +
    cmd('remove-exported', 'Rimuovi da qui', '', 'danger') + '</div>';
  $('#dialog-content .dialog-footer [data-command="cancel"]').focus();
}

async function changeAction(id, change, message = '') {
  const record = get('action', id);
  const data = dataOf(record);
  if (!data || hasConflict(record)) throw new Error('L’azione è cambiata. Aggiorna la vista e riprova.');
  await commit(changeFor(record, { ...data, ...change(data) }), message);
}

async function downloadExport(form, values) {
  const inboxOnly = values.get('export-mode') === 'inbox';
  const selection = values.getAll('export-group').flatMap(index => exportGroups[Number(index)][1]);
  const archive = await load(db);
  if (!form.isConnected || !dialog.open) return;
  const stamp = new Date().toISOString();
  const snapshot = exportSnapshot(archive, stamp, selection, inboxOnly);
  if (inboxOnly && !snapshot.records.length) throw new Error('Non ci sono azioni aperte da esportare in Inbox.');
  const label = inboxOnly ? 'inbox-' : selection.length === recordKinds.length ? '' : 'parziale-';
  const filename = 'gestione-personale-' + label + stamp.replace(/[:.]/gu, '-') + '.json';
  const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  if (values.has('remove-exported') && snapshot.records.length) confirmTransfer(snapshot, filename);
  else dialog.close();
}
async function runCommand(button) {
  const { command, id, kind, project = '', goal = '', list = 'inbox', cycle = '', dimension = 'context' } = button.dataset;
  if (!state && command !== 'cancel') return;
  switch (command) {
    case 'navigate': go(id); break;
    case 'detail': go(ui.section, id); break;
    case 'related': go(button.dataset.section, id); break;
    case 'back': go(ui.section); break;
    case 'filters':
      ui.filtersExpanded = !ui.filtersExpanded;
      render();
      view.querySelector('[data-command="filters"]')?.focus();
      break;
    case 'capture': go('inbox'); $('#quick-title')?.focus(); break;
    case 'edit': {
      const defaults = kind === 'action' ? { project, goal, list } : kind === 'goal' ? { cycle } : kind === 'category' ? { dimension } : {};
      edit(kind, id, defaults);
      break;
    }
    case 'checklist-add': checklistEditor(project); break;
    case 'checklist-edit': checklistEditor(project, id); break;
    case 'checklist-toggle': await changeChecklist(project, id, 'toggle'); break;
    case 'checklist-up': await changeChecklist(project, id, 'up'); break;
    case 'checklist-down': await changeChecklist(project, id, 'down'); break;
    case 'checklist-delete': {
      const { id: projectId, initial, expected, stepId } = formSession;
      if (confirm('Eliminare questo step dalla checklist? Le azioni già create non verranno modificate.')) {
        await commit({ kind: 'project', id: projectId, expected,
          data: { ...initial, checklist: initial.checklist.filter(step => step.id !== stepId) } }, 'Step eliminato.');
        dialog.close();
      }
      break;
    }
    case 'checklist-action': {
      const data = dataOf(checklistProject(project));
      const step = data.checklist.find(item => item.id === id);
      if (!step || step.done || data.archived) throw new Error('Lo step non è disponibile per una nuova azione.');
      edit('action', undefined, { title: step.title, project, list: 'next' });
      break;
    }
    case 'cancel': dialog.close(); break;
    case 'planning-filter':
      ui.planningFilter = button.dataset.tag;
      render();
      view.querySelector('[data-command="planning-filter"][aria-pressed="true"]')?.focus({ preventScroll: true });
      break;
    case 'unclassified':
      ui.unclassified = !ui.unclassified;
      render();
      (view.querySelector('.review-priority') || view.querySelector('h1'))?.focus({ preventScroll: true });
      break;
    case 'planning-tag': {
      const key = button.dataset.tag;
      await changeAction(id, data => ({
        tags: Object.keys(planningTags).filter(tag => tag === key ? !data.tags?.includes(tag) : data.tags?.includes(tag)),
      }));
      (view.querySelector('[data-command="planning-tag"][data-id="' + id + '"][data-tag="' + key + '"]') ||
        view.querySelector('.planning-filter[aria-pressed="true"]'))?.focus({ preventScroll: true });
      break;
    }
    case 'checklist-dismiss': completedProject = ''; render(); break;
    case 'complete': {
      const action = dataOf(get('action', id));
      await changeAction(id, data => ({ completedOn: data.completedOn ? '' : today() }));
      if (ui.section === 'next' && action?.list === 'next') {
        completedProject = action.completedOn ? '' : action.project;
        render();
      }
      (view.querySelector('[data-command="complete"][data-id="' + id + '"]') ||
        view.querySelector('#completed') || view.querySelector('h1'))?.focus({ preventScroll: true });
      break;
    }
    case 'promote':
      await changeAction(id, () => ({ list: 'next' }), 'Azione aggiunta a Next Actions.');
      break;
    case 'delete':
      if (confirm('Eliminare questa azione? La cancellazione sarà propagata ai prossimi import.')) {
        await commit({ ...formSession, data: null }, 'Azione eliminata.');
        dialog.close();
      }
      break;
    case 'unplan': {
      const record = get('plan', id);
      if (record && !hasConflict(record)) await commit(changeFor(record, null), 'Azione rimossa dal piano.');
      break;
    }
    case 'export': chooseExport(); break;
    case 'remove-exported': {
      const snapshot = pendingTransfer;
      if (!snapshot) return;
      const { state: updated, removed } = await removeExported(db, snapshot);
      state = updated;
      if (removed) channel?.postMessage('changed');
      if (dialog.open) dialog.close();
      render();
      const summary = removed === 1 ? '1 voce rimossa da questo dispositivo.' : removed + ' voci rimosse da questo dispositivo.';
      notify(summary + (removed < snapshot.records.length ? ' Le altre voci sono cambiate o erano già state rimosse.' : ''));
      break;
    }
    case 'import': $('#import-file').click(); break;
    case 'conflict': conflict(kind, id); break;
    case 'resolve': {
      const chosen = formSession.versions[Number(button.dataset.index)];
      await commit({ ...formSession, data: chosen.data }, 'Conflitto risolto.');
      dialog.close();
      break;
    }
  }
}
document.addEventListener('keydown', event => {
  const menu = $('#more');
  if (event.key === 'Escape' && menu.open && !dialog.open) {
    menu.open = false;
    menu.querySelector('summary').focus();
  }
});
document.addEventListener('click', event => {
  const menu = $('#more');
  if (menu.open && !menu.contains(event.target)) menu.open = false;
  const button = event.target.closest('button[data-command]');
  if (!button) return;
  button.disabled = true;
  runCommand(button).catch(report).finally(() => { button.disabled = false; });
});
dialog.addEventListener('close', () => { if (!dialog.open) pendingTransfer = undefined; });
document.addEventListener('submit', event => {
  const form = event.target;
  if (!['quick', 'edit-form', 'plan-form', 'export-form', 'checklist-form'].includes(form.id)) return;
  event.preventDefault();
  const submit = form.querySelector('button:not([type=button])');
  if (submit?.disabled) return;
  if (submit) submit.disabled = true;
  const run = async () => {
    if (form.id === 'checklist-form') {
      $('#checklist-error').textContent = '';
      await saveChecklistEditor(form);
      return;
    }
    if (form.id === 'edit-form') {
      $('#form-error').textContent = '';
      await handleEdit(form);
      return;
    }
    const values = new FormData(form);
    if (form.id === 'export-form') {
      $('#export-error').textContent = '';
      await downloadExport(form, values);
      return;
    }
    if (form.id === 'quick') {
      const title = values.get('title').trim();
      if (!title) throw new Error('Scrivi un titolo per la nuova azione.');
      await commit({ kind: 'action', id: crypto.randomUUID(), expected: headsKey(), data: newAction(title) }, 'Aggiunta in Inbox.');
      $('#quick-title')?.focus();
    } else {
      const { cycle, week } = form.dataset;
      const data = { cycle, week: Number(week), action: values.get('action') };
      const id = planningId(cycle, data.week, data.action);
      const record = get('plan', id);
      if (record && hasConflict(record)) throw new Error('Risolvi il conflitto di questo impegno in Archivio JSON.');
      await commit({ kind: 'plan', id, data, expected: headsKey(record) }, 'Aggiunta al piano settimanale.');
    }
  };
  run().catch(error => {
    if (form.id === 'edit-form' && $('#form-error')) $('#form-error').textContent = error.message;
    else if (form.id === 'checklist-form' && $('#checklist-error')) $('#checklist-error').textContent = error.message;
    else if (form.id === 'export-form' && $('#export-error')) $('#export-error').textContent = error.message;
    else report(error);
  }).finally(() => { if (submit) submit.disabled = false; });
});
document.addEventListener('change', event => {
  const element = event.target;
  if (element.form?.id === 'export-form') {
    if (element.name === 'export-mode') {
      $('#export-selection').disabled = element.value === 'inbox';
      return;
    }
    const all = $('#export-all');
    const boxes = [...element.form.querySelectorAll('[name="export-group"]')];
    if (element === all) boxes.forEach(box => { box.checked = all.checked; });
    const checked = boxes.filter(box => box.checked).length;
    all.checked = checked === boxes.length;
    all.indeterminate = checked > 0 && !all.checked;
    return;
  }
  if (element.dataset.actionPriority) {
    const id = element.dataset.actionPriority;
    element.disabled = true;
    changeAction(id, () => ({ priority: element.value }))
      .then(() => (view.querySelector('[data-action-priority="' + id + '"]') ||
        view.querySelector('.review-priority') || view.querySelector('h1'))?.focus({ preventScroll: true }))
      .catch(error => { render(); report(error); });
    return;
  }
  if (element.id === 'completed') ui.completed = element.checked;
  else if (element.id === 'archived') ui.archived = element.checked;
  else if (element.id === 'cycle-select') { ui.cycle = element.value; ui.week = 0; }
  else if (element.id === 'week-select') ui.week = Number(element.value);
  else if (element.dataset.filter) ui.filters[element.dataset.filter] = element.value;
  else if (element.form?.id === 'edit-form' && element.name === 'list') { showActionFields(element.form); return; }
  else if (element.form?.id === 'edit-form' && element.name === 'project') { describeGoalInheritance(element.form); return; }
  else if (element.form?.id === 'edit-form' && element.name === 'start' && formSession.kind === 'cycle') {
    if (element.value && !element.form.elements.end.value && !/^e/iu.test(element.form.elements.title.value)) {
      element.form.elements.end.value = shiftDay(element.value, 83);
    }
    return;
  } else return;
  render();
  if (element.id) document.getElementById(element.id)?.focus();
  if (element.dataset.filter) view.querySelector('[data-filter="' + element.dataset.filter + '"]')?.focus();
});
$('#import-file').addEventListener('change', async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  try {
    const incoming = parseBackup(await file.text());
    try {
      state = await importArchive(db, incoming, false);
    } catch (error) {
      if (error.name !== 'DifferentArchive') throw error;
      if (!confirm(error.message)) return;
      state = await importArchive(db, incoming, true);
    }
    channel?.postMessage('changed');
    go('archive');
    const count = state.records.filter(hasConflict).length;
    notify(count ? 'Import completato. Conflitti da risolvere: ' + count + '.' : 'Archivio aggiornato.');
  } catch (error) { report(error); }
});

async function offline() {
  const showStatus = text => {
    $('#offline').textContent = text;
    $('#offline-mobile').textContent = text;
  };
  if (!('serviceWorker' in navigator)) {
    showStatus('Per l’uso offline apri da HTTPS o localhost.');
    return;
  }
  try {
    await navigator.serviceWorker.register('./sw.js');
    await navigator.serviceWorker.ready;
    showStatus('Disponibile offline');
  } catch {
    showStatus('Preparazione offline non riuscita.');
  }
}

async function start() {
  try {
    db = await openArchive();
    state = await load(db);
    render();
    channel?.addEventListener('message', async () => {
      try { state = await load(db); render(); } catch (error) { report(error); }
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && state && today() !== renderedToday) render();
    });
    setInterval(() => { if (!document.hidden && today() !== renderedToday) render(); }, 60000);
    offline();
  } catch (error) {
    view.innerHTML = heading('Archivio non disponibile') + empty(error.message);
    report(error);
  }
}
start();
