import { ChevronDown, Pencil, Phone, PhoneOff } from 'lucide-react';
import UserAvatar from '../UserAvatar';
import { FOCUS, SECONDARY_BUTTON } from '../ui/focus';
import { NO_TEAM_TONE, initials, roleBadge } from './workerStyle';

/**
 * Carte d'un collaborateur : qui, quel rôle, quelle équipe, et l'appel en un geste.
 * Affichage seulement : App.jsx décide des droits (`phone` absent si le numéro est masqué, `onManageMission`, `onEdit`, `children`).
 * - teamLabel : null pour un rôle hors terrain ; - onRequestPhone : demande d'accès à un numéro masqué ;
 * - children : options repliées en bas de la carte.
 */
export default function WorkerCard({
  t, user, roleKey, roleLabel, teamLabel = null, teamTone = NO_TEAM_TONE, mission = null, onManageMission = null,
  phone = '', phoneLabel = '', onRequestPhone = null, onEdit = null, expanded, onToggle, detailsId, children,
}) {
  const fullName = `${user.firstName || ''} ${user.name || ''}`.trim();
  return (
    <article className="app-panel min-w-0 p-3.5 md:p-4">
      <div className="flex items-start gap-3">
        <UserAvatar user={{ photoURL: user.photoURL, initial: initials(user) }} size="h-10 w-10" tone={teamTone} />
        <div className="min-w-0 flex-1">
          <h3 className="text-[15px] font-bold leading-tight text-slate-950 [overflow-wrap:anywhere]">{fullName}</h3>
          <div className="mt-1.5 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
            <span className={`rounded px-1.5 py-0.5 text-xs font-semibold ${roleBadge(roleKey)}`}>{roleLabel}</span>
            {teamLabel && (
              <span className="flex min-w-0 items-center gap-1.5 text-slate-700">
                <span className={`h-2 w-2 shrink-0 rounded-full ${teamTone}`} aria-hidden="true" />
                <span className="truncate">{teamLabel}</span>
              </span>
            )}
            {mission && (
              <span className={`flex flex-wrap items-center gap-x-2 rounded px-1.5 text-xs font-medium ${mission.overdue ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-900'}`}>
                {t(`access.type.${mission.type}`)}{mission.endAt ? ` · ${t(mission.overdue ? 'access.overdue' : 'access.until', { date: mission.endAt })}` : ''}
                {onManageMission && (
                  <button type="button" onClick={onManageMission} className={`min-h-11 rounded font-semibold text-blue-700 underline-offset-2 hover:underline md:min-h-6 ${FOCUS}`}>
                    {t('access.manageMission')}
                  </button>
                )}
              </span>
            )}
          </div>
        </div>
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={detailsId}
          aria-label={t(expanded ? 'workers.hideOptions' : 'workers.showOptions', { name: fullName })}
          title={t(expanded ? 'workers.hideOptions' : 'workers.showOptions', { name: fullName })}
          onClick={onToggle}
          className={`app-icon shrink-0 transition-colors ${FOCUS}`}
        >
          <ChevronDown className={`h-4 w-4 transition-transform ${expanded ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1">
          {phone ? (
            <a
              href={`tel:${phone.replace(/\s+/g, '')}`}
              title={t('workers.phoneDirect')}
              aria-label={`${t('workers.phoneDirect')} : ${fullName}, ${phoneLabel}`}
              className={`${SECONDARY_BUTTON} max-w-full tabular-nums max-sm:w-full`}
            >
              <Phone className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{phoneLabel}</span>
            </a>
          ) : (
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 text-[13px] text-slate-600">
              <PhoneOff className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
              <span>{onRequestPhone ? t('workers.hiddenNumber') : t('workers.noPhone')}</span>
              {onRequestPhone && (
                <button type="button" onClick={onRequestPhone} className={`min-h-11 shrink-0 rounded font-semibold text-blue-700 underline-offset-2 hover:underline md:min-h-7 ${FOCUS}`}>
                  {t('workers.requestPhone')}
                </button>
              )}
            </div>
          )}
        </div>
        {onEdit && (
          <button type="button" onClick={onEdit} aria-label={`${t('common.edit')} : ${fullName}`} className={SECONDARY_BUTTON}>
            <Pencil className="h-4 w-4 shrink-0" aria-hidden="true" /> {t('common.edit')}
          </button>
        )}
      </div>

      <div id={detailsId} hidden={!expanded} className="mt-3 space-y-3 border-t border-slate-200 pt-3">
        {children}
      </div>
    </article>
  );
}
