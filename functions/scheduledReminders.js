const { createHash } = require("node:crypto");
const { notificationLifecycle } = require("./notificationExpiry");

const parisParts = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Paris",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function localParts(date) {
  return Object.fromEntries(parisParts.formatToParts(date).map(part => [part.type, part.value]));
}

function parisDate(date) {
  const parts = localParts(date);
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function parseStartTime(value) {
  if (typeof value !== "string") return null;
  const match = value.match(/^\s*(\d{1,2})\s*(h|:)\s*(\d{2})?(?=\s|[-–—]|$)/i);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[3] || 0);
  if (hour > 23 || minute > 59 || (match[2] === ":" && !match[3])) return null;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

function parisInstant(date, time) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "") || !/^\d{2}:\d{2}$/.test(time || "")) return null;
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const wallTime = Date.UTC(year, month - 1, day, hour, minute);
  const offsets = new Set([-48, 0, 48].map(hours => {
    const instant = new Date(wallTime + hours * 3600000);
    const p = localParts(instant);
    return Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute))
      - instant.getTime();
  }));
  const matching = [...offsets].map(offset => wallTime - offset).filter(timestamp => {
    const p = localParts(new Date(timestamp));
    return `${p.year}-${p.month}-${p.day}` === date && `${p.hour}:${p.minute}` === time;
  });
  return matching.length ? new Date(Math.min(...matching)) : null;
}

function reminderConfig(env = process.env) {
  const enabled = env.SCHEDULED_REMINDERS_ENABLED ?? "true";
  if (!["true", "false"].includes(enabled)) throw new Error("SCHEDULED_REMINDERS_ENABLED must be true or false");
  const minutes = env.SCHEDULED_REMINDER_LEAD_MINUTES ?? "0";
  if (!/^\d+$/.test(minutes) || Number(minutes) > 1440) {
    throw new Error("SCHEDULED_REMINDER_LEAD_MINUTES must be an integer between 0 and 1440");
  }
  return { enabled: enabled === "true", leadMinutes: Number(minutes) };
}

function reminderDateRange(now, leadMinutes, catchupMinutes = 5) {
  const end = now.getTime() + leadMinutes * 60000;
  const dates = [parisDate(new Date(end - catchupMinutes * 60000)), parisDate(new Date(end))].sort();
  return { start: dates[0], end: dates[1] };
}

function isDue(instant, now, leadMinutes, catchupMinutes = 5) {
  if (!instant) return false;
  const age = now.getTime() - (instant.getTime() - leadMinutes * 60000);
  return age >= 0 && age < catchupMinutes * 60000;
}

function validId(value) {
  return (Number.isSafeInteger(value) && value > 0) || (typeof value === "string" && value.trim() !== "");
}

function eventId(parts) {
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}

function commonNotification(projectCode, tabName, source, title, message) {
  return {
    projectCode, tabName, title, message,
    createdByUid: source.createdByUid || "scheduled-reminder",
    createdAt: new Date().toISOString(),
    ...notificationLifecycle(),
    scheduledReminder: true,
  };
}

function planReminders(plan, planId, now, leadMinutes) {
  if (typeof plan.projectCode !== "string" || !plan.projectCode.trim()) return [];
  const teamId = typeof plan.teamId === "string" && plan.teamId.trim() ? plan.teamId : null;
  if (plan.teamId != null && !teamId) return [];
  const targets = plan.targetUserId != null ? [plan.targetUserId] : plan.targetUserIds;
  if (!Array.isArray(targets) || !targets.length) return [];
  const tasks = Array.isArray(plan.tasksList) && plan.tasksList.length
    ? plan.tasksList : [{ title: plan.title, description: plan.description, timeLabel: plan.timeLabel || "08h00 - 17h00" }];
  const results = [];
  tasks.forEach((task, index) => {
    const time = parseStartTime(task?.timeLabel);
    const instant = parisInstant(plan.date, time);
    if (!isDue(instant, now, leadMinutes) || typeof task?.title !== "string" || !task.title.trim()) return;
    for (const target of new Set(targets)) {
      if (!validId(target)) continue;
      if (target === "all" && !teamId
        && !(plan.scopeType === "project" && plan.isGlobalAdminBroadcast === true)) continue;
      const taskId = typeof task.reminderTaskId === "string" && task.reminderTaskId
        ? task.reminderTaskId : `legacy-${index}`;
      const id = eventId(["plan", plan.projectCode, plan.assignmentGroupId || planId, taskId, plan.date, time, target, teamId]);
      const detail = typeof task.description === "string" && task.description.trim()
        ? ` — ${task.description.trim()}` : "";
      const notification = {
        ...commonNotification(plan.projectCode, "planning", plan, `Tâche à ${time} : ${task.title.trim()}`,
          `${plan.projectCode} · ${time} — ${task.title.trim()}${detail}`),
        targetUserId: target,
        teamId,
        scopeType: teamId ? "team" : target === "all" ? "project" : "user",
        isGlobalAdminBroadcast: target === "all" && !teamId,
      };
      results.push({ id, scheduledAt: instant, notifications: [notification] });
    }
  });
  return results;
}

function reclamationReminders(reclamation, documentId, now, leadMinutes) {
  const status = String(reclamation.status || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  if (reclamation.hasRdv !== true || reclamation.isArchived || reclamation.archivedAt
    || ["fait", "termine", "terminee", "clos", "cloture", "cloturee", "annule", "annulee"].includes(status)
    || typeof reclamation.projectCode !== "string" || !reclamation.projectCode.trim()) return [];
  const time = parseStartTime(reclamation.rdvTime);
  const instant = parisInstant(reclamation.rdvDate, time);
  if (!isDue(instant, now, leadMinutes) || typeof reclamation.observation !== "string"
    || !reclamation.observation.trim()) return [];

  if (reclamation.targetTeamIds != null && !Array.isArray(reclamation.targetTeamIds)) return [];
  const rawTeams = [...(reclamation.targetTeamIds || []), ...(reclamation.teamId == null ? [] : [reclamation.teamId])];
  if (rawTeams.some(team => typeof team !== "string" || !team.trim())) return [];
  const teams = [...new Set(rawTeams)];
  const creator = typeof reclamation.createdByUid === "string" && reclamation.createdByUid.trim()
    ? reclamation.createdByUid : null;
  if (!teams.length && !creator) return [];
  if (teams.length > 450) throw new Error(`Too many teams for reclamation ${documentId}`);
  const location = [
    reclamation.projectCode,
    reclamation.building ? `Bâtiment ${reclamation.building}` : "",
    reclamation.apartment ? `Logement ${reclamation.apartment}` : "",
    reclamation.floor ? `Étage ${reclamation.floor}` : "",
  ].filter(Boolean).join(" · ");
  const common = commonNotification(reclamation.projectCode, "reclamations", reclamation,
    `Rendez-vous réclamation à ${time}`, `${location} · ${time} — ${reclamation.observation.trim()}`);
  const notifications = teams.length
    ? teams.map(teamId => ({ ...common, targetUserId: "all", teamId, scopeType: "team", isGlobalAdminBroadcast: false }))
    : [{ ...common, targetUserId: creator, targetUserUid: creator, teamId: null, scopeType: "user", isGlobalAdminBroadcast: false }];
  return [{
    id: eventId(["reclamation", reclamation.projectCode, documentId, reclamation.rdvDate, time]),
    scheduledAt: instant,
    notifications,
  }];
}

async function queueReminder({ db, sourceRef, candidateId, kind, now, leadMinutes }) {
  const eventRef = db.collection("scheduledReminderEvents").doc(candidateId);
  return db.runTransaction(async transaction => {
    const [source, event] = await Promise.all([transaction.get(sourceRef), transaction.get(eventRef)]);
    if (!source.exists || event.exists) return false;
    const candidates = kind === "plan"
      ? planReminders(source.data(), source.id, now, leadMinutes)
      : reclamationReminders(source.data(), source.id, now, leadMinutes);
    const candidate = candidates.find(item => item.id === candidateId);
    if (!candidate) return false;
    const personal = candidate.notifications.find(notification => notification.targetUserUid);
    let personalId = null;
    if (personal) {
      const profile = await transaction.get(db.collection("users").doc(personal.targetUserUid));
      const data = profile.data();
      if (data) {
        personalId = validId(data.userIdNum) ? data.userIdNum : validId(data.id) ? data.id : null;
      }
    }
    transaction.create(eventRef, {
      sourcePath: sourceRef.path, kind, scheduledAt: candidate.scheduledAt,
      createdAt: now, notificationCount: candidate.notifications.length,
    });
    candidate.notifications.forEach((notification, index) => {
      transaction.create(db.collection("notifications").doc(`reminder-${candidateId}-${index}`), {
        ...notification,
        ...(notification.targetUserUid && personalId != null ? { targetUserId: personalId } : {}),
        reminderSourcePath: sourceRef.path,
        reminderEventId: candidateId,
        reminderKind: kind,
        reminderLeadMinutes: leadMinutes,
        ...(kind === "plan" ? { reminderGroupId: source.data().assignmentGroupId || source.id } : {}),
      });
    });
    transaction.update(sourceRef, { [`scheduledReminders.${candidateId}`]: now });
    return true;
  });
}

async function claimReminderPush({ db, notificationRef, now, claimedAt }) {
  return db.runTransaction(async transaction => {
    const snapshot = await transaction.get(notificationRef);
    if (!snapshot.exists || snapshot.data().reminderPushAttemptedAt) return false;
    const notification = snapshot.data();
    const expectedCollection = notification.reminderKind === "plan" ? "plans"
      : notification.reminderKind === "reclamation" ? "reclamations" : null;
    const path = typeof notification.reminderSourcePath === "string"
      ? notification.reminderSourcePath.split("/") : [];
    if (!expectedCollection || path.length !== 2 || path[0] !== expectedCollection || !path[1]
      || typeof notification.reminderEventId !== "string" || !/^[a-f0-9]{64}$/.test(notification.reminderEventId)
      || !Number.isInteger(notification.reminderLeadMinutes)
      || notification.reminderLeadMinutes < 0 || notification.reminderLeadMinutes > 1440) {
      throw new Error("Invalid scheduled reminder notification");
    }
    const event = await transaction.get(db.collection("scheduledReminderEvents").doc(notification.reminderEventId));
    const prefix = `reminder-${notification.reminderEventId}-`;
    const index = notificationRef.id.startsWith(prefix) ? notificationRef.id.slice(prefix.length) : "";
    if (!event.exists || event.data().sourcePath !== notification.reminderSourcePath
      || event.data().kind !== notification.reminderKind || !/^(0|[1-9]\d*)$/.test(index)
      || Number(index) >= event.data().notificationCount) return false;
    const source = await transaction.get(db.doc(notification.reminderSourcePath));
    const findMatchingNotification = document => {
      if (!document.exists) return null;
      const candidates = notification.reminderKind === "plan"
        ? planReminders(document.data(), document.id, now, notification.reminderLeadMinutes)
        : reclamationReminders(document.data(), document.id, now, notification.reminderLeadMinutes);
      const candidate = candidates.find(item => item.id === notification.reminderEventId);
      return candidate?.notifications.find(item =>
        item.projectCode === notification.projectCode && item.tabName === notification.tabName
        && item.scopeType === notification.scopeType
        && item.teamId === notification.teamId && item.targetUserUid === notification.targetUserUid
        && (item.targetUserUid ? true : item.targetUserId === notification.targetUserId)
      ) || null;
    };
    let matching = findMatchingNotification(source);
    if (!matching && notification.reminderKind === "plan"
      && typeof notification.reminderGroupId === "string" && notification.reminderGroupId) {
      const replacements = await transaction.get(db.collection("plans")
        .where("assignmentGroupId", "==", notification.reminderGroupId));
      matching = replacements.docs.map(findMatchingNotification).find(Boolean) || null;
    }
    if (!matching) return false;
    transaction.update(notificationRef, {
      reminderPushAttemptedAt: claimedAt, title: matching.title, message: matching.message,
    });
    return { title: matching.title, message: matching.message };
  });
}

module.exports = {
  parseStartTime, parisInstant, reminderConfig, reminderDateRange, isDue,
  planReminders, reclamationReminders, queueReminder, claimReminderPush,
};
