import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CONDITIONS,
  EMPTY_FILTERS,
  EVENT_TYPES,
  HOLDER_KINDS,
  LEGACY_STATUS,
  assignmentFields,
  assignmentTargets,
  buildDirectory,
  buildEvent,
  canAssignTool,
  canEditTool,
  commonValue,
  conditionFields,
  describeTool,
  duplicateSerials,
  editChanges,
  filterOptions,
  groupKey,
  groupUnits,
  hasActiveFilters,
  matchesFilters,
  modelDocId,
  modelPhotosByKey,
  resolveHolder,
  toolCondition,
  toolHistory,
  validateToolDraft,
} from './equipmentModel.js';

const members = [
  { uid: 'reda', firstName: 'Reda', name: 'Amrani', teamId: 'team-a' },
  { uid: 'samy', firstName: 'Samy', name: 'Durand', teamId: 'team-b' },
  { uid: 'solo', firstName: 'Lina', name: 'Petit' },
];
const teams = [{ firestoreId: 'team-a', name: 'Plomberie' }, { firestoreId: 'team-b', name: 'Électricité' }];
const directory = buildDirectory({ members, teams });
const tool = (firestoreId, extra = {}) => ({ firestoreId, projectCode: 'SITE', id: firestoreId.toUpperCase(), brand: 'BOSCH', name: 'Batterie', status: 'Disponible', assignedTo: 'Dépôt Central', notes: [], ...extra });
const describe = (tools, extra) => {
  const duplicates = duplicateSerials(tools);
  return tools.map(item => describeTool(item, directory, duplicates, extra));
};

test('legacy free-text assignments resolve to members, teams, depot or remain as text', () => {
  assert.equal(resolveHolder(tool('t1'), directory).kind, HOLDER_KINDS.DEPOT);
  assert.equal(resolveHolder(tool('t1', { assignedTo: '  dépôt ' }), directory).kind, HOLDER_KINDS.DEPOT);
  const legacyMember = resolveHolder(tool('t2', { assignedTo: 'reda  AMRANI' }), directory);
  assert.deepEqual([legacyMember.kind, legacyMember.uid, legacyMember.teamId, legacyMember.legacy], [HOLDER_KINDS.MEMBER, 'reda', 'team-a', true]);
  assert.equal(resolveHolder(tool('t3', { assignedTo: 'Electricite' }), directory).teamId, 'team-b');
  const other = resolveHolder(tool('t4', { assignedTo: 'Chantier Air Bel' }), directory);
  assert.deepEqual([other.kind, other.name], [HOLDER_KINDS.OTHER, 'Chantier Air Bel']);
  const byUid = resolveHolder(tool('t5', { assignedUid: 'samy', teamId: 'team-b', assignedTo: 'ancien nom' }), directory);
  assert.deepEqual([byUid.kind, byUid.name, byUid.teamName, byUid.legacy], [HOLDER_KINDS.MEMBER, 'Samy Durand', 'Électricité', false]);
  assert.equal(resolveHolder(tool('t6', { assignedUserId: 'solo' }), directory).name, 'Lina Petit');
});

test('legacy statuses map to a condition, and problems are separated from the holder', () => {
  assert.equal(toolCondition(tool('a', { status: 'En révision' })), CONDITIONS.REPAIR);
  assert.equal(toolCondition(tool('a', { status: 'Attribué' })), CONDITIONS.OK);
  assert.equal(toolCondition(tool('a', { status: 'En service' })), CONDITIONS.OK);
  assert.equal(toolCondition(tool('a', { status: 'En révision', condition: 'missing' })), CONDITIONS.MISSING);
  const [unit] = describe([tool('a', { status: 'Disponible', assignedTo: 'Reda Amrani' })]);
  assert.deepEqual([unit.assigned, unit.free, unit.problem], [true, false, false]);
});

test('units are grouped by brand + model with total, assigned, free and problem counters', () => {
  const units = describe([
    ...Array.from({ length: 15 }, (_, index) => tool(`bat-${index + 1}`, {
      brand: index % 2 ? 'Bosch' : 'BOSCH ', name: index % 3 ? 'Batterie' : 'batterie',
      assignedTo: index < 9 ? 'Reda Amrani' : 'Dépôt Central',
      status: index === 14 ? 'En révision' : 'Disponible',
    })),
    tool('perfo-1', { brand: 'HILTI', name: 'Perfo', assignedTo: 'Samy Durand' }),
  ]);
  const groups = groupUnits(units);
  assert.equal(groups.length, 2);
  const batteries = groups.find(group => group.units.length === 15);
  assert.deepEqual(batteries.counts, { total: 15, assigned: 9, free: 5, problems: 1 });
  assert.deepEqual(batteries.units.slice(0, 3).map(unit => unit.serial), ['BAT-1', 'BAT-2', 'BAT-3']);
});

test('filters by person, brand, status, serial and free text across legacy and new assignments', () => {
  const units = describe([
    tool('b1', { assignedTo: 'Reda Amrani' }),
    tool('b2', { assignedUid: 'reda', teamId: 'team-a', assignedTo: 'Reda Amrani' }),
    tool('h1', { brand: 'HILTI', name: 'Perfo', assignedUid: 'samy', teamId: 'team-b' }),
    tool('d1'),
    tool('x1', { status: 'En révision', assignedTo: 'Reda Amrani' }),
    tool('old', { archivedAt: '2026-12-01T00:00:00.000Z' }),
  ]);
  const ids = filters => units.filter(unit => matchesFilters(unit, { ...EMPTY_FILTERS, ...filters }, { currentUid: 'reda' })).map(unit => unit.id);
  assert.deepEqual(ids({ holder: 'member:reda' }), ['b1', 'b2', 'x1']);
  assert.deepEqual(ids({ search: 'reda' }), ['b1', 'b2', 'x1']);
  assert.deepEqual(ids({ search: 'plomberie batterie' }), ['b1', 'b2', 'x1']);
  assert.deepEqual(ids({ holder: 'team:team-b' }), ['h1']);
  assert.deepEqual(ids({ brand: 'hilti' }), ['h1']);
  assert.deepEqual(ids({ search: 'h1' }), ['h1']);
  assert.deepEqual(ids({ status: 'free' }), ['d1']);
  assert.deepEqual(ids({ status: 'problems' }), ['x1']);
  assert.deepEqual(ids({ status: 'assigned' }), ['b1', 'b2', 'h1', 'x1']);
  assert.deepEqual(ids({ mine: true }), ['b1', 'b2', 'x1']);
  assert.deepEqual(ids({ archived: true }), ['old']);
  assert.equal(hasActiveFilters(EMPTY_FILTERS), false);
  assert.equal(hasActiveFilters({ ...EMPTY_FILTERS, search: ' r ' }), true);
  const options = filterOptions(units);
  assert.deepEqual(options.holders.map(option => option.label), ['Reda Amrani', 'Samy Durand', 'Électricité', 'Plomberie']);
  assert.deepEqual(options.brands.map(option => option.value), ['bosch', 'hilti']);
});

test('history merges legacy notes and structured events, newest first', () => {
  const legacyNote = { id: Date.parse('2026-11-02T10:00:00Z'), author: 'Admin', date: '2026-11-02', text: '🔄 Affectation changée' };
  const olderNote = { id: 1730000000000.5, author: 'Admin', date: '2024-10-27', text: 'Création de la machine' };
  const event = buildEvent({ type: EVENT_TYPES.RETURNED, actor: { uid: 'lead', name: 'Chef A' }, now: new Date('2026-12-17T09:00:00Z'), from: 'Reda Amrani', text: 'Retour', note: '  batterie OK ' });
  assert.deepEqual([event.type, event.byUid, event.date, event.from, event.note], ['returned', 'lead', '2026-12-17', 'Reda Amrani', 'batterie OK']);
  const history = toolHistory({ notes: [legacyNote, olderNote, event] });
  assert.deepEqual(history.map(entry => entry.type || entry.text), ['returned', '🔄 Affectation changée', 'Création de la machine']);
});

test('assignment and condition writes keep the legacy status field coherent', () => {
  const now = new Date('2026-12-17T09:00:00Z');
  assert.deepEqual(assignmentFields({ kind: 'depot' }, CONDITIONS.OK, now), {
    teamId: null, assignedUid: null, assignedTo: 'Dépôt Central', status: LEGACY_STATUS.AVAILABLE, updatedAt: now.toISOString(),
  });
  assert.deepEqual(assignmentFields({ kind: 'member', uid: 'reda', teamId: 'team-a', label: 'Reda Amrani' }, CONDITIONS.OK, now), {
    teamId: 'team-a', assignedUid: 'reda', assignedTo: 'Reda Amrani', status: LEGACY_STATUS.ASSIGNED, updatedAt: now.toISOString(),
  });
  assert.equal(assignmentFields({ kind: 'member', uid: 'solo', teamId: null, label: 'Lina' }, CONDITIONS.BROKEN, now).status, LEGACY_STATUS.REVISION);
  const [unit] = describe([tool('a', { assignedTo: 'Reda Amrani' })]);
  assert.deepEqual(conditionFields(unit, CONDITIONS.OK, now).status, LEGACY_STATUS.ASSIGNED);
  assert.deepEqual(conditionFields(unit, CONDITIONS.MISSING, now).status, LEGACY_STATUS.REVISION);
});

test('team leads assign only their team tools or the depot; managers assign everything', () => {
  const units = describe([
    tool('mine', { teamId: 'team-a', assignedUid: 'reda' }),
    tool('depot', { teamId: null, assignedUid: null }),
    tool('legacy-text', { assignedTo: 'Samy Durand' }),
    tool('other', { teamId: 'team-b' }),
  ]);
  const lead = { isTeamLead: true, teamId: 'team-a', uid: 'lead' };
  assert.deepEqual(units.filter(unit => canAssignTool(unit, lead)).map(unit => unit.id), ['mine', 'depot']);
  assert.equal(units.every(unit => canAssignTool(unit, { canManageAll: true })), true);
  assert.equal(units.some(unit => canAssignTool(unit, { uid: 'worker' })), false);
  const targets = assignmentTargets({ members, teams }, lead);
  assert.deepEqual(targets.teams.map(team => team.firestoreId), ['team-a']);
  assert.deepEqual(targets.members.map(member => member.uid), ['reda']);
});

test('tool drafts require brand, model and a unique serial, but tolerate legacy duplicates on edit', () => {
  const tools = [tool('a', { id: '(a rentrer)' }), tool('b', { id: '(A RENTRER)' }), tool('c', { id: 'REM-01' })];
  assert.deepEqual(validateToolDraft({ brand: '', name: ' ', serial: '' }, { tools }), { brand: 'required', name: 'required', serial: 'required' });
  assert.deepEqual(validateToolDraft({ brand: 'REMS', name: 'Sertisseuse', serial: 'rem-01' }, { tools }), { serial: 'duplicate' });
  assert.deepEqual(validateToolDraft({ brand: 'B', name: 'N', serial: '(a rentrer)' }, { tools, editingId: 'a', originalSerial: '(a rentrer)' }), {});
  assert.deepEqual(duplicateSerials(tools), new Set(['(a rentrer)']));
});

test('sheet edits keep only real changes, trace them, and never store the photo in the history', () => {
  const current = tool('a', { category: 'Électroportatif', imageURL: 'data:image/jpeg;base64,OLD' });
  const { fields, changes } = editChanges(current, {
    brand: ' Bosch ', name: 'Batterie', serial: 'A', category: 'Batteries', photo: 'data:image/jpeg;base64,NEW',
  });
  assert.deepEqual(fields, { brand: 'Bosch', category: 'Batteries', imageURL: 'data:image/jpeg;base64,NEW' });
  assert.deepEqual(changes, [
    { field: 'brand', from: 'BOSCH', to: 'Bosch' },
    { field: 'category', from: 'Électroportatif', to: 'Batteries' },
    { field: 'photo', from: 'set', to: 'set' },
  ]);
  assert.deepEqual(editChanges(current, { photo: '' }).changes, [{ field: 'photo', from: 'set', to: '' }]);
  assert.deepEqual(editChanges(current, { serial: 'NEW-01' }).fields, { id: 'NEW-01' });
  assert.deepEqual(editChanges(current, { brand: 'BOSCH' }), { fields: {}, changes: [] });

  const event = buildEvent({ type: EVENT_TYPES.EDITED, actor: { name: 'Admin', uid: 'admin' }, now: new Date('2026-12-17T10:00:00Z'), text: 'x', changes });
  assert.equal(event.changes.length, 3);
  assert.equal('changes' in buildEvent({ type: EVENT_TYPES.EDITED, actor: { name: 'Admin', uid: 'admin' }, now: new Date(), text: 'x', changes: [] }), false);

  assert.equal(commonValue([tool('a', { category: 'X' }), tool('b', { category: ' X ' })], 'category'), 'X');
  assert.equal(commonValue([tool('a', { category: 'X' }), tool('b')], 'category'), null);
  assert.equal(canEditTool(describe([current])[0], { isAdmin: true }), true);
  assert.equal(canEditTool(describe([current])[0], { canManageAll: true }), false);
});

test('group cards use the model photo, never the photo of an isolated unit', () => {
  const units = describe([
    tool('a', { imageURL: 'data:image/jpeg;base64,UNIT-A' }),
    tool('b'),
    tool('c', { brand: 'HILTI', name: 'Perfo', imageURL: 'data:image/jpeg;base64,UNIT-C' }),
  ]);
  const batteryKey = groupKey(units[0]);
  assert.deepEqual(groupUnits(units).map(group => group.imageURL), ['', '']);

  const models = [
    { key: batteryKey, imageURL: 'data:image/jpeg;base64,OLD', updatedAt: '2026-12-01T10:00:00.000Z' },
    { key: batteryKey, imageURL: 'data:image/jpeg;base64,MODEL', updatedAt: '2026-12-17T10:00:00.000Z' },
    { key: groupKey(units[2]), imageURL: '', updatedAt: '2026-12-17T10:00:00.000Z' },
    { imageURL: 'data:image/jpeg;base64,NO-KEY' },
  ];
  const photos = modelPhotosByKey(models);
  assert.deepEqual([...photos], [[batteryKey, 'data:image/jpeg;base64,MODEL']]);
  const groups = groupUnits(units, photos);
  assert.equal(groups.find(group => group.key === batteryKey).imageURL, 'data:image/jpeg;base64,MODEL');
  assert.equal(groups.find(group => group.key !== batteryKey).imageURL, '');
  assert.equal(units[0].tool.imageURL, 'data:image/jpeg;base64,UNIT-A');

  const id = modelDocId('CHANTIER-1433', batteryKey);
  assert.equal(id, modelDocId('CHANTIER-1433', batteryKey));
  assert.notEqual(id, modelDocId('CHANTIER-1433', groupKey(units[2])));
  assert.equal(id.split('~')[0], 'CHANTIER-1433');
  assert.match(id, /^[^/]+$/);
});
