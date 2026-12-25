// Onglet réservé aux formules payantes (Outillage, Quitus) sur un chantier Essentiel.
// Derrière la fenêtre : une maquette, jamais l'onglet. Rien n'est lu ni chargé, donc rien à découvrir sous le flou.
// Le refus réel est dans firestore.rules, storage.rules et les Cloud Functions ; ici, seulement l'explication.
import { ArrowLeft, Check, CheckCircle2, ClipboardSignature, CreditCard, Folder, Lock, TriangleAlert, Wrench } from 'lucide-react';
import { FIRST_PAID_PLAN_ID, PAID_FEATURES } from '../utils/billingPlans';
import { CANCEL_BUTTON, PRIMARY_BUTTON } from './ui/focus';
import PageHeader from './ui/PageHeader';
import { Sheet } from './ui/Sheet';
import StatStrip from './ui/StatStrip';

const BENEFITS = ['b1', 'b2', 'b3'];

// `onUpgrade` : null pour qui ne gère pas l'abonnement de ce chantier (il est alors orienté vers le responsable).
// `closeLabel` : ce que fait la fermeture, retour à l'accueil depuis l'onglet ou à la réclamation depuis un raccourci.
export function PlanLockDialog({ t, feature, onUpgrade = null, onClose, closeLabel }) {
  const others = PAID_FEATURES.filter(id => id !== feature).map(id => t(`nav.${id}`)).join(', ');
  return (
    <Sheet
      placement="center" lightBackdrop icon={Lock} title={t(`billing.paidTab.${feature}.title`)} closeLabel={closeLabel} onClose={onClose}
      footer={(
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" onClick={onClose} className={`${CANCEL_BUTTON} max-sm:w-full`}><ArrowLeft className="h-4 w-4" aria-hidden="true" />{closeLabel}</button>
          {onUpgrade && <button type="button" onClick={onUpgrade} className={`${PRIMARY_BUTTON} max-sm:order-first max-sm:w-full`}><CreditCard className="h-4 w-4" aria-hidden="true" />{t('billing.paidTab.cta')}</button>}
        </div>
      )}
    >
      <div className="space-y-4" data-plan-lock={feature}>
        <p className="text-sm leading-relaxed text-slate-700">
          {t('billing.paidTab.body', { plan: t(`billing.plans.${FIRST_PAID_PLAN_ID}.name`), price: t('landing.equipePrice') })}
        </p>
        <ul className="space-y-2">
          {BENEFITS.map(id => (
            <li key={id} className="flex items-start gap-2 text-sm text-slate-800">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />{t(`billing.paidTab.${feature}.${id}`)}
            </li>
          ))}
        </ul>
        <p className="text-[13px] text-slate-600">{t('billing.paidTab.also', { tab: others })} {t('billing.paidTab.kept')}</p>
        {!onUpgrade && <p className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">{t('billing.paidTab.ask')}</p>}
      </div>
    </Sheet>
  );
}

const PREVIEW = {
  tools: { Icon: Wrench, stats: [[Wrench, 'info', 24], [CheckCircle2, 'ok', 17], [TriangleAlert, 'watch', 3]] },
  quitus: { Icon: ClipboardSignature, stats: [[ClipboardSignature, 'watch', 4], [CheckCircle2, 'ok', 18], [Folder, 'info', 5]] },
};
const ROWS = ['w-40', 'w-56', 'w-48', 'w-36', 'w-52', 'w-44', 'w-60'];
const Bar = ({ className }) => <span className={`block h-3 rounded bg-slate-300 ${className}`} />;

// Chiffres et lignes fictifs. `inert` : ni clic, ni focus clavier, ni lecture d'écran.
export function LockedPreview({ t, feature }) {
  const { Icon, stats } = PREVIEW[feature];
  return (
    <div inert aria-hidden="true" data-locked-preview={feature} className="pointer-events-none max-h-[calc(100dvh-8rem)] select-none space-y-4 overflow-hidden blur-[5px]">
      <PageHeader title={t(`nav.${feature}`)} actions={<span className={PRIMARY_BUTTON}><Bar className="w-24 bg-white/70" /></span>} />
      <StatStrip label="" items={stats.map(([StatIcon, tone, value], index) => ({ id: `preview-${index}`, label: <Bar className="w-20" />, value, Icon: StatIcon, tone }))} />
      <div className="app-panel divide-y divide-slate-200">
        {ROWS.map((width, index) => (
          <div key={width} className="flex items-center gap-4 px-4 py-3.5">
            <Icon className="h-5 w-5 shrink-0 text-blue-600" />
            <span className="min-w-0 flex-1 space-y-2"><Bar className={`max-w-full bg-slate-500 ${width}`} /><Bar className="w-28" /></span>
            <span className={`h-6 w-20 shrink-0 rounded-full ${index % 3 === 1 ? 'bg-amber-200' : 'bg-emerald-200'}`} />
          </div>
        ))}
      </div>
    </div>
  );
}

// `dialog` à false pendant que la fenêtre d'abonnement est ouverte par-dessus.
export default function LockedTab({ t, feature, dialog = true, onUpgrade, onHome }) {
  return (
    <>
      <LockedPreview t={t} feature={feature} />
      {dialog && <PlanLockDialog t={t} feature={feature} onUpgrade={onUpgrade} onClose={onHome} closeLabel={t('billing.paidTab.home')} />}
    </>
  );
}
