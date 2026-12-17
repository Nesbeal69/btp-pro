const { initializeApp } = require('firebase-admin/app');
const { FieldPath, getFirestore } = require('firebase-admin/firestore');
const { notificationExpiry } = require('./notificationExpiry');

// Délai minimal laissé aux anciennes notifications avant leur suppression automatique (TTL).
const GRACE_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

function createdAtDate(value) {
  if (value && typeof value.toDate === 'function') return value.toDate();
  if (typeof value === 'string' || value instanceof Date) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  return null;
}

/**
 * Date d'expiration d'une notification existante : création + durée de conservation,
 * jamais avant la fin du délai de grâce. `null` si elle en a déjà une.
 */
function legacyNotificationExpiry(data, now = new Date()) {
  if (!data || data.expireAt != null) return null;
  const graceEnd = new Date(now.getTime() + GRACE_DAYS * DAY_MS);
  const created = createdAtDate(data.createdAt);
  const expiry = created ? notificationExpiry(created) : graceEnd;
  return expiry < graceEnd ? graceEnd : expiry;
}

function argument(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : null;
}

async function main() {
  const projectId = argument('--project');
  const apply = process.argv.includes('--apply');
  if (!projectId || projectId.startsWith('--')) {
    throw new Error('Specify --project <firebase-project-id>.');
  }
  initializeApp({ projectId });
  const db = getFirestore();
  const now = new Date();

  let cursor;
  let scanned = 0;
  let eligible = 0;
  let updated = 0;
  let graced = 0;
  do {
    let query = db.collection('notifications').orderBy(FieldPath.documentId()).limit(400);
    if (cursor) query = query.startAfter(cursor);
    const page = await query.get();
    cursor = page.docs.length === 400 ? page.docs[page.docs.length - 1] : null;
    const batch = db.batch();
    let pending = 0;
    for (const snapshot of page.docs) {
      scanned += 1;
      const expireAt = legacyNotificationExpiry(snapshot.data(), now);
      if (!expireAt) continue;
      eligible += 1;
      if (expireAt.getTime() - now.getTime() <= GRACE_DAYS * DAY_MS + 1000) graced += 1;
      if (apply) {
        batch.update(snapshot.ref, { expireAt });
        pending += 1;
      }
    }
    if (pending > 0) {
      await batch.commit();
      updated += pending;
    }
  } while (cursor);
  console.info(JSON.stringify({
    projectId, mode: apply ? 'applied' : 'dry-run', scanned, eligible, updated, expiringAfterGracePeriod: graced,
  }, null, 1));
}

if (require.main === module) {
  main().catch(error => {
    console.error('Notification expiry migration failed:', error);
    process.exitCode = 1;
  });
}

module.exports = { GRACE_DAYS, legacyNotificationExpiry };
