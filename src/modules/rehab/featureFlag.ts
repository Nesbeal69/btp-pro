const ADMIN_EMAILS = String(import.meta.env.VITE_REHAB_ADMIN_EMAILS ?? '')
  .split(',')
  .map((e: string) => e.trim().toLowerCase())
  .filter(Boolean);

export const isRehabEnabled = (user?: { email?: string | null; role?: string | null } | null): boolean => {
  if (import.meta.env.VITE_ENABLE_REHAB_MODULE === 'true') return true;
  if (!user) return false;
  if (user.role === 'admin') return true;
  return !!user.email && ADMIN_EMAILS.includes(user.email.toLowerCase());
};
