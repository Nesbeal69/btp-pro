// Appels aux Cloud Functions qui appliquent les limites de formule (functions/projectAdmin.js).
// Le SDK Functions est chargé à la demande, comme le reste de Firebase.

const FUNCTIONS_REGION = 'europe-west9';
let callablesPromise = null;

function loadCallables() {
  callablesPromise ||= Promise.all([import('../firebase'), import('firebase/functions')])
    .then(([firebase, functionsSdk]) => {
      const functions = functionsSdk.getFunctions(firebase.app, FUNCTIONS_REGION);
      // Mode émulateur : Functions locales (jamais celles de production).
      if (firebase.USE_EMULATORS) {
        functionsSdk.connectFunctionsEmulator(functions, firebase.EMULATOR_HOST, firebase.EMULATOR_PORTS.functions);
      }
      return { functions, httpsCallable: functionsSdk.httpsCallable };
    })
    .catch(error => {
      callablesPromise = null;
      throw error;
    });
  return callablesPromise;
}

// Renvoie `data` ; une erreur garde `details.reason` (ex. « limit-projects ») pour l'interface.
export async function callProjectAdmin(name, payload) {
  const { functions, httpsCallable } = await loadCallables();
  const result = await httpsCallable(functions, name)(payload);
  return result.data;
}
