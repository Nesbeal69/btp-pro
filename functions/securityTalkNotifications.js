const { notificationLifecycle } = require("./notificationExpiry");

const { notificationLanguage, renderNotification } = require("./notificationCopy");

function isValidNotificationUserId(value) {
  return (typeof value === 'number' && Number.isSafeInteger(value) && value > 0)
    || (typeof value === 'string' && value.trim() !== '');
}

const getNotificationLanguage = notificationLanguage;

function buildSecurityTalkNotifications({
  projectCode,
  talkId,
  talk,
  memberships,
  usersByUid,
  createdAt,
}) {
  if (!projectCode || !talkId || talk?.projectCode !== projectCode
    || !['all', 'team'].includes(talk.shareScope)
    || (talk.shareScope === 'all' && talk.teamId != null)
    || (talk.shareScope === 'team' && (typeof talk.teamId !== 'string' || !talk.teamId))) {
    return [];
  }

  // Mêmes règles que les autres modules : l'auteur n'est pas prévenu de sa propre causerie,
  // la préférence d'onglet est respectée, et le destinataire est identifié par son UID.
  const author = String(talk.authorUid || '').trim();
  const recipients = new Map();
  memberships.forEach(membership => {
    const uid = String(membership.userUid || '').trim();
    if (!uid
      || uid === author
      || membership.firestoreId !== `${uid}_${projectCode}`
      || membership.projectCode !== projectCode
      || membership.status !== 'approved'
      || (talk.shareScope === 'team' && membership.teamId !== talk.teamId)) {
      return;
    }

    const profile = usersByUid.get(uid);
    if (!profile || profile.status !== 'approved' || profile.notifTabs?.security === false) return;
    // Ancien identifiant numérique conservé s'il existe (compatibilité), jamais exigé.
    const targetUserId = [profile.userIdNum, profile.id].find(isValidNotificationUserId);

    const language = getNotificationLanguage(profile);
    const textParams = { title: String(talk.title || '').slice(0, 300) };
    const { title, message } = renderNotification('security.talk', textParams, language);
    recipients.set(uid, {
      documentId: `security-${talkId}-${uid}`,
      data: {
        projectCode,
        ...(targetUserId === undefined ? {} : { targetUserId }),
        targetUserUid: uid,
        tabName: 'security',
        title,
        message,
        language,
        textKey: 'security.talk',
        textParams,
        teamId: talk.shareScope === 'team' ? talk.teamId : null,
        scopeType: talk.shareScope === 'team' ? 'team' : 'user',
        isGlobalAdminBroadcast: false,
        securityTalkId: talkId,
        createdByUid: talk.authorUid,
        createdAt,
        ...notificationLifecycle(createdAt),
      },
    });
  });

  return [...recipients.values()];
}

module.exports = { buildSecurityTalkNotifications, getNotificationLanguage };
