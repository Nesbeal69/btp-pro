import { useMemo, useState } from 'react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db } from '../../firebase';
import { getTodayDateString } from '../../utils/localDate';
import { canonicalMembershipId } from '../../utils/projectScope';
import { securityAuthorName } from '../../utils/securityTalks';
import { CANCEL_BUTTON, PRIMARY_BUTTON } from '../ui/focus';
import { Sheet } from '../ui/Sheet';
import PeoplePicker from '../ui/PeoplePicker';

// Fenêtre « Nouvelle causerie ». Le brouillon est dans App.jsx : fermer la fenêtre ne le perd pas.
export default function SecurityTalkCreateSheet({
  t, myProjectCode, authUserUid, currentUser, projectRoster, reportFirebaseError, securityTalkTeamOptions, securityTalkScope,
  canPublishSecurityToProject, securityTalkForm, setSecurityTalkForm, onClose,
}) {
  const [securityTalkSaving, setSecurityTalkSaving] = useState(false);
  const [securityTalkFormError, setSecurityTalkFormError] = useState('');
  const securityTalkAttendeeOptions = useMemo(() => projectRoster
    .filter(member => {
      const uid = String(member.uid || member.firestoreId || '').trim();
      const memberTeamId = String(member.teamId || '');
      const isApprovedCanonicalMember = Boolean(
        member.isFieldWorker
        && uid
        && member.membershipStatus === 'approved'
        && member.membershipId === canonicalMembershipId(uid, myProjectCode)
      );
      const matchesSelectedTeam = securityTalkScope.shareScope !== 'team'
        || memberTeamId === securityTalkScope.teamId;
      return isApprovedCanonicalMember && matchesSelectedTeam;
    })
    .map(member => ({
      uid: String(member.uid || member.firestoreId || '').trim(),
      name: `${member.firstName || ''} ${member.name || ''}`.trim()
        || member.displayName
        || member.email
        || String(member.uid || member.firestoreId || '').trim(),
    }))
    .sort((left, right) => left.name.localeCompare(right.name)),
  [
    projectRoster,
    myProjectCode,
    securityTalkScope.shareScope,
    securityTalkScope.teamId,
  ]);

  const handleCreateSecurityTalk = async event => {
    event.preventDefault();
    setSecurityTalkFormError('');

    const title = securityTalkForm.title.trim();
    const meetingDate = securityTalkForm.meetingDate;
    const summary = securityTalkForm.summary.trim();
    const { shareScope } = securityTalkScope;
    const selectedTeam = securityTalkTeamOptions.find(team =>
      team.firestoreId === securityTalkScope.teamId
    );
    if (!title || !meetingDate || !summary) {
      setSecurityTalkFormError(t('security.requiredFields'));
      return;
    }
    if (shareScope === 'team' && !selectedTeam) {
      setSecurityTalkFormError(t('security.teamRequired'));
      return;
    }

    const requestedAttendeeUids = [...new Set(securityTalkForm.attendeeUids)];
    if (requestedAttendeeUids.length > 100) {
      setSecurityTalkFormError(t('security.attendeesLimit'));
      return;
    }
    const attendees = securityTalkAttendeeOptions
      .filter(member => requestedAttendeeUids.includes(member.uid))
      .map(member => ({ uid: member.uid, name: member.name }));
    if (attendees.length === 0) {
      setSecurityTalkFormError(t('security.attendeesRequired'));
      return;
    }
    if (attendees.length !== requestedAttendeeUids.length) {
      setSecurityTalkFormError(t('security.attendeesRequired'));
      return;
    }
    if (!myProjectCode || !authUserUid) {
      setSecurityTalkFormError(t('security.saveError'));
      return;
    }

    const authorName = securityAuthorName(currentUser, authUserUid);
    setSecurityTalkSaving(true);
    try {
      await addDoc(collection(db, 'chantiers', myProjectCode, 'securityTalks'), {
        projectCode: myProjectCode,
        title,
        meetingDate,
        summary,
        attendees,
        shareScope,
        teamId: shareScope === 'team' ? selectedTeam.firestoreId : null,
        authorUid: authUserUid,
        authorName,
        createdAt: serverTimestamp(),
      });
      setSecurityTalkForm({
        title: '',
        meetingDate: getTodayDateString(),
        summary: '',
        shareScope: 'all',
        teamId: '',
        attendeeUids: [],
      });
      onClose();
    } catch (error) {
      console.error('Impossible d’enregistrer la causerie sécurité :', {
        projectCode: myProjectCode, shareScope, teamId: shareScope === 'team' ? selectedTeam.firestoreId : null,
      }, error);
      setSecurityTalkFormError(t('security.saveError'));
      reportFirebaseError('Impossible d’enregistrer la causerie sécurité', error);
    } finally {
      setSecurityTalkSaving(false);
    }
  };

  return (
    <Sheet
      placement="wide"
      title={t('security.createTitle')}
      closeLabel={t('common.close')}
      onClose={onClose}
      footer={(
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={CANCEL_BUTTON}>{t('common.cancel')}</button>
          <button type="submit" form="security-talk-form" disabled={securityTalkSaving} className={`${PRIMARY_BUTTON} disabled:cursor-not-allowed disabled:opacity-60`}>
            {securityTalkSaving ? t('common.saving') : t('security.save')}
          </button>
        </div>
      )}
    >
      <form onSubmit={handleCreateSecurityTalk} id="security-talk-form" className="space-y-4">
        <div>
          <label htmlFor="security-talk-title" className="mb-1 block text-xs font-semibold text-slate-700">
            {t('security.theme')}
          </label>
          <input
            id="security-talk-title"
            required
            maxLength={160}
            value={securityTalkForm.title}
            onChange={event => setSecurityTalkForm(form => ({ ...form, title: event.target.value }))}
            className="min-h-11 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 md:min-h-10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 w-full px-3"
          />
        </div>
        <div>
          <label htmlFor="security-talk-date" className="mb-1 block text-xs font-semibold text-slate-700">
            {t('security.date')}
          </label>
          <input
            id="security-talk-date"
            type="date"
            required
            value={securityTalkForm.meetingDate}
            onChange={event => setSecurityTalkForm(form => ({ ...form, meetingDate: event.target.value }))}
            className="min-h-11 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 md:min-h-10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 w-full px-3"
          />
        </div>
        <div>
          <label htmlFor="security-talk-summary" className="mb-1 block text-xs font-semibold text-slate-700">
            {t('security.summary')}
          </label>
          <textarea
            id="security-talk-summary"
            required
            maxLength={5000}
            rows={4}
            value={securityTalkForm.summary}
            onChange={event => setSecurityTalkForm(form => ({ ...form, summary: event.target.value }))}
            className="min-h-11 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 md:min-h-10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 w-full resize-y px-3 py-2.5"
          />
        </div>
        <div>
          <label htmlFor="security-talk-scope" className="mb-1 block text-xs font-semibold text-slate-700">
            {t('security.shareScope')}
          </label>
          <select
            id="security-talk-scope"
            value={securityTalkScope.shareScope}
            onChange={event => setSecurityTalkForm(form => ({
              ...form,
              shareScope: event.target.value,
              teamId: event.target.value === 'team' ? securityTalkTeamOptions[0]?.firestoreId || '' : '',
              attendeeUids: [],
            }))}
            className="min-h-11 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 md:min-h-10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 w-full px-3 font-semibold"
          >
            {canPublishSecurityToProject && <option value="all">{t('security.allProject')}</option>}
            <option value="team" disabled={securityTalkTeamOptions.length === 0}>{t('security.team')}</option>
          </select>
          {!canPublishSecurityToProject && (
            <p className="mt-1 text-xs text-slate-500">{t('security.projectScopeRestricted')}</p>
          )}
        </div>
        {securityTalkScope.shareScope === 'team' && (
          <div>
            <label htmlFor="security-talk-team" className="mb-1 block text-xs font-semibold text-slate-700">
              {t('security.selectTeam')}
            </label>
            <select
              id="security-talk-team"
              required
              value={securityTalkScope.teamId}
              onChange={event => setSecurityTalkForm(form => ({
                ...form,
                teamId: event.target.value,
                attendeeUids: [],
              }))}
              className="min-h-11 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 md:min-h-10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 w-full px-3 font-semibold"
            >
              <option value="">{t('security.selectTeam')}</option>
              {securityTalkTeamOptions.map(team => (
                <option key={team.firestoreId} value={team.firestoreId}>
                  {team.name || team.teamName || team.specialty || t('security.teamFallback')}
                </option>
              ))}
            </select>
          </div>
        )}
        <PeoplePicker
          t={t}
          openUp
          label={t('security.attendees')}
          emptyText={t('security.noAttendees')}
          options={securityTalkAttendeeOptions}
          selected={securityTalkForm.attendeeUids}
          onToggle={uid => setSecurityTalkForm(form => ({
            ...form,
            attendeeUids: form.attendeeUids.includes(uid)
              ? form.attendeeUids.filter(other => other !== uid)
              : [...form.attendeeUids, uid],
          }))}
        />
        {securityTalkFormError && (
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
            {securityTalkFormError}
          </p>
        )}
      </form>
    </Sheet>
  );
}
