// Vue entreprise de l'outillage en mode « assignee » (par personne) : requêtes et regroupements.
// Les requêtes reprennent exactement les branches de lecture des règles Firestore (canReadAssigneeEquipment,
// canReadLoanedEquipment) ; une requête que les règles ne peuvent pas prouver serait refusée en bloc.

export const COMPANY_VIEWS = Object.freeze(['people', 'depot', 'loans', 'mine']);

const unique = values => [...new Set(values.filter(Boolean))];

// teamLead : { projectCode, teamId } pour un chef d'équipe sur le chantier actif, sinon null.
export function companyQuerySpecs({ setup, uid, teamLead = null }) {
  const companyId = setup?.companyId;
  if (!companyId || !uid) return [];
  if (setup.canManageCompany) return [[['companyId', '==', companyId]], [['loan.toUid', '==', uid], ['loan.active', '==', true]]];
  const specs = unique([companyId, ...(setup.heldCompanyIds || [])])
    .map(id => [['companyId', '==', id], ['assignedUid', '==', uid]]);
  specs.push([['loan.toUid', '==', uid], ['loan.active', '==', true]]);
  if (teamLead?.projectCode && teamLead?.teamId) {
    specs.push(
      [['companyId', '==', companyId], ['teamProjectCode', '==', teamLead.projectCode], ['teamId', '==', teamLead.teamId]],
      [['loan.toProjectCode', '==', teamLead.projectCode], ['loan.toTeamId', '==', teamLead.teamId], ['loan.active', '==', true]],
    );
  }
  return specs;
}

export function availableViews({ manager = false, teamLead = null } = {}) {
  if (manager) return [...COMPANY_VIEWS];
  return teamLead ? ['people', 'loans', 'mine'] : ['mine'];
}

const holderOf = tool => String(tool?.assignedUid || '').trim();
export const isAtDepot = tool => tool?.locationType === 'depot' && !holderOf(tool);
export const onActiveLoan = tool => tool?.loan?.active === true;

// Outils détenus, regroupés par personne. activeUids (Set, gestionnaire seulement) : personnes encore actives
// dans l'entreprise ; un outil détenu par une autre personne est « à récupérer » (fin de mission, départ).
export function groupByHolder(tools, { activeUids = null, names = new Map() } = {}) {
  const groups = new Map();
  tools.filter(tool => !tool.archivedAt && holderOf(tool)).forEach(tool => {
    const uid = holderOf(tool);
    const group = groups.get(uid) || {
      uid,
      name: names.get(uid) || String(tool.assignedTo || '').trim() || uid,
      toRecover: Boolean(activeUids) && !activeUids.has(uid),
      tools: [],
    };
    group.tools.push(tool);
    groups.set(uid, group);
  });
  return [...groups.values()].sort((a, b) => (Number(b.toRecover) - Number(a.toRecover)) || a.name.localeCompare(b.name, 'fr'));
}

export function companyViewTools(view, tools, { uid, teamLead = null } = {}) {
  const live = tools.filter(tool => !tool.archivedAt);
  if (view === 'depot') return live.filter(isAtDepot);
  if (view === 'loans') return live.filter(onActiveLoan);
  if (view === 'mine') return live.filter(tool => holderOf(tool) === uid || (onActiveLoan(tool) && tool.loan.toUid === uid));
  if (view === 'people' && teamLead && !teamLead.manager) {
    return live.filter(tool => tool.teamProjectCode === teamLead.projectCode && tool.teamId === teamLead.teamId);
  }
  return live.filter(tool => holderOf(tool));
}

export const toolSerial = tool => String(tool?.id || '').trim();
export const toolTitle = tool => `${String(tool?.brand || '').trim()} ${String(tool?.name || '').trim()}`.trim();

export function companyErrorKey(error) {
  const reason = error?.details?.reason;
  if (reason === 'not-equipment-manager') return 'tools.company.errors.denied';
  if (reason === 'holder-not-member') return 'tools.company.errors.holderNotMember';
  if (reason === 'loan-active') return 'tools.company.errors.loanActive';
  return 'tools.company.errors.generic';
}
