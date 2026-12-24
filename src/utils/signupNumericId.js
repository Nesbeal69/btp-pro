// Identifiant numérique d'un nouveau compte : l'heure de création donnée par Firebase Auth (serveur), pas
// celle de l'appareil. Les règles Firestore refusent un numéro à plus de 5 minutes de l'inscription ; un
// téléphone mal réglé peut donc toujours s'inscrire. Auth arrondit à la seconde : les ms viennent de l'appareil.
export function signupNumericId(creationTime, now = Date.now()) {
  const created = Date.parse(creationTime || '');
  return Number.isFinite(created) ? created + (now % 1000) : now;
}
