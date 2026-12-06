const { initializeApp } = require("firebase-admin/app");
const { FieldValue, getFirestore } = require("firebase-admin/firestore");

function getArgument(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : null;
}

async function main() {
  const projectId = getArgument("--project")
    || process.env.GOOGLE_CLOUD_PROJECT
    || process.env.GCLOUD_PROJECT;
  const applyChanges = process.argv.includes("--apply");
  if (!projectId) {
    throw new Error("Specify the Firebase project with --project <project-id>.");
  }

  initializeApp({ projectId });
  const db = getFirestore();
  const usersSnapshot = await db.collection("users").get();
  const usersByNumericId = new Map();
  const knownUserUids = new Set(usersSnapshot.docs.map(snapshot => snapshot.id));
  usersSnapshot.docs.forEach(snapshot => {
    const user = snapshot.data();
    [user.userIdNum, user.id].forEach(value => {
      if (value === undefined || value === null || String(value).trim() === "") return;
      const key = String(value);
      const uids = usersByNumericId.get(key) || new Set();
      uids.add(snapshot.id);
      usersByNumericId.set(key, uids);
    });
  });

  let batch = db.batch();
  let operationCount = 0;
  let profilesUpdated = 0;
  let requestsMigrated = 0;
  let requestsSkipped = 0;
  const commitBatch = async () => {
    if (operationCount === 0) return;
    if (applyChanges) await batch.commit();
    batch = db.batch();
    operationCount = 0;
  };
  const stage = async operation => {
    if (!applyChanges) return;
    operation(batch);
    operationCount += 1;
    if (operationCount >= 400) await commitBatch();
  };

  for (const snapshot of usersSnapshot.docs) {
    const profile = snapshot.data();
    const profileUpdates = {};
    if (Object.prototype.hasOwnProperty.call(profile, "phone")) {
      if (typeof profile.phone === "string") {
        const contactRef = db.doc(`userPrivateContacts/${snapshot.id}`);
        const contactSnapshot = await contactRef.get();
        if (!contactSnapshot.exists) {
          await stage(currentBatch => currentBatch.set(
            contactRef,
            { phone: profile.phone, updatedAt: FieldValue.serverTimestamp() }
          ));
        }
      }
      profileUpdates.phone = FieldValue.delete();
    }
    if (Object.prototype.hasOwnProperty.call(profile, "email")) {
      if (typeof profile.email === "string" && profile.email.trim()) {
        const emailRef = db.doc(`userPrivateEmails/${snapshot.id}`);
        const emailSnapshot = await emailRef.get();
        if (!emailSnapshot.exists) {
          await stage(currentBatch => currentBatch.set(
            emailRef,
            { email: profile.email }
          ));
        }
      }
      profileUpdates.email = FieldValue.delete();
    }
    if (Object.keys(profileUpdates).length > 0) {
      await stage(currentBatch => currentBatch.update(snapshot.ref, profileUpdates));
      profilesUpdated += 1;
    }
  }
  await commitBatch();

  const phoneRequests = await db.collection("phoneRequests").get();
  const requestGroups = new Map();
  const skippedRequestDetails = [];
  for (const snapshot of phoneRequests.docs) {
    const request = snapshot.data();
    const projectCode = String(request.projectCode || "").trim().toUpperCase();
    const requesterUid = typeof request.requesterUid === "string" && request.requesterUid.trim()
      ? request.requesterUid.trim()
      : usersByNumericId.get(String(request.requesterId))?.size === 1
        ? [...usersByNumericId.get(String(request.requesterId))][0]
        : null;
    const targetUid = typeof request.targetUid === "string" && request.targetUid.trim()
      ? request.targetUid.trim()
      : usersByNumericId.get(String(request.targetUserId))?.size === 1
        ? [...usersByNumericId.get(String(request.targetUserId))][0]
        : null;

    if (!projectCode
      || !requesterUid
      || !targetUid
      || !knownUserUids.has(requesterUid)
      || !knownUserUids.has(targetUid)) {
      requestsSkipped += 1;
      skippedRequestDetails.push({
        documentId: snapshot.id,
        reason: "missing project code or unambiguous user profile",
      });
      continue;
    }

    const canonicalId = `${projectCode}_${requesterUid}_${targetUid}`;
    const candidates = requestGroups.get(canonicalId) || [];
    candidates.push({ snapshot, request, projectCode, requesterUid, targetUid });
    requestGroups.set(canonicalId, candidates);
  }

  for (const [canonicalId, candidates] of requestGroups) {
    if (candidates.length > 1) {
      requestsSkipped += candidates.length;
      skippedRequestDetails.push(...candidates.map(({ snapshot }) => ({
        documentId: snapshot.id,
        reason: "multiple legacy requests map to the same canonical ID",
      })));
      continue;
    }

    const [{ snapshot, request, projectCode, requesterUid, targetUid }] = candidates;
    const canonicalRef = db.doc(`phoneRequests/${canonicalId}`);
    const canonicalSnapshot = await canonicalRef.get();
    if (!canonicalSnapshot.exists) {
      await stage(currentBatch => currentBatch.set(canonicalRef, {
        ...request,
        projectCode,
        requesterUid,
        targetUid,
      }));
    }
    if (snapshot.id !== canonicalId) {
      await stage(currentBatch => currentBatch.delete(snapshot.ref));
    }
    requestsMigrated += 1;
  }
  await commitBatch();

  console.info(JSON.stringify({
    projectId,
    mode: applyChanges ? "applied" : "dry-run",
    profilesUpdated,
    requestsMigrated,
    requestsSkipped,
    skippedRequestDetails,
  }, null, 2));
}

main().catch(error => {
  console.error("Private contact migration failed:", error);
  process.exitCode = 1;
});
