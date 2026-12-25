// Mode « assignee » (outillage par personne) : l'outil suit la personne qui le détient, d'un chantier à l'autre.
//
// Champs posés par le serveur uniquement :
//   assignedUid       personne qui détient l'outil (visibilité conservée jusqu'à la restitution confirmée,
//                     même après la fin de sa mission) ;
//   teamId            son équipe, teamProjectCode le chantier de cette équipe (lecture par le chef d'équipe) ;
//   projectCode       emplacement : chantier de la personne, ou « DEPOT-<companyId> » au dépôt.
// companies/{id}.equipmentManagerUids : gestionnaires du parc de l'entreprise (en plus de son administrateur).
// Les branches de lecture correspondantes des règles Firestore ne valent que si l'entreprise est en mode
// « assignee » : le mode par chantier reste inchangé.

const { FieldValue } = require("firebase-admin/firestore");
const { HttpsError } = require("firebase-functions/v2/https");
const { isArchived } = require("./billingPlans");
const { depotCode, isCompanyAdmin, lastSeenProjectCode, projectCompanyId, requirePaidCompany, requirePaidProject } = require("./equipmentAdmin");

const clean = value => String(value ?? "").trim();
const MAX_MANAGERS = 20;
const IN_LIMIT = 30;

function fail(code, reason, message, details = {}) {
  return new HttpsError(code, message, { reason, ...details });
}

const personName = (...sources) => {
  for (const source of sources) {
    const name = clean(`${clean(source?.firstName)} ${clean(source?.name)}`);
    if (name) return name;
  }
  return "";
};

function isEquipmentManagerOf(company, user, uid) {
  return user?.status === "approved" && Array.isArray(company?.equipmentManagerUids) && company.equipmentManagerUids.includes(uid);
}

// Lecture (dans une transaction si tx est fourni) : sans transaction, get() direct.
const read = (tx, ref) => (tx ? tx.get(ref) : ref.get());

// Adhésions validées d'une personne sur les chantiers actifs (non archivés) d'une entreprise.
async function activeCompanyMemberships(db, uid, companyId, tx = null) {
  const snap = await read(tx, db.collection("chantier_members").where("userUid", "==", uid).where("status", "==", "approved"));
  const memberships = snap.docs
    .filter(doc => doc.id === `${uid}_${clean(doc.data().projectCode)}`)
    .map(doc => doc.data())
    .filter(item => clean(item.projectCode) && clean(item.userUid) === uid);
  const result = [];
  for (const membership of memberships) {
    const code = clean(membership.projectCode);
    const project = (await read(tx, db.collection("chantiers").doc(code))).data();
    if (project && !isArchived(project) && projectCompanyId(project) === companyId) result.push({ code, project, membership });
  }
  return result.sort((a, b) => a.code.localeCompare(b.code));
}

// Administrateur de l'entreprise ou gestionnaire du parc désigné.
async function loadCompanyRole(db, uid, companyId, tx = null) {
  const [userSnap, companySnap] = await Promise.all([
    read(tx, db.collection("users").doc(uid)),
    read(tx, db.collection("companies").doc(companyId)),
  ]);
  const user = userSnap.data() || null;
  const company = companySnap.data() || null;
  const admin = isCompanyAdmin(user, companyId);
  return { user, company, admin, manager: Boolean(company) && (admin || isEquipmentManagerOf(company, user, uid)) };
}

// { equipmentId, toUid, projectCode? } ou { equipmentId, toDepot: true } : confie l'outil à une personne
// active de l'entreprise (il la suit sur son chantier) ou le rend au dépôt (restitution confirmée : la personne
// cesse alors de le voir). Mode « assignee » seulement ; administrateur ou gestionnaire du parc de l'entreprise.
async function assignToHolder(db, auth, data = {}, { now = () => new Date() } = {}) {
  const uid = clean(auth?.uid);
  if (!uid) throw fail("unauthenticated", "unauthenticated", "Connexion requise.");
  const equipmentId = clean(data.equipmentId);
  const toDepot = data.toDepot === true;
  const toUid = toDepot ? "" : clean(data.toUid);
  const wanted = clean(data.projectCode).toUpperCase();
  if (!equipmentId || (!toDepot && !toUid)) throw fail("invalid-argument", "invalid-assignment", "Attribution invalide.");

  return db.runTransaction(async tx => {
    const equipmentRef = db.collection("equipment").doc(equipmentId);
    const equipment = (await tx.get(equipmentRef)).data();
    if (!equipment) throw fail("not-found", "equipment-not-found", "Outil introuvable.");
    if (equipment.archivedAt) throw fail("failed-precondition", "equipment-archived", "Outil retiré du parc.");
    if (equipment.loan?.active === true) throw fail("failed-precondition", "loan-active", "Outil en prêt : retour requis.");
    let companyId = clean(equipment.companyId);
    if (!companyId && equipment.locationType !== "depot" && clean(equipment.projectCode)) {
      companyId = projectCompanyId((await tx.get(db.collection("chantiers").doc(clean(equipment.projectCode)))).data());
    }
    if (!companyId) throw fail("failed-precondition", "no-company", "Outil sans entreprise.");
    const role = await loadCompanyRole(db, uid, companyId, tx);
    if (!role.manager) throw fail("permission-denied", "not-equipment-manager", "Action réservée au gestionnaire du parc de l'entreprise.");
    if (role.company?.equipmentMode !== "assignee") {
      throw fail("failed-precondition", "not-assignee-mode", "L'entreprise gère son outillage par chantier.");
    }

    const previousUid = clean(equipment.assignedUid) || clean(equipment.assignedUserId);
    const previousLabel = equipment.locationType === "depot" || !previousUid ? null : clean(equipment.assignedTo) || previousUid;
    let update;
    let toLabel = null;
    if (toDepot) {
      if (equipment.locationType === "depot" && !previousUid) throw fail("failed-precondition", "same-holder", "Déjà au dépôt.");
      update = {
        projectCode: depotCode(companyId), locationType: "depot", assignedUid: null, teamId: null,
        teamProjectCode: FieldValue.delete(), assignedTo: "Dépôt Central", status: "Disponible",
      };
    } else {
      const holder = (await tx.get(db.collection("users").doc(toUid))).data();
      const places = holder?.status === "approved" ? await activeCompanyMemberships(db, toUid, companyId, tx) : [];
      if (!places.length) throw fail("failed-precondition", "holder-not-member", "Cette personne n'est pas membre actif de l'entreprise.");
      const active = clean(holder.activeChantierCode || holder.projectCode).toUpperCase();
      const place = places.find(item => item.code === wanted) || places.find(item => item.code === active) || places[0];
      requirePaidProject(place.project);
      if (previousUid === toUid && clean(equipment.projectCode) === place.code) {
        throw fail("failed-precondition", "same-holder", "Déjà confié à cette personne, sur ce chantier.");
      }
      toLabel = personName(place.membership, holder) || toUid;
      update = {
        projectCode: place.code, locationType: FieldValue.delete(), assignedUid: toUid,
        teamId: clean(place.membership.teamId) || null, teamProjectCode: place.code, assignedTo: toLabel, status: "Attribué",
      };
    }
    const at = now().toISOString();
    tx.update(equipmentRef, {
      ...update,
      lastSeenProjectCode: lastSeenProjectCode(equipment, update.projectCode),
      companyId,
      assignedTeamId: FieldValue.delete(),
      assignedUserId: FieldValue.delete(),
      updatedAt: at,
      notes: FieldValue.arrayUnion({
        id: `custody-${equipmentId}-${Date.parse(at)}`, type: toDepot ? "returned" : "assigned", at, date: at.slice(0, 10),
        author: personName(role.user) || uid, byUid: uid, text: `${previousLabel || "Dépôt"} → ${toLabel || "Dépôt"}`,
        from: previousLabel, to: toLabel,
      }),
    });
    return { equipmentId, companyId, holderUid: toUid || null, projectCode: update.projectCode };
  });
}

// { uids } : gestionnaires du parc de l'entreprise de l'administrateur (personnes actives de l'entreprise).
async function setEquipmentManagers(db, auth, data = {}, { now = () => new Date() } = {}) {
  const uid = clean(auth?.uid);
  if (!uid) throw fail("unauthenticated", "unauthenticated", "Connexion requise.");
  const uids = [...new Set((Array.isArray(data.uids) ? data.uids : []).map(clean).filter(Boolean))];
  if (uids.length > MAX_MANAGERS) throw fail("invalid-argument", "too-many-managers", "Trop de gestionnaires.");
  const user = (await db.collection("users").doc(uid).get()).data() || null;
  const companyId = clean(user?.companyId);
  if (!isCompanyAdmin(user, companyId)) {
    throw fail("permission-denied", "not-company-admin", "Action réservée à l'administrateur de l'entreprise.");
  }
  for (const managerUid of uids) {
    const manager = (await db.collection("users").doc(managerUid).get()).data();
    const places = manager?.status === "approved" ? await activeCompanyMemberships(db, managerUid, companyId) : [];
    if (!places.length) throw fail("failed-precondition", "manager-not-member", "Cette personne n'est pas membre actif de l'entreprise.", { uid: managerUid });
  }
  const companyRef = db.collection("companies").doc(companyId);
  const company = (await companyRef.get()).data();
  if (!company) throw fail("not-found", "company-not-found", "Entreprise introuvable.");
  await requirePaidCompany(db, companyId, company);
  await companyRef.update({ equipmentManagerUids: uids, equipmentManagersUpdatedAt: now().toISOString(), equipmentManagersUpdatedBy: uid });
  return { companyId, uids };
}

// { companyId } : personnes actives de l'entreprise (nom, chantiers, équipe), pour attribuer un outil et
// repérer les outils « à récupérer » (détenus par une personne qui n'est plus active). Sans e-mail.
async function listEquipmentHolders(db, auth, data = {}) {
  const uid = clean(auth?.uid);
  if (!uid) throw fail("unauthenticated", "unauthenticated", "Connexion requise.");
  const companyId = clean(data.companyId);
  if (!companyId) throw fail("invalid-argument", "invalid-company", "Entreprise invalide.");
  const role = await loadCompanyRole(db, uid, companyId);
  if (!role.manager) throw fail("permission-denied", "not-equipment-manager", "Action réservée au gestionnaire du parc de l'entreprise.");
  await requirePaidCompany(db, companyId, role.company);

  const projects = new Map();
  for (const field of ["companyId", "billingCompanyId"]) {
    const snap = await db.collection("chantiers").where(field, "==", companyId).get();
    snap.docs.forEach(doc => {
      const project = doc.data();
      if (!isArchived(project) && projectCompanyId(project) === companyId) projects.set(doc.id, project);
    });
  }
  const codes = [...projects.keys()];
  const people = new Map();
  for (let index = 0; index < codes.length; index += IN_LIMIT) {
    const snap = await db.collection("chantier_members")
      .where("projectCode", "in", codes.slice(index, index + IN_LIMIT)).where("status", "==", "approved").get();
    snap.docs.forEach(doc => {
      const membership = doc.data();
      const personUid = clean(membership.userUid);
      if (!personUid || doc.id !== `${personUid}_${clean(membership.projectCode)}`) return;
      const person = people.get(personUid) || { uid: personUid, name: "", chantiers: [] };
      person.name ||= personName(membership) || clean(membership.userName);
      const code = clean(membership.projectCode);
      person.chantiers.push({ code, name: clean(projects.get(code)?.name) || code, teamId: clean(membership.teamId) || null });
      people.set(personUid, person);
    });
  }
  const list = [...people.values()]
    .map(person => ({ ...person, name: person.name || person.uid, chantiers: person.chantiers.sort((a, b) => a.code.localeCompare(b.code)) }))
    .sort((a, b) => a.name.localeCompare(b.name, "fr"));
  return { companyId, people: list, managerUids: Array.isArray(role.company?.equipmentManagerUids) ? role.company.equipmentManagerUids : [] };
}

// Déclencheur sur une adhésion : équipe de la personne recopiée sur les outils qu'elle détient sur ce chantier
// (mode « assignee »). Adhésion close (fin de mission, retrait) : l'équipe est retirée (le chef d'équipe ne les
// voit plus), la personne les garde visibles jusqu'à la restitution confirmée. Idempotent.
async function syncHolderEquipment(db, membershipId) {
  const membership = (await db.collection("chantier_members").doc(membershipId).get()).data();
  const [uidPart, ...rest] = membershipId.split("_");
  const holderUid = clean(membership?.userUid) || uidPart;
  const projectCode = clean(membership?.projectCode) || rest.join("_");
  if (!holderUid || !projectCode) return { action: "none", updated: 0 };
  const approved = membership?.status === "approved" && clean(membership.userUid) === holderUid;
  const teamId = approved ? clean(membership.teamId) || null : null;

  const snap = await db.collection("equipment").where("assignedUid", "==", holderUid).where("teamProjectCode", "==", projectCode).get();
  const modes = new Map();
  let updated = 0;
  for (const doc of snap.docs) {
    const tool = doc.data();
    const companyId = clean(tool.companyId);
    if (!companyId) continue;
    if (!modes.has(companyId)) modes.set(companyId, (await db.collection("companies").doc(companyId).get()).data()?.equipmentMode);
    if (modes.get(companyId) !== "assignee") continue;
    const patch = approved
      ? (clean(tool.teamId) || null) === teamId ? null : { teamId }
      : { teamId: null, teamProjectCode: FieldValue.delete() };
    if (!patch) continue;
    await doc.ref.update(patch);
    updated += 1;
  }
  return { action: updated ? "synced" : "none", updated };
}

module.exports = {
  activeCompanyMemberships, assignToHolder, isEquipmentManagerOf, listEquipmentHolders, loadCompanyRole,
  setEquipmentManagers, syncHolderEquipment,
};
