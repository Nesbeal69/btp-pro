// Mode de gestion de l'outillage (functions/equipmentMode.js) : présentation côté client.
// Le serveur décide de tout (mode, onboarding, droits) ; ce module ne fait que choisir l'écran à afficher.

export const EQUIPMENT_MODES = Object.freeze({ PROJECT: 'project', ASSIGNEE: 'assignee' });
export const MODE_CHOICES = Object.freeze([EQUIPMENT_MODES.PROJECT, EQUIPMENT_MODES.ASSIGNEE]);

// Écran de choix et vue « par personne » activés seulement par VITE_EQUIPMENT_MODES=on (émulateurs) tant
// que les paramètres (lot 4) ne sont pas livrés : en production l'onglet garde son comportement actuel.
export function equipmentModesEnabled(env = import.meta.env) {
  return env?.VITE_EQUIPMENT_MODES === 'on';
}

// Réponse de getEquipmentSetup par chantier, gardée pour la session (un appel par chantier ouvert).
export const setupCache = new Map();
// « Décider plus tard » : identifiants d'entreprise dont l'onboarding ne revient pas avant la prochaine session.
export const postponedOnboarding = new Set();

export function rememberEquipmentSetup(projectCode, setup) {
  if (projectCode && setup) setupCache.set(projectCode, setup);
}

// 'onboarding' | 'legacy' | 'pending' | null. Rien pour un compte sans rôle de pilotage.
export function setupNotice(setup) {
  if (!setup) return null;
  if (setup.needsOnboarding) return 'onboarding';
  if (!setup.canSteer) return null;
  if (setup.source === 'legacy') return 'legacy';
  if (!setup.mode) return 'pending';
  return null;
}

// Réponse de setEquipmentMode appliquée à l'état connu du chantier.
export function applyChosenMode(setup, result) {
  if (!setup || !result?.mode) return setup;
  return { ...setup, mode: result.mode, effectiveMode: result.mode, source: 'company', needsOnboarding: false };
}

// Changement de mode (onboarding ou paramètres) : tous les chantiers connus de l'entreprise basculent.
export function applyModeToCache(companyId, result) {
  if (!companyId || !result?.mode) return;
  for (const [code, known] of setupCache) {
    if (known.companyId === companyId) setupCache.set(code, applyChosenMode(known, result));
  }
}

export function modeErrorKey(error) {
  return error?.details?.reason === 'not-company-admin' ? 'tools.mode.errors.notCompanyAdmin' : 'tools.mode.errors.generic';
}
