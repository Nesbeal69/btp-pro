// Multi-chantiers & rôles : aperçu de liste de chantiers (données fictives) + 3 cartes de rôles.
import { Briefcase, Building2, Check, HardHat } from 'lucide-react';
import { SectionHeading } from './ui';
import { container, stagger } from './theme';

// Lignes d'exemple : noms fictifs (aucun chantier réel). Remplaçables par une capture anonymisée.
const ROWS = [
  ['tableRow1', 3, 12, 'active'],
  ['tableRow2', 2, 5, 'active'],
  ['tableRow3', 1, 0, 'archived'],
];

const ROLES = [
  [Building2, 'roleDirector'],
  [Briefcase, 'roleConductor'],
  [HardHat, 'roleLead'],
];

function ProjectsTable({ t }) {
  return (
    <div data-reveal className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
        <p className="text-sm font-black text-slate-900">{t('landing.tableTitle')}</p>
        <p className="text-[11px] text-slate-400">{t('landing.exampleData')}</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
            <tr>
              <th scope="col" className="px-3 py-2.5 sm:px-4">{t('landing.tableProject')}</th>
              <th scope="col" className="hidden px-4 py-2.5 text-right sm:table-cell">{t('landing.tableTeams')}</th>
              <th scope="col" className="px-4 py-2.5 text-right">{t('landing.tableReserves')}</th>
              <th scope="col" className="px-4 py-2.5">{t('landing.tableStatus')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {ROWS.map(([name, teams, reserves, status]) => (
              <tr key={name} className="transition-colors hover:bg-steel-soft/30">
                <td className="px-4 py-3 font-semibold text-slate-800">{t(`landing.${name}`)}</td>
                <td className="hidden px-4 py-3 text-right tabular-nums text-slate-600 sm:table-cell">{teams}</td>
                <td className="px-4 py-3 text-right tabular-nums text-slate-600">{reserves}</td>
                <td className="px-4 py-3">
                  <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ${
                    status === 'active' ? 'bg-emerald-50 text-emerald-800 ring-emerald-200' : 'bg-slate-100 text-slate-600 ring-slate-200'
                  }`}>
                    {t(status === 'active' ? 'landing.statusActive' : 'landing.statusArchived')}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function RolesSection({ t }) {
  return (
    <section className="bg-slate-50 py-20 sm:py-24">
      <div className={container}>
        <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
          <SectionHeading eyebrow={t('landing.rolesEyebrow')} title={t('landing.rolesTitle')} text={t('landing.rolesText')} />
          <ProjectsTable t={t} />
        </div>

        <div className="mt-12 grid gap-4 md:grid-cols-3">
          {ROLES.map(([Icon, key], index) => (
            <div key={key} data-reveal style={stagger(index)}>
              <article className="vitrine-lift flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-6">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand text-white"><Icon size={20} aria-hidden="true" /></span>
                <h3 className="mt-4 text-lg font-black text-slate-900">{t(`landing.${key}`)}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">{t(`landing.${key}Text`)}</p>
                <ul className="mt-5 space-y-2 border-t border-slate-100 pt-4">
                  {[1, 2, 3].map(point => (
                    <li key={point} className="flex items-start gap-2 text-sm font-semibold text-slate-700">
                      <Check size={16} className="mt-0.5 shrink-0 text-steel" aria-hidden="true" /> {t(`landing.${key}Point${point}`)}
                    </li>
                  ))}
                </ul>
              </article>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
