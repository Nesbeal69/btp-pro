import { lazyModule, lazyView } from './components/ui/lazyView';

// Écrans réservés aux comptes connectés : absents du premier chargement (/login, vitrine).
const loadDashboard = lazyModule(() => import('./components/dashboard/dashboardViews'));
const loadPlanning = lazyModule(() => import('./components/planningViews'));
const loadPointage = lazyModule(() => import('./components/pointage/PointageTab'));
const loadReclamations = lazyModule(() => import('./components/reclamations/reclamationViews'));
const loadRequests = lazyModule(() => import('./components/requests/RequestsPage'));
const loadEquipment = lazyModule(() => import('./components/equipment/equipmentViews'));
const loadSecurity = lazyModule(() => import('./components/security/SecurityPage'));
const loadBilling = lazyModule(() => import('./components/BillingPanel'));

const PAGE = (
  <div className="space-y-4" aria-busy="true">
    <div className="h-20 animate-pulse rounded-lg bg-slate-200" />
    <div className="h-64 animate-pulse rounded-lg bg-slate-200" />
  </div>
);

export const DaySummary = lazyView(loadDashboard, 'DaySummary', PAGE);
export const DashboardHeader = lazyView(loadDashboard, 'DashboardHeader');
export const DashboardWidgets = lazyView(loadDashboard, 'DashboardWidgets');
export const DashboardPlanning = lazyView(loadDashboard, 'DashboardPlanning');
export const DashboardToday = lazyView(loadDashboard, 'DashboardToday');
export const DashboardActivity = lazyView(loadDashboard, 'DashboardActivity');
export const DashboardCustomizeSheet = lazyView(loadDashboard, 'DashboardCustomizeSheet');

export const PlanningTable = lazyView(loadPlanning, 'PlanningTable', PAGE);
export const PlanningMatrix = lazyView(loadPlanning, 'PlanningMatrix', PAGE);
export const PlanningPlanCard = lazyView(loadPlanning, 'PlanningPlanCard');
export const PlanningMemberSheet = lazyView(loadPlanning, 'PlanningMemberSheet');
export const PlanSlotSelect = lazyView(loadPlanning, 'PlanSlotSelect');
export const PlanCategoryField = lazyView(loadPlanning, 'PlanCategoryField');
export const PlanAttachedFiles = lazyView(loadPlanning, 'PlanAttachedFiles');

export const PointageTab = lazyView(loadPointage, 'default', PAGE);
export const SecurityPage = lazyView(loadSecurity, 'default', PAGE);
export const RequestsPage = lazyView(loadRequests, 'default', PAGE);
export const ReclamationsPage = lazyView(loadReclamations, 'ReclamationsPage', PAGE);
export const ReclamationUpdateSheet = lazyView(loadReclamations, 'ReclamationUpdateSheet');
export const ReclamationPhotoField = lazyView(loadReclamations, 'ReclamationPhotoField');

export const EquipmentModeGate = lazyView(loadEquipment, 'EquipmentModeGate', PAGE);
export const EquipmentTab = lazyView(loadEquipment, 'EquipmentTab', PAGE);
export const CompanyEquipmentView = lazyView(loadEquipment, 'CompanyEquipmentView', PAGE);
export const EquipmentSettings = lazyView(loadEquipment, 'EquipmentSettings');

export const BillingPanel = lazyView(loadBilling);

// Session ouverte : l'accueil tout de suite, puis les autres onglets un par un, pour qu'ils s'ouvrent sans attente et
// même si le réseau du chantier se coupe. Un échec ici reste silencieux : public/recovery.js ne recharge pas la page
// tant que `btpPreloading` est vrai, et l'onglet refera la demande à son ouverture.
export async function preloadPrivateViews(delay = 1500) {
  const steps = [loadDashboard, loadPlanning, loadReclamations, loadRequests, loadPointage, loadEquipment, loadBilling];
  for (const [index, load] of steps.entries()) {
    if (index === 1) await new Promise(resolve => { setTimeout(resolve, delay); });
    window.btpPreloading = true;
    try { await load(); } catch { return; } finally { window.btpPreloading = false; }
  }
}
