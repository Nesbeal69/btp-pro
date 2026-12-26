import { Bell, Shield } from 'lucide-react';

const TABS = [['planning', 'nav.planning'], ['requests', 'nav.material'], ['reclamations', 'nav.complaints'], ['workers', 'nav.workers'], ['tools', 'nav.tools'], ['pointage', 'nav.attendance']];
const RIGHTS = [
  ['canViewPlanning', 'nav.planning'], ['canViewRequests', 'nav.material'], ['canViewReclamations', 'nav.complaints'], ['canViewWorkers', 'nav.workers'],
  ['canViewTools', 'nav.tools'], ['canViewPointage', 'nav.attendance'], ['canViewQuitus', 'nav.quitus'],
];
const CREATION_RIGHTS = [['canAddRequest', 'accounts.allowRequests'], ['canAddReclamation', 'memberForm.allowReclamations']];

const Check = ({ checked, onChange, label }) => (
  <label className="flex min-h-10 cursor-pointer items-center gap-2 font-medium md:min-h-7">
    <input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} className="h-4 w-4 shrink-0 rounded text-blue-600" />
    <span className="min-w-0">{label}</span>
  </label>
);

const Group = ({ Icon, title, children }) => (
  <fieldset className="border-t border-slate-100 pt-3">
    <legend className="float-left mb-2 flex w-full items-center gap-1.5 text-xs font-bold text-slate-800"><Icon className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />{title}</legend>
    <div className="clear-both space-y-2">{children}</div>
  </fieldset>
);
const GRID = 'grid grid-cols-2 gap-x-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs';

// Alertes reçues par onglet. `value` : fiche en cours de saisie ; `onPatch` reçoit les champs changés.
export function NotifTabFields({ t, value, onPatch, office = false }) {
  return (
    <Group Icon={Bell} title={t('memberForm.notifTabs')}>
      <div className={GRID}>
        {TABS.filter(([tab]) => !office || tab !== 'pointage').map(([tab, label]) => (
          <Check key={tab} label={t(label)} checked={value.notifTabs?.[tab] ?? true} onChange={checked => onPatch({ notifTabs: { ...value.notifTabs, [tab]: checked } })} />
        ))}
      </div>
    </Group>
  );
}

// Droits par module, tels qu'enregistrés. `lead` : chef d'équipe avec une équipe, à qui les règles ouvrent tout son
// périmètre quelles que soient les cases ; elles ne sont donc pas proposées. `office` : bureau, sans Pointage
// (rien à saisir ni à valider) ; le droit enregistré n'est pas modifié.
export function AccessRightFields({ t, value, onPatch, lead = false, office = false }) {
  if (lead) {
    return (
      <Group Icon={Shield} title={t('memberForm.accessTabs')}>
        <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-700">{t('memberForm.leadAccess')}</p>
      </Group>
    );
  }
  return (
    <Group Icon={Shield} title={t('memberForm.accessTabs')}>
      <div className={GRID}>
        {RIGHTS.filter(([field]) => !office || field !== 'canViewPointage').map(([field, label]) => <Check key={field} label={t(label)} checked={value[field] === true} onChange={checked => onPatch({ [field]: checked })} />)}
      </div>
      <div className={GRID}>
        {CREATION_RIGHTS.map(([field, label]) => <Check key={field} label={t(label)} checked={value[field] === true} onChange={checked => onPatch({ [field]: checked })} />)}
      </div>
    </Group>
  );
}
