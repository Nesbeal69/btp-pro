const { initializeApp } = require('firebase-admin/app');
const { FieldPath, getFirestore } = require('firebase-admin/firestore');

function legacyReclamationUpdates(data) {
  const noTeam = data.teamId == null || data.teamId === '';
  const noTargets = data.targetTeamIds == null
    || (Array.isArray(data.targetTeamIds) && data.targetTeamIds.length === 0);
  if (!noTeam || !noTargets || data.scopeType != null) return null;
  if (data.teamId === null && Array.isArray(data.targetTeamIds)
    && data.targetTeamIds.length === 0 && data.scopeType === null) return null;
  return { teamId: null, targetTeamIds: [], scopeType: null };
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
  let cursor;
  let scanned = 0;
  let eligible = 0;
  let updated = 0;
  do {
    let query = db.collection('reclamations').where('projectCode', '==', chantier)
      .orderBy(FieldPath.documentId()).limit(250);
    if (cursor) query = query.startAfter(cursor);
    const page = await query.get();
    cursor = page.docs.length === 250 ? page.docs[page.docs.length - 1] : null;
    for (const snapshot of page.docs) {
      scanned += 1;
      if (!legacyReclamationUpdates(snapshot.data())) continue;
      eligible += 1;
      if (apply) {
        const changed = await db.runTransaction(async transaction => {
          const current = await transaction.get(snapshot.ref);
          const updates = current.exists && current.data().projectCode === chantier
            && legacyReclamationUpdates(current.data());
          if (!updates) return false;
          transaction.update(snapshot.ref, updates);
          return true;
        });
        if (changed) updated += 1;
      }
    }
  } while (cursor);
  console.info(JSON.stringify({ projectId, chantier, mode: apply ? 'applied' : 'dry-run', scanned, eligible, updated }));
}

if (require.main === module) {
  main().catch(error => {
    console.error('Legacy reclamation migration failed:', error);
    process.exitCode = 1;
  });
}

module.exports = { legacyReclamationUpdates };
