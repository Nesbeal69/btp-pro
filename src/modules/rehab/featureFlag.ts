const REHAB_OWNER_UID = 'FKVFRhISFZNJ33Ohz5OIAjUWGKj2';

export const isRehabEnabled = (user?: { uid?: string | null } | null): boolean =>
  user?.uid === REHAB_OWNER_UID;
