// Recensement des numéros de compte en double (point 1 du Lot 1). LECTURE SEULE : n'écrit jamais.
// Un numéro partagé ouvre les anciens documents d'un collègue. Sortie : UID et chantiers, ni nom ni e-mail.
//   node auditNumericIds.js --project <id>
const { initializeApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");

const numericIds = user => [...new Set([user?.userIdNum, user?.id]
  .filter(value => value !== undefined && value !== null && value !== "").map(String))];

// users : [{ uid, data }] ; memberships : données d'adhésion.
function auditNumericIds(users, memberships) {
  const holders = new Map();
  const withoutId = [];
  const mismatched = [];
  users.forEach(({ uid, data }) => {
    const ids = numericIds(data);
    if (!ids.length) withoutId.push(uid);
    if (ids.length > 1) mismatched.push(uid);
    ids.forEach(id => holders.set(id, [...(holders.get(id) || []), uid]));
  });
  const projectsByUid = new Map();
  memberships.filter(member => member.status === "approved").forEach(member => {
    projectsByUid.set(member.userUid, [...(projectsByUid.get(member.userUid) || []), member.projectCode]);
  });
  const duplicates = [...holders].filter(([, uids]) => uids.length > 1).map(([numericId, uids]) => {
    const counts = new Map();
    uids.flatMap(uid => [...new Set(projectsByUid.get(uid) || [])]).forEach(code => counts.set(code, (counts.get(code) || 0) + 1));
    return { numericId, uids, sharedProjects: [...counts].filter(([, count]) => count > 1).map(([code]) => code) };
  });
  const byUid = new Map(users.map(({ uid, data }) => [uid, data]));
  const staleMemberships = memberships.filter(member => {
    const user = byUid.get(member.userUid);
    return user && member.userIdNum !== undefined && member.userIdNum !== null && member.userIdNum !== ""
      && !numericIds(user).includes(String(member.userIdNum));
  }).map(member => `${member.userUid}_${member.projectCode}`);
  return { accounts: users.length, duplicates, exposed: duplicates.filter(item => item.sharedProjects.length).length, mismatched, withoutId, staleMemberships };
}

if (require.main === module) {
  const index = process.argv.indexOf("--project");
  const projectId = index >= 0 ? process.argv[index + 1] : "";
  if (!projectId || projectId.startsWith("--")) {
    console.error("Préciser --project <id du projet Firebase>.");
    process.exitCode = 1;
  } else {
    initializeApp({ projectId });
    const db = getFirestore();
    Promise.all([
      db.collection("users").select("userIdNum", "id").get(),
      db.collection("chantier_members").select("userUid", "userIdNum", "projectCode", "status").get(),
    ]).then(([users, members]) => {
      const report = auditNumericIds(users.docs.map(item => ({ uid: item.id, data: item.data() })), members.docs.map(item => item.data()));
      console.info(JSON.stringify({ projectId, mode: "read-only", ...report }, null, 1));
    }).catch(error => {
      console.error("Recensement interrompu :", error);
      process.exitCode = 1;
    });
  }
}

module.exports = { auditNumericIds };
