const { initializeApp } = require('firebase-admin/app');
const { FieldPath, getFirestore } = require('firebase-admin/firestore');

const DEPOT_TEXTS = new Set(['', 'depot central', 'depot', 'libre']);

function normalizeText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLocaleLowerCase('fr')
    .replace(/\s+/g, ' ');
}

const filled = value => value != null && String(value).trim() !== '';

/**
 * Champs à compléter pour un outil dont l'affectation n'existe qu'en texte libre (`assignedTo`).
 * Le texte d'origine est conservé ; rien n'est modifié si l'affectation est déjà structurée
 * ou si le texte ne correspond à aucun membre approuvé ni à aucune équipe active.
 */
function legacyEquipmentUpdates(data, { membersByName, teamsByName }) {
  if ([data.assignedUid, data.assignedUserId, data.teamId, data.assignedTeamId].some(filled)) return null;
  const text = normalizeText(data.assignedTo);
  if (DEPOT_TEXTS.has(text)) {
    return data.teamId === null && data.assignedUid === null ? null : { teamId: null, assignedUid: null };
  }
  const member = membersByName.get(text);
  if (member) return { assignedUid: member.uid, teamId: member.teamId || null };
  const team = teamsByName.get(text);
  if (team) return { teamId: team.id, assignedUid: null };
  return null;
}

function buildLookups({ memberships, profiles, teams }) {
  const membersByName = new Map();
  const ambiguous = new Set();
  memberships.forEach(membership => {
    const profile = profiles.get(membership.userUid) || {};
    const names = [
      `${profile.firstName || ''} ${profile.name || ''}`,
      `${membership.firstName || ''} ${membership.name || ''}`,
      membership.userName,
    ].map(normalizeText).filter(Boolean);
    new Set(names).forEach(name => {
      const existing = membersByName.get(name);
      if (existing && existing.uid !== membership.userUid) ambiguous.add(name);
      else membersByName.set(name, { uid: membership.userUid, teamId: membership.teamId || null });
    });
  });
  ambiguous.forEach(name => membersByName.delete(name));
  const teamsByName = new Map();
  teams.forEach(team => {
    const name = normalizeText(team.name);
    if (name && !teamsByName.has(name)) teamsByName.set(name, { id: team.id });
  });
  return { membersByName, teamsByName };
}

function argument(name) {
  const index = process.argv.indexOf(name);
  return index < 0 ? null : process.argv[index + 1];
}

async function main() {
  const projectId = argument('--project');
  const chantier = argument('--chantier');
  const apply = process.argv.includes('--apply');
  if (!projectId || projectId.startsWith('--') || !chantier || chantier.startsWith('--')) {
    throw new Error('Specify --project <firebase-project-id> and --chantier <project-code>.');
  }
  initializeApp({ projectId });
  const db = getFirestore();

  const membershipSnapshot = await db.collection('chantier_members')
    .where('projectCode', '==', chantier).where('status', '==', 'approved').get();
  const memberships = membershipSnapshot.docs
    .filter(snapshot => snapshot.id === `${snapshot.data().userUid}_${chantier}`)
    .map(snapshot => snapshot.data());
  const profiles = new Map();
  for (const membership of memberships) {
    const profile = await db.collection('users').doc(membership.userUid).get();
    if (profile.exists) profiles.set(membership.userUid, profile.data());
  }
  const teamSnapshot = await db.collection('chantier_teams').where('projectCode', '==', chantier).get();
  const teams = teamSnapshot.docs
    .filter(snapshot => snapshot.data().status === 'active')
    .map(snapshot => ({ id: snapshot.id, name: snapshot.data().name }));
  const lookups = buildLookups({ memberships, profiles, teams });

  let cursor;
  let scanned = 0;
  let eligible = 0;
  let updated = 0;
  const unresolved = [];
  do {
    let query = db.collection('equipment').where('projectCode', '==', chantier)
      .orderBy(FieldPath.documentId()).limit(250);
    if (cursor) query = query.startAfter(cursor);
    const page = await query.get();
    cursor = page.docs.length === 250 ? page.docs[page.docs.length - 1] : null;
    for (const snapshot of page.docs) {
      scanned += 1;
      const data = snapshot.data();
      const updates = legacyEquipmentUpdates(data, lookups);
      if (!updates) {
        const structured = [data.assignedUid, data.assignedUserId, data.teamId, data.assignedTeamId].some(filled);
        if (!structured && !DEPOT_TEXTS.has(normalizeText(data.assignedTo))) {
          unresolved.push({ id: snapshot.id, serial: data.id || '', assignedTo: data.assignedTo || '' });
        }
        continue;
      }
      eligible += 1;
      if (apply) {
        const changed = await db.runTransaction(async transaction => {
          const current = await transaction.get(snapshot.ref);
          const next = current.exists && current.data().projectCode === chantier
            && legacyEquipmentUpdates(current.data(), lookups);
          if (!next) return false;
          transaction.update(snapshot.ref, next);
          return true;
        });
        if (changed) updated += 1;
      }
    }
  } while (cursor);
  console.info(JSON.stringify({
    projectId, chantier, mode: apply ? 'applied' : 'dry-run', scanned, eligible, updated, unresolved,
  }, null, 1));
}

if (require.main === module) {
  main().catch(error => {
    console.error('Legacy equipment migration failed:', error);
    process.exitCode = 1;
  });
}

module.exports = { buildLookups, legacyEquipmentUpdates, normalizeText };
