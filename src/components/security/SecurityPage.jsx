import { useMemo, useRef, useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { Eraser, PenLine, Plus } from 'lucide-react';
import { db } from '../../firebase';
import { canSignSecurityTalk, filterSecurityTalks, securityAuthorName } from '../../utils/securityTalks';
import PageHeader from '../ui/PageHeader';
import Segmented from '../ui/Segmented';
import { PRIMARY_BUTTON } from '../ui/focus';
import SecurityTalkCreateSheet from './SecurityTalkCreateSheet';

// Onglet Sécurité : causeries et signatures. Les données et le brouillon restent dans App.jsx (compteurs du menu,
// brouillon gardé d'un onglet à l'autre) ; l'écran et la signature sont ici, la création dans SecurityTalkCreateSheet.
export default function SecurityPage({
  t, dateLocale, myProjectCode, authUserUid, currentUser, projectRoster, reportFirebaseError, securityTalks, securityTalksLoading,
  securityTalksError, securitySignaturesByTalkId, securitySignatureContext, securityTalkTeamOptions, securityTalkScope,
  canPublishSecurityToProject, securityTalkFilter, setSecurityTalkFilter, securityTalkTeamFilter, setSecurityTalkTeamFilter,
  securityTalkForm, setSecurityTalkForm,
}) {
  const [creating, setCreating] = useState(false);
  const [securitySigningTalkId, setSecuritySigningTalkId] = useState('');
  const [securitySignatureHasInk, setSecuritySignatureHasInk] = useState(false);
  const [securitySignatureSavingTalkId, setSecuritySignatureSavingTalkId] = useState('');
  const [securitySignatureError, setSecuritySignatureError] = useState('');
  const securitySignatureCanvasRef = useRef(null);
  const visibleSecurityTalks = useMemo(
    () => filterSecurityTalks(securityTalks, securityTalkFilter, securityTalkTeamFilter),
    [securityTalks, securityTalkFilter, securityTalkTeamFilter]
  );
  const handleSecuritySignatureSubmit = async talk => {
    const canvas = securitySignatureCanvasRef.current;
    if (!canvas || !authUserUid || !canSignSecurityTalk(talk, securitySignatureContext)) return;
    if (!securitySignatureHasInk) {
      setSecuritySignatureError(t('security.signatureRequired'));
      return;
    }

    const signatureData = canvas.toDataURL('image/png');
    if (signatureData.length > 180000) {
      setSecuritySignatureError(t('security.signatureTooLarge'));
      return;
    }

    const signerName = securityAuthorName(currentUser, authUserUid);
    setSecuritySignatureSavingTalkId(talk.firestoreId);
    setSecuritySignatureError('');
    try {
      await setDoc(
        doc(db, 'chantiers', myProjectCode, 'securityTalks', talk.firestoreId, 'signatures', authUserUid),
        {
          signerUid: authUserUid,
          signerName,
          signatureData,
          signedAt: serverTimestamp(),
        }
      );
      setSecuritySigningTalkId('');
      setSecuritySignatureHasInk(false);
    } catch (error) {
      console.error('Impossible d’enregistrer la signature de causerie sécurité :', error);
      setSecuritySignatureError(t('security.signatureSaveError'));
      reportFirebaseError('Impossible d’enregistrer la signature de causerie sécurité', error);
    } finally {
      setSecuritySignatureSavingTalkId('');
    }
  };

  return (
    <section className="space-y-3 md:space-y-4">
      <PageHeader title={t('security.title')} description={t('security.description')} actions={(
        <button type="button" onClick={() => setCreating(true)} className={PRIMARY_BUTTON}>
          <Plus className="h-4 w-4" aria-hidden="true" /> {t('security.create')}
        </button>
      )} />

      <section className="min-w-0 app-panel p-4 md:p-5">
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-sm font-black text-slate-900">{t('security.filters')}</h2>
          <Segmented
            label={t('security.filters')}
            value={securityTalkFilter}
            onChange={setSecurityTalkFilter}
            options={[
              { id: 'all', text: t('security.filterAll') },
              { id: 'everyone', text: t('security.filterProject') },
              { id: 'team', text: t('security.filterTeam') },
            ]}
          />
        </div>

        {securityTalkFilter === 'team' && (
          <div className="mt-3 max-w-xs">
            <label htmlFor="security-talk-team-filter" className="mb-1 block text-xs font-semibold text-slate-600">
              {t('security.selectTeam')}
            </label>
            <select
              id="security-talk-team-filter"
              value={securityTalkTeamFilter}
              onChange={event => setSecurityTalkTeamFilter(event.target.value)}
              className="min-h-11 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 md:min-h-10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 w-full px-3 font-semibold"
            >
              <option value="all">{t('security.anyTeam')}</option>
              {securityTalkTeamOptions.map(team => (
                <option key={team.firestoreId} value={team.firestoreId}>
                  {team.name || team.teamName || team.specialty || t('security.teamFallback')}
                </option>
              ))}
            </select>
          </div>
        )}

        {securityTalksError && (
          <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
            {securityTalksError}
          </p>
        )}

        {securityTalksLoading ? (
          <p className="py-12 text-center text-sm text-slate-600">{t('security.loading')}</p>
        ) : visibleSecurityTalks.length === 0 ? (
          <p className="py-12 text-center text-sm text-slate-600">{t('security.empty')}</p>
        ) : (
          <div className="divide-y divide-slate-200">
            {visibleSecurityTalks.map(talk => {
              const team = securityTalkTeamOptions.find(option => option.firestoreId === talk.teamId);
              const meetingDate = new Date(`${talk.meetingDate}T00:00:00`);
              const createdAt = talk.createdAt?.toDate?.();
              const signatures = securitySignaturesByTalkId[talk.firestoreId] || [];
              const currentUserSignature = signatures.find(
                signature => signature.signerUid === authUserUid
              );
              const currentUserCanSign = canSignSecurityTalk(talk, securitySignatureContext);
              const isSigningThisTalk = securitySigningTalkId === talk.firestoreId;
              const attendeeNames = (Array.isArray(talk.attendees) ? talk.attendees : [])
                .map(attendee => typeof attendee === 'string'
                  ? attendee
                  : attendee?.name || attendee?.uid)
                .filter(Boolean);
              return (
                <article key={talk.firestoreId} className="py-4 last:pb-0">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="break-words text-sm font-black text-slate-900">{talk.title}</h3>
                      <p className="mt-1 text-xs font-semibold text-slate-500">
                        {Number.isNaN(meetingDate.getTime())
                          ? talk.meetingDate
                          : meetingDate.toLocaleDateString(dateLocale, { dateStyle: 'long' })}
                      </p>
                    </div>
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                      talk.shareScope === 'team'
                        ? 'bg-blue-100 text-blue-800'
                        : 'bg-emerald-100 text-emerald-800'
                    }`}>
                      {talk.shareScope === 'team'
                        ? team?.name || team?.teamName || team?.specialty || t('security.teamFallback')
                        : t('security.allProject')}
                    </span>
                  </div>
                  <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700">
                    {talk.summary}
                  </p>
                  <div className="mt-3 border-t border-slate-200 pt-3">
                    <p className="text-[11px] font-black text-slate-500">
                      {t('security.attendeeList')} · {attendeeNames.length}
                    </p>
                    <p className="mt-1 break-words text-xs text-slate-700">
                      {attendeeNames.join(', ') || '—'}
                    </p>
                  </div>
                  <div className="mt-3 border-t border-slate-200 pt-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[11px] font-black text-slate-500">
                        {t('security.signatures')} · {signatures.length}
                      </p>
                      {currentUserCanSign && (
                        <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                          currentUserSignature
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}>
                          {currentUserSignature
                            ? t('security.signatureSigned')
                            : t('security.signaturePending')}
                        </span>
                      )}
                    </div>
                    {signatures.length > 0 ? (
                      <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                        {signatures.map(signature => {
                          const signedAt = signature.signedAt?.toDate?.();
                          return (
                            <li
                              key={signature.firestoreId}
                              className="flex min-w-0 items-center gap-2 rounded-xl border border-emerald-100 bg-white p-2"
                            >
                              <img
                                src={signature.signatureData}
                                alt={t('security.signatureBy', { name: signature.signerName || signature.signerUid })}
                                className="h-10 w-24 shrink-0 object-contain"
                              />
                              <span className="min-w-0">
                                <span className="block truncate text-[11px] font-bold text-slate-800">
                                  {signature.signerName || signature.signerUid}
                                </span>
                                {signedAt && (
                                  <time
                                    dateTime={signedAt.toISOString()}
                                    className="block text-[11px] text-slate-500"
                                  >
                                    {signedAt.toLocaleString(dateLocale)}
                                  </time>
                                )}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <p className="mt-1 text-xs text-slate-500">{t('security.noSignatures')}</p>
                    )}
                    {currentUserCanSign && !currentUserSignature && (
                      <div className="mt-3">
                        {!isSigningThisTalk ? (
                          <button
                            type="button"
                            onClick={() => {
                              setSecuritySigningTalkId(talk.firestoreId);
                              setSecuritySignatureHasInk(false);
                              setSecuritySignatureError('');
                            }}
                            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-700 px-3.5 text-sm font-bold text-white transition hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 md:min-h-9 md:text-xs"
                          >
                            <PenLine className="h-4 w-4" aria-hidden="true" />
                            {t('security.sign')}
                          </button>
                        ) : (
                          <div className="space-y-2 rounded-xl border border-slate-300 bg-white p-3">
                            <p className="text-xs font-semibold text-slate-700">
                              {t('security.signatureInstructions')}
                            </p>
                            <canvas
                              ref={securitySignatureCanvasRef}
                              width={600}
                              height={180}
                              aria-label={t('security.signatureCanvasLabel')}
                              onPointerDown={event => {
                                const canvas = event.currentTarget;
                                const bounds = canvas.getBoundingClientRect();
                                const context = canvas.getContext('2d');
                                if (!context) return;
                                context.strokeStyle = '#0f172a';
                                context.lineWidth = 4;
                                context.lineCap = 'round';
                                context.lineJoin = 'round';
                                const x = (event.clientX - bounds.left) * canvas.width / bounds.width;
                                const y = (event.clientY - bounds.top) * canvas.height / bounds.height;
                                context.beginPath();
                                context.arc(x, y, 2, 0, Math.PI * 2);
                                context.fillStyle = '#0f172a';
                                context.fill();
                                context.beginPath();
                                context.moveTo(x, y);
                                canvas.setPointerCapture(event.pointerId);
                                setSecuritySignatureHasInk(true);
                                setSecuritySignatureError('');
                              }}
                              onPointerMove={event => {
                                const canvas = event.currentTarget;
                                if (!canvas.hasPointerCapture(event.pointerId)) return;
                                const bounds = canvas.getBoundingClientRect();
                                const context = canvas.getContext('2d');
                                if (!context) return;
                                context.lineTo(
                                  (event.clientX - bounds.left) * canvas.width / bounds.width,
                                  (event.clientY - bounds.top) * canvas.height / bounds.height
                                );
                                context.stroke();
                              }}
                              onPointerUp={event => {
                                const canvas = event.currentTarget;
                                if (canvas.hasPointerCapture(event.pointerId)) {
                                  canvas.releasePointerCapture(event.pointerId);
                                }
                              }}
                              className="h-36 w-full touch-none rounded-lg border border-dashed border-slate-300 bg-slate-50"
                            />
                            {securitySignatureError && (
                              <p role="alert" className="text-xs font-medium text-red-700">
                                {securitySignatureError}
                              </p>
                            )}
                            <div className="flex flex-wrap justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  const canvas = securitySignatureCanvasRef.current;
                                  canvas?.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
                                  setSecuritySignatureHasInk(false);
                                  setSecuritySignatureError('');
                                }}
                                className="inline-flex items-center gap-1.5 app-key px-3 py-2 text-xs font-semibold"
                              >
                                <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
                                {t('security.clearSignature')}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setSecuritySigningTalkId('');
                                  setSecuritySignatureHasInk(false);
                                  setSecuritySignatureError('');
                                }}
                                className="app-cancel px-3 py-2 text-xs font-semibold"
                              >
                                {t('common.cancel')}
                              </button>
                              <button
                                type="button"
                                disabled={!securitySignatureHasInk || securitySignatureSavingTalkId === talk.firestoreId}
                                onClick={() => handleSecuritySignatureSubmit(talk)}
                                className={PRIMARY_BUTTON}
                              >
                                {securitySignatureSavingTalkId === talk.firestoreId
                                  ? t('common.saving')
                                  : t('security.validateSignature')}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  <p className="mt-3 text-[11px] text-slate-500">
                    {t('security.author')} {talk.authorName || talk.authorUid}
                    {createdAt && ` · ${createdAt.toLocaleString(dateLocale)}`}
                  </p>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {creating && (
        <SecurityTalkCreateSheet
          {...{
            t, myProjectCode, authUserUid, currentUser, projectRoster, reportFirebaseError, securityTalkTeamOptions,
            securityTalkScope, canPublishSecurityToProject, securityTalkForm, setSecurityTalkForm,
          }}
          onClose={() => setCreating(false)}
        />
      )}
    </section>
  );
}
