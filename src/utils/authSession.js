export function getAuthCurrentUser(auth) {
  return auth?.currentUser ?? null;
}
