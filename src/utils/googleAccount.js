// Compte Google : règles sans React ni Firebase.
const hasProvider = (user, id) => Boolean(user?.providerData?.some(provider => provider?.providerId === id));

export const hasGoogle = user => hasProvider(user, 'google.com');
export const hasPassword = user => hasProvider(user, 'password');

// Réponses d'inscription déjà connues grâce à Google. Le prénom et le nom restent modifiables, la saisie est gardée.
export function googleSignupFields(user, current) {
  const [first = '', ...rest] = String(user?.displayName || '').trim().split(/\s+/);
  return {
    ...current,
    google: true,
    email: user?.email || '',
    password: '',
    firstName: current.firstName || first,
    lastName: current.lastName || rest.join(' '),
  };
}

// Message à afficher, ou '' si la personne a seulement refermé la fenêtre.
export function googleErrorKey(code) {
  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
    case 'auth/user-cancelled':
      return '';
    case 'auth/popup-blocked': return 'auth.google.blocked';
    case 'auth/account-exists-with-different-credential': return 'auth.google.passwordAccount';
    case 'auth/operation-not-allowed':
    case 'auth/unauthorized-domain': return 'auth.google.unavailable';
    default: return 'auth.errors.loginFailed';
  }
}
