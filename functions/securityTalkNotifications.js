const { notificationLifecycle } = require("./notificationExpiry");

const notificationCopy = {
  fr: ['Nouvelle causerie sécurité', title => `Nouvelle causerie à consulter : ${title}`],
  en: ['New safety briefing', title => `New briefing to review: ${title}`],
  pt: ['Nova reunião de segurança', title => `Nova reunião para consultar: ${title}`],
  ro: ['Discuție nouă de siguranță', title => `Discuție nouă de consultat: ${title}`],
};

function isValidNotificationUserId(value) {
  return (typeof value === 'number' && Number.isSafeInteger(value) && value > 0)
    || (typeof value === 'string' && value.trim() !== '');
}

function getNotificationLanguage(profile) {
  const language = String(profile.language || profile.locale || 'fr')
    .trim()
    .toLowerCase()
    .split(/[-_]/)[0];
  return Object.prototype.hasOwnProperty.call(notificationCopy, language) ? language : 'fr';
}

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

  const recipients = new Map();
  memberships.forEach(membership => {
    const uid = String(membership.userUid || '').trim();
    if (!uid
      || membership.firestoreId !== `${uid}_${projectCode}`
      || membership.projectCode !== projectCode
      || membership.status !== 'approved'
      || (talk.shareScope === 'team' && membership.teamId !== talk.teamId)) {
      return;
    }

    const profile = usersByUid.get(uid);
    if (!profile || profile.status !== 'approved') return;
    const targetUserId = [profile.userIdNum, profile.id]
      .find(isValidNotificationUserId);
    if (!isValidNotificationUserId(targetUserId)) return;

    const language = getNotificationLanguage(profile);
    const [title, message] = notificationCopy[language] || notificationCopy.fr;
    recipients.set(uid, {
      documentId: `security-${talkId}-${uid}`,
      data: {
        projectCode,
        targetUserId,
        targetUserUid: uid,
        tabName: 'security',
        title,
        message: message(talk.title || ''),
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
