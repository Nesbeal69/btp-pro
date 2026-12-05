export function getChatReadMarkerKey(userUid, projectCode, channelId) {
  return `btp:chat-read:${[userUid, projectCode, channelId]
    .map(value => encodeURIComponent(String(value || '').trim()))
    .join(':')}`;
}

export function parseChatReadMarker(value) {
  if (value === null || value === undefined || value === '') return null;
  const timestamp = Number(value);
  return Number.isFinite(timestamp) && timestamp >= 0 ? timestamp : null;
}

export function getLatestChatMessageTimestamp(messages) {
  if (!Array.isArray(messages)) return 0;

  return messages.reduce((latest, message) => {
    const createdAt = message.createdAt;
    const timestamp = typeof createdAt?.toMillis === 'function'
      ? createdAt.toMillis()
      : createdAt instanceof Date
        ? createdAt.getTime()
        : Number(createdAt);
    return Number.isFinite(timestamp) ? Math.max(latest, timestamp) : latest;
  }, 0);
}

export function countUnreadChatMessages(messages, userUid, readAt) {
  if (!Array.isArray(messages) || !userUid) return 0;

  return messages.reduce((count, message) => {
    const createdAt = message.createdAt;
    const timestamp = typeof createdAt?.toMillis === 'function'
      ? createdAt.toMillis()
      : createdAt instanceof Date
        ? createdAt.getTime()
        : Number(createdAt);

    return message.authorUid !== userUid && Number.isFinite(timestamp) && timestamp > readAt
      ? count + 1
      : count;
  }, 0);
}
