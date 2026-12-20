import { useEffect, useState } from 'react';
import EquipmentOnboarding, { EquipmentModeNotice } from './EquipmentOnboarding';
import {
  EQUIPMENT_MODES, applyChosenMode, equipmentModesEnabled, modeErrorKey, postponedOnboarding as postponed, rememberEquipmentSetup, setupCache,
  setupNotice,
} from './equipmentMode';

// Devant l'onglet Outillage : demande au serveur le mode du chantier actif, propose l'onboarding à
// l'administrateur d'entreprise, affiche un bandeau aux rôles de pilotage. Mode « assignee » : vue de
// l'entreprise (renderAssignee) à la place de l'onglet par chantier. En cas d'erreur réseau, l'onglet
// s'affiche comme aujourd'hui (mode par chantier).
export default function EquipmentModeGate({ t, projectCode, call, enabled = equipmentModesEnabled(), renderAssignee = null, children }) {
  const [loaded, setLoaded] = useState(() => ({ code: projectCode, setup: setupCache.get(projectCode) || null }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [, setPostponedCount] = useState(postponed.size);
  const setup = loaded.code === projectCode && loaded.setup ? loaded.setup : setupCache.get(projectCode) || null;

  useEffect(() => {
    if (!enabled || !projectCode || setupCache.has(projectCode)) return undefined;
    let cancelled = false;
    call('getEquipmentSetup', { projectCode })
      .then(result => {
        rememberEquipmentSetup(projectCode, result);
        if (!cancelled) setLoaded({ code: projectCode, setup: result });
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [enabled, projectCode, call]);

  if (!enabled) return children;

  const choose = async mode => {
    setBusy(true);
    setError('');
    try {
      const result = await call('setEquipmentMode', { mode, companyId: setup.companyId });
      for (const [code, known] of setupCache) {
        if (known.companyId === setup.companyId) setupCache.set(code, applyChosenMode(known, result));
      }
      setLoaded({ code: projectCode, setup: applyChosenMode(setup, result) });
    } catch (chooseError) {
      setError(t(modeErrorKey(chooseError)));
    } finally {
      setBusy(false);
    }
  };
  const later = () => {
    postponed.add(setup.companyId);
    setPostponedCount(postponed.size);
  };

  if (setup?.effectiveMode === EQUIPMENT_MODES.ASSIGNEE && renderAssignee) return renderAssignee(setup);
  const notice = setupNotice(setup);
  if (notice === 'onboarding' && !postponed.has(setup.companyId)) {
    return <EquipmentOnboarding t={t} busy={busy} error={error} onChoose={choose} onLater={later} />;
  }
  return (
    <>
      <EquipmentModeNotice t={t} notice={notice === 'onboarding' ? 'pending' : notice} />
      {children}
    </>
  );
}
