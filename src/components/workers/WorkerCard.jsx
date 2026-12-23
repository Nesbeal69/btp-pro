import { ChevronDown, Phone, PhoneOff } from 'lucide-react';
import UserAvatar from '../UserAvatar';
import { NO_TEAM_TONE, initials, roleBadge } from './workerStyle';

const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600';

/**
 * Carte d'un collaborateur : qui, quel rôle, quelle équipe, et l'appel en un geste.
 * Affichage seulement : App.jsx décide des droits (`phone` absent si le numéro est masqué, `onManageMission`, `children`).
 * - teamLabel : null pour un rôle hors terrain ; - onRequestPhone : demande d'accès à un numéro masqué ;
 * - children : options repliées sous la carte.
 */
export default function WorkerCard({
  t, user, roleKey, roleLabel, teamLabel = null, teamTone = NO_TEAM_TONE, mission = null, onManageMission = null,
  phone = '', phoneLabel = '', onRequestPhone = null, expanded, onToggle, detailsId, children,
}) {
  const fullName = `${user.firstName || ''} ${user.name || ''}`.trim();
  return (
    <article className="app-lift flex min-w-0 flex-col rounded-2xl border border-slate-200 bg-white p-3.5">
      <div className="flex items-start gap-3">
        <UserAvatar user={{ photoURL: user.photoURL, initial: initials(user) }} size="h-12 w-12" shape="rounded-xl" tone={teamTone} text="text-base" />
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-extrabold leading-tight text-slate-950 [overflow-wrap:anywhere]">{fullName}</h3>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs">
            <span className={`rounded-md px-2 py-0.5 font-bold ${roleBadge(roleKey)}`}>{roleLabel}</span>
            {teamLabel && (
              <span className="flex min-w-0 items-center gap-1.5 font-semibold text-slate-700">
                <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${teamTone}`} aria-hidden="true" />
                <span className="truncate">{teamLabel}</span>
              </span>
            )}
          </div>
        </div>
      </div>

      {mission && (
        <div className={`mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
          mission.overdue ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-900'
        }`}>
          <span>
            {t(`access.type.${mission.type}`)}{mission.endAt ? ` · ${t(mission.overdue ? 'access.overdue' : 'access.until', { date: mission.endAt })}` : ''}
          </span>
          {onManageMission && (
            <button type="button" onClick={onManageMission} className={`min-h-9 rounded-md font-bold text-blue-700 underline-offset-2 hover:underline md:min-h-6 ${FOCUS}`}>
              {t('access.manageMission')}
            </button>
          )}
        </div>
      )}

      <div className="mt-3 flex items-stretch gap-2">
        {phone ? (
          <a
            href={`tel:${phone.replace(/\s+/g, '')}`}
            title={t('workers.phoneDirect')}
            aria-label={`${t('workers.phoneDirect')} : ${fullName}, ${phoneLabel}`}
            className={`app-key flex min-h-11 min-w-0 flex-1 items-center justify-center gap-2 px-3 text-sm font-extrabold text-slate-950 transition hover:text-emerald-800 ${FOCUS}`}
          >
            <Phone className="h-4 w-4 shrink-0 fill-emerald-600 text-emerald-600" aria-hidden="true" />
            <span className="truncate">{phoneLabel}</span>
          </a>
        ) : (
          <div className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 text-xs font-semibold text-slate-600">
            <PhoneOff className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
            <span className="min-w-0 flex-1">{onRequestPhone ? t('workers.hiddenNumber') : t('workers.noPhone')}</span>
            {onRequestPhone && (
              <button type="button" onClick={onRequestPhone} className={`min-h-11 shrink-0 rounded-md font-bold text-blue-700 underline-offset-2 hover:underline ${FOCUS}`}>
                {t('workers.requestPhone')}
              </button>
            )}
          </div>
        )}
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={detailsId}
          aria-label={t(expanded ? 'workers.hideOptions' : 'workers.showOptions', { name: fullName })}
          onClick={onToggle}
          className={`app-key flex min-h-11 w-11 shrink-0 items-center justify-center text-slate-700 transition hover:text-blue-700 ${FOCUS}`}
        >
          <ChevronDown className={`h-5 w-5 transition-transform ${expanded ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
      </div>

      <div id={detailsId} hidden={!expanded} className="mt-3.5 space-y-4 border-t border-slate-200 pt-3.5">
        {children}
      </div>
    </article>
  );
}
