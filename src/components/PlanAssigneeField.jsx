import { togglePlanRecipient } from '../utils/planningAssignments';
import PeoplePicker from './ui/PeoplePicker';

// « Assigner à » d'une feuille de route, à la création et à la modification.
export default function PlanAssigneeField({ t, members, teamId, selected, onChange }) {
  return (
    <PeoplePicker
      t={t}
      label="Assigner à (1 ou plusieurs compagnons)"
      labelClassName="mb-1.5 text-sm font-bold text-slate-800"
      keepUnknown
      options={[
        { uid: 'all', name: t(teamId ? 'planning.allTeam' : 'planning.allProject') },
        ...members
          .map(member => ({
            uid: Number(member.userIdNum || member.id),
            name: `${member.firstName || ''} ${member.name || ''}`.trim(),
            detail: member.role,
          }))
          // Sans numéro valide, la feuille ne pourrait pas être enregistrée pour cette personne.
          .filter(option => Number.isSafeInteger(option.uid) && option.uid > 0),
      ]}
      selected={selected || ['all']}
      onToggle={uid => onChange(current => togglePlanRecipient(current, uid))}
    />
  );
}
