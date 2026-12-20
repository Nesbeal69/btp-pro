import React, { useState, useMemo, useEffect, useRef, useCallback, Suspense } from 'react';
import { collection, addDoc, deleteDoc, doc, updateDoc, arrayUnion, onSnapshot, setDoc, getDoc, getDocs, writeBatch, runTransaction, query, where, orderBy, limit, serverTimestamp, Timestamp, deleteField } from 'firebase/firestore';
import { 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  deleteUser,
  sendPasswordResetEmail,
  signOut,
  onAuthStateChanged,
  updatePassword,
} from 'firebase/auth';

import PrivacyFooter from './components/PrivacyFooter';
import AppHeader from './components/AppHeader';
import AppSidebar from './components/AppSidebar';
import DashboardActivity from './components/DashboardActivity';
import { openLegalDocument } from './components/legalDocuments';
import DashboardToday from './components/DashboardToday';
import { buildTodayDashboard, dashboardProfile } from './utils/dashboardToday';
import { isArchived as isArchivedTool, isProblem as isToolProblem, toolCondition } from './components/equipment/equipmentModel';
const BoutonNotifications = React.lazy(() => import("./components/BoutonNotifications"));
import Vitrine from './vitrine/Vitrine';
import { isRehabEnabled } from './modules/rehab/featureFlag';
import { rehabHashId } from './modules/rehab/navigation';
const RehabModule = React.lazy(() => import('./modules/rehab/RehabModule'));
const Onboarding = React.lazy(() => import('./pages/Onboarding'));
const CompanyWorkspace = React.lazy(() => import('./pages/CompanyWorkspace'));
const DocumentsPanel = React.lazy(() => import('./components/documents/DocumentsPanel'));
import { useTranslation } from './i18n/useTranslation';
import { supportedLanguages } from './i18n/translations';
import {
  buildProjectMembershipFields,
  canonicalMembershipId,
  canManageProjectScope,
  filterProjectReclamationsForTeams,
  filterProjectPlansForTeam,
  filterProjectPlansForTeamLead,
  filterProjectPlansForUser,
  filterProjectTeamRecords,
  filterProjectTeamRecordsIncludingOwn,
  getEquipmentAssignedUid,
  getEquipmentTeamId,
  getCompanyRole,
  getProjectTeamId,
  getProjectSpecialty,
  getPrivateProfileUids,
  getReadableProjectMemberships,
  getTerrainRole,
  normalizeTerrainRole,
  isFieldWorkerRole,
  isUnassignedLegacyReclamation,
  hasProjectTabPermission,
  normalizeProjectMembership,
  normalizeProjectScope,
  companyChantiers,
  normalizeProjectTeam,
  TERRAIN_ROLES,
  PROJECT_TEAM_COLLECTION,
} from './utils/projectScope';
import EquipmentTab from './components/equipment/EquipmentTab';
import { isDocumentManager } from './components/documents/documentsModel';
import EquipmentModeGate from './components/equipment/EquipmentModeGate';
import CompanyEquipmentView from './components/equipment/CompanyEquipmentView';
import EquipmentSettings from './components/equipment/EquipmentSettings';
import { equipmentModesEnabled } from './components/equipment/equipmentMode';
import {
  CONDITIONS as EQUIPMENT_CONDITIONS,
  EVENT_TYPES as EQUIPMENT_EVENTS,
  HOLDER_KINDS as EQUIPMENT_HOLDERS,
  assignmentFields as equipmentAssignmentFields,
  buildEvent as buildEquipmentEvent,
  canAssignTool,
  canCreateTool,
  canEditTool,
  canReportTool,
  conditionFields as equipmentConditionFields,
  editChanges as equipmentEditChanges,
  modelDocId as equipmentModelDocId,
  sameHolder as sameEquipmentHolder,
} from './components/equipment/equipmentModel';
import { holderLabel as equipmentHolderLabel } from './components/equipment/equipmentDisplay';
import {
  getEffectiveMembership,
  isActiveProjectMember,
  membershipsToRevoke,
} from './utils/projectMembers';
import {
  formatUtcDateString,
  getTodayDateString,
  parseDateOnly,
} from './utils/localDate';
import {
  countUnreadChatMessages,
  getChatReadMarkerKey,
  getLatestChatMessageTimestamp,
  parseChatReadMarker,
} from './utils/chatUnread';
import { getAuthCurrentUser } from './utils/authSession';
import {
  COMPANY_PATH, HOME_PATH, LOGIN_PATH, expectedPath, initialShowVitrine, isCompanyPath, pathUrl, showVitrineForPath,
} from './utils/appRoute';
import { onboardingPending } from './utils/onboarding';
import { isoWeekDates, isoWeekOf, isoWeekday, sameIsoWeek, shiftIsoWeek } from './utils/isoWeek';
import {
  NOTIFICATION_QUERY_LIMIT, isNotificationForUser, isNotificationRead, isPersonalNotification,
  legacyNotificationsActive, notificationsToMarkRead,
} from './utils/notificationState';
import PointageTab from './components/pointage/PointageTab';
import PlanSlotSelect from './components/PlanSlotSelect';
import WorkScheduleSettings from './components/WorkScheduleSettings';
import HelpAssistant from './components/HelpAssistant';
import BillingPanel from './components/BillingPanel';
import AuthScreen from './components/AuthScreen';
import { helpAudience } from './help/helpContent';
import {
  BILLING_ACTIONS,
  BILLING_PLAN_IDS,
  BILLING_PLANS,
  effectiveAccountPlanId,
  isLegacyProject,
  canUpgradeToPro,
  checkBillingLimit,
  projectBillingPlanId,
  countActiveProjects,
  countActiveTeams,
  countTeamLeads,
  countApprovedMembers,
  countActiveMissions,
  billingActionFromError,
  isArchivedProject,
  isTerrainRoleAllowed,
  resolveBillingPlan,
} from './utils/billingPlans';
import { callProjectAdmin } from './utils/projectAdminApi';
import { generateChantierCode } from './utils/chantierCode';
import { billingReturnState } from './utils/billingSubscription';
import { Sheet } from './components/ui/Sheet';
import ConfirmSheet from './components/ConfirmSheet';
import CreateChantierSheet from './components/CreateChantierSheet';
import EditChantierDetailsSheet from './components/EditChantierDetailsSheet';
import CompanyProjectPage from './components/CompanyProjectPage';
import AccessDecisionSheet, { AccessDecisionFields, MissionSheet } from './components/AccessDecisionSheet';
import ScopedOverview, { ProjectField, ScopeBar } from './components/ScopedOverview';
import { useScopedDocuments } from './hooks/useScopedDocuments';
import { ACTIVE_SCOPE, DEPOT_SCOPE, SCOPE_KINDS, scopeChoices, scopeCodes, scopeProjects, validScope } from './utils/dataScope';
import { EMPTY_DECISION, administeredProjects, decisionErrors, decisionPayload, missionBadge } from './utils/accessDecision';
import { canOpenCompanyPage, companyProjectList } from './utils/companyProfile';
import { canOpenCompanyWorkspace, createdChantiers } from './utils/companyWorkspace';
import {
  DEFAULT_WORK_SCHEDULE,
  PLAN_SLOT_TYPES,
  fallbackPlanTimeLabel,
  isCustomWorkSchedule,
  planSlotLabel,
  projectWorkSchedule,
  quietHoursEnabled,
  restModeAllowsDelivery,
  retimePlanTasks,
  workingDayGroups,
} from './utils/workSchedule';
import {
  STATES as POINTAGE_STATES,
  buildAcceptChange,
  buildCancelChangeRequest,
  buildChangeRequest,
  buildCorrection,
  buildRejectChange,
  buildRejection,
  buildValidation,
  buildWorkerSubmission,
  splitPendingReviews,
  isWorkingDay,
  normalizePointage,
} from './components/pointage/pointageModel';
import PlanningMatrix from './components/PlanningMatrix';
import PlanningMemberSheet from './components/PlanningMemberSheet';
import PlanningPlanCard from './components/PlanningPlanCard';
import PlanCategoryField from './components/PlanCategoryField';
import usePlanCategories from './hooks/usePlanCategories';
import { applyCategoryToTask } from './utils/planCategories';
import {
  MATRIX_FILTERS, absencesFromPointages, buildPlanningMatrix, memberWeeklyAssignments, scopeMatrixMembers,
} from './utils/planningMatrix';
import { APPROVAL_ROLES, approvalAccessPreset, isAllowedProfileRole } from './utils/approvalRoles';
import { createDocumentSubscriptionSet, privateEmailListenerIds } from './utils/documentSubscriptions';
import { subscribeWithRetry } from './utils/retryingSubscription';
import {
  buildPlanAssignments, canManagePlan, groupPlanningAssignments, nextPlanDate, planDuplicateDraft, planRecipientName, planSelectedIds, searchPlanningMembers,
  teamLeadAssignment,
} from './utils/planningAssignments';
import { isOwnRequest, legacyRequesterId } from './utils/materialRequests';
import {
  buildSecurityTalkQueryScopes,
  canPublishSecurityTalkToProject,
  canSignSecurityTalk,
  countPendingSecurityTalkSignatures,
  effectiveSecurityTalkScope,
  filterSecurityTalks,
  securityAuthorName,
} from './utils/securityTalks';

import { 
  Users, 
  ChevronDown,
  Wrench, 
  ClipboardList, 
  UserCheck, 
  Plus, 
  X, 
  Clock, 
  Briefcase,
  Copy,
  Calendar as CalendarIcon,
  FileText,
  Download,
  Eye,
  EyeOff,
  Phone,
  Search,
  ArrowUpRight,
  Key,
  FolderOpen,
  Archive,
  AlertTriangle,
  CheckCircle2,
  History,
  Home,
  Edit3,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  Shield,
  Bell,
  BellOff,
  Check,
  Crown,
  Layers,
  MessageCircle,
  Send,
  PenLine,
  Eraser,
  Lock,
  MapPin,
  CalendarRange,
  Pencil
} from 'lucide-react';

const ONE_DAY_IN_MS = 24 * 60 * 60 * 1000;
// Page vitrine affichée aux visiteurs déconnectés qui n'ont jamais eu de compte sur cet appareil.
const SHOW_LANDING_PAGE = true;
const CALENDAR_WEEKDAY_DATES = Array.from({ length: 7 }, (_, index) => new Date(2024, 0, index + 1));
const EMPTY_SECURITY_TALKS = Object.freeze([]);
const EMPTY_SECURITY_SIGNATURES = Object.freeze({});

function getTodayPlanningSelection() {
  const today = getTodayDateString();
  const { year, week } = isoWeekOf(today);
  const day = parseDateOnly(today).getUTCDay();
  return { year, week, day: day === 0 ? 7 : day };
}

function getMonthOffset(baseDateString, targetDateString) {
  const [baseYear, baseMonth] = baseDateString.split('-').map(Number);
  const [targetYear, targetMonth] = targetDateString.split('-').map(Number);
  return (targetYear - baseYear) * 12 + targetMonth - baseMonth;
}

function buildRdvMonthCalendar(todayString, monthOffset, locale) {
  const [year, month] = todayString.split('-').map(Number);
  const firstDay = new Date(Date.UTC(year, month - 1 + monthOffset, 1, 12));
  const daysInMonth = new Date(Date.UTC(
    firstDay.getUTCFullYear(),
    firstDay.getUTCMonth() + 1,
    0
  )).getUTCDate();
  const leadingDays = (firstDay.getUTCDay() + 6) % 7;
  const cellCount = Math.ceil((leadingDays + daysInMonth) / 7) * 7;
  const cells = Array.from({ length: cellCount }, (_, index) => {
    const day = index - leadingDays + 1;
    if (day < 1 || day > daysInMonth) return null;

    const date = new Date(Date.UTC(firstDay.getUTCFullYear(), firstDay.getUTCMonth(), day, 12));
    const dateString = formatUtcDateString(date);
    return { day, dateString };
  });

  return {
    label: firstDay.toLocaleDateString(locale, { month: 'long', year: 'numeric' }),
    cells
  };
}

const normalizeProjectCode = value => String(value || '').trim().toUpperCase();
const getProjectMembershipRoleKey = user => {
  if (String(user?.projectMembership?.chantierRole || user?.chantierRole || '').trim().toLowerCase() === 'admin') {
    return 'admin';
  }
  return getTerrainRole(user?.projectMembership, user);
};
const phoneRequestDocumentId = (projectCode, requesterUid, targetUid) =>
  `${normalizeProjectCode(projectCode)}_${String(requesterUid || '').trim()}_${String(targetUid || '').trim()}`;

let db;
let auth;

const PUSH_PROMPT_SNOOZE_KEY = 'batirplus_push_prompt_snooze_until';
const PUSH_PROMPT_SNOOZE_MS = 24 * 60 * 60 * 1000;

const getPushPromptMode = () => {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return null;
  const userAgent = navigator.userAgent || '';
  const isIOS = /iPhone|iPad|iPod/i.test(userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isMobileDevice = window.matchMedia?.('(max-width: 768px)').matches
    && (isIOS || /Android|Mobile/i.test(userAgent) || navigator.maxTouchPoints > 0);
  if (!isMobileDevice) return null;
  const snoozeUntil = Number.parseInt(readLocalStorage(PUSH_PROMPT_SNOOZE_KEY) || '', 10);
  if (Number.isFinite(snoozeUntil) && Date.now() < snoozeUntil) return null;
  const isStandalone = window.matchMedia?.('(display-mode: standalone)').matches
    || navigator.standalone === true;
  if (isIOS && !isStandalone && !('Notification' in window)) return 'ios-install';
  if ('Notification' in window && window.Notification.permission === 'default') return 'enable';
  return null;
};

const readLocalStorage = key => {
  try {
    return window.localStorage.getItem(key);
  } catch (error) {
    console.warn(`Impossible de lire le stockage local (${key}) :`, error);
    return null;
  }
};

const writeLocalStorage = (key, value) => {
  try {
    window.localStorage.setItem(key, value);
  } catch (error) {
    console.warn(`Impossible d'écrire dans le stockage local (${key}) :`, error);
  }
};

const removeLocalStorage = key => {
  try {
    window.localStorage.removeItem(key);
  } catch (error) {
    console.warn(`Impossible de supprimer la donnée locale (${key}) :`, error);
  }
};

const currentPathname = () => (typeof window === 'undefined' ? HOME_PATH : window.location.pathname);

// Remplace l'entrée d'historique (aucune entrée « Précédent » créée) ; garde paramètres et ancre.
const replaceAppPath = path => {
  if (typeof window === 'undefined' || window.location.pathname === path) return;
  window.history.replaceState(
    window.history.state,
    '',
    pathUrl(path, { search: window.location.search, hash: window.location.hash })
  );
};

// Ajoute une entrée d'historique pour une navigation choisie par l'utilisateur.
const pushAppPath = path => {
  if (typeof window === 'undefined' || window.location.pathname === path) return;
  window.history.pushState(null, '', pathUrl(path, { search: window.location.search }));
};

const subscribeToSnapshot = (reference, onNext, onError) => {
  const reportError = error => {
    if (onError) {
      onError(error);
    } else {
      console.error("Erreur d'écoute Firestore :", error);
    }
  };

  try {
    return onSnapshot(reference, snapshot => {
      try {
        onNext(snapshot);
      } catch (error) {
        reportError(error);
      }
    }, reportError);
  } catch (error) {
    reportError(error);
    return () => {};
  }
};

function usePrivateDocumentSubscriptions(collectionName, idsKey, scopeKey, setDocuments, reportError, label) {
  const managerRef = useRef(null);
  useEffect(() => {
    setDocuments({});
    const manager = createDocumentSubscriptionSet(
      (uid, next, onError) => subscribeToSnapshot(doc(db, collectionName, uid), snapshot =>
        next(snapshot.exists() ? snapshot.data() : undefined), onError),
      setDocuments,
      error => reportError(label, error)
    );
    managerRef.current = manager;
    return () => {
      manager.dispose();
      managerRef.current = null;
    };
  }, [collectionName, scopeKey, setDocuments, reportError, label]);
  useEffect(() => {
    managerRef.current?.reconcile(JSON.parse(idsKey));
  }, [scopeKey, idsKey]);
}

class AppErrorBoundary extends React.Component {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    console.error("Erreur de rendu de l'application :", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="flex min-h-screen items-center justify-center bg-slate-950 p-6 text-white">
          <section role="alert" className="max-w-lg rounded-2xl border border-red-400/30 bg-slate-900 p-6 text-center shadow-xl">
            <h1 className="text-lg font-bold">L'interface n'a pas pu s'afficher</h1>
            <p className="mt-2 text-sm text-slate-300">
              Une erreur est survenue. Rechargez la page ou réessayez plus tard.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold hover:bg-blue-500"
            >
              Recharger la page
            </button>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}

function AppContent() {
  const { t, dateLocale, language, setLanguage } = useTranslation();
  // Dernière fonction de traduction, pour les effets qui ne doivent pas se relancer au changement de langue.
  const translateRef = useRef(t);
  useEffect(() => { translateRef.current = t; }, [t]);
  const languageProfileUidRef = useRef(null);
  const authUser = getAuthCurrentUser(auth);
  const authUserUid = authUser?.uid || '';
  const [currentUser, setCurrentUser] = useState(null);
  const authenticatedUserId = currentUser?.uid || currentUser?.firestoreId;
  const [showVitrine, setShowVitrine] = useState(
    () => initialShowVitrine({
      pathname: currentPathname(),
      knownAccount: readLocalStorage('batirplus_has_account') === 'true',
      landingEnabled: SHOW_LANDING_PAGE,
    })
  );
  const [authMode, setAuthMode] = useState('login'); 
  const [activeTab, setActiveTab] = useState('dashboard');
  const [activeChatChannelId, setActiveChatChannelId] = useState('general');
  const [chatHistory, setChatHistory] = useState({ channelKey: '', messages: [] });
  const [chatUnreadCounts, setChatUnreadCounts] = useState({});
  const [chatDraft, setChatDraft] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatSending, setChatSending] = useState(false);
  const [chatError, setChatError] = useState('');
  const [loadingUser, setLoadingUser] = useState(true);
  const [firebaseReady, setFirebaseReady] = useState(false);
  // authError et firebaseError : clés de traduction, traduites à l'affichage (la langue peut changer).
  // reportFirebaseError y place encore un texte libre, affiché tel quel (t renvoie la valeur inconnue).
  const [firebaseError, setFirebaseError] = useState('');
  const [membershipVerificationFailed, setMembershipVerificationFailed] = useState(false);
  const [feedbackToast, setFeedbackToast] = useState(null);
  const logoutInProgressRef = useRef(false);
  const feedbackToastTimerRef = useRef(null);
  const showFeedbackToast = useCallback((message, tone = 'info') => {
    if (!message) return;
    if (feedbackToastTimerRef.current) clearTimeout(feedbackToastTimerRef.current);
    setFeedbackToast({ message, tone });
    feedbackToastTimerRef.current = setTimeout(() => {
      setFeedbackToast(null);
      feedbackToastTimerRef.current = null;
    }, 5000);
  }, []);
  const dismissFeedbackToast = useCallback(() => {
    if (feedbackToastTimerRef.current) clearTimeout(feedbackToastTimerRef.current);
    feedbackToastTimerRef.current = null;
    setFeedbackToast(null);
  }, []);
  useEffect(() => () => {
    if (feedbackToastTimerRef.current) clearTimeout(feedbackToastTimerRef.current);
  }, []);
  const reportFirebaseError = useCallback((context, error) => {
    console.error(`${context} :`, error);
    const errorCode = error?.code ? ` (${error.code})` : '';
    setFirebaseError(`${context}${errorCode}. Les données concernées peuvent être indisponibles, mais le reste de l'interface reste accessible.`);
  }, []);
  
  // État pour la cloche de notifications
  const [notifications, setNotifications] = useState([]);
  const [showNotifPanel, setShowNotifPanel] = useState(false);

  const [activeToast, setActiveToast] = useState(null);
  const pushRouteHandlingRef = useRef(false);

  const goToTodayPlanning = () => {
    const todaySelection = getTodayPlanningSelection();
    setSelectedYear(todaySelection.year);
    setSelectedWeek(todaySelection.week);
    setSelectedDayOfWeek(todaySelection.day);
  };

  const navigateToTab = (tab) => {
    setShowNotifPanel(false);
    if (tab === 'planning') goToTodayPlanning();
    if (tab === 'pointage') setPointageWeek(isoWeekOf(getTodayDateString()));
    if (tab === 'reclamations') {
      setReclamationView('cards');
      setReclamationStatusFilter('À faire');
      setReclamationSearch('');
    }
    if (tab === 'chat') {
      markChatChannelRead(currentChatChannelId);
      setChatDraft('');
      setChatLoading(true);
      setChatError('');
    }
    setActiveTab(tab);
  };

  const handleChatChannelSelect = channelId => {
    markChatChannelRead(channelId);
    setActiveChatChannelId(channelId);
    setChatDraft('');
    setChatLoading(true);
    setChatError('');
  };
  
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  
  const [regName, setRegName] = useState('');
  const [regFirstName, setRegFirstName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regSharePhone, setRegSharePhone] = useState(true);
  const [regPassword, setRegPassword] = useState('');
  const [regAcceptTerms, setRegAcceptTerms] = useState(false);
  const [showRegPassword, setShowRegPassword] = useState(false);
  
  const [registrationType, setRegistrationType] = useState('join');
  // Formule choisie à la création d'un espace administrateur : aucune valeur imposée par défaut.
  // Panneau d'abonnement Stripe de l'entreprise : { reason, highlight } quand il est ouvert.
  // reason : limite atteinte qui l'a ouvert ; highlight : formule mise en avant (Pro).
  // Retour depuis Stripe (?billing=success|cancel|portal), lu une fois au chargement.
  const billingReturnRef = useRef(billingReturnState(typeof window === 'undefined' ? '' : window.location.search));
  // Après un paiement, le panneau s'ouvre pour montrer l'abonnement s'activer.
  const [billingPanel, setBillingPanel] = useState(() => (
    billingReturnState(typeof window === 'undefined' ? '' : window.location.search) === 'success'
      ? { reason: '', highlight: '' }
      : null
  ));
  const openBillingPanel = ({ reason = '', highlight = '', welcome = false } = {}) => setBillingPanel({ reason, highlight, welcome });
  // Vue Entreprise (/entreprise) ouverte ; chantier ouvert depuis cette vue, en attente de l'adhésion.
  const [companyViewOpen, setCompanyViewOpen] = useState(() => isCompanyPath(currentPathname()));
  const [companySwitchTarget, setCompanySwitchTarget] = useState('');
  // Dernier état lu de companies/{companyId} : { id, data } (pendant que le panneau est ouvert).
  const [billingCompanySnapshot, setBillingCompanySnapshot] = useState(null);
  // Confirmation d'archivage : { kind: 'project', archived } ou { kind: 'team', team }.
  const [archiveDialog, setArchiveDialog] = useState(null);
  const [archiveBusy, setArchiveBusy] = useState(false);
  const [regProjectCode, setRegProjectCode] = useState('');
  const [authError, setAuthError] = useState('');

  const [showSmsModal, setShowSmsModal] = useState(false);
  const [copiedSms, setCopiedSms] = useState(false);

  const [showUserModal, setShowUserModal] = useState(false);
  const [userModalData, setUserModalData] = useState({ 
    firestoreId: '', 
    membershipFirestoreId: '',
    name: '', 
    firstName: '',
    phone: '', 
    sharePhone: true,
    role: 'Employé', 
    customRole: '',
    password: '', 
    photoURL: '',
    restModeEnabled: true,
    canViewPlanning: true,
    canViewRequests: true,
    canViewReclamations: true,
    canViewWorkers: true,
    canViewTools: true,
    canViewPointage: true,
    canAddReclamation: false,
    canManageEquipment: false,
    canDispatchReclamations: false,
    allowedTeamIds: [],
    notifTabs: {
      planning: true,
      requests: true,
      reclamations: true,
      workers: true,
      tools: true,
      pointage: true
    }
  });

  const [showProjectCode, setShowProjectCode] = useState(false);

  useEffect(() => {
    if (!showProjectCode) return;
    const timer = setTimeout(() => {
      setShowProjectCode(false);
    }, 5000);
    return () => clearTimeout(timer);
  }, [showProjectCode]);


  const [phoneRequests, setPhoneRequests] = useState([]); 
  const [showPhoneRequestModal, setShowPhoneRequestModal] = useState(false);

  const [showApproveModal, setShowApproveModal] = useState(false);
  const [userToApprove, setUserToApprove] = useState(null);
  const [membershipToApprove, setMembershipToApprove] = useState(null);
  // Sas d'entrée par code : type d'affectation choisi pour un nouveau compte (fenêtre d'approbation),
  // demande d'un compte existant en cours de décision, intérimaire dont on gère la mission.
  const [approveDecision, setApproveDecision] = useState(EMPTY_DECISION);
  const [approveDecisionSubmitted, setApproveDecisionSubmitted] = useState(false);
  const [accessDecisionFor, setAccessDecisionFor] = useState(null);
  const [missionFor, setMissionFor] = useState(null);
  const [accessBusy, setAccessBusy] = useState(false);
  const [selectedRoleToAssign, setSelectedRoleToAssign] = useState('Compagnon');
  const [approvePermissions, setApprovePermissions] = useState({
    canViewPlanning: true,
    canViewRequests: true,
    canViewReclamations: true,
    canViewWorkers: true,
    canViewTools: true,
    canViewPointage: true,
    canAddReclamation: false,
    canManageEquipment: false,
    canDispatchReclamations: false,
    allowedTeamIds: [],
    notifTabs: {
      planning: true,
      requests: true,
      reclamations: true,
      workers: true,
      tools: true,
      pointage: true
    }
  });

  const [projectUserProfiles, setProjectUserProfiles] = useState([]);
  const [membershipUserProfiles, setMembershipUserProfiles] = useState([]);
  const [privateContactsByUid, setPrivateContactsByUid] = useState({});
  const [privateEmailsByUid, setPrivateEmailsByUid] = useState({});
  const [archivedUsers, setArchivedUsers] = useState([]);
  const [equipment, setEquipment] = useState([]);
  // Outils d'autres chantiers prêtés au chantier actif ou au compte (lendEquipment) : hors parc du chantier.
  const [loanedInEquipment, setLoanedInEquipment] = useState([]);
  const [equipmentModels, setEquipmentModels] = useState([]);
  const [requests, setRequests] = useState([]);
  const [plans, setPlans] = useState([]);
  const [reclamations, setReclamations] = useState([]);
  const [pointages, setPointages] = useState([]);

  const [selectedYear, setSelectedYear] = useState(() => isoWeekOf(getTodayDateString()).year);
  const [selectedWeek, setSelectedWeek] = useState(() => isoWeekOf(getTodayDateString()).week);
  const [pointageWeek, setPointageWeek] = useState(() => isoWeekOf(getTodayDateString()));
  const [selectedDayOfWeek, setSelectedDayOfWeek] = useState(() => {
    const d = parseDateOnly(getTodayDateString());
    let dayNum = d.getUTCDay();
    if (dayNum === 0) dayNum = 7;
    return dayNum <= 5 ? dayNum : 1;
  });

  const [showAddPlanModal, setShowAddPlanModal] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [selectedWorkerFilter, setSelectedWorkerFilter] = useState('all');
  
  const [editingPlan, setEditingPlan] = useState(null);
  const [planningAssigneeSearch, setPlanningAssigneeSearch] = useState('');
  const [newPlanData, setNewPlanData] = useState({
    targetUserId: 'all',
    targetUserIds: ['all'],
    teamId: '',
    date: getTodayDateString(),
    tasksList: [
      { slotType: PLAN_SLOT_TYPES.FULL_DAY, timeLabel: fallbackPlanTimeLabel(DEFAULT_WORK_SCHEDULE, getTodayDateString()), title: '', description: '' }
    ],
    files: []
  });

  const [showAddRequestModal, setShowAddRequestModal] = useState(false);
  const [requestStatusFilter, setRequestStatusFilter] = useState('all');
  const [requestWorkerFilter, setRequestWorkerFilter] = useState('all');
  const [requestSearch, setRequestSearch] = useState('');
  const [markingRequestReceivedId, setMarkingRequestReceivedId] = useState(null);

  const [newRequestData, setNewRequestData] = useState({ items: '', quantity: 1, urgency: 'Normal', description: '', attachmentName: '', attachmentData: '' });

  const [showAddReclamationModal, setShowAddReclamationModal] = useState(false);
  const [newReclamation, setNewReclamation] = useState({ building: '', apartment: '', floor: '', clientName: '', observation: '', urgency: 'Normal', hasRdv: false, rdvDate: '', rdvTime: '' });
  const [newReclamationTargetTeamIds, setNewReclamationTargetTeamIds] = useState([]);
  const [dispatchDraft, setDispatchDraft] = useState({});
  const [reclamationStatusFilter, setReclamationStatusFilter] = useState('all');
  const [reclamationSearch, setReclamationSearch] = useState('');
  const [reclamationView, setReclamationView] = useState('cards');
  const [rdvCalendarOffset, setRdvCalendarOffset] = useState(0);
  const [selectedRdvDate, setSelectedRdvDate] = useState('');
  
  const [selectedReclamationHistory, setSelectedReclamationHistory] = useState(null);
  const [resolvingReclamation, setResolvingReclamation] = useState(null);
  const [resolutionText, setResolutionText] = useState('');
  
  const [editingSignalement, setEditingSignalement] = useState(null);
  const [editReclamationTeamIds, setEditReclamationTeamIds] = useState([]);
  const [editSignalementText, setEditSignalementText] = useState('');

  const [workerSearch, setWorkerSearch] = useState('');
  const [workerRoleFilter, setWorkerRoleFilter] = useState('all');
  const [projectSpecialtyFilter, setProjectSpecialtyFilter] = useState('all');
  const [planningTeamFilter, setPlanningTeamFilter] = useState('all');
  // Planning : vue Liste (par défaut) ou Grille membres × jours (ordinateur uniquement).
  const [planningView, setPlanningView] = useState('list');
  const [planningMatrixFilter, setPlanningMatrixFilter] = useState(MATRIX_FILTERS.ALL);
  const [planningMatrixSaturday, setPlanningMatrixSaturday] = useState(false);
  // Fiche « Assignations de [Nom] » ouverte depuis une ligne de la grille.
  const [planningMemberRow, setPlanningMemberRow] = useState(null);
  const [expandedWorkerCards, setExpandedWorkerCards] = useState({});

  // --- BLOC 1 : MULTI-CHANTIERS & BADGE CRÉATEUR / MEMBRE ---
  const [chantiers, setChantiers] = useState([]);
  const [myMembershipRecords, setMyMembershipRecords] = useState([]);
  const [projectMembershipRecords, setProjectMembershipRecords] = useState([]);
  const [projectTeams, setProjectTeams] = useState([]);
  const [securityTalkData, setSecurityTalkData] = useState({
    projectCode: null,
    queryKey: '',
    talks: [],
    loading: true,
    error: '',
  });
  const [securitySignatureData, setSecuritySignatureData] = useState({
    queryKey: '',
    byTalkId: EMPTY_SECURITY_SIGNATURES,
  });
  const [securitySigningTalkId, setSecuritySigningTalkId] = useState('');
  const [securitySignatureHasInk, setSecuritySignatureHasInk] = useState(false);
  const [securitySignatureSavingTalkId, setSecuritySignatureSavingTalkId] = useState('');
  const [securitySignatureError, setSecuritySignatureError] = useState('');
  const securitySignatureCanvasRef = useRef(null);
  const [securityTalkFilter, setSecurityTalkFilter] = useState('all');
  const [securityTalkTeamFilter, setSecurityTalkTeamFilter] = useState('all');
  const [securityTalkForm, setSecurityTalkForm] = useState({
    title: '',
    meetingDate: getTodayDateString(),
    summary: '',
    shareScope: 'all',
    teamId: '',
    attendeeUids: [],
  });
  const [securityTalkSaving, setSecurityTalkSaving] = useState(false);
  const [securityTalkFormError, setSecurityTalkFormError] = useState('');
  const [showCreateProjectTeamModal, setShowCreateProjectTeamModal] = useState(false);
  const [newProjectTeamName, setNewProjectTeamName] = useState('');
  const [newProjectTeamSpecialty, setNewProjectTeamSpecialty] = useState('');
  const [newProjectTeamZone, setNewProjectTeamZone] = useState('');
  const [newProjectTeamLeadId, setNewProjectTeamLeadId] = useState('');
  const [newProjectTeamMemberIds, setNewProjectTeamMemberIds] = useState([]);
  const [projectTeamMemberSearch, setProjectTeamMemberSearch] = useState('');
  const [isCreatingProjectTeam, setIsCreatingProjectTeam] = useState(false);
  const [renamingProjectTeamId, setRenamingProjectTeamId] = useState(null);
  const [renamingProjectTeamName, setRenamingProjectTeamName] = useState('');
  const [membershipsLoaded, setMembershipsLoaded] = useState(false);
  const [membershipsLoadedForUserId, setMembershipsLoadedForUserId] = useState(null);
  const [projectMembershipsLoaded, setProjectMembershipsLoaded] = useState(false);
  const [showCreateChantierModal, setShowCreateChantierModal] = useState(false);
  const [showEditChantierDetails, setShowEditChantierDetails] = useState(false);
  // Confirmation en cours (ConfirmSheet) : { title, body, confirmLabel, danger, resolve }.
  const [confirmRequest, setConfirmRequest] = useState(null);
  const [showJoinChantierModal, setShowJoinChantierModal] = useState(false);
  const [joinChantierCodeInput, setJoinChantierCodeInput] = useState('');
  const [showCreatorUpgradeModal, setShowCreatorUpgradeModal] = useState(false);

const isCreator = Boolean(
  currentUser && (
    currentUser.accountTier === 'creator'
    || currentUser.accountTier === 'enterprise'
    || currentUser.canCreateChantiers === true
  )
);



  const companyRole = getCompanyRole(currentUser);
  const isCompanyAdmin = companyRole === 'company_admin';
  const billingCompanyId = String(currentUser?.companyId || '').trim();

  // Entreprise de l'utilisateur, à jour (le webhook Stripe y écrit l'abonnement après le paiement) :
  // abonnement, périmètre (solo / entreprise) et propriétaire.
  const watchBillingCompany = Boolean(billingCompanyId) && isCompanyAdmin;
  useEffect(() => {
    if (!watchBillingCompany || !db) return undefined;
    return onSnapshot(
      doc(db, 'companies', billingCompanyId),
      snapshot => setBillingCompanySnapshot({ id: billingCompanyId, data: snapshot.exists() ? snapshot.data() : null }),
      error => console.error('Lecture de l’abonnement :', error),
    );
  }, [watchBillingCompany, billingCompanyId]);
  const billingCompany = watchBillingCompany && billingCompanySnapshot?.id === billingCompanyId
    ? billingCompanySnapshot.data
    : null;
  // Même droit que les Cloud Functions Stripe : propriétaire de son entreprise, ou compte créateur pas
  // encore rattaché. Un administrateur délégué (« tous les chantiers ») ne gère pas la facturation.
  const companyOwnerUid = String(billingCompany?.ownerUid || '').trim();
  const canManageBilling = Boolean(currentUser && (billingCompanyId
    ? isCompanyAdmin && (!companyOwnerUid || companyOwnerUid === String(currentUser.uid || currentUser.firestoreId || ''))
    : isCreator));
  // Accueil du compte créateur pas encore terminé : page /onboarding à la place du tableau de bord.
  const showOnboarding = onboardingPending(currentUser);

  // Retour depuis Stripe : message, puis paramètre retiré de l'adresse.
  useEffect(() => {
    const state = billingReturnRef.current;
    if (!state || !currentUser) return;
    billingReturnRef.current = null;
    const url = new URL(window.location.href);
    url.searchParams.delete('billing');
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
    if (state === 'success') showFeedbackToast(t('billing.subscription.returned.success'), 'success');
    if (state === 'cancel') showFeedbackToast(t('billing.subscription.returned.cancel'), 'info');
  }, [currentUser, showFeedbackToast, t]);

  const myProjectCode = currentUser
    ? (currentUser.activeChantierCode || currentUser.projectCode || currentUser.adminProjectCode)
    : null;
  // Catégories facultatives des tâches du planning : stockage local par chantier, sans Firestore.
  const planCategories = usePlanCategories(myProjectCode);

  const users = useMemo(() => {
    const profilesById = new Map();
    [currentUser, ...projectUserProfiles, ...membershipUserProfiles].forEach(profile => {
      if (!profile) return;
      const profileId = String(profile.firestoreId || profile.uid || '').trim();
      if (profileId) {
        profilesById.set(profileId, {
          ...profile,
          ...(privateContactsByUid[profileId]
            ? { phone: privateContactsByUid[profileId].phone || '' }
            : {}),
          ...(privateEmailsByUid[profileId]
            ? { email: privateEmailsByUid[profileId].email || '' }
            : {}),
          firestoreId: profileId,
        });
      }
    });
    return [...profilesById.values()];
  }, [currentUser, projectUserProfiles, membershipUserProfiles, privateContactsByUid, privateEmailsByUid]);

  const memberships = useMemo(() => {
    const membershipsById = new Map();
    [...myMembershipRecords, ...projectMembershipRecords].forEach(membership => {
      const membershipId = String(membership.firestoreId || `${membership.userUid}_${membership.projectCode}`).trim();
      if (!membershipId) return;
      const existingMembership = membershipsById.get(membershipId);
      membershipsById.set(
        membershipId,
        existingMembership ? getEffectiveMembership([existingMembership, membership]) || membership : membership
      );
    });
    return [...membershipsById.values()];
  }, [myMembershipRecords, projectMembershipRecords]);

  const activeChantierObj = useMemo(() => {
    if (!myProjectCode) return null;
    return chantiers.find(c => c.code === myProjectCode) || { code: myProjectCode, name: myProjectCode };
  }, [chantiers, myProjectCode]);

  // Horaire de travail du chantier actif (horaire par défaut s'il n'en a pas) : pointage, créneaux
  // de planning et mode repos s'y calent.
  const workSchedule = useMemo(() => projectWorkSchedule(activeChantierObj), [activeChantierObj]);
  const hasCustomWorkSchedule = isCustomWorkSchedule(activeChantierObj);
  const workScheduleByProject = useMemo(
    () => new Map(chantiers.map(chantier => [chantier.code || chantier.firestoreId, projectWorkSchedule(chantier)])),
    [chantiers]
  );

  // Limites de formule : contrôle d'interface avant l'envoi. Le serveur (Cloud Functions et règles
  // Firestore) les impose de toute façon ; ses refus reviennent par handleBillingError.
  const openBillingLimit = (messageKey, limit) => {
    const message = t(`billing.limitReached.${messageKey}`, { limit: limit ?? 1 });
    if (canManageBilling) {
      openBillingPanel({ reason: message, highlight: BILLING_PLAN_IDS.PRO });
    } else {
      showFeedbackToast(message, 'error');
    }
  };
  const billingAllows = (action, used, { adding = 1, plan = resolveBillingPlan({ project: activeChantierObj }) } = {}) => {
    const result = checkBillingLimit({ action, plan, used, adding });
    if (!result.allowed) openBillingLimit(action, result.limit);
    return result.allowed;
  };
  // Refus d'une Cloud Function pour cause de formule → message et lien vers Pro. false sinon.
  const handleBillingError = (error, projectMessageKey = BILLING_ACTIONS.CREATE_PROJECT) => {
    const action = billingActionFromError(error);
    if (!action) return false;
    openBillingLimit(action === BILLING_ACTIONS.CREATE_PROJECT ? projectMessageKey : action, error?.details?.limit);
    return true;
  };

  const myMemberships = useMemo(() => {
    if (!currentUser) return [];
    const uid = String(currentUser.uid || currentUser.firestoreId || '').trim();
  return memberships.filter(m => String(m.userUid || '').trim() === uid);
}, [memberships, currentUser]);

  const activeProjectMemberships = useMemo(() => {
    const activeCode = String(myProjectCode || '').trim().toUpperCase();
    if (!activeCode) return [];
    return myMemberships.filter(m => String(m.projectCode || '').trim().toUpperCase() === activeCode);
  }, [myMemberships, myProjectCode]);

  const hasProjectAccess = useMemo(() => {
    if (!currentUser || !myProjectCode || !membershipsLoaded
      || membershipsLoadedForUserId !== authenticatedUserId) return false;
    if (String(currentUser.status || '').trim().toLowerCase() !== 'approved') return false;
    const activeMembership = getEffectiveMembership(activeProjectMemberships);
    const membershipApproved = String(activeMembership?.status || '').trim().toLowerCase() === 'approved'
      && activeMembership.firestoreId === canonicalMembershipId(currentUser.uid || currentUser.firestoreId, myProjectCode);
    if (!membershipApproved) return false;

    // Conducteur de travaux : limité aux chantiers qui lui sont confiés. Un administrateur d'entreprise
    // garde, comme tout membre, l'accès aux chantiers d'autres entreprises où il est adhérent.
    if (companyRole === 'conducteur_travaux') {
      return canManageProjectScope(activeChantierObj, currentUser, activeMembership);
    }
    return true;
  }, [currentUser, authenticatedUserId, myProjectCode, membershipsLoaded, membershipsLoadedForUserId, activeProjectMemberships, activeChantierObj, companyRole]);

  const chantierCodesToListen = useMemo(() => {
    const codes = new Set(
      myMemberships
        .filter(membership => ['approved', 'pending'].includes(String(membership.status || '').trim().toLowerCase()))
        .filter(membership => membership.firestoreId === canonicalMembershipId(membership.userUid, membership.projectCode))
        .map(membership => String(membership.projectCode || '').trim().toUpperCase())
        .filter(Boolean)
    );
    if (hasProjectAccess && myProjectCode) {
      codes.add(String(myProjectCode).trim().toUpperCase());
    }
    return [...codes];
  }, [myMemberships, hasProjectAccess, myProjectCode]);

const myApprovedChantiers = useMemo(() => {
    const membershipCodes = [...new Set(myMemberships
      .filter(m => m.firestoreId === canonicalMembershipId(m.userUid, m.projectCode))
      .map(m => String(m.projectCode || '').trim().toUpperCase())
      .filter(Boolean))];
    const approvedCodes = membershipCodes.filter(code => {
      const codeMemberships = myMemberships.filter(m => String(m.projectCode || '').trim().toUpperCase() === code);
      const effectiveMembership = getEffectiveMembership(codeMemberships);
      return String(effectiveMembership?.status || '').trim().toLowerCase() === 'approved'
        && effectiveMembership.firestoreId === canonicalMembershipId(currentUser?.uid || currentUser?.firestoreId, code);
    });
    const list = chantiers.filter(c => approvedCodes.includes(String(c.code || c.firestoreId || '').trim().toUpperCase()));
    const listedCodes = new Set(list.map(c => String(c.code || c.firestoreId || '').trim().toUpperCase()));

    approvedCodes.forEach(code => {
      if (!listedCodes.has(code)) list.push({ code, name: code });
    });

    if (companyRole === 'conducteur_travaux') {
      return list.filter(chantier => {
        const code = String(chantier.code || chantier.firestoreId || '').trim().toUpperCase();
        const membership = getEffectiveMembership(myMemberships.filter(record =>
          String(record.projectCode || '').trim().toUpperCase() === code
        ));
        return canManageProjectScope(chantier, currentUser, membership);
      });
    }

    return list;
  }, [myMemberships, chantiers, myProjectCode, activeChantierObj, currentUser, companyRole]);

  // Vue multi-chantiers (outillage, matériel, réclamations) : seulement pour les rôles qui gèrent plusieurs
  // chantiers ; rien n'est lu avant que l'utilisateur choisisse une autre vue que « Ce chantier ».
  const [dataScopes, setDataScopes] = useState({ tools: ACTIVE_SCOPE, requests: ACTIVE_SCOPE, reclamations: ACTIVE_SCOPE });
  const [transferBusyId, setTransferBusyId] = useState('');
  const scopeManaged = useMemo(() => Object.fromEntries(SCOPE_KINDS.map(kind => [kind, scopeProjects(kind, {
    projects: myApprovedChantiers,
    memberships: myMemberships,
    canManageProject: (project, membership) => canManageProjectScope(project, currentUser, membership),
  })])), [myApprovedChantiers, myMemberships, currentUser]);
  const depotCompanyId = isCompanyAdmin ? billingCompanyId : '';
  const scopeChoiceLists = Object.fromEntries(SCOPE_KINDS.map(kind => [kind, scopeChoices(kind, {
    managed: scopeManaged[kind], activeCode: myProjectCode,
  })]));
  const currentScope = kind => validScope(dataScopes[kind], scopeChoiceLists[kind]);
  const scopedDocuments = {
    tools: useScopedDocuments('equipment', {
      codes: scopeCodes(currentScope('tools'), scopeManaged.tools),
      enabled: currentScope('tools') !== ACTIVE_SCOPE,
    }),
    // Dépôt de l'entreprise : lu seulement dans « Entreprise / Projet », pour l'administrateur d'entreprise.
    depot: useScopedDocuments('equipment', { depotCompanyId, enabled: activeTab === 'company' && Boolean(depotCompanyId) }),
    requests: useScopedDocuments('requests', {
      codes: scopeCodes(currentScope('requests'), scopeManaged.requests), enabled: currentScope('requests') !== ACTIVE_SCOPE,
    }),
    reclamations: useScopedDocuments('reclamations', {
      codes: scopeCodes(currentScope('reclamations'), scopeManaged.reclamations), enabled: currentScope('reclamations') !== ACTIVE_SCOPE,
    }),
  };
  const scopeProjectNames = useMemo(() => new Map(myApprovedChantiers.map(project => [
    String(project.code || project.firestoreId || '').trim().toUpperCase(), String(project.name || '').trim(),
  ])), [myApprovedChantiers]);
  // Chantiers proposés dans une création / demande : ceux où le compte est validé (non archivés).
  const creationProjects = useMemo(() => myApprovedChantiers
    .filter(project => String(project.status || '').toLowerCase() !== 'archived')
    .map(project => ({ code: String(project.code || project.firestoreId || '').trim().toUpperCase(), name: String(project.name || project.code || '').trim() })),
  [myApprovedChantiers]);

  // Autres chantiers actifs administrés (cibles d'une affectation salarié ou d'un ajout / transfert d'intérim).
  // Garde-fou Essentiel affiché dans la décision : missions en cours / plafond (null en Pro).
  const missionQuota = {
    used: countActiveMissions(memberships, myProjectCode),
    limit: resolveBillingPlan({ project: activeChantierObj })?.maxMissionsPerProject ?? null,
  };
  const accessTargetProjects = useMemo(
    () => administeredProjects(myApprovedChantiers, myMemberships, myProjectCode),
    [myApprovedChantiers, myMemberships, myProjectCode],
  );

  const activeMembership = getEffectiveMembership(activeProjectMemberships);
  const activeTerrainRole = getTerrainRole(activeMembership, currentUser);
  const activeMembershipIsCanonical = Boolean(
    authenticatedUserId
    && String(activeMembership?.status || '').trim().toLowerCase() === 'approved'
    && activeMembership.firestoreId === canonicalMembershipId(authenticatedUserId, myProjectCode)
  );
  const canManageActiveProject = canManageProjectScope(activeChantierObj, currentUser, activeMembership);
  const isAdmin = Boolean(activeMembershipIsCanonical && hasProjectAccess && canManageActiveProject);
  const rehabEnabled = Boolean(currentUser && authUserUid && currentUser.firestoreId === authUserUid && hasProjectAccess)
    && isRehabEnabled({ uid: authUserUid });
  useEffect(() => {
    if (!rehabEnabled) setActiveTab((tab) => tab === 'rehab' ? 'dashboard' : tab);
  }, [rehabEnabled]);
  useEffect(() => {
    const openRehabLink = () => {
      if (rehabEnabled && rehabHashId(window.location.hash)) setActiveTab('rehab');
    };
    openRehabLink();
    window.addEventListener('hashchange', openRehabLink);
    return () => window.removeEventListener('hashchange', openRehabLink);
  }, [rehabEnabled]);
  const membershipTeamId = activeMembershipIsCanonical
    ? getProjectTeamId(activeMembership)
    : null;
  const activeTeamId = activeTerrainRole === 'chef_equipe' && !isAdmin
    ? projectTeams.some(team => team.firestoreId === membershipTeamId
      && String(team.projectCode || '').trim().toUpperCase() === String(myProjectCode || '').trim().toUpperCase()
      && String(team.status || '').trim().toLowerCase() === 'active') ? membershipTeamId : null
    : membershipTeamId;
  const canManageAllChatTeams = Boolean(
    activeMembershipIsCanonical
    && (
      activeMembership.chantierRole === 'conducteur_travaux'
      || ['direction_chantier', 'bureau_coordination'].includes(activeTerrainRole)
    )
  );
  const canDispatchReclamations = Boolean(
    activeMembershipIsCanonical
    && activeMembership.canDispatchReclamations === true
    && (isAdmin || activeTerrainRole !== 'chef_equipe')
  );
  const allowedReclamationTeamIdsKey = JSON.stringify(
    canDispatchReclamations && Array.isArray(activeMembership?.allowedTeamIds)
      ? [...new Set(activeMembership.allowedTeamIds
        .filter(teamId => typeof teamId === 'string')
        .map(teamId => teamId.trim())
        .filter(Boolean))].sort()
      : []
  );
  const allowedReclamationTeamIdsFromMembership = useMemo(() => JSON.parse(allowedReclamationTeamIdsKey), [allowedReclamationTeamIdsKey]);
  const dispatchesToAllProjectTeams = Boolean(
    canDispatchReclamations
    && ['direction_chantier', 'bureau_coordination'].includes(activeTerrainRole)
  );
  const allProjectTeamIdsKey = JSON.stringify(
    dispatchesToAllProjectTeams
      ? [...new Set(projectTeams
        .filter(team =>
          String(team.projectCode || '').trim().toUpperCase() === String(myProjectCode || '').trim().toUpperCase()
          && String(team.status || 'active').trim().toLowerCase() === 'active')
        .map(team => String(team.firestoreId || '').trim())
        .filter(Boolean))].sort()
      : []
  );
  // Direction et coordination dispatchent vers toutes les équipes actives du chantier, y compris les nouvelles.
  const allowedReclamationTeamIds = useMemo(
    () => dispatchesToAllProjectTeams
      ? JSON.parse(allProjectTeamIdsKey)
      : allowedReclamationTeamIdsFromMembership,
    [dispatchesToAllProjectTeams, allProjectTeamIdsKey, allowedReclamationTeamIdsFromMembership]
  );
  const hasEquipmentManagementCapability = Boolean(
    activeMembershipIsCanonical
    && activeMembership.canManageEquipment === true
    && (isAdmin || activeTerrainRole !== 'chef_equipe')
  );
  const isTeamLead = Boolean(
    activeMembershipIsCanonical
    && !isAdmin
    && activeTerrainRole === 'chef_equipe'
  );
  // Lecture seule du planning complet du chantier pour les profils hors-terrain.
  const canViewAllPlanning = Boolean(
    activeMembershipIsCanonical
    && !isAdmin
    && !isTeamLead
    && !isFieldWorkerRole(activeTerrainRole)
  );
  const notificationAccessReady = Boolean(
    firebaseReady
    && authenticatedUserId
    && authUserUid === authenticatedUserId
    && String(currentUser?.status || '').trim().toLowerCase() === 'approved'
    && membershipsLoadedForUserId === authenticatedUserId
    && String(activeMembership?.status || '').trim().toLowerCase() === 'approved'
    && activeMembership.firestoreId === canonicalMembershipId(authenticatedUserId, myProjectCode)
    && (!isTeamLead || activeTeamId)
    && hasProjectAccess
  );
  const canUpdateReclamation = item => {
    if (!item || !currentUser || !hasProjectAccess) return false;
    if (String(item.projectCode || '').trim().toUpperCase() !== String(myProjectCode || '').trim().toUpperCase()) {
      return false;
    }
    if (isAdmin) return true;
    if (isTeamLead) {
      const teamIds = Array.isArray(item.targetTeamIds) ? item.targetTeamIds : [];
      return Boolean(activeTeamId && (item.teamId === activeTeamId || teamIds.includes(activeTeamId)));
    }
    if (!hasProjectTabPermission(currentUser, 'reclamations') && !canDispatchReclamations) return false;

    const uid = String(authenticatedUserId || currentUser.uid || currentUser.firestoreId || '').trim();
    if (uid && String(item.createdByUid || '').trim() === uid) return true;

    const targetTeamIds = Array.isArray(item.targetTeamIds)
      ? item.targetTeamIds
      : item.teamId ? [item.teamId] : [];
    const sameTeam = Boolean(activeTeamId && targetTeamIds.includes(activeTeamId));
    const permittedDispatch = canDispatchReclamations
      && item.scopeType === 'team'
      && targetTeamIds.length > 0
      && targetTeamIds.every(teamId => allowedReclamationTeamIds.includes(String(teamId || '').trim()));
    return permittedDispatch || (sameTeam && (
      isTeamLead
      || currentUser.canAddReclamation === true
    ));
  };
  const canUpdateReclamationStatus = item => canUpdateReclamation(item)
    || Boolean(
      item && hasProjectAccess && hasAccess('reclamations')
      && !isTeamLead
      && String(item.projectCode || '').trim().toUpperCase() === String(myProjectCode || '').trim().toUpperCase()
      && isUnassignedLegacyReclamation(item)
    );
  const activeProjectCompanyId = normalizeProjectScope(activeChantierObj || {}).companyId;
  const companyRoleApplies = companyRole === 'conducteur_travaux'
    || (companyRole === 'company_admin' && Boolean(billingCompanyId) && activeProjectCompanyId === billingCompanyId);
  const activeRoleKey = (companyRoleApplies ? companyRole : '') || (isAdmin ? 'admin' : activeTerrainRole);
  const activeRoleLabel = {
    admin: t('accounts.adminRole'),
    company_admin: t('scope.roles.companyAdmin'),
    conducteur_travaux: t('scope.roles.conductor'),
    chef_equipe: t('scope.roles.teamLead'),
    compagnon: t('scope.roles.companion'),
    compagnon_interimaire: t('scope.roles.interimCompanion'),
    intervenant: t('scope.roles.intervenant'),
    direction_chantier: t('scope.roles.siteDirection'),
    bureau_coordination: t('scope.roles.officeCoordination'),
  }[activeRoleKey || normalizeTerrainRole(currentUser?.role)] || currentUser?.role || t('common.worker');
  // « Chantiers accessibles » : même périmètre que la vue Entreprise (rattachés, payés par l'entreprise
  // ou créés par son propriétaire), parmi les chantiers où l'utilisateur a accès.
  // Chantiers créés par ce compte (createdByUid / createdBy ; anciens chantiers sans champ créateur :
  // adhésion d'administrateur), parmi ceux où il a accès.
  const myCreatedChantiers = createdChantiers({ uid: authUserUid, chantiers: myApprovedChantiers, memberships: myMemberships });
  const companyVisibleChantiers = (() => {
    // Ancien compte créateur sans entreprise : le serveur la crée à l'ouverture, avec ses chantiers.
    if (!billingCompanyId) return myCreatedChantiers;
    if (!isCompanyAdmin) return [];
    const listed = companyChantiers(myApprovedChantiers, { companyId: billingCompanyId, ownerUid: companyOwnerUid });
    if (companyOwnerUid !== authUserUid) return listed;
    // Propriétaire : ses anciens chantiers sans champ créateur, jamais ceux d'une autre entreprise.
    const codes = new Set(listed.map(chantier => chantier.code || chantier.firestoreId));
    const foreign = chantier => [chantier.companyId, chantier.billingCompanyId].some(value => String(value || '').trim() && String(value).trim() !== billingCompanyId);
    return [...listed, ...myCreatedChantiers.filter(chantier => !codes.has(chantier.code || chantier.firestoreId) && !foreign(chantier))];
  })();
  // Vue Entreprise : comptes créateurs de chantier seulement (même règle que le serveur, loadCompanyAdmin
  // requireCreator). Compagnons, intérimaires, dispatchers, conducteurs et administrateurs délégués sans
  // chantier créé : jamais. Le serveur cloisonne par companyId.
  const isEnterpriseCompany = canOpenCompanyWorkspace({
    user: currentUser, uid: authUserUid, companyRole, chantiers: myApprovedChantiers, memberships: myMemberships,
  });
  const companyLoading = watchBillingCompany && billingCompanySnapshot?.id !== billingCompanyId;
  // La vue se ferme d'elle-même quand le chantier ouvert depuis elle est accessible.
  const companySwitchDone = Boolean(companySwitchTarget) && myProjectCode === companySwitchTarget && hasProjectAccess;
  const companyViewPending = companyViewOpen && companyLoading && !showOnboarding;
  const showCompanyView = companyViewOpen && isEnterpriseCompany && !showOnboarding && !companySwitchDone;

    const restModeEnabled = currentUser?.restModeEnabled ?? true;
  // Une alerte (toast, push au premier plan) s'affiche si le mode repos le permet, selon l'horaire
  // du chantier concerné, ou du chantier actif à défaut.
  const notificationDeliveryAllowed = useCallback(projectCode => restModeAllowsDelivery({
    restModeEnabled,
    schedule: workScheduleByProject.get(projectCode) || workSchedule,
    instant: new Date(),
  }), [restModeEnabled, workScheduleByProject, workSchedule]);
  const notificationDeliveryAllowedRef = useRef(notificationDeliveryAllowed);
  useEffect(() => {
    notificationDeliveryAllowedRef.current = notificationDeliveryAllowed;
  }, [notificationDeliveryAllowed]);
  const restModeHoursSummary = workingDayGroups(workSchedule).map(group => {
    const days = group.from === group.to
      ? t(`workSchedule.dayShort.${group.from}`)
      : t('workSchedule.range', { from: t(`workSchedule.dayShort.${group.from}`), to: t(`workSchedule.dayShort.${group.to}`) });
    return `${days} ${group.start}–${group.end}`;
  }).join(' · ');

  // Fonction pour basculer et sauvegarder le mode repos dans Firestore
  const handleToggleRestMode = async (newValue) => {
    if (!currentUser || !currentUser.firestoreId) return;
    try {
      const userRef = doc(db, "users", currentUser.firestoreId);
      await updateDoc(userRef, { restModeEnabled: newValue });
      setCurrentUser(prev => ({ ...prev, restModeEnabled: newValue }));
    } catch (e) {
      console.error("Erreur mise à jour mode repos :", e);
    }
  };

    const filterProjectRecordsForActiveScope = useCallback((records, {
      includeGlobalAdminBroadcast = false,
    } = {}) => {
      if (isTeamLead) {
        return filterProjectTeamRecords(records, {
          projectCode: myProjectCode,
          teamId: activeTeamId,
          includeGlobalAdminBroadcast,
        });
      }
      if (isAdmin) {
        return filterProjectTeamRecords(records, {
          projectCode: myProjectCode,
          isProjectAdmin: true,
        });
      }
      const projectCode = String(myProjectCode || '').trim().toUpperCase();
      return (Array.isArray(records) ? records : []).filter(record =>
        String(record.projectCode || '').trim().toUpperCase() === projectCode
      );
    }, [isTeamLead, activeTeamId, myProjectCode, isAdmin]);

const activeBillingPlanId = projectBillingPlanId(activeChantierObj);
const activeProjectArchived = isArchivedProject(activeChantierObj);

// Même condition que la Cloud Function createChantier : compte créateur / entreprise (ou droit explicite).
// Être administrateur d'un chantier ne suffit pas.
const canCreateChantiers = isCreator;
const ownedProjectsScope = { uid: authUserUid };
// Formule réelle du compte (même source que l'abonnement, comme le serveur) : affichage et quota de création.
const newChantierPlanId = effectiveAccountPlanId({ company: billingCompany, projects: chantiers, uid: authUserUid });
// Pendant le chargement de l'entreprise, pas de blocage anticipé (le serveur décide de toute façon).
const projectCreationLocked = canCreateChantiers && !companyLoading && !checkBillingLimit({
  action: BILLING_ACTIONS.CREATE_PROJECT,
  plan: BILLING_PLANS[newChantierPlanId],
  used: countActiveProjects(chantiers, ownedProjectsScope),
}).allowed;

  // --- BLOC 2A : FONCTIONS MULTI-CHANTIERS ---
  const handleSwitchChantier = async (targetCode) => {
    if (!currentUser?.firestoreId || !targetCode || targetCode === myProjectCode || !membershipsLoaded) return;
    const targetNorm = String(targetCode).trim().toUpperCase();
    const targetMemberships = myMemberships.filter(m => String(m.projectCode || '').trim().toUpperCase() === targetNorm);
    const effectiveTargetMembership = getEffectiveMembership(targetMemberships);
    const targetAllowed = String(effectiveTargetMembership?.status || '').trim().toLowerCase() === 'approved'
      && effectiveTargetMembership.firestoreId === canonicalMembershipId(currentUser.uid || currentUser.firestoreId, targetNorm);
    if (!targetAllowed) return;
    const targetProject = chantiers.find(project =>
      String(project.code || project.firestoreId || '').trim().toUpperCase() === targetNorm
    );
    if (
      companyRole === 'conducteur_travaux'
      && !canManageProjectScope(targetProject, currentUser, effectiveTargetMembership)
    ) return;
    try {
      await updateDoc(doc(db, "users", currentUser.firestoreId), {
        activeChantierCode: targetCode,
        projectCode: targetCode
      });
      setCurrentUser(prev => ({
        ...prev,
        activeChantierCode: targetCode,
        projectCode: targetCode
      }));
      setProjectSpecialtyFilter('all');
      setPlanningTeamFilter('all');
      setActiveTab('dashboard');
    } catch (e) {
      console.error("Erreur changement chantier :", e);
    }
  };

  const openCompanyView = () => {
    setCompanySwitchTarget('');
    setCompanyViewOpen(true);
    pushAppPath(COMPANY_PATH);
  };
  const closeCompanyView = () => {
    setCompanyViewOpen(false);
    pushAppPath(HOME_PATH);
  };
  // Tableau de bord d'un chantier de l'entreprise : accès (adhésion d'administrateur créée côté serveur
  // si besoin), puis bascule ; la vue se ferme quand l'adhésion est arrivée (companySwitchDone).
  const openCompanyChantier = async code => {
    const target = String(code || '').trim().toUpperCase();
    await callProjectAdmin('ensureCompanyAccess', { projectCode: target });
    if (target !== String(myProjectCode || '').trim().toUpperCase()) {
      await updateDoc(doc(db, 'users', currentUser.firestoreId), { activeChantierCode: target, projectCode: target });
      setCurrentUser(previous => ({ ...previous, activeChantierCode: target, projectCode: target }));
    }
    setProjectSpecialtyFilter('all');
    setPlanningTeamFilter('all');
    setActiveTab('dashboard');
    setCompanySwitchTarget(target);
  };

  // Confirmation d'une action importante (remplace window.confirm) : résout true si l'utilisateur confirme.
  const askConfirm = options => new Promise(resolve => setConfirmRequest({ ...options, resolve }));
  const settleConfirm = confirmed => {
    confirmRequest?.resolve(confirmed);
    setConfirmRequest(null);
  };

  // Création d'un chantier depuis CreateChantierSheet. Renvoie { code } ; null si une limite de formule
  // a interrompu l'action (fenêtre « Passer en Pro » ouverte). Les autres erreurs remontent au formulaire.
  const createChantierFromSheet = async details => {
    if (!currentUser || !membershipsLoaded) return null;
    if (!canCreateChantiers) {
      setShowCreateChantierModal(false);
      setShowCreatorUpgradeModal(true);
      return null;
    }
    if (projectCreationLocked) {
      setShowCreateChantierModal(false);
      openBillingLimit(BILLING_ACTIONS.CREATE_PROJECT, BILLING_PLANS[newChantierPlanId].maxActiveProjects);
      return null;
    }
    const uid = String(authUserUid).trim();
    if (!uid || uid !== String(currentUser.uid || currentUser.firestoreId || '').trim()) {
      throw new Error("La session Firebase ne correspond pas au compte connecté.");
    }

    // Création côté serveur : quota de la formule, code unique, adhésion administrateur, informations
    // réservées et première équipe dans une seule transaction.
    let result;
    try {
      result = await callProjectAdmin('createChantier', {
        ...details,
        terrainRole: getTerrainRole({}, currentUser) || 'chef_equipe',
      });
    } catch (err) {
      if (handleBillingError(err)) {
        setShowCreateChantierModal(false);
        return null;
      }
      throw err;
    }

    // Bascule sur le nouveau chantier ; la carte de confirmation reste affichée par-dessus.
    try {
      await updateDoc(doc(db, 'users', uid), { activeChantierCode: result.code, projectCode: result.code });
      setCurrentUser(prev => ({ ...prev, activeChantierCode: result.code, projectCode: result.code }));
      setProjectSpecialtyFilter('all');
      setPlanningTeamFilter('all');
      setActiveTab('dashboard');
    } catch (err) {
      console.error('Erreur activation du chantier créé :', err);
      showFeedbackToast(t('auth.projectCreatedButSelectionFailed', { code: result.code }), 'error');
    }
    return result;
  };

  const loadChantierPrivateDetails = async () => {
    const snapshot = await getDoc(doc(db, 'chantier_private', myProjectCode));
    return snapshot.exists() ? snapshot.data() : {};
  };

  const saveChantierDetails = details => callProjectAdmin('updateChantierDetails', { projectCode: myProjectCode, ...details });
  // Profil de l'entreprise du compte (Cloud Function) : relu par le suivi déjà en place du document entreprise.
  const saveCompanyProfile = (profile, { unlockIdentity = false } = {}) => callProjectAdmin('updateCompanyProfile', { ...profile, unlockIdentity });

  const handleJoinAdditionalChantier = async (e) => {
    e.preventDefault();
    if (!currentUser || !membershipsLoaded) return;
    const code = joinChantierCodeInput.trim().toUpperCase();
    if (!code) return;

    const uid = String(currentUser.uid || currentUser.firestoreId || '').trim();
    const fullName = `${currentUser.firstName || ''} ${currentUser.name || ''}`.trim();
    const membershipId = canonicalMembershipId(uid, code);

    try {
      const membershipSnapshot = await getDocs(query(
        collection(db, "chantier_members"),
        where("userUid", "==", uid)
      ));
      const userMembershipRecords = membershipSnapshot.docs.map(d =>
        normalizeProjectMembership({ ...d.data(), firestoreId: d.id })
      );
      setMyMembershipRecords(userMembershipRecords);
      const existingMemberships = userMembershipRecords
        .filter(membership => normalizeProjectCode(membership.projectCode) === normalizeProjectCode(code));
      const effectiveMembership = getEffectiveMembership(existingMemberships);
      const effectiveStatus = String(effectiveMembership?.status || '').trim().toLowerCase();

      if (effectiveStatus === 'approved') {
        if (effectiveMembership?.firestoreId !== membershipId) {
          showFeedbackToast(t('auth.legacyMembership'), 'error');
          return;
        }
        if (normalizeProjectCode(myProjectCode) !== normalizeProjectCode(code)) {
          await updateDoc(doc(db, "users", currentUser.firestoreId), {
            activeChantierCode: code,
            projectCode: code
          });
          setCurrentUser(prev => ({
            ...prev,
            activeChantierCode: code,
            projectCode: code
          }));
          setActiveTab('dashboard');
        }
        setJoinChantierCodeInput('');
        setShowJoinChantierModal(false);
        showFeedbackToast(t('auth.alreadyHasProjectAccess'));
        return;
      }

      if (effectiveStatus === 'pending') {
        if (effectiveMembership?.firestoreId !== membershipId) {
          showFeedbackToast(t('auth.legacyMembership'), 'error');
          return;
        }
        showFeedbackToast(t('auth.accessRequestPending'));
        return;
      }

      const membershipRef = doc(db, "chantier_members", membershipId);
      await setDoc(membershipRef, {
        userUid: uid,
        userIdNum: currentUser.userIdNum || currentUser.id,
        userName: fullName,
        firstName: currentUser.firstName || '',
        name: currentUser.name || '',
        projectCode: code,
        chantierRole: 'member',
        specialty: String(currentUser.specialty || 'intervenant').trim().toLowerCase(),
        status: 'pending',
        requestedAt: new Date().toISOString(),
        requestedBy: uid
      }, { merge: true });

      setJoinChantierCodeInput('');
      setShowJoinChantierModal(false);
      showFeedbackToast(t('auth.accessRequestSent', { code }), 'success');
    } catch (err) {
      console.error("Erreur demande accès chantier :", err);
      showFeedbackToast(t('auth.invalidProjectCode'), 'error');
    }
  };

  const handleActivateCreatorTestAccess = async () => {
    setShowCreatorUpgradeModal(false);
    showFeedbackToast(t('auth.creatorActivationRequired'), 'info');
  };

  const permissionProfile = useMemo(() => ({
    canViewPlanning: currentUser?.canViewPlanning,
    canViewRequests: currentUser?.canViewRequests,
    canViewReclamations: currentUser?.canViewReclamations,
    canViewWorkers: currentUser?.canViewWorkers,
    canViewTools: currentUser?.canViewTools,
    canViewPointage: currentUser?.canViewPointage,
  }), [
    currentUser?.canViewPlanning,
    currentUser?.canViewRequests,
    currentUser?.canViewReclamations,
    currentUser?.canViewWorkers,
    currentUser?.canViewTools,
    currentUser?.canViewPointage,
  ]);
  const hasCurrentUser = Boolean(currentUser);
  const hasAccess = useCallback((tabName) => {
    if (!hasProjectAccess) return false;
    if (isAdmin) return true;
    if (!hasCurrentUser) return false;
    if (tabName === 'dashboard') return true;
    if (isTeamLead && activeTeamId) return true;
    return hasProjectTabPermission(permissionProfile, tabName)
      || (tabName === 'tools' && hasEquipmentManagementCapability)
      || (tabName === 'reclamations' && canDispatchReclamations);
  }, [
    hasProjectAccess,
    isAdmin,
    hasCurrentUser,
    permissionProfile,
    hasEquipmentManagementCapability,
    canDispatchReclamations,
    isTeamLead,
    activeTeamId,
  ]);
  const canViewWorkers = hasProjectAccess && (isAdmin || (isTeamLead && activeTeamId) || currentUser?.canViewWorkers === true);

  useEffect(() => {
    if (typeof window === 'undefined' || pushRouteHandlingRef.current) return;

    const url = new URL(window.location.href);
    const requestedTab = url.searchParams.get('pushTab');
    const requestedProjectCode = normalizeProjectCode(url.searchParams.get('projectCode'));
    if (!requestedTab) return;
    if (!authenticatedUserId || !currentUser || !membershipsLoaded) return;

    const removePushContext = () => {
      url.searchParams.delete('pushTab');
      url.searchParams.delete('projectCode');
      window.history.replaceState(
        window.history.state,
        '',
        `${url.pathname}${url.search}${url.hash}`
      );
    };
    const tabPermissionFields = {
      planning: 'canViewPlanning',
      requests: 'canViewRequests',
      reclamations: 'canViewReclamations',
      workers: 'canViewWorkers',
      tools: 'canViewTools',
      pointage: 'canViewPointage',
      security: null,
    };
    const permissionField = tabPermissionFields[requestedTab];
    if (!requestedProjectCode
      || (!permissionField && requestedTab !== 'security')
      || String(currentUser.status || '').trim().toLowerCase() !== 'approved') {
      removePushContext();
      return;
    }

    const requestedMembership = getEffectiveMembership(myMemberships.filter(membership =>
      normalizeProjectCode(membership.projectCode) === requestedProjectCode
      && String(membership.userUid || '').trim() === authenticatedUserId
    ));
    if (requestedMembership?.firestoreId !== canonicalMembershipId(authenticatedUserId, requestedProjectCode)
      || String(requestedMembership?.status || '').trim().toLowerCase() !== 'approved') {
      removePushContext();
      return;
    }

    const isRequestedProjectAdmin =
      String(requestedMembership.chantierRole || '').trim().toLowerCase() === 'admin';
    const permissionValue = permissionField ? currentUser[permissionField] : true;
    if (!isRequestedProjectAdmin
      && permissionValue !== undefined
      && permissionValue !== true) {
      removePushContext();
      return;
    }

    pushRouteHandlingRef.current = true;
    const openNotificationContext = async () => {
      try {
        if (normalizeProjectCode(myProjectCode) !== requestedProjectCode) {
          await updateDoc(doc(db, 'users', authenticatedUserId), {
            activeChantierCode: requestedProjectCode,
            projectCode: requestedProjectCode
          });
          setCurrentUser(previous => ({
            ...previous,
            activeChantierCode: requestedProjectCode,
            projectCode: requestedProjectCode
          }));
        }
        setActiveTab(requestedTab);
        setShowVitrine(false);
      } catch (error) {
        console.error('Erreur ouverture du contexte de notification :', error);
      } finally {
        removePushContext();
        pushRouteHandlingRef.current = false;
      }
    };

    void openNotificationContext();
  }, [
    authenticatedUserId,
    currentUser,
    membershipsLoaded,
    myMemberships,
    myProjectCode
  ]);

  const formatPhoneFr = (phoneStr) => {
    if (!phoneStr) return 'Non renseigné';
    const cleaned = phoneStr.replace(/\s+/g, '');
    const match = cleaned.match(/.{1,2}/g);
    return match ? match.join(' ') : phoneStr;
  };

  const translateRequestStatus = (status) => {
    switch (status) {
      case 'En attente': return t('requests.pending');
      case 'Validé / Commandé':
      case 'Reçu au dépôt': return t('requests.validated');
      case 'Refusé': return t('requests.rejected');
      default: return status || t('requests.pending');
    }
  };

  const translateUrgency = (urgency) => {
    switch (urgency) {
      case 'Critique': return t('requests.critical');
      case 'Urgent': return t('requests.urgent');
      default: return t('requests.normal');
    }
  };

  const translatePlanSlot = (slotType) => {
    switch (slotType) {
      case 'Matin': return t('planning.morning');
      case 'Après-midi': return t('planning.afternoon');
      case 'Journée complète': return t('planning.fullDay');
      default: return slotType;
    }
  };

  const translateReclamationStatus = (status) => {
    if (status === 'À faire') return t('complaints.inProgress');
    if (status === 'Fait') return t('complaints.resolved');
    return status;
  };

  const formatDateFr = (dateString) => {
    if (!dateString) return '';
    try {
      const parts = dateString.split('-');
      if (parts.length === 3) {
        const year = parseInt(parts[0], 10);
        const month = parseInt(parts[1], 10) - 1;
        const day = parseInt(parts[2], 10);
        const d = new Date(year, month, day);
        return d.toLocaleDateString(dateLocale, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }).toUpperCase();
      }
    } catch (e) {
      console.error(e);
    }
    return dateString;
  };

  useEffect(() => {
    let active = true;
    import('./firebase').then(firebase => {
      if (!firebase.auth || !firebase.db) {
        throw new Error('Les services Firebase requis sont indisponibles.');
      }
      if (!active) return;
      auth = firebase.auth;
      db = firebase.db;
      setFirebaseError('');
      setFirebaseReady(true);
    }).catch(error => {
      console.error("Erreur d'initialisation Firebase :", error);
      if (!active) return;
      setFirebaseError('auth.errors.servicesUnavailable');
      setAuthError('auth.errors.initFailed');
      setShowVitrine(false);
      setLoadingUser(false);
    });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!firebaseReady) return undefined;

    let active = true;
    let authGeneration = 0;
    let unsubscribeAuth;
    const reportAuthError = error => {
      console.error("Erreur de suivi de la session utilisateur :", error);
      if (!active) return;
      setCurrentUser(null);
      setAuthError('auth.errors.sessionCheckFailed');
      setFirebaseError('auth.errors.sessionBanner');
      setLoadingUser(false);
    };

    try {
      unsubscribeAuth = onAuthStateChanged(auth, async user => {
        const callbackGeneration = ++authGeneration;
        setCurrentUser(null);
        setLoadingUser(true);
        try {
          if (user) {
            const loginTimestamp = readLocalStorage('loginTimestamp');
            const parsedLoginTimestamp = Number.parseInt(loginTimestamp || '', 10);
            if (Number.isFinite(parsedLoginTimestamp)
              && Date.now() - parsedLoginTimestamp > ONE_DAY_IN_MS) {
              const notifications = await import('./utils/notifications');
              try {
                await notifications.preparerDeconnexionNotifications(user.uid);
                await signOut(auth);
                removeLocalStorage('loginTimestamp');
              } finally {
                notifications.terminerDeconnexionNotifications();
              }
              return;
            }

            const userSnap = await getDoc(doc(db, "users", user.uid));
            if (!active || callbackGeneration !== authGeneration) return;
            if (!userSnap.exists()) {
              setAuthError('auth.errors.profileMissing');
              return;
            }

            const userData = userSnap.data();
            if (!userData || typeof userData !== 'object') {
              throw new Error('Le profil utilisateur est vide ou invalide.');
            }
            if (userData.status === 'pending' && userData.role !== 'admin') {
              setAuthMode('pending');
              await signOut(auth);
              return;
            }

            writeLocalStorage('batirplus_has_account', 'true');
            setShowVitrine(false);
            setAuthError('');
            setCurrentUser({
              ...userData,
              uid: user.uid,
              email: user.email || '',
              firestoreId: userSnap.id,
              activeChantierCode: userData.activeChantierCode || userData.projectCode || userData.adminProjectCode
            });
          } else {
            setCurrentUser(null);
          }
        } catch (error) {
          if (active && callbackGeneration === authGeneration) reportAuthError(error);
        } finally {
          if (active && callbackGeneration === authGeneration) setLoadingUser(false);
        }
      });
    } catch (error) {
      reportAuthError(error);
    }

    return () => {
      active = false;
      unsubscribeAuth?.();
    };
  }, [firebaseReady]);

  // Garde l'URL alignée sur l'écran affiché, sans créer d'entrée d'historique :
  // compte connu non connecté sur `/` → `/login` ; utilisateur connecté sur `/login` → `/`.
  const isAuthenticatedView = Boolean(currentUser);
  useEffect(() => {
    if (loadingUser) return;
    replaceAppPath(expectedPath({
      authenticated: isAuthenticatedView, showVitrine, onboarding: showOnboarding, companyView: showCompanyView || companyViewPending,
    }));
  }, [loadingUser, isAuthenticatedView, showVitrine, showOnboarding, showCompanyView, companyViewPending]);

  // Boutons Précédent / Suivant : l'URL décide de l'écran, sans redirection automatique.
  useEffect(() => {
    const handlePopState = () => {
      setShowVitrine(showVitrineForPath(currentPathname(), SHOW_LANDING_PAGE));
      setCompanyViewOpen(isCompanyPath(currentPathname()));
      setCompanySwitchTarget('');
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    if (!firebaseReady || !authenticatedUserId || authUserUid !== authenticatedUserId
      || currentUser?.status !== 'approved') return undefined;
    let active = true;
    import('./utils/notifications').then(notifications => {
      if (active) return notifications.synchroniserNotificationsSession(authenticatedUserId);
      return undefined;
    }).catch(error => {
      if (active) {
        console.error("Impossible de synchroniser les notifications de cet appareil :", error);
        showFeedbackToast(translateRef.current('auth.errors.notificationsSyncFailed'), 'error');
      }
    });
    return () => { active = false; };
  }, [firebaseReady, authenticatedUserId, authUserUid, currentUser?.status, showFeedbackToast]);

  const [pushPromptMode, setPushPromptMode] = useState(null);
  const [pushPromptBusy, setPushPromptBusy] = useState(false);

  useEffect(() => {
    const canPrompt = firebaseReady && authenticatedUserId && authUserUid === authenticatedUserId
      && currentUser?.status === 'approved';
    setPushPromptMode(canPrompt ? getPushPromptMode() : null);
  }, [firebaseReady, authenticatedUserId, authUserUid, currentUser?.status]);

  const snoozePushPrompt = () => {
    writeLocalStorage(PUSH_PROMPT_SNOOZE_KEY, String(Date.now() + PUSH_PROMPT_SNOOZE_MS));
    setPushPromptMode(null);
  };

  const handleEnablePushPrompt = async () => {
    if (pushPromptBusy) return;
    setPushPromptBusy(true);
    try {
      const notifications = await import('./utils/notifications');
      const result = await notifications.activerNotifications({ userId: authenticatedUserId });
      if (result?.ok) {
        writeLocalStorage(`btp:fcm-enabled:${authenticatedUserId}`, 'true');
      } else {
        showFeedbackToast(
          window.Notification?.permission === 'denied' ? t('pushPrompt.denied') : result?.message,
          'error'
        );
      }
      setPushPromptMode(null);
    } catch (error) {
      console.error("Impossible d'activer les notifications :", error);
      showFeedbackToast(t('auth.errors.notificationsEnableFailed'), 'error');
    } finally {
      setPushPromptBusy(false);
    }
  };

  useEffect(() => {
    const uid = String(authenticatedUserId || '').trim();
    const profileUid = String(currentUser?.uid || currentUser?.firestoreId || '').trim();
    if (!uid || !currentUser || profileUid !== uid) {
      languageProfileUidRef.current = null;
      return;
    }

    if (languageProfileUidRef.current !== uid) {
      languageProfileUidRef.current = uid;
      if (supportedLanguages.includes(currentUser.language)) {
        if (currentUser.language !== language) setLanguage(currentUser.language);
        return;
      }
    }

    if (currentUser.language === language) return;
    updateDoc(doc(db, 'users', uid), { language })
      .then(() => setCurrentUser(previous => {
        const previousUid = String(previous?.uid || previous?.firestoreId || '').trim();
        return previousUid === uid ? { ...previous, language } : previous;
      }))
      .catch(error => reportFirebaseError('Impossible de synchroniser la langue du profil', error));
  }, [
    authenticatedUserId,
    currentUser,
    language,
    setLanguage,
    reportFirebaseError,
  ]);

  useEffect(() => {
    setProjectUserProfiles([]);
    setMembershipUserProfiles([]);
    setArchivedUsers([]);
    setChantiers([]);
    setMyMembershipRecords([]);
    setProjectMembershipRecords([]);
    setMembershipsLoaded(false);
    setMembershipsLoadedForUserId(null);
    setProjectMembershipsLoaded(false);
    setMembershipVerificationFailed(false);
  }, [authenticatedUserId]);

  useEffect(() => {
    setMyMembershipRecords([]);
    setMembershipsLoaded(false);
    setMembershipsLoadedForUserId(null);
    setMembershipVerificationFailed(false);
    if (!authenticatedUserId) return undefined;

    const membershipsQuery = query(
      collection(db, "chantier_members"),
      where("userUid", "==", authenticatedUserId)
    );
    return subscribeToSnapshot(membershipsQuery, (snapshot) => {
      setMyMembershipRecords(snapshot.docs.map(d => normalizeProjectMembership({ ...d.data(), firestoreId: d.id })));
      setMembershipsLoadedForUserId(authenticatedUserId);
      setMembershipsLoaded(true);
      setMembershipVerificationFailed(false);
    }, (error) => {
      setMembershipsLoadedForUserId(authenticatedUserId);
      setMembershipsLoaded(true);
      setMembershipVerificationFailed(true);
      reportFirebaseError("Impossible de vérifier les adhésions personnelles", error);
    });
  }, [authenticatedUserId, reportFirebaseError]);

  useEffect(() => {
    setProjectMembershipRecords([]);
    setProjectMembershipsLoaded(false);
    if (!authenticatedUserId || !myProjectCode || !membershipsLoaded || !hasProjectAccess) {
      return undefined;
    }

    const projectMembershipsQuery = isAdmin
      ? query(
        collection(db, "chantier_members"),
        where("projectCode", "==", myProjectCode)
      )
      : query(
        collection(db, "chantier_members"),
        where("projectCode", "==", myProjectCode),
        where("status", "==", "approved")
      );
    return subscribeToSnapshot(projectMembershipsQuery, (snapshot) => {
      setProjectMembershipRecords(snapshot.docs.map(d => normalizeProjectMembership({ ...d.data(), firestoreId: d.id })));
      setProjectMembershipsLoaded(true);
    }, (error) => {
      setProjectMembershipsLoaded(true);
      reportFirebaseError("Impossible de charger les adhésions du chantier", error);
    });
  }, [authenticatedUserId, myProjectCode, membershipsLoaded, hasProjectAccess, isAdmin, isTeamLead, activeTeamId, reportFirebaseError]);

  useEffect(() => {
    setProjectTeams([]);
  }, [authenticatedUserId, myProjectCode]);

  useEffect(() => {
    if (!authenticatedUserId || !myProjectCode || !membershipsLoaded || !hasProjectAccess) {
      return undefined;
    }

    if (isAdmin || isTeamLead || canManageAllChatTeams || hasEquipmentManagementCapability || hasAccess('tools')) {
      const teamsQuery = query(
        collection(db, PROJECT_TEAM_COLLECTION),
        where("projectCode", "==", myProjectCode)
      );
      return subscribeToSnapshot(teamsQuery, (snapshot) => {
        setProjectTeams(snapshot.docs.map(document =>
          normalizeProjectTeam({ ...document.data(), firestoreId: document.id }, document.id)
        ));
      }, (error) => reportFirebaseError("Impossible de charger les équipes du chantier", error));
    }

    const visibleTeamIds = [...new Set([
      activeTeamId,
      ...(canDispatchReclamations ? allowedReclamationTeamIdsFromMembership : []),
    ].filter(Boolean))];
    if (visibleTeamIds.length === 0) return undefined;

    const teamsById = new Map();
    const publishTeams = () => setProjectTeams([...teamsById.values()]);
    const unsubscribers = visibleTeamIds.map(teamId =>
      subscribeToSnapshot(doc(db, PROJECT_TEAM_COLLECTION, teamId), (teamSnapshot) => {
        if (teamSnapshot.exists()
          && String(teamSnapshot.data().projectCode || '').trim().toUpperCase() === String(myProjectCode).trim().toUpperCase()) {
          teamsById.set(teamId, normalizeProjectTeam({ ...teamSnapshot.data(), firestoreId: teamId }, teamId));
        } else {
          teamsById.delete(teamId);
        }
        publishTeams();
      }, (error) => reportFirebaseError("Impossible de charger une équipe autorisée", error))
    );
    return () => unsubscribers.forEach(unsubscribe => unsubscribe());
  }, [
    isAdmin,
    isTeamLead,
    canManageAllChatTeams,
    hasEquipmentManagementCapability,
    hasAccess,
    hasProjectAccess,
    canDispatchReclamations,
    allowedReclamationTeamIdsFromMembership,
    activeTeamId,
    authenticatedUserId,
    myProjectCode,
    membershipsLoaded,
    reportFirebaseError
  ]);

  const projectMembershipProfileUids = useMemo(() => [...new Set(
    getReadableProjectMemberships(projectMembershipRecords, {
      projectCode: myProjectCode,
    })
      .map(membership => String(membership.userUid || '').trim())
      .filter(uid => uid && uid !== String(authenticatedUserId || '').trim())
  )].sort(), [projectMembershipRecords, authenticatedUserId, myProjectCode, isTeamLead, activeTeamId]);
  const projectMembershipProfileUidKey = projectMembershipProfileUids.join('\n');

  useEffect(() => {
    setMembershipUserProfiles([]);
    if (!authenticatedUserId || !hasProjectAccess || !canViewWorkers || !projectMembershipsLoaded || !projectMembershipProfileUidKey) {
      return undefined;
    }

    const profilesByUid = new Map();
    const publishProfiles = () => setMembershipUserProfiles([...profilesByUid.values()]);
    const unsubscribers = projectMembershipProfileUidKey.split('\n').map(uid =>
      subscribeToSnapshot(doc(db, "users", uid), (profileSnapshot) => {
        if (profileSnapshot.exists()) {
          profilesByUid.set(uid, { ...profileSnapshot.data(), uid: profileSnapshot.id, firestoreId: profileSnapshot.id });
        } else {
          profilesByUid.delete(uid);
          console.warn("Profil membre introuvable pour une adhésion approuvée :", { uid, projectCode: myProjectCode });
        }
        publishProfiles();
      }, (error) => {
        profilesByUid.delete(uid);
        publishProfiles();
        if (error?.code === 'permission-denied') {
          // Profil volontairement illisible (coordonnées en clair non migrées, hors périmètre) : l'adhésion reste utilisable.
          console.warn("Profil membre non lisible, ignoré :", { uid, projectCode: myProjectCode });
          return;
        }
        reportFirebaseError("Impossible de charger un profil membre", error);
      })
    );

    return () => unsubscribers.forEach(unsubscribe => unsubscribe());
  }, [authenticatedUserId, hasProjectAccess, canViewWorkers, projectMembershipsLoaded, projectMembershipProfileUidKey, myProjectCode, reportFirebaseError]);

  useEffect(() => {
    setProjectUserProfiles([]);
    if (!authenticatedUserId || !myProjectCode || !hasProjectAccess || !canViewWorkers || !isAdmin) return undefined;

    const profilesByField = new Map();
    const publishProfiles = () => {
      const mergedProfiles = new Map();
      profilesByField.forEach(profiles => profiles.forEach(profile => {
        mergedProfiles.set(profile.firestoreId, profile);
      }));
      setProjectUserProfiles([...mergedProfiles.values()]);
    };
    const profileFields = ['projectCode', 'activeChantierCode', 'adminProjectCode'];
    const unsubscribers = profileFields.map(field => {
      const projectUsersQuery = query(collection(db, "users"), where(field, "==", myProjectCode));
      // Juste après l'inscription ou l'onboarding, un premier refus passager est relancé
      // (sinon l'écoute s'arrête et un bandeau d'erreur reste affiché jusqu'au rechargement).
      return subscribeWithRetry((onNext, onError) => subscribeToSnapshot(projectUsersQuery, onNext, onError), {
        onNext: snapshot => {
          profilesByField.set(field, snapshot.docs.map(d => ({ ...d.data(), uid: d.id, firestoreId: d.id })));
          publishProfiles();
        },
        onError: error => reportFirebaseError("Impossible de charger les profils du chantier", error),
      });
    });

    return () => unsubscribers.forEach(unsubscribe => unsubscribe());
  }, [authenticatedUserId, myProjectCode, hasProjectAccess, canViewWorkers, isAdmin, reportFirebaseError]);

  useEffect(() => {
    setArchivedUsers([]);
    if (activeTab !== 'workers' || !authenticatedUserId || !myProjectCode || !hasProjectAccess || !isAdmin || !canViewWorkers) return undefined;
    return subscribeToSnapshot(
      query(collection(db, 'archivedUsers'), where('projectCode', '==', myProjectCode)),
      snapshot => setArchivedUsers(snapshot.docs.map(d => ({ ...d.data(), firestoreId: d.id }))),
      error => reportFirebaseError('Impossible de charger les archives du chantier', error)
    );
  }, [activeTab, authenticatedUserId, myProjectCode, hasProjectAccess, isAdmin, canViewWorkers, reportFirebaseError]);

  const privateProfileUids = useMemo(() => getPrivateProfileUids(
    [currentUser, ...projectUserProfiles, ...membershipUserProfiles],
    projectMembershipRecords,
    phoneRequests,
    {
      projectCode: myProjectCode, userUid: authenticatedUserId, isAdmin,
      canViewWorkers, isTeamLead, teamId: activeTeamId,
    }
  ), [currentUser, projectUserProfiles, membershipUserProfiles, projectMembershipRecords,
    phoneRequests, myProjectCode, authenticatedUserId, isAdmin, canViewWorkers, isTeamLead, activeTeamId]);
  const privateContactProfileUids = privateProfileUids.contacts;
  const privateEmailProfileUids = privateProfileUids.emails;

  const privateScopeKey = JSON.stringify([authenticatedUserId || '', myProjectCode || '']);
  usePrivateDocumentSubscriptions(
    'userPrivateContacts', JSON.stringify(authenticatedUserId ? privateContactProfileUids : []),
    privateScopeKey, setPrivateContactsByUid, reportFirebaseError, 'Impossible de charger un contact privé'
  );
  usePrivateDocumentSubscriptions(
    'userPrivateEmails', JSON.stringify(privateEmailListenerIds(privateEmailProfileUids, { authenticatedUserId, isAdmin, activeTab })),
    privateScopeKey, setPrivateEmailsByUid, reportFirebaseError, 'Impossible de charger une adresse e-mail de compte'
  );

  const chantierCodeKey = chantierCodesToListen.join('\n');
  const currentUserStatus = currentUser?.status;
 useEffect(() => {
  setChantiers([]);
  if (
    !authenticatedUserId ||
    currentUserStatus !== 'approved' ||
    !membershipsLoaded ||
    !chantierCodeKey
  ) {
    return undefined;
  }

  const chantiersByCode = new Map();
  const publishChantiers = () => setChantiers([...chantiersByCode.values()]);
  const unsubscribers = chantierCodeKey.split('\n').map(code =>
    subscribeToSnapshot(
      doc(db, "chantiers", code),
      (chantierSnapshot) => {
        if (chantierSnapshot.exists()) {
          chantiersByCode.set(
            code,
            normalizeProjectScope({ ...chantierSnapshot.data(), firestoreId: chantierSnapshot.id })
          );
        } else {
          chantiersByCode.delete(code);
        }
        publishChantiers();
      },
      (error) => {
        if (error?.code === 'permission-denied' && (!auth?.currentUser || currentUserStatus !== 'approved')) {
          return;
        }
        reportFirebaseError("Impossible de charger un chantier", error);
      }
    )
  );

  return () => unsubscribers.forEach(unsubscribe => unsubscribe());
}, [authenticatedUserId, currentUserStatus, membershipsLoaded, chantierCodeKey, reportFirebaseError]);
  const projectTeamsQueryKey = JSON.stringify(isAdmin ? [] : projectTeams
    .map(team => ({
      firestoreId: team.firestoreId,
      projectCode: team.projectCode,
      status: team.status,
    }))
    .sort((a, b) => String(a.firestoreId).localeCompare(String(b.firestoreId))));
  const currentUserNumericId = currentUser?.userIdNum;
  const currentUserLegacyId = currentUser?.id;
  useEffect(() => {
    if (!authenticatedUserId) {
      setEquipment([]);
      setEquipmentModels([]);
      setRequests([]);
      setPlans([]);
      setReclamations([]);
      setPointages([]);
      setPhoneRequests([]);
      setNotifications([]);
      setActiveToast(null);
      return undefined;
    }

    setEquipment([]);
    setEquipmentModels([]);
    setRequests([]);
    setPlans([]);
    setReclamations([]);
    setPointages([]);
    setPhoneRequests([]);
    setNotifications([]);

    return undefined;
  }, [authenticatedUserId, myProjectCode]);

  useEffect(() => {
    if (!authenticatedUserId || !myProjectCode || !membershipsLoaded || !hasProjectAccess) {
      setEquipment([]);
      setEquipmentModels([]);
      setRequests([]);
      setPlans([]);
      setReclamations([]);
      setPointages([]);
      setPhoneRequests([]);
      setNotifications([]);
      setActiveToast(null);
      return undefined;
    }

    setEquipment([]);
    setEquipmentModels([]);
    setRequests([]);
    setPlans([]);
    setReclamations([]);
    setPointages([]);
    setPhoneRequests([]);
    setNotifications([]);
    setActiveToast(null);

    const projectQuery = (collectionName, ...constraints) =>
      query(collection(db, collectionName), where("projectCode", "==", myProjectCode), ...constraints);
    const unsubscribers = [];
    let toastTimeout;
    let lastToastNotificationId = null;

    const myId = currentUserNumericId || currentUserLegacyId;
    const notificationTeams = JSON.parse(projectTeamsQueryKey);
    const subscribeMergedQueries = (queries, setState, label, onDocuments, queryLabels = []) => {
      if (queries.length === 0) {
        setState([]);
        return;
      }

      const documentsByQuery = new Map();
      const subscriptions = queries.map((firestoreQuery, index) => subscribeToSnapshot(firestoreQuery, (snapshot) => {
        documentsByQuery.set(index, snapshot.docs.map(document => ({
          ...document.data(),
          firestoreId: document.id
        })));
        const mergedDocuments = new Map();
        documentsByQuery.forEach(documents => documents.forEach(document => {
          mergedDocuments.set(document.firestoreId, document);
        }));
        const documents = [...mergedDocuments.values()];
        setState(documents);
        onDocuments?.(documents);
      }, error => reportFirebaseError(
        `Impossible de charger ${label}${queryLabels[index] ? ` (${queryLabels[index]})` : ''}`,
        error
      )));
      unsubscribers.push(...subscriptions);
    };

    if (hasAccess('tools')) {
      const equipmentQueries = isAdmin || hasEquipmentManagementCapability
        ? [projectQuery("equipment")]
        : [
          // Chef d'équipe : son équipe et les outils du chantier sans affectation. Compagnon / intérimaire :
          // seulement les outils qui lui sont affectés (règles Firestore identiques).
          ...(isTeamLead && activeTeamId ? [
            projectQuery("equipment", where("teamId", "==", activeTeamId)),
            projectQuery("equipment", where("assignedTeamId", "==", activeTeamId)),
            projectQuery("equipment", where("teamId", "==", null), where("assignedUid", "==", null)),
          ] : []),
          ...(!isTeamLead && authenticatedUserId ? [
            projectQuery("equipment", where("assignedUid", "==", authenticatedUserId)),
            projectQuery("equipment", where("assignedUserId", "==", authenticatedUserId)),
          ] : []),
        ];
      subscribeMergedQueries(equipmentQueries, setEquipment, "matériel");
      // Prêts en cours vers ce chantier (administration, gestionnaire outillage) ou vers le compte (emprunteur).
      // Requêtes bornées par loan.active == true (règles Firestore) ; un échec laisse simplement la liste vide.
      setLoanedInEquipment([]);
      const loanQueries = [
        ...(isAdmin || hasEquipmentManagementCapability ? [query(collection(db, "equipment"),
          where("loan.toProjectCode", "==", myProjectCode), where("loan.active", "==", true))] : []),
        ...(authenticatedUserId ? [query(collection(db, "equipment"),
          where("loan.toUid", "==", authenticatedUserId), where("loan.active", "==", true))] : []),
      ];
      const loansByQuery = new Map();
      loanQueries.forEach((loanQuery, index) => unsubscribers.push(subscribeToSnapshot(loanQuery, snapshot => {
        loansByQuery.set(index, snapshot.docs.map(document => ({ ...document.data(), firestoreId: document.id })));
        const merged = new Map();
        loansByQuery.forEach(documents => documents.forEach(document => merged.set(document.firestoreId, document)));
        setLoanedInEquipment([...merged.values()]);
      }, error => console.error("Prêts d'outillage indisponibles :", error))));
      // Photos de regroupement (marque + modèle) : un échec de lecture laisse simplement les cartes sans photo.
      unsubscribers.push(subscribeToSnapshot(
        projectQuery("equipment_models"),
        snapshot => setEquipmentModels(snapshot.docs.map(document => ({ ...document.data(), firestoreId: document.id }))),
        error => {
          console.error("Photos des modèles d'outils indisponibles :", error);
          setEquipmentModels([]);
        }
      ));
    }

    if (hasAccess('requests')) {
      const requestQueries = isAdmin
        ? [projectQuery("requests")]
        : isTeamLead
          ? [
            ...(activeTeamId ? [projectQuery("requests", where("teamId", "==", activeTeamId))] : []),
          ]
        : [
          ...(authenticatedUserId ? [projectQuery("requests", where("requesterUid", "==", authenticatedUserId))] : []),
          ...(myId == null ? [] : [projectQuery("requests", where("requesterId", "==", myId))]),
        ];
      subscribeMergedQueries(requestQueries, setRequests, "requests");
    }

    if (hasAccess('planning')) {
      // Seule la requête `in` sur targetUserId est prouvable par les règles (array-contains est refusé).
      const buildPlanQueries = (scopeType, targetIds, extraConstraints = []) => {
        if (targetIds.length === 0) return [];
        return [
          projectQuery(
            "plans",
            where("scopeType", "==", scopeType),
            ...extraConstraints,
            where("targetUserId", "in", targetIds)
          ),
        ];
      };
      const globalPlanConstraints = [
        where("isGlobalAdminBroadcast", "==", true),
        where("teamId", "==", null),
      ];
      const globalPlanQueries = buildPlanQueries('project', ['all'], globalPlanConstraints);
      const personalPlanConstraints = isTeamLead ? [where("teamId", "==", null)] : [];
      const teamPlanQueries = activeTeamId
        ? isTeamLead
          ? [projectQuery(
            "plans",
            where("scopeType", "==", "team"),
            where("teamId", "==", activeTeamId)
          )]
          : buildPlanQueries('team', myId == null ? ['all'] : [myId, 'all'], [
            where("teamId", "==", activeTeamId),
          ])
        : [];
      const planQueries = isAdmin || canViewAllPlanning
        ? [projectQuery("plans")]
        : [
          ...buildPlanQueries('user', myId == null ? [] : [myId], personalPlanConstraints),
          ...teamPlanQueries,
          ...globalPlanQueries,
          ...buildPlanQueries(null, myId == null ? [] : [myId], personalPlanConstraints),
        ];
      subscribeMergedQueries(planQueries, setPlans, "plans");
    }

    if (hasAccess('reclamations')) {
      const reclamationTeamIds = [...new Set([
        ...(activeTeamId ? [activeTeamId] : []),
        ...(canDispatchReclamations ? allowedReclamationTeamIds : []),
      ])];
      const reclamationQueries = isAdmin
        ? [projectQuery("reclamations")]
        : [
          ...(!isTeamLead ? [projectQuery("reclamations", where("teamId", "==", null),
            where("targetTeamIds", "==", []), where("scopeType", "==", null))] : []),
          ...reclamationTeamIds.map(teamId =>
            projectQuery("reclamations", where("teamId", "==", teamId))),
          ...reclamationTeamIds.map(teamId =>
            projectQuery("reclamations", where("targetTeamIds", "array-contains", teamId))),
          ...(!isTeamLead && authenticatedUserId
            ? [projectQuery("reclamations", where("createdByUid", "==", authenticatedUserId))]
            : []),
        ];
      subscribeMergedQueries(reclamationQueries, setReclamations, "réclamations");
    }

    if (hasAccess('pointage')) {
      const pointageQueries = isAdmin
        ? [projectQuery("pointages")]
        : isTeamLead
          ? [
            ...(activeTeamId ? [projectQuery("pointages", where("teamId", "==", activeTeamId))] : []),
            ...(myId == null ? [] : [projectQuery("pointages", where("userId", "==", myId))]),
            ...(authenticatedUserId ? [projectQuery("pointages", where("userUid", "==", authenticatedUserId))] : []),
          ]
        : myId == null ? [] : [projectQuery("pointages", where("userId", "==", myId))];
      subscribeMergedQueries(pointageQueries, setPointages, "pointages");
    }

    if (hasAccess('workers')) {
      const phoneRequestQueries = isAdmin
        ? [projectQuery("phoneRequests")]
        : !authenticatedUserId ? [] : [
          projectQuery("phoneRequests", where("requesterUid", "==", authenticatedUserId)),
          projectQuery("phoneRequests", where("targetUid", "==", authenticatedUserId))
        ];
      subscribeMergedQueries(phoneRequestQueries, setPhoneRequests, "phoneRequests");
    }

    const notificationTabs = notificationAccessReady ? [
      ['planning', 'planning'],
      ['requests', 'requests'],
      ['reclamations', 'reclamations'],
      ['workers', 'workers'],
      ['tools', 'tools'],
      ['security', 'security'],
      ['pointage', 'pointage']
    ].filter(([, tabName]) => hasAccess(tabName)) : [];
    const profileUserIdNum = currentUserNumericId;
    const notificationUserId = (
      (Number.isInteger(profileUserIdNum) && profileUserIdNum > 0)
      || (typeof profileUserIdNum === 'string' && profileUserIdNum !== '')
    )
      ? profileUserIdNum
      : currentUserLegacyId ?? null;
    const scalarNotificationRecipients = notificationUserId == null
      ? ["all"]
      : [notificationUserId, "all"];
    const buildNotificationQueries = (tabName, scopeType, recipients, extraConstraints = []) => {
      if (recipients.length === 0) return [];
      const baseConstraints = [
        where("tabName", "==", tabName),
        where("scopeType", "==", scopeType),
        ...(scopeType === 'user' ? [where("teamId", "==", null)] : []),
        ...extraConstraints,
      ];
      return [{
        label: `${tabName}, destinataire scalaire (${scopeType || 'legacy'})`,
        firestoreQuery: projectQuery(
          "notifications",
          ...baseConstraints,
          where("targetUserId", "in", recipients),
          orderBy("createdAt", "desc"),
          limit(NOTIFICATION_QUERY_LIMIT)
        )
      }];
    };
    // Modèle serveur : un document par destinataire, visé par son UID (in-app et push sur la même liste).
    const personalNotificationQueries = notificationAccessReady && authUserUid ? [{
      label: 'destinataire UID',
      firestoreQuery: projectQuery(
        "notifications",
        where("targetUserUid", "==", authUserUid),
        orderBy("createdAt", "desc"),
        limit(NOTIFICATION_QUERY_LIMIT)
      )
    }] : [];
    // Anciennes notifications partagées, lues jusqu'à leur expiration (voir LEGACY_NOTIFICATIONS_UNTIL).
    const legacyNotificationQueries = !legacyNotificationsActive() ? [] : notificationTabs.flatMap(([, tabName]) => {
      if (isAdmin) {
        return [
          ...buildNotificationQueries(
            tabName,
            'user',
            notificationUserId == null ? [] : [notificationUserId]
          ),
          ...['team', 'project', null].flatMap(scopeType =>
            buildNotificationQueries(tabName, scopeType, scalarNotificationRecipients)
          ),
        ];
      }

      const queries = [
        ...buildNotificationQueries(tabName, 'user', notificationUserId == null ? [] : [notificationUserId]),
        ...buildNotificationQueries(tabName, 'project', ['all'], [
          where("isGlobalAdminBroadcast", "==", true),
          where("teamId", "==", null),
        ]),
      ];
      const teamNotificationIds = new Set(activeTeamId ? [activeTeamId] : []);
      if (tabName === 'reclamations' && canDispatchReclamations) {
        allowedReclamationTeamIds.forEach(teamId => teamNotificationIds.add(teamId));
      }
      if (tabName === 'tools' && hasEquipmentManagementCapability) {
        notificationTeams
          .filter(team => String(team.projectCode || '').trim().toUpperCase() === String(myProjectCode).trim().toUpperCase())
          .forEach(team => teamNotificationIds.add(team.firestoreId));
      }
      if (tabName === 'security') {
        notificationTeams
          .filter(team =>
            String(team.projectCode || '').trim().toUpperCase() === String(myProjectCode).trim().toUpperCase()
            && String(team.status || 'active').trim().toLowerCase() === 'active'
            && (
              isAdmin
              || canManageAllChatTeams
              || String(team.firestoreId || '') === String(activeTeamId || '')
            )
          )
          .forEach(team => teamNotificationIds.add(team.firestoreId));
      }
      teamNotificationIds.forEach(teamId => {
        queries.push(...buildNotificationQueries(
          tabName,
          'team',
          notificationUserId == null ? ['all'] : [notificationUserId, 'all'],
          [where("teamId", "==", teamId)]
        ));
      });
      if (!isTeamLead) {
        queries.push(...buildNotificationQueries(
          tabName,
          null,
          notificationUserId == null ? ['all'] : [notificationUserId, 'all']
        ));
      }
      return queries;
    });
    const notificationQueries = [...personalNotificationQueries, ...legacyNotificationQueries];

    subscribeMergedQueries(
      notificationQueries.map(({ firestoreQuery }) => firestoreQuery),
      setNotifications,
      "notifications",
      (projectNotifications) => {
        const latest = projectNotifications
          .filter(notification => !isNotificationRead(notification, authUserUid))
          .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))[0];

        if (latest?.firestoreId && latest.firestoreId !== lastToastNotificationId
          && latest.createdAt && Date.now() - new Date(latest.createdAt).getTime() < 5000) {
          lastToastNotificationId = latest.firestoreId;
          if (notificationDeliveryAllowedRef.current(latest.projectCode)) {
            clearTimeout(toastTimeout);
            setActiveToast(latest);
            toastTimeout = setTimeout(() => setActiveToast(null), 4000);
          }
        }
      },
      notificationQueries.map(({ label }) => label)
    );

    return () => {
      unsubscribers.forEach(unsubscribe => unsubscribe());
      clearTimeout(toastTimeout);
    };
  }, [
    authenticatedUserId,
    authUserUid,
    currentUserNumericId,
    currentUserLegacyId,
    myProjectCode,
    membershipsLoaded,
    membershipsLoadedForUserId,
    hasProjectAccess,
    notificationAccessReady,
    isAdmin,
    isTeamLead,
    activeTeamId,
    hasAccess,
    canDispatchReclamations,
    allowedReclamationTeamIds,
    hasEquipmentManagementCapability,
    projectTeamsQueryKey,
    canManageAllChatTeams,
    canViewAllPlanning,
    reportFirebaseError,
  ]);

  const activeProjectTeams = useMemo(() => projectTeams.filter(team =>
    String(team.projectCode || '').trim().toUpperCase() === String(myProjectCode || '').trim().toUpperCase()
    && String(team.status || 'active').trim().toLowerCase() === 'active'
  ), [projectTeams, myProjectCode]);
  const securityTalkTeamOptions = useMemo(() => activeProjectTeams.filter(team =>
    isAdmin
    || canManageAllChatTeams
    || String(team.firestoreId || '') === String(activeTeamId || '')
  ), [activeProjectTeams, isAdmin, canManageAllChatTeams, activeTeamId]);
  // Diffusion « tout le chantier » réservée aux administrateurs, bureau/coordination et chefs d'équipe.
  const canPublishSecurityToProject = canPublishSecurityTalkToProject({ isAdmin, isTeamLead, canManageAllChatTeams });
  const securityTalkScope = effectiveSecurityTalkScope(securityTalkForm, {
    canPublishToProject: canPublishSecurityToProject,
    teamOptions: securityTalkTeamOptions,
  });

  // Filtrage ultra-strict des notifications dans la cloche pour chaque utilisateur
  const projectNotifications = useMemo(() => {
    if (!myProjectCode || !currentUser || !hasProjectAccess) return [];
    const myId = currentUser.userIdNum || currentUser.id;
    
    return notifications.filter(n => {
      if (String(n.projectCode || '').trim().toUpperCase() !== String(myProjectCode).trim().toUpperCase()) return false;
      if (isPersonalNotification(n)) return isNotificationForUser(n, authUserUid) && hasAccess(n.tabName);
      if (isAdmin && n.tabName !== 'security') return true;
      const isGlobalAdminBroadcast = n.scopeType === 'project'
        && n.isGlobalAdminBroadcast === true
        && !n.teamId;
      const notificationTeamId = String(n.teamId || '').trim();
      const canSeeSecurityTeamNotification = n.tabName === 'security'
        && securityTalkTeamOptions.some(team => team.firestoreId === notificationTeamId);
      if (notificationTeamId && notificationTeamId !== activeTeamId
        && !isGlobalAdminBroadcast && !canSeeSecurityTeamNotification) return false;
      if (n.scopeType === 'team'
        && (!notificationTeamId || notificationTeamId !== activeTeamId)
        && !canSeeSecurityTeamNotification) return false;
      if (isTeamLead && !isGlobalAdminBroadcast
        && (!activeTeamId || notificationTeamId !== activeTeamId)) return false;

      const target = n.targetUserId;
      if (target === 'all') return true;
      if (target === myId || target?.toString() === myId?.toString()) return true;
      if (Array.isArray(target) && (target.includes('all') || target.includes(myId) || target.map(String).includes(myId?.toString()))) return true;

      return false;
    }).sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  }, [
    notifications,
    myProjectCode,
    currentUser,
    isAdmin,
    isTeamLead,
    activeTeamId,
    hasProjectAccess,
    authUserUid,
    hasAccess,
    securityTalkTeamOptions,
  ]);

  const unreadNotifCount = useMemo(() => {
    return projectNotifications.filter(n => !isNotificationRead(n, authUserUid)).length;
  }, [projectNotifications, authUserUid]);

  // Lecture propre à chaque destinataire : l'utilisateur s'ajoute à `readBy`, sans toucher l'état des autres.
  const markNotificationsAsRead = async notificationsToRead => {
    const pending = notificationsToMarkRead(notificationsToRead, authUserUid);
    if (!hasProjectAccess || pending.length === 0) return;
    const results = await Promise.allSettled(pending.map(notification =>
      updateDoc(doc(db, "notifications", notification.firestoreId), { readBy: arrayUnion(authUserUid) })
    ));
    const failure = results.find(result => result.status === 'rejected');
    if (failure) console.error("Erreur lecture notifications :", failure.reason);
  };
  const markAllNotificationsAsRead = () => markNotificationsAsRead(projectNotifications);

  const projectEquipmentModels = useMemo(
    () => (myProjectCode ? equipmentModels.filter(model => model.projectCode === myProjectCode) : []),
    [equipmentModels, myProjectCode]
  );
  const projectEquipment = useMemo(() => {
    if (!myProjectCode) return [];
    return equipment.filter(t => t.projectCode === myProjectCode);
  }, [equipment, myProjectCode]);
  const projectLoanedInEquipment = useMemo(() => (myProjectCode ? loanedInEquipment.filter(tool =>
    tool.loan?.active === true && tool.loan.toProjectCode === myProjectCode && tool.projectCode !== myProjectCode
  ) : []), [loanedInEquipment, myProjectCode]);

  const projectRequests = useMemo(() => {
    if (isTeamLead) {
      return filterProjectTeamRecords(requests, { projectCode: myProjectCode, teamId: activeTeamId });
    }
    return filterProjectRecordsForActiveScope(requests);
  }, [requests, filterProjectRecordsForActiveScope, isTeamLead, myProjectCode, activeTeamId, authenticatedUserId, currentUser]);

  const projectPlans = useMemo(() => {
    if (isTeamLead) {
      return filterProjectPlansForTeamLead(plans, {
        projectCode: myProjectCode,
        teamId: activeTeamId,
        userId: currentUser?.userIdNum || currentUser?.id,
      });
    }
    return filterProjectRecordsForActiveScope(plans, { includeGlobalAdminBroadcast: true });
  }, [plans, filterProjectRecordsForActiveScope, isTeamLead, myProjectCode, activeTeamId, currentUser]);

  const projectUsers = useMemo(() => {
    if (!myProjectCode) return [];
    return users.filter(user =>
      isActiveProjectMember(user, memberships, myProjectCode, { statuses: ['approved', 'pending'] })
    );
  }, [users, memberships, myProjectCode]);

  const projectArchivedUsers = useMemo(() => {
    if (!myProjectCode) return [];
    const projectCode = String(myProjectCode).trim().toUpperCase();
    const revokedMemberships = memberships
      .filter(m => String(m.projectCode || '').trim().toUpperCase() === projectCode)
      .flatMap(m => {
        const status = String(m.status || '').trim().toLowerCase();
        const removalEvents = Array.isArray(m.removedHistory) && m.removedHistory.length > 0
          ? m.removedHistory
          : status === 'revoked' ? [{ removedAt: m.removedAt, removedBy: m.removedBy, removedByName: m.removedByName }] : [];
        if (removalEvents.length === 0) return [];
        const memberUid = String(m.userUid || '').trim();
        const profile = users.find(user => String(user.uid || user.firestoreId || '').trim() === memberUid);
        return removalEvents.map((event, index) => ({
          ...profile,
          ...m,
          ...event,
          name: profile?.name || m.name || m.userName || '',
          firstName: profile?.firstName || m.firstName || '',
          role: profile?.role || m.role || m.chantierRole || 'Membre',
          phone: profile?.phone || m.phone || '',
          historyType: 'membership',
          currentlyRevoked: status === 'revoked',
          historyKey: `${m.firestoreId || memberUid}-${event.removedAt || index}`
        }));
      })
      .sort((a, b) => new Date(b.removedAt || 0) - new Date(a.removedAt || 0));
    const legacyArchived = archivedUsers
      .filter(user => String(user.projectCode || '').trim().toUpperCase() === projectCode)
      .map(user => ({ ...user, historyType: 'legacy' }));
    return [...revokedMemberships, ...legacyArchived];
  }, [memberships, users, archivedUsers, myProjectCode]);

  const projectReclamations = useMemo(() => {
    if (!isAdmin) {
      return filterProjectReclamationsForTeams(reclamations, {
        projectCode: myProjectCode,
        teamIds: [...new Set([
          ...(activeTeamId ? [activeTeamId] : []),
          ...(canDispatchReclamations ? allowedReclamationTeamIds : []),
        ])],
        creatorUid: authenticatedUserId,
        strictTeam: isTeamLead,
      });
    }
    return filterProjectRecordsForActiveScope(reclamations);
  }, [
    reclamations,
    filterProjectRecordsForActiveScope,
    isAdmin,
    isTeamLead,
    activeTeamId,
    canDispatchReclamations,
    allowedReclamationTeamIds,
    myProjectCode,
    authenticatedUserId
  ]);

  const projectArchivedReclamations = useMemo(
    () => projectReclamations.filter(r => Boolean(r.archivedAt || r.isArchived)),
    [projectReclamations]
  );
  const projectActiveReclamations = useMemo(
    () => projectReclamations.filter(r => !r.archivedAt && !r.isArchived),
    [projectReclamations]
  );

  const projectPointages = useMemo(() => {
    let list = isTeamLead
      ? filterProjectTeamRecordsIncludingOwn(pointages, {
        projectCode: myProjectCode,
        teamId: activeTeamId,
        userUid: authenticatedUserId,
        userId: currentUser?.userIdNum || currentUser?.id,
      })
      : filterProjectRecordsForActiveScope(pointages);
    
    if (!isAdmin && !isTeamLead && currentUser) {
      const myId = currentUser.userIdNum || currentUser.id;
      list = list.filter(p => String(p.userId ?? '') === String(myId));
    }
    return list;
  }, [pointages, filterProjectRecordsForActiveScope, currentUser, authenticatedUserId, myProjectCode, activeTeamId, isAdmin, isTeamLead]);

  const approvedUsers = useMemo(() => projectUsers.filter(user =>
    user.status === 'approved' && isActiveProjectMember(user, memberships, myProjectCode)
  ), [projectUsers, memberships, myProjectCode]);
  const projectRoster = useMemo(() => {
    const profilesByUid = new Map();
    approvedUsers.forEach(user => {
      const uid = String(user.uid || user.firestoreId || '').trim();
      if (uid) profilesByUid.set(uid, user);
    });
    const currentUid = String(currentUser?.uid || currentUser?.firestoreId || '').trim();
    if (currentUid && !profilesByUid.has(currentUid)) profilesByUid.set(currentUid, currentUser);

    const activeCode = String(myProjectCode || '').trim().toUpperCase();
    return [...profilesByUid.values()].map(user => {
      const uid = String(user.uid || user.firestoreId || '').trim();
      const membership = getEffectiveMembership(memberships.filter(record =>
        String(record.userUid || '').trim() === uid
        && String(record.projectCode || '').trim().toUpperCase() === activeCode
      ));
      return {
        ...user,
        teamId: getProjectTeamId(membership),
        membershipId: membership?.firestoreId || null,
        membershipStatus: membership?.status || null,
        projectMembership: membership || null,
        chantierRole: membership?.chantierRole || null,
        terrainRole: getTerrainRole(membership, user),
        isFieldWorker: isFieldWorkerRole(getTerrainRole(membership, user)),
        specialty: getProjectSpecialty(membership, user),
      };
    });
  }, [approvedUsers, currentUser, memberships, myProjectCode]);
  const fieldWorkers = useMemo(() => {
    const nonFieldUids = new Set(projectRoster
      .filter(member => !member.isFieldWorker)
      .map(member => String(member.uid || member.firestoreId || '').trim()));
    const teamUids = new Set(projectRoster.filter(member => member.teamId === activeTeamId)
      .map(member => String(member.uid || member.firestoreId || '').trim()));
    return approvedUsers.filter(user => {
      const uid = String(user.uid || user.firestoreId || '').trim();
      return !nonFieldUids.has(uid) && (!isTeamLead || (activeTeamId && teamUids.has(uid)));
    });
  }, [approvedUsers, projectRoster, isTeamLead, activeTeamId]);
  const currentUserIsFieldWorker = isFieldWorkerRole(activeTerrainRole);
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
  const securityTalkTeamIdsKey = JSON.stringify(securityTalkTeamOptions.map(team => team.firestoreId).sort());
  const securityTalkQueryKey = JSON.stringify([
    authUserUid,
    myProjectCode,
    isAdmin,
    canManageAllChatTeams,
    JSON.parse(securityTalkTeamIdsKey),
  ]);
  const currentSecurityTalkData = securityTalkData.queryKey === securityTalkQueryKey
    ? securityTalkData
    : null;
  const securityTalks = currentSecurityTalkData?.talks || EMPTY_SECURITY_TALKS;
  const visibleSecurityTalks = useMemo(
    () => filterSecurityTalks(securityTalks, securityTalkFilter, securityTalkTeamFilter),
    [securityTalks, securityTalkFilter, securityTalkTeamFilter]
  );
  const securityTalksLoading = currentSecurityTalkData?.loading ?? true;
  const securityTalksError = currentSecurityTalkData?.error || '';
  const currentSecuritySignatureData = securitySignatureData.queryKey === securityTalkQueryKey
    ? securitySignatureData
    : null;
  const securitySignaturesByTalkId = currentSecuritySignatureData?.byTalkId || EMPTY_SECURITY_SIGNATURES;
  const securityTalkIdsKey = useMemo(
    () => securityTalks
      .map(talk => String(talk.firestoreId || ''))
      .filter(Boolean)
      .sort()
      .join('\u0000'),
    [securityTalks]
  );
  const securitySignatureContext = {
    uid: authUserUid,
    projectCode: myProjectCode,
    hasProjectAccess,
    teamId: activeTeamId,
    isAdmin,
    canManageAllChatTeams,
  };
  const pendingSecurityTalkSignatureCount = useMemo(
    () => countPendingSecurityTalkSignatures(
      securityTalks,
      securitySignaturesByTalkId,
      {
        uid: authUserUid,
        projectCode: myProjectCode,
        hasProjectAccess,
        teamId: activeTeamId,
        isAdmin,
        canManageAllChatTeams,
      }
    ),
    [
      securityTalks,
      securitySignaturesByTalkId,
      authUserUid,
      myProjectCode,
      hasProjectAccess,
      activeTeamId,
      isAdmin,
      canManageAllChatTeams,
    ]
  );

  useEffect(() => {
    if (!firebaseReady || !authenticatedUserId || !myProjectCode || !hasAccess('security')) {
      return undefined;
    }

    let active = true;
    const talksCollection = collection(db, 'chantiers', myProjectCode, 'securityTalks');
    const queries = buildSecurityTalkQueryScopes(
      myProjectCode,
      JSON.parse(securityTalkTeamIdsKey)
    ).map(({ projectCode, shareScope, teamId }) => query(
      talksCollection,
      where('projectCode', '==', projectCode),
      where('shareScope', '==', shareScope),
      where('teamId', '==', teamId)
    ));
    const snapshots = Array(queries.length).fill(null);
    const publishTalks = () => {
      const talksById = new Map();
      snapshots.forEach(snapshot => snapshot?.forEach(talkSnapshot => {
        talksById.set(talkSnapshot.id, {
          ...talkSnapshot.data(),
          firestoreId: talkSnapshot.id,
        });
      }));
      const talks = [...talksById.values()].sort((left, right) =>
        String(right.meetingDate || '').localeCompare(String(left.meetingDate || ''))
      );
      setSecurityTalkData({
        projectCode: myProjectCode,
        queryKey: securityTalkQueryKey,
        talks,
        loading: snapshots.some(snapshot => snapshot === null),
        error: '',
      });
    };

    const unsubscribers = queries.map((talkQuery, index) => subscribeToSnapshot(
      talkQuery,
      snapshot => {
        if (!active) return;
        snapshots[index] = snapshot.docs;
        publishTalks();
      },
      error => {
        if (!active) return;
        setSecurityTalkData(previous => ({
          projectCode: myProjectCode,
          queryKey: securityTalkQueryKey,
          talks: previous.queryKey === securityTalkQueryKey ? previous.talks : [],
          loading: false,
          error: t('security.loadError'),
        }));
        reportFirebaseError('Impossible de charger les causeries sécurité', error);
      }
    ));

    return () => {
      active = false;
      unsubscribers.forEach(unsubscribe => unsubscribe());
    };
  }, [
    firebaseReady,
    authenticatedUserId,
    myProjectCode,
    securityTalkQueryKey,
    hasAccess,
    securityTalkTeamIdsKey,
    reportFirebaseError,
    t,
  ]);

  const showAllSecuritySignatures = activeTab === 'security';
  useEffect(() => {
    if (!firebaseReady || !authenticatedUserId || !authUserUid || !myProjectCode
      || !hasAccess('security') || securityTalksLoading || !securityTalkIdsKey) {
      return undefined;
    }

    let active = true;
    const talkIds = securityTalkIdsKey.split('\u0000');
    const unsubscribers = talkIds.map(talkId => subscribeToSnapshot(
      showAllSecuritySignatures
        ? collection(db, 'chantiers', myProjectCode, 'securityTalks', talkId, 'signatures')
        : doc(db, 'chantiers', myProjectCode, 'securityTalks', talkId, 'signatures', authUserUid),
      snapshot => {
        if (!active) return;
        const documents = showAllSecuritySignatures ? snapshot.docs : snapshot.exists() ? [snapshot] : [];
        const signatures = documents.map(signatureSnapshot => ({
          ...signatureSnapshot.data(),
          firestoreId: signatureSnapshot.id,
        }));
        setSecuritySignatureData(previous => ({
          queryKey: securityTalkQueryKey,
          byTalkId: {
            ...(previous.queryKey === securityTalkQueryKey ? previous.byTalkId : {}),
            [talkId]: signatures,
          },
        }));
      },
      error => {
        if (active) reportFirebaseError(`Impossible de charger les signatures de causerie (${myProjectCode}, ${talkId})`, error);
      }
    ));

    return () => {
      active = false;
      unsubscribers.forEach(unsubscribe => unsubscribe());
    };
  }, [
    firebaseReady,
    authenticatedUserId,
    authUserUid,
    myProjectCode,
    hasAccess,
    securityTalksLoading,
    securityTalkQueryKey,
    securityTalkIdsKey,
    showAllSecuritySignatures,
    reportFirebaseError,
  ]);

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
    if (!hasProjectAccess || !myProjectCode || !authUserUid) {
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

  const chatVisibleTeams = useMemo(() => activeProjectTeams.filter(team =>
    isAdmin
    || canManageAllChatTeams
    || String(team.firestoreId || '') === String(activeTeamId || '')
  ), [activeProjectTeams, isAdmin, canManageAllChatTeams, activeTeamId]);
  const selectedChatTeam = chatVisibleTeams.find(team => team.firestoreId === activeChatChannelId);
  const currentChatChannelId = activeChatChannelId === 'general' || selectedChatTeam
    ? activeChatChannelId
    : 'general';
  const chatChannelKey = `${myProjectCode || ''}:${currentChatChannelId}`;
  const chatMessages = chatHistory.channelKey === chatChannelKey ? chatHistory.messages : [];
  const chatUserUid = authUserUid || authenticatedUserId;
  const chatTeamIdsKey = JSON.stringify(chatVisibleTeams.map(team => team.firestoreId).sort());
  const chatChannels = useMemo(() => [
    { channelId: 'general', channelType: 'general', teamId: null },
    ...JSON.parse(chatTeamIdsKey).map(teamId => ({
      channelId: teamId,
      channelType: 'team',
      teamId,
    })),
  ], [chatTeamIdsKey]);
  const chatUnreadCount = chatChannels.reduce((total, channel) => {
    const key = getChatReadMarkerKey(chatUserUid, myProjectCode, channel.channelId);
    return total + (chatUnreadCounts[key] || 0);
  }, 0);
  const selectedChatChannelLabel = currentChatChannelId === 'general'
    ? t('chat.general')
    : selectedChatTeam?.name || selectedChatTeam?.teamName || selectedChatTeam?.specialty || t('chat.teamFallback');

  const markChatChannelRead = useCallback((channelId, messages) => {
    if (!chatUserUid || !myProjectCode || !channelId) return;
    const markerKey = getChatReadMarkerKey(chatUserUid, myProjectCode, channelId);
    if (Array.isArray(messages)) {
      writeLocalStorage(markerKey, String(getLatestChatMessageTimestamp(messages)));
    }
    setChatUnreadCounts(counts => ({ ...counts, [markerKey]: 0 }));
  }, [chatUserUid, myProjectCode]);

  const unreadActiveChannelId = activeTab === 'chat' ? currentChatChannelId : '';
  useEffect(() => {
    if (!hasProjectAccess || !myProjectCode || !chatUserUid) {
      return undefined;
    }

    let active = true;
    const unsubscribers = [];

    const startUnreadListener = async channel => {
      const markerKey = getChatReadMarkerKey(chatUserUid, myProjectCode, channel.channelId);
      let readAt = parseChatReadMarker(readLocalStorage(markerKey));
      if (readAt === null) {
        readAt = Date.now();
        writeLocalStorage(markerKey, String(readAt));
      }

      const channelRef = doc(db, 'chantiers', myProjectCode, 'chatChannels', channel.channelId);
      try {
        const channelSnapshot = await getDoc(channelRef);
        if (!active) return;
        if (!channelSnapshot.exists()) {
          await setDoc(channelRef, {
            projectCode: myProjectCode,
            channelId: channel.channelId,
            channelType: channel.channelType,
            teamId: channel.teamId,
          });
        }
        if (!active) return;

        const latestMessageSnapshot = await getDocs(query(
          collection(channelRef, 'messages'),
          orderBy('createdAt', 'desc'),
          limit(1)
        ));
        if (!active) return;
        const latestMessageTimestamp = getLatestChatMessageTimestamp(
          latestMessageSnapshot.docs.map(message => message.data())
        );
        if (readAt === null || readAt > latestMessageTimestamp) {
          readAt = latestMessageTimestamp;
          writeLocalStorage(markerKey, String(readAt));
        }

        if (unreadActiveChannelId === channel.channelId) {
          setChatUnreadCounts(counts => ({ ...counts, [markerKey]: 0 }));
          return;
        }

        const unreadMessagesQuery = query(
          collection(channelRef, 'messages'),
          where('createdAt', '>', Timestamp.fromMillis(readAt))
        );
        const unsubscribe = onSnapshot(unreadMessagesQuery, snapshot => {
          if (!active) return;
          const count = countUnreadChatMessages(
            snapshot.docs.map(message => message.data()),
            chatUserUid,
            readAt
          );
          setChatUnreadCounts(counts => ({ ...counts, [markerKey]: count }));
        }, error => {
          if (!active) return;
          reportFirebaseError('Impossible de compter les messages non lus du Tchat', error);
        });
        unsubscribers.push(unsubscribe);
      } catch (error) {
        if (!active) return;
        reportFirebaseError('Impossible de préparer le comptage des messages non lus du Tchat', error);
      }
    };

    chatChannels.forEach(channel => {
      void startUnreadListener(channel);
    });

    return () => {
      active = false;
      unsubscribers.forEach(unsubscribe => unsubscribe());
    };
  }, [
    hasProjectAccess,
    myProjectCode,
    chatUserUid,
    chatChannels,
    unreadActiveChannelId,
    reportFirebaseError,
  ]);

  useEffect(() => {
    if (activeTab !== 'chat' || !hasProjectAccess || !myProjectCode || !authenticatedUserId) {
      return undefined;
    }

    let active = true;
    let unsubscribe = () => {};
    const channelType = currentChatChannelId === 'general' ? 'general' : 'team';
    const teamId = channelType === 'team' ? currentChatChannelId : null;
    const channelRef = doc(db, 'chantiers', myProjectCode, 'chatChannels', currentChatChannelId);

    const openChatChannel = async () => {
      const channelSnapshot = await getDoc(channelRef);
      if (!active) return;
      if (!channelSnapshot.exists()) {
        await setDoc(channelRef, {
          projectCode: myProjectCode,
          channelId: currentChatChannelId,
          channelType,
          teamId,
        });
      }

      if (!active) return;

      const messagesQuery = query(
        collection(channelRef, 'messages'),
        orderBy('createdAt', 'desc'),
        limit(100)
      );
      unsubscribe = onSnapshot(messagesQuery, snapshot => {
        if (!active) return;
        const messages = snapshot.docs.map(messageDocument => {
          const message = messageDocument.data();
          return {
            ...message,
            firestoreId: messageDocument.id,
            createdAt: message.createdAt?.toDate?.() || null,
          };
        });
        setChatHistory({
          channelKey: chatChannelKey,
          messages: messages.reverse(),
        });
        markChatChannelRead(currentChatChannelId, messages);
        setChatError('');
        setChatLoading(false);
      }, error => {
        console.error('Impossible de charger l’historique du Tchat :', error);
        if (!active) return;
        setChatError(t('chat.loadError'));
        setChatLoading(false);
      });
    };

    openChatChannel().catch(error => {
      console.error('Impossible d’ouvrir le canal du Tchat :', error);
      if (!active) return;
      setChatError(t('chat.loadError'));
      setChatLoading(false);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [
    activeTab,
    currentChatChannelId,
    chatChannelKey,
    markChatChannelRead,
    hasProjectAccess,
    myProjectCode,
    authenticatedUserId,
    t,
  ]);

  const handleSendChatMessage = async event => {
    event.preventDefault();
    const text = chatDraft.trim();
    const authorUid = authUserUid;
    if (!text || chatSending) return;
    if (!hasProjectAccess || !myProjectCode || !authorUid) {
      setChatError(t('chat.sendError'));
      return;
    }

    setChatSending(true);
    setChatError('');
    try {
      const authorName = `${currentUser.firstName || ''} ${currentUser.name || ''}`.trim()
        || authorUid;
      const channelRef = doc(db, 'chantiers', myProjectCode, 'chatChannels', currentChatChannelId);
      await addDoc(collection(channelRef, 'messages'), {
        text,
        authorUid,
        authorName: authorName.slice(0, 80),
        createdAt: serverTimestamp(),
      });
      setChatDraft('');
    } catch (error) {
      console.error('Impossible d’envoyer le message du Tchat :', error);
      setChatError(t('chat.sendError'));
    } finally {
      setChatSending(false);
    }
  };

  const reclamationTargetTeamOptions = activeProjectTeams.filter(team =>
    isAdmin || allowedReclamationTeamIds.includes(team.firestoreId)
  );
  const reclamationTeamIds = item => [...new Set([
    ...(item?.teamId ? [item.teamId] : []),
    ...(Array.isArray(item?.targetTeamIds) ? item.targetTeamIds : []),
  ].filter(Boolean))];
  const canTransferReclamation = item => {
    if (!canUpdateReclamation(item)) return false;
    if (isAdmin || isTeamLead) return true;
    const teams = reclamationTeamIds(item);
    return canDispatchReclamations && item.scopeType === 'team' && teams.length > 0
      && teams.every(teamId => allowedReclamationTeamIds.includes(teamId));
  };
  const openReclamationEditor = item => {
    setEditingSignalement(item);
    setEditSignalementText(item.observation);
    setEditReclamationTeamIds(reclamationTeamIds(item));
  };
  const getReclamationTargetTeamLabels = reclamation => {
    const teamIds = Array.isArray(reclamation.targetTeamIds)
      ? reclamation.targetTeamIds
      : reclamation.teamId ? [reclamation.teamId] : [];
    return teamIds.map(teamId =>
      activeProjectTeams.find(team => team.firestoreId === teamId)?.name || `Équipe ${teamId}`
    );
  };
  const approvedProjectMembers = useMemo(() => {
    const projectCode = String(myProjectCode || '').trim().toUpperCase();
    return projectRoster.filter(member =>
      member.membershipStatus === 'approved'
      && member.membershipId
      && member.membershipId === canonicalMembershipId(member.uid || member.firestoreId, projectCode)
    );
  }, [projectRoster, myProjectCode]);
  const approvedProjectTeamCandidates = useMemo(
    () => approvedProjectMembers.filter(member => member.chantierRole !== 'admin' && member.isFieldWorker),
    [approvedProjectMembers]
  );
  const planningAssigneeCandidates = useMemo(() => {
    const selectedTeamId = isTeamLead ? activeTeamId : String(newPlanData.teamId || '').trim();
    return approvedProjectMembers.filter(member =>
      member.isFieldWorker
      && (!selectedTeamId || member.teamId === selectedTeamId)
      && Number.isSafeInteger(Number(member.userIdNum || member.id))
      && Number(member.userIdNum || member.id) > 0
    );
  }, [approvedProjectMembers, newPlanData.teamId, isTeamLead, activeTeamId]);
  const approvedEquipmentAssignees = useMemo(() => projectRoster.filter(member =>
    member.isFieldWorker
    && member.membershipStatus === 'approved'
    && member.membershipId === canonicalMembershipId(member.uid || member.firestoreId, myProjectCode)
    && (!isTeamLead || member.teamId === activeTeamId)
  ), [projectRoster, myProjectCode, isTeamLead, activeTeamId]);
  const filteredProjectTeamCandidates = useMemo(() => {
    const search = projectTeamMemberSearch.trim().toLocaleLowerCase('fr');
    if (!search) return approvedProjectTeamCandidates;
    return approvedProjectTeamCandidates.filter(member =>
      `${member.firstName || ''} ${member.name || ''} ${member.specialty || ''}`
        .toLocaleLowerCase('fr')
        .includes(search)
    );
  }, [approvedProjectTeamCandidates, projectTeamMemberSearch]);
  const selectedProjectTeamCandidates = useMemo(() => {
    const selectedIds = new Set([...newProjectTeamMemberIds, newProjectTeamLeadId].filter(Boolean));
    return approvedProjectTeamCandidates.filter(member => selectedIds.has(member.membershipId));
  }, [approvedProjectTeamCandidates, newProjectTeamMemberIds, newProjectTeamLeadId]);
  const projectSpecialties = useMemo(() => [...new Set(
    projectRoster.map(user => user.specialty).filter(Boolean)
  )].sort((a, b) => a.localeCompare(b, 'fr')), [projectRoster]);
  const getAssignedWorkerRoleLabel = user => {
    const terrainRole = getProjectMembershipRoleKey(user);
    const roleLabels = {
      admin: 'accounts.adminRole',
      chef_equipe: 'scope.roles.teamLead',
      compagnon: 'scope.roles.companion',
      compagnon_interimaire: 'scope.roles.interimCompanion',
      intervenant: 'scope.roles.intervenant',
      direction_chantier: 'scope.roles.siteDirection',
      bureau_coordination: 'scope.roles.officeCoordination',
    };
    return roleLabels[terrainRole] ? t(roleLabels[terrainRole]) : t('scope.roles.companion');
  };
  const pendingUsers = useMemo(() => projectUsers.filter(u => u.status === 'pending' && u.role !== 'admin'), [projectUsers]);
  const pendingMemberships = useMemo(() => {
    const activeCode = String(myProjectCode || '').trim().toUpperCase();
    const membershipGroups = new Map();
    memberships
      .filter(membership => String(membership.projectCode || '').trim().toUpperCase() === activeCode)
      .forEach(membership => {
        const key = String(membership.userUid || membership.firestoreId || '').trim();
        if (!key) return;
        if (!membershipGroups.has(key)) membershipGroups.set(key, []);
        membershipGroups.get(key).push(membership);
      });
    return [...membershipGroups.values()]
      .map(getEffectiveMembership)
      .filter(membership => String(membership?.status || '').trim().toLowerCase() === 'pending');
  }, [memberships, myProjectCode]);
  const pendingMembershipsByUserUid = useMemo(() => {
    const membershipMap = new Map();
    pendingMemberships.forEach(membership => {
      const uid = String(membership.userUid || '').trim();
      if (uid && !membershipMap.has(uid)) membershipMap.set(uid, membership);
    });
    return membershipMap;
  }, [pendingMemberships]);
  const standalonePendingMemberships = useMemo(() => pendingMemberships.filter(membership => {
    const uid = String(membership.userUid || '').trim();
    return !pendingUsers.some(user => String(user.uid || user.firestoreId || '').trim() === uid);
  }), [pendingMemberships, pendingUsers]);

  const myIncomingPhoneRequests = useMemo(() => {
    if (!currentUser) return [];
    const myId = currentUser.userIdNum || currentUser.id;
    return phoneRequests.filter(req => (req.targetUserId === myId || req.targetUserId?.toString() === myId?.toString()) && req.status === 'pending');
  }, [phoneRequests, currentUser]);

  const currentWeekDays = useMemo(() => isoWeekDates(selectedYear, selectedWeek).map((dateStr, index) => {
    const date = new Date(`${dateStr}T12:00:00Z`);
    return {
      dayIndex: index + 1,
      name: date.toLocaleDateString(dateLocale, { weekday: 'long', timeZone: 'UTC' }),
      dateStr,
      isWeekend: index >= 5,
      isFriday: index === 4,
      formattedShort: date.toLocaleDateString(dateLocale, { day: 'numeric', month: 'short', timeZone: 'UTC' })
    };
  }), [selectedWeek, selectedYear, dateLocale]);

  // ---- Pointage : saisie du compagnon et circuit de validation ----
  const pointageMode = isAdmin || isTeamLead ? 'team' : currentUserIsFieldWorker ? 'worker' : 'none';

  const pointageWorkers = useMemo(() => {
    const teamByUid = new Map(projectRoster.map(member => [
      String(member.uid || member.firestoreId || '').trim(),
      member.teamId || '',
    ]));
    return fieldWorkers
      .map(user => {
        const userId = user.userIdNum || user.id;
        const uid = String(user.uid || user.firestoreId || '').trim();
        return {
          key: String(userId ?? ''),
          userId,
          uid,
          name: `${user.firstName || ''} ${user.name || ''}`.trim() || String(userId ?? ''),
          teamId: teamByUid.get(uid) || '',
        };
      })
      .filter(worker => worker.key)
      .sort((a, b) => a.name.localeCompare(b.name, dateLocale));
  }, [fieldWorkers, projectRoster, dateLocale]);

  const pointageTeams = useMemo(
    () => activeProjectTeams.map(team => ({ id: team.firestoreId, name: team.name })),
    [activeProjectTeams]
  );

  const pointageToday = getTodayDateString();
  const pointageBadge = useMemo(() => {
    if (pointageMode === 'team') return splitPendingReviews(projectPointages, pointageToday).recent;
    if (pointageMode === 'worker') {
      return projectPointages.filter(record => normalizePointage(record).state === POINTAGE_STATES.REJECTED).length;
    }
    return 0;
  }, [pointageMode, projectPointages, pointageToday]);

  const reportPointageError = error => {
    console.error('Erreur pointage :', error);
    showFeedbackToast(t(error?.code === 'permission-denied' ? 'attendance.toast.denied' : 'attendance.toast.error'), 'error');
    return false;
  };

  const pointageDocRef = (userId, date) => doc(db, 'pointages', `${myProjectCode}_${userId}_${date}`);

  const handlePointageSubmit = async (date, value, existing) => {
    if (!db || !currentUser || !myProjectCode) return reportPointageError(new Error('missing-project'));
    const myId = currentUser.userIdNum || currentUser.id;
    const userUid = String(authUserUid || '').trim();
    if (myId == null || !userUid) return reportPointageError(new Error('missing-identity'));
    const now = new Date().toISOString();
    const payload = {
      userId: myId,
      userName: `${currentUser.firstName || ''} ${currentUser.name || ''}`.trim(),
      projectCode: myProjectCode,
      date,
      ...buildWorkerSubmission(value, now),
    };
    if (!existing) {
      Object.assign(payload, {
        userUid,
        teamId: activeTeamId || null,
        scopeType: activeTeamId ? 'team' : 'user',
        createdByUid: userUid,
      });
    }
    try {
      const ref = existing ? doc(db, 'pointages', existing.firestoreId) : pointageDocRef(myId, date);
      await setDoc(ref, payload, { merge: true });
      showFeedbackToast(t('attendance.toast.submitted'), 'success');
      return true;
    } catch (error) {
      return reportPointageError(error);
    }
  };

  const updateOwnPointage = async (record, patch, successKey) => {
    if (!db || !record?.firestoreId) return reportPointageError(new Error('missing-record'));
    try {
      await updateDoc(doc(db, 'pointages', record.firestoreId), patch);
      showFeedbackToast(t(successKey), 'success');
      return true;
    } catch (error) {
      return reportPointageError(error);
    }
  };

  const pointageWorkerTeamId = worker => {
    const membership = memberships.find(item =>
      String(item.userUid || '').trim() === worker.uid
      && String(item.projectCode || '').trim().toUpperCase() === String(myProjectCode || '').trim().toUpperCase()
      && String(item.status || '').trim().toLowerCase() === 'approved'
    );
    return getProjectTeamId(membership) || worker.teamId || '';
  };

  // Le chef d'équipe écrit toujours le périmètre de son équipe (exigé par les règles Firestore).
  const withReviewerScope = (data, record, worker) => (isTeamLead
    ? { ...data, userUid: record?.userUid || worker.uid, teamId: activeTeamId, scopeType: 'team' }
    : data);

  const reviewerCanHandle = worker => {
    if (isAdmin) return true;
    return Boolean(isTeamLead && activeTeamId && pointageWorkerTeamId(worker) === activeTeamId);
  };

  const writeReviewedPointage = async (worker, date, buildPatch, existing, successKey) => {
    if (!db || !myProjectCode || (!isAdmin && !isTeamLead)) return reportPointageError(new Error('not-reviewer'));
    if (!reviewerCanHandle(worker)) {
      showFeedbackToast(t('planning.assigneeOutsideTeam'), 'error');
      return false;
    }
    const reviewerUid = String(authUserUid || '').trim();
    const now = new Date().toISOString();
    const patch = buildPatch(reviewerUid, now);
    if (!patch) return reportPointageError(new Error('empty-patch'));
    try {
      if (existing?.firestoreId) {
        await updateDoc(doc(db, 'pointages', existing.firestoreId), withReviewerScope(patch, existing, worker));
      } else {
        const teamId = isTeamLead ? activeTeamId : pointageWorkerTeamId(worker) || null;
        await setDoc(pointageDocRef(worker.userId, date), {
          userId: worker.userId,
          userName: worker.name,
          projectCode: myProjectCode,
          date,
          userUid: worker.uid || null,
          teamId,
          scopeType: teamId ? 'team' : 'project',
          createdByUid: reviewerUid,
          submittedAt: null,
          ...patch,
        });
      }
      showFeedbackToast(t(successKey), 'success');
      return true;
    } catch (error) {
      return reportPointageError(error);
    }
  };

  // Validation groupée : une écriture par journée (les règles lisent le profil de chaque compagnon,
  // ce qui dépasserait la limite de lectures d'un lot unique).
  const handlePointageValidateMany = async items => {
    const allowed = items.filter(({ worker }) => reviewerCanHandle(worker));
    if (!allowed.length) {
      showFeedbackToast(t('planning.assigneeOutsideTeam'), 'error');
      return false;
    }
    const reviewerUid = String(authUserUid || '').trim();
    const now = new Date().toISOString();
    const results = await Promise.allSettled(allowed.map(({ record, worker }) => updateDoc(
      doc(db, 'pointages', record.firestoreId),
      withReviewerScope(buildValidation(record, reviewerUid, now), record, worker)
    )));
    const failed = results.filter(result => result.status === 'rejected');
    if (failed.length) {
      console.error('Erreur validation groupée du pointage :', failed.map(result => result.reason));
      showFeedbackToast(t('attendance.toast.partialValidation', {
        done: results.length - failed.length,
        total: results.length,
      }), 'error');
      return false;
    }
    showFeedbackToast(t('attendance.toast.validatedMany', { count: results.length }), 'success');
    return true;
  };

  const pointageActions = {
    submitDay: handlePointageSubmit,
    requestChange: (record, value, reason) => updateOwnPointage(
      record,
      buildChangeRequest(value, reason, new Date().toISOString()),
      'attendance.toast.changeRequested'
    ),
    cancelChange: record => updateOwnPointage(
      record,
      buildCancelChangeRequest(new Date().toISOString()),
      'attendance.toast.changeCancelled'
    ),
    validate: (record, worker) => writeReviewedPointage(
      worker, record.date, (uid, now) => buildValidation(record, uid, now), record, 'attendance.toast.validated'
    ),
    reject: (record, worker, reason) => writeReviewedPointage(
      worker, record.date, (uid, now) => buildRejection(reason, uid, now), record, 'attendance.toast.rejected'
    ),
    correct: (worker, date, value, record) => writeReviewedPointage(
      worker, date, (uid, now) => buildCorrection(value, uid, now), record, 'attendance.toast.corrected'
    ),
    acceptChange: (record, worker) => writeReviewedPointage(
      worker, record.date, (uid, now) => buildAcceptChange(record, uid, now), record, 'attendance.toast.changeAccepted'
    ),
    rejectChange: (record, worker, reason) => writeReviewedPointage(
      worker, record.date, (uid, now) => buildRejectChange(record, reason, uid, now), record, 'attendance.toast.changeRefused'
    ),
    validateMany: handlePointageValidateMany,
  };

  const filteredGroupedReclamations = useMemo(() => {
    const showArchived = reclamationView === 'archives';
    const sourceReclamations = showArchived ? projectArchivedReclamations : projectActiveReclamations;
    const grouped = {};
    sourceReclamations.forEach(rec => {
      const key = `${rec.building || 'Sans Bât'}_${rec.apartment || 'Sans Apt'}`;
      if (!grouped[key]) {
        grouped[key] = {
          key,
          building: rec.building || '',
          apartment: rec.apartment || 'Inconnu',
          floor: rec.floor || '',
          clientName: rec.clientName || '',
          items: []
        };
      }
      grouped[key].items.push(rec);
    });

    return Object.values(grouped).map(group => {
      group.items.sort((a, b) => {
        if (showArchived) return new Date(b.archivedAt || b.createdAt || 0) - new Date(a.archivedAt || a.createdAt || 0);
        const aDone = a.status === 'Fait';
        const bDone = b.status === 'Fait';
        if (aDone !== bDone) return aDone ? 1 : -1;
        if (!aDone) {
          const urgencyRank = { Critique: 0, Urgent: 1, Normal: 2 };
          const urgencyDifference = (urgencyRank[a.urgency] ?? 2) - (urgencyRank[b.urgency] ?? 2);
          if (urgencyDifference) return urgencyDifference;
        }
        return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
      });

      const unresolvedItems = group.items.filter(item => item.status !== 'Fait');
      const resolvedItems = group.items.filter(item => item.status === 'Fait');
      group.displayItems = showArchived ? group.items : [...unresolvedItems, ...resolvedItems.slice(0, 2)];
      group.pendingCount = unresolvedItems.length;
      group.highestPriorityItem = unresolvedItems[0] || group.items[0];
      return group;
    }).filter(group => {
      const query = reclamationSearch.toLowerCase().trim();
      const matchesSearch = (
        group.apartment.toLowerCase().includes(query) ||
        group.building.toLowerCase().includes(query) ||
        group.clientName.toLowerCase().includes(query) ||
        group.items.some(i => i.observation?.toLowerCase().includes(query))
      );

      let matchesStatus = true;
      if (!showArchived && reclamationStatusFilter === 'À faire') {
        matchesStatus = group.items.some(i => i.status !== 'Fait');
      } else if (!showArchived && reclamationStatusFilter === 'Fait') {
        matchesStatus = group.items.every(i => i.status === 'Fait');
      }

      return matchesSearch && matchesStatus;
    });
  }, [projectActiveReclamations, projectArchivedReclamations, reclamationSearch, reclamationStatusFilter, reclamationView]);

  const today = getTodayDateString();
  const todayPlanTasks = useMemo(() => {
    if (!currentUser) return [];
    const userId = String(currentUser.userIdNum || currentUser.id || '');
    if (!userId && !isAdmin) return [];

    const todayPlans = projectPlans.filter(plan => {
        if (plan.date !== today) return false;
        const isTeamPlanForLead = isTeamLead
          && plan.scopeType === 'team'
          && String(plan.teamId || '') === activeTeamId;
        const isGlobalAdminBroadcast = plan.scopeType === 'project'
          && plan.isGlobalAdminBroadcast === true
          && plan.teamId == null;
        if (isAdmin || canViewAllPlanning || isTeamPlanForLead || isGlobalAdminBroadcast) return true;
        const targets = [
          ...(plan.targetUserId == null ? [] : [plan.targetUserId]),
          ...(Array.isArray(plan.targetUserIds) ? plan.targetUserIds : []),
        ];
        return targets.some(targetId => targetId !== 'all' && String(targetId) === userId);
      });
    return groupPlanningAssignments(todayPlans)
      .flatMap(plan => {
        const tasks = Array.isArray(plan.tasksList) && plan.tasksList.length > 0
          ? plan.tasksList
          : [{
            slotType: plan.slotType || PLAN_SLOT_TYPES.FULL_DAY,
            timeLabel: plan.timeLabel || fallbackPlanTimeLabel(workSchedule, plan.date),
            title: plan.title,
            description: plan.description
          }];
        return tasks.map(task => ({ ...task, plan }));
      });
  }, [projectPlans, currentUser, isAdmin, canViewAllPlanning, isTeamLead, activeTeamId, today, workSchedule]);

  const pendingRequests = useMemo(() => {
    const owner = { uid: authUserUid, legacyId: legacyRequesterId(currentUser) };
    return projectRequests.filter(request =>
      request.status === 'En attente'
      && (
        isAdmin
        || (isTeamLead && activeTeamId && request.teamId === activeTeamId)
        || isOwnRequest(request, owner)
      )
    );
  }, [projectRequests, currentUser, authUserUid, isAdmin, isTeamLead, activeTeamId]);
  const pendingRequestCount = pendingRequests.length;

  const reclamationRdvSummary = useMemo(() => {
    const activeAppointments = projectActiveReclamations.filter(rec =>
      rec.hasRdv && rec.rdvDate && rec.status !== 'Fait'
    );
    const upcomingAppointments = activeAppointments
      .filter(rec => rec.rdvDate >= today)
      .sort((a, b) => a.rdvDate.localeCompare(b.rdvDate) || (a.rdvTime || '').localeCompare(b.rdvTime || ''));

    return {
      upcomingCount: upcomingAppointments.length,
      overdueCount: activeAppointments.filter(rec => rec.rdvDate < today).length,
      nextAppointment: upcomingAppointments[0] || null
    };
  }, [projectActiveReclamations, today]);
  const upcomingAppointmentDetails = reclamationRdvSummary.nextAppointment
    ? [
        reclamationRdvSummary.nextAppointment.rdvDate.split('-').reverse().join('/'),
        reclamationRdvSummary.nextAppointment.rdvTime,
        reclamationRdvSummary.nextAppointment.building
          ? `${t('dashboard.buildingShort')} ${reclamationRdvSummary.nextAppointment.building}`
          : '',
        reclamationRdvSummary.nextAppointment.apartment
          ? `${t('dashboard.unit')} ${reclamationRdvSummary.nextAppointment.apartment}`
          : '',
      ].filter(Boolean).join(' · ')
    : '';
  const upcomingAppointmentReminder = reclamationRdvSummary.nextAppointment
    ? t('dashboard.appointmentReminder', {
        count: reclamationRdvSummary.upcomingCount,
        details: upcomingAppointmentDetails,
      })
    : t('dashboard.noUpcomingAppointments');
  const reclamationAppointments = useMemo(() => {
    const query = reclamationSearch.toLowerCase().trim();
    return projectActiveReclamations
      .filter(rec => rec.hasRdv && rec.rdvDate && rec.status !== 'Fait')
      .filter(rec => !query || [
        rec.building,
        rec.apartment,
        rec.floor,
        rec.clientName,
        rec.observation
      ].some(value => String(value || '').toLowerCase().includes(query)))
      .sort((a, b) => a.rdvDate.localeCompare(b.rdvDate) || (a.rdvTime || '').localeCompare(b.rdvTime || ''));
  }, [projectActiveReclamations, reclamationSearch]);
  const appointmentCountsByDate = useMemo(() => reclamationAppointments.reduce((counts, appointment) => {
    counts[appointment.rdvDate] = (counts[appointment.rdvDate] || 0) + 1;
    return counts;
  }, {}), [reclamationAppointments]);
  const overdueAppointments = useMemo(
    () => reclamationAppointments.filter(appointment => appointment.rdvDate < today),
    [reclamationAppointments, today]
  );

  // Accueil « À traiter aujourd'hui » : uniquement des compteurs dérivés des lectures déjà en place
  // (aucune requête Firestore ajoutée). Les lectures sont déjà limitées au périmètre du rôle.
  const dashboardTodayProfile = dashboardProfile({
    isManager: isAdmin || (isTeamLead && Boolean(activeTeamId)),
    isFieldWorker: currentUserIsFieldWorker,
  });
  // Calcul léger : pas de useMemo (évite de bloquer l'optimisation du React Compiler).
  const dashboardTodayView = (() => {
    const urgent = item => ['Urgent', 'Critique'].includes(item?.urgency);
    const openReclamations = projectActiveReclamations.filter(item => item.status !== 'Fait');
    const counts = {
      reclamationsOpen: openReclamations.length,
      rdvToday: openReclamations.filter(item => item.hasRdv && item.rdvDate === today).length,
      rdvOverdue: reclamationRdvSummary.overdueCount,
      reclamationsUrgent: openReclamations.filter(urgent).length,
      requestsPending: pendingRequests.length,
      requestsUrgent: pendingRequests.filter(urgent).length,
      pointagesToReview: pointageMode === 'team' ? pointageBadge : 0,
      myPointagesRejected: pointageMode === 'worker' ? pointageBadge : 0,
      membershipsPending: isAdmin ? pendingUsers.length + standalonePendingMemberships.length : 0,
      toolsFlagged: projectEquipment.filter(tool => !isArchivedTool(tool) && isToolProblem(toolCondition(tool))).length,
      mySignatures: pendingSecurityTalkSignatureCount,
      myPhoneRequests: myIncomingPhoneRequests.length,
    };
    return buildTodayDashboard({ profile: dashboardTodayProfile, canAccess: hasAccess, isAdmin, counts });
  })();
  // Places restantes d'un chantier Essentiel, affichées sous les demandes d'adhésion.
  const essentielPlacesLeft = activeBillingPlanId === 'essentiel'
    ? Math.max(0, (BILLING_PLANS.essentiel.maxMembersPerProject || 0) - countApprovedMembers(memberships, myProjectCode))
    : null;
  const dashboardTodayHints = essentielPlacesLeft == null ? {} : {
    membershipsPending: t('dashboard.today.placesLeft', { count: essentielPlacesLeft }),
  };
  // Cible d'une ligne ou d'un indicateur → onglet avec le bon filtre (mêmes réglages que les cartes existantes).
  const openDashboardTarget = target => {
    if (target === 'rdvOverdue' || target === 'rdvToday') {
      const date = target === 'rdvOverdue' && overdueAppointments.length
        ? overdueAppointments[overdueAppointments.length - 1].rdvDate
        : today;
      setReclamationView('agenda');
      setSelectedRdvDate(date);
      setRdvCalendarOffset(getMonthOffset(today, date));
      setShowNotifPanel(false);
      setActiveTab('reclamations');
      return;
    }
    if (target === 'requests') {
      setRequestStatusFilter('En attente');
      setRequestSearch('');
      setRequestWorkerFilter('all');
      setShowNotifPanel(false);
      setActiveTab('requests');
      return;
    }
    navigateToTab(target);
  };
  const reclamationCalendarMonth = useMemo(
    () => buildRdvMonthCalendar(today, rdvCalendarOffset, dateLocale),
    [today, rdvCalendarOffset, dateLocale]
  );
  const agendaSelectedDate = selectedRdvDate || today;
  const appointmentsForSelectedDay = reclamationAppointments.filter(appointment => appointment.rdvDate === agendaSelectedDate);

  const handleCreateReclamation = async (e) => {
  e.preventDefault();
  if (!newReclamation.apartment || !newReclamation.observation || !myProjectCode || !currentUser) return;
  if (isTeamLead && !activeTeamId) return;
  try {
    const creatorFullName = `${currentUser.firstName || ''} ${currentUser.name}`.trim();
    const createdByUid = String(authUserUid).trim();
    if (!createdByUid) return;
    const selectableTeamIds = new Set(reclamationTargetTeamOptions.map(team => team.firestoreId));
    const requestedTeamIds = [...new Set(newReclamationTargetTeamIds)]
      .filter(teamId => selectableTeamIds.has(teamId));
    const targetTeamIds = isAdmin || canDispatchReclamations
      ? requestedTeamIds
      : activeTeamId ? [activeTeamId] : [];
    if (canDispatchReclamations && !isAdmin && targetTeamIds.length === 0) {
      showFeedbackToast(
        t(reclamationTargetTeamOptions.length === 0
          ? 'complaints.dispatchNoAllowedTeams'
          : 'complaints.dispatchTeamRequired'),
        'error'
      );
      return;
    }
    const teamId = targetTeamIds[0] || (isAdmin ? null : activeTeamId || null);
    const scopeType = teamId ? 'team' : isAdmin ? 'project' : 'user';
    await addDoc(collection(db, "reclamations"), {
      ...newReclamation,
      hasRdv: !!newReclamation.hasRdv,
      rdvDate: newReclamation.hasRdv ? newReclamation.rdvDate : '',
      rdvTime: newReclamation.hasRdv ? newReclamation.rdvTime : '',
      projectCode: myProjectCode,
      teamId,
      targetTeamIds,
      scopeType,
      createdByUid,
      createdBy: creatorFullName,
      status: 'À faire',
      createdAt: new Date().toISOString(),
      passages: []
    });

    // Les destinataires sont notifiés côté serveur (Cloud Function notifyReclamationCreated).
    setShowAddReclamationModal(false);
    setNewReclamationTargetTeamIds([]);
    setNewReclamation({
      building: '',
      apartment: '',
      floor: '',
      clientName: '',
      observation: '',
      urgency: 'Normal',
      hasRdv: false,
      rdvDate: '',
      rdvTime: ''
    });
  } catch (e) {
    console.error('Erreur création réclamation :', e);
    showFeedbackToast(t('complaints.saveError'), 'error');
  }
};

  const handleConfirmResolveReclamation = async (e) => {
    e.preventDefault();
    if (!canUpdateReclamationStatus(resolvingReclamation)) return;
    const statusEl = document.getElementById('interventionStatus');
    const newStatus = statusEl ? statusEl.value : 'Fait';

    const authorFullName = `${currentUser.firstName || ''} ${currentUser.name}`.trim();
    const newPassage = {
      date: new Date().toISOString(),
      status: newStatus,
      details: resolutionText,
      author: authorFullName
    };

    try {
      const recRef = doc(db, "reclamations", resolvingReclamation.firestoreId);
      const updatedPassages = [newPassage, ...(resolvingReclamation.passages || [])];
      await updateDoc(recRef, {
        status: newStatus === 'Fait' ? 'Fait' : 'À faire',
        passages: updatedPassages
      });
      setResolvingReclamation(null);
      setResolutionText('');
    } catch (e) {
      console.error('Erreur résolution réclamation :', e);
      showFeedbackToast(t('complaints.resolveError'), 'error');
    }
  };

  const handleSaveEditSignalement = async (e) => {
    e.preventDefault();
    if (!canUpdateReclamation(editingSignalement)) return;
    if (editingSignalement.hasRdv && (!editingSignalement.rdvDate || !editingSignalement.rdvTime)) {
      showFeedbackToast(t('complaints.appointmentDateTimeRequired'), 'error');
      return;
    }
    const oldTeamIds = reclamationTeamIds(editingSignalement);
    const changingTeams = oldTeamIds.length !== editReclamationTeamIds.length
      || oldTeamIds.some(teamId => !editReclamationTeamIds.includes(teamId));
    if (changingTeams && (!canTransferReclamation(editingSignalement)
      || editReclamationTeamIds.length < 1 || editReclamationTeamIds.length > 5
      || editReclamationTeamIds.some(teamId => !activeProjectTeams.some(team => team.firestoreId === teamId)))) {
      showFeedbackToast('Sélectionnez entre une et cinq équipes actives autorisées.', 'error');
      return;
    }
    try {
      const recRef = doc(db, "reclamations", editingSignalement.firestoreId);
      const changes = {
        observation: editSignalementText.trim(),
        hasRdv: Boolean(editingSignalement.hasRdv),
        rdvDate: editingSignalement.hasRdv ? editingSignalement.rdvDate : '',
        rdvTime: editingSignalement.hasRdv ? editingSignalement.rdvTime : ''
      };
      if (changingTeams) {
        await runTransaction(db, async transaction => {
          const snapshot = await transaction.get(recRef);
          if (!snapshot.exists()
            || JSON.stringify(reclamationTeamIds(snapshot.data()).sort()) !== JSON.stringify([...oldTeamIds].sort())) {
            throw new Error("L'affectation a changé. Fermez la fenêtre et réessayez.");
          }
          transaction.update(recRef, {
            ...changes,
            teamId: editReclamationTeamIds[0],
            targetTeamIds: editReclamationTeamIds,
            scopeType: 'team',
          });
        });
      } else {
        await updateDoc(recRef, changes);
      }
      setEditingSignalement(null);
      setEditSignalementText('');
    } catch (e) {
      console.error('Erreur modification réclamation :', e);
      showFeedbackToast(e.message?.startsWith("L'affectation a changé")
        ? e.message : t('complaints.updateError'), 'error');
    }
  };

  const handleArchiveReclamation = async (item) => {
    if (!isAdmin || !item?.firestoreId) return;
    if (!(await askConfirm({
      title: t('confirmActions.archiveComplaintTitle'),
      body: t('confirmActions.archiveComplaintBody'),
      confirmLabel: t('confirmActions.archiveComplaintConfirm'),
    }))) return;
    try {
      await updateDoc(doc(db, "reclamations", item.firestoreId), {
        archivedAt: new Date().toISOString(),
        archivedBy: `${currentUser?.firstName || ''} ${currentUser?.name || ''}`.trim()
      });
    } catch (e) { console.error(e); }
  };

  const handleRestoreReclamation = async (item) => {
    if (!isAdmin || !item?.firestoreId) return;
    try {
      await updateDoc(doc(db, "reclamations", item.firestoreId), {
        archivedAt: null,
        archivedBy: null,
        isArchived: false
      });
    } catch (e) { console.error(e); }
  };

  const equipmentContext = useMemo(() => {
    // Prêt : autres chantiers actifs du compte dans la même entreprise (le serveur revérifie tout).
    const companyOf = project => String(project?.companyId || project?.billingCompanyId || '').trim();
    const activeCompany = companyOf(activeChantierObj);
    const codeOf = project => String(project.code || project.firestoreId || '').trim().toUpperCase();
    const lendTargets = activeCompany ? myApprovedChantiers
      .filter(project => companyOf(project) === activeCompany && codeOf(project) !== myProjectCode
        && String(project.status || '').toLowerCase() !== 'archived')
      .map(project => ({ code: codeOf(project), name: String(project.name || '').trim() || codeOf(project) })) : [];
    const names = new Map(myApprovedChantiers.map(project => [codeOf(project), String(project.name || '').trim()]));
    return {
      canManageAll: Boolean(isAdmin || hasEquipmentManagementCapability),
      isAdmin: Boolean(isAdmin),
      isTeamLead: Boolean(isTeamLead),
      teamId: activeTeamId || null,
      uid: authenticatedUserId || null,
      lendTargets,
      projectName: code => names.get(code) || code,
    };
  }, [isAdmin, hasEquipmentManagementCapability, isTeamLead, activeTeamId, authenticatedUserId, activeChantierObj, myApprovedChantiers, myProjectCode]);

  const equipmentActor = () => ({
    uid: String(authUserUid || '').trim(),
    name: `${currentUser?.firstName || ''} ${currentUser?.name || ''}`.trim(),
  });
  const reportEquipmentFailure = error => {
    console.error("Erreur outillage :", error);
    showFeedbackToast(t(error?.code === 'permission-denied' ? 'tools.toast.denied' : 'tools.toast.failed'), 'error');
  };
  const equipmentTargetLabel = target => {
    if (target.kind === EQUIPMENT_HOLDERS.DEPOT) return t('tools.holder.depot');
    if (target.kind === EQUIPMENT_HOLDERS.TEAM) return t('tools.holder.team', { name: target.label });
    return target.label;
  };
  const normalizeEquipmentTarget = target => {
    if (!target || target.kind === EQUIPMENT_HOLDERS.DEPOT) return { kind: EQUIPMENT_HOLDERS.DEPOT };
    if (target.kind === EQUIPMENT_HOLDERS.TEAM) {
      const team = activeProjectTeams.find(item => item.firestoreId === target.teamId);
      return { kind: EQUIPMENT_HOLDERS.TEAM, teamId: target.teamId, label: team?.name || target.label };
    }
    return { kind: EQUIPMENT_HOLDERS.MEMBER, uid: target.uid, teamId: target.teamId || null, label: target.label };
  };
  const writeEquipmentEvents = async writes => {
    const results = await Promise.allSettled(writes.map(({ unit, fields, event }) =>
      updateDoc(doc(db, "equipment", unit.id), { ...fields, notes: arrayUnion(event) })
    ));
    const failures = results.filter(result => result.status === 'rejected').map(result => result.reason);
    return { done: results.length - failures.length, failures };
  };

  const handleEquipmentAssign = async (units, rawTarget, note) => {
    if (!currentUser || !myProjectCode) return false;
    const target = normalizeEquipmentTarget(rawTarget);
    const now = new Date();
    const actor = equipmentActor();
    const toLabel = equipmentTargetLabel(target);
    const returned = target.kind === EQUIPMENT_HOLDERS.DEPOT;
    const writes = units
      .filter(unit => canAssignTool(unit, equipmentContext) && !sameEquipmentHolder(unit.holder, target))
      .map(unit => {
        const from = equipmentHolderLabel(t, unit.holder);
        const text = returned ? t('tools.event.returned', { from }) : t('tools.event.assigned', { from, to: toLabel });
        return {
          unit,
          fields: equipmentAssignmentFields(target, unit.condition, now),
          event: buildEquipmentEvent({
            type: returned ? EQUIPMENT_EVENTS.RETURNED : EQUIPMENT_EVENTS.ASSIGNED,
            actor, now, from, to: returned ? null : toLabel, note,
            text: note ? `${text} — ${note}` : text,
          }),
        };
      });
    if (writes.length === 0) {
      showFeedbackToast(t('tools.toast.nothingToDo'), 'info');
      return true;
    }
    const { done, failures } = await writeEquipmentEvents(writes);
    const summary = returned
      ? t('tools.toast.returned', { count: done })
      : t('tools.toast.assigned', { count: done, to: toLabel });
    if (failures.length > 0 && done === 0) {
      reportEquipmentFailure(failures[0]);
      return false;
    }
    if (failures.length > 0) {
      console.error("Erreur outillage :", failures);
      showFeedbackToast(t('tools.toast.partial', { done, total: writes.length }), 'error');
    } else {
      showFeedbackToast(summary, 'success');
    }
    return failures.length === 0;
  };

  const handleEquipmentCondition = async (unit, condition, note) => {
    if (!canReportTool(unit, equipmentContext) || condition === unit.condition) return false;
    const now = new Date();
    const conditionLabel = t(`tools.condition.${condition}`);
    const text = t('tools.event.condition', { condition: conditionLabel });
    const { failures } = await writeEquipmentEvents([{
      unit,
      fields: equipmentConditionFields(unit, condition, now),
      event: buildEquipmentEvent({
        type: EQUIPMENT_EVENTS.CONDITION, actor: equipmentActor(), now, condition, note,
        text: note ? `${text} — ${note}` : text,
      }),
    }]);
    if (failures.length > 0) {
      reportEquipmentFailure(failures[0]);
      return false;
    }
    showFeedbackToast(t(condition === EQUIPMENT_CONDITIONS.OK ? 'tools.toast.resolved' : 'tools.toast.reported'), 'success');
    return true;
  };

  const handleEquipmentNote = async (unit, text) => {
    if (!(canAssignTool(unit, equipmentContext) || canEditTool(unit, equipmentContext)) || !text) return false;
    const now = new Date();
    const { failures } = await writeEquipmentEvents([{
      unit,
      fields: { updatedAt: now.toISOString() },
      event: buildEquipmentEvent({ type: EQUIPMENT_EVENTS.NOTE, actor: equipmentActor(), now, note: text, text }),
    }]);
    if (failures.length > 0) {
      reportEquipmentFailure(failures[0]);
      return false;
    }
    showFeedbackToast(t('tools.toast.noteAdded'), 'success');
    return true;
  };

  const handleEquipmentCreate = async draft => {
    if (!canCreateTool(equipmentContext) || !myProjectCode || !currentUser) return false;
    const actor = equipmentActor();
    if (!actor.uid) return false;
    const now = new Date();
    const target = normalizeEquipmentTarget(draft.target);
    const toLabel = equipmentTargetLabel(target);
    try {
      await addDoc(collection(db, "equipment"), {
        id: draft.serial,
        name: draft.name,
        brand: draft.brand,
        category: draft.category,
        imageURL: draft.imageURL || '',
        projectCode: myProjectCode,
        createdByUid: actor.uid,
        createdAt: now.toISOString(),
        condition: EQUIPMENT_CONDITIONS.OK,
        ...equipmentAssignmentFields(target, EQUIPMENT_CONDITIONS.OK, now),
        notes: [buildEquipmentEvent({
          type: EQUIPMENT_EVENTS.CREATED, actor, now, to: toLabel, text: t('tools.event.created', { to: toLabel }),
        })],
      });
    } catch (error) {
      reportEquipmentFailure(error);
      return false;
    }
    showFeedbackToast(t('tools.toast.created'), 'success');
    return true;
  };

  const handleEquipmentAdminUpdate = async (unit, fields, type, successKey) => {
    if (!canEditTool(unit, equipmentContext)) return false;
    const now = new Date();
    const { failures } = await writeEquipmentEvents([{
      unit,
      fields: { ...fields, updatedAt: now.toISOString() },
      event: buildEquipmentEvent({ type, actor: equipmentActor(), now, text: t(`tools.event.${type}`) }),
    }]);
    if (failures.length > 0) {
      reportEquipmentFailure(failures[0]);
      return false;
    }
    showFeedbackToast(t(successKey), 'success');
    return true;
  };

  // Modification de fiche (une ou plusieurs unités) : seuls les champs réellement changés sont écrits et tracés.
  const handleEquipmentEdit = async (units, patch) => {
    if (!equipmentContext.isAdmin) return false;
    const now = new Date();
    const actor = equipmentActor();
    const writes = units
      .filter(unit => canEditTool(unit, equipmentContext))
      .map(unit => {
        const { fields, changes } = equipmentEditChanges(unit.tool, patch);
        if (changes.length === 0) return null;
        const text = t('tools.event.editedFields', {
          fields: changes.map(change => t(`tools.change.field.${change.field}`)).join(', '),
        });
        return {
          unit,
          fields: { ...fields, updatedAt: now.toISOString() },
          event: buildEquipmentEvent({ type: EQUIPMENT_EVENTS.EDITED, actor, now, text, changes }),
        };
      })
      .filter(Boolean);
    if (writes.length === 0) {
      showFeedbackToast(t('tools.toast.nothingChanged'), 'info');
      return true;
    }
    const { done, failures } = await writeEquipmentEvents(writes);
    if (failures.length > 0 && done === 0) {
      reportEquipmentFailure(failures[0]);
      return false;
    }
    if (failures.length > 0) {
      console.error("Erreur outillage :", failures);
      showFeedbackToast(t('tools.toast.partial', { done, total: writes.length }), 'error');
      return false;
    }
    showFeedbackToast(units.length === 1 ? t('tools.toast.saved') : t('tools.toast.bulkSaved', { count: done }), 'success');
    return true;
  };

  const handleEquipmentModelPhoto = async (group, imageURL) => {
    if (!equipmentContext.isAdmin || !myProjectCode) return false;
    try {
      await setDoc(doc(db, "equipment_models", equipmentModelDocId(myProjectCode, group.key)), {
        projectCode: myProjectCode,
        key: group.key,
        brand: String(group.brand || '').slice(0, 200),
        name: String(group.name || '').slice(0, 200),
        imageURL: imageURL || '',
        updatedAt: new Date().toISOString(),
        updatedBy: authenticatedUserId,
      });
      showFeedbackToast(t(imageURL ? 'tools.toast.modelPhotoSaved' : 'tools.toast.modelPhotoRemoved'), 'success');
      return true;
    } catch (error) {
      reportEquipmentFailure(error);
      return false;
    }
  };

  const LOAN_ERROR_KEYS = {
    'loan-active': 'tools.loan.errors.loanActive',
    'other-company': 'tools.loan.errors.otherCompany',
    'invalid-loan': 'tools.loan.errors.invalid',
    'not-tool-manager': 'tools.loan.errors.denied',
  };
  const handleEquipmentLoan = async (name, payload, successKey) => {
    try {
      await callProjectAdmin(name, payload);
      showFeedbackToast(t(successKey), 'success');
      return true;
    } catch (error) {
      console.error("Erreur prêt d'outillage :", error);
      showFeedbackToast(t(LOAN_ERROR_KEYS[error?.details?.reason] || 'tools.loan.errors.generic'), 'error');
      return false;
    }
  };

  const equipmentActions = {
    assign: handleEquipmentAssign,
    lend: (unit, { targetProjectCode, dueAt }) => handleEquipmentLoan('lendEquipment', {
      equipmentId: unit.id, targetProjectCode, ...(dueAt ? { dueAt } : {}),
    }, 'tools.loan.toast.lent'),
    returnLoan: unit => handleEquipmentLoan('returnEquipment', { equipmentId: unit.id }, 'tools.loan.toast.returned'),
    setCondition: handleEquipmentCondition,
    addNote: handleEquipmentNote,
    create: handleEquipmentCreate,
    edit: (unit, draft) => handleEquipmentEdit([unit], {
      brand: draft.brand, name: draft.name, serial: draft.serial, category: draft.category, photo: draft.imageURL || '',
    }),
    bulkEdit: handleEquipmentEdit,
    setModelPhoto: handleEquipmentModelPhoto,
    archive: unit => handleEquipmentAdminUpdate(unit, {
      archivedAt: new Date().toISOString(), archivedBy: String(authUserUid || '').trim(),
    }, EQUIPMENT_EVENTS.ARCHIVED, 'tools.toast.archived'),
    restore: unit => handleEquipmentAdminUpdate(unit, { archivedAt: null, archivedBy: null }, EQUIPMENT_EVENTS.RESTORED, 'tools.toast.restored'),
    notifyError: key => showFeedbackToast(t(key), 'error'),
  };

  const handleCreateRequest = async (e) => {
    e.preventDefault();
    const items = newRequestData.items.trim();
    const quantity = Number(newRequestData.quantity);
    if (!items || !myProjectCode || !currentUser) return;
    if (isTeamLead && !activeTeamId) return;
    if (!Number.isInteger(quantity) || quantity < 1) {
      showFeedbackToast(t('requests.invalidQuantity'), 'error');
      return;
    }

    try {
      const requesterFullName = `${currentUser.firstName || ''} ${currentUser.name}`.trim();
      const requesterUid = String(authUserUid).trim();
      if (!requesterUid) return;
      await addDoc(collection(db, "requests"), {
        ...newRequestData,
        items,
        quantity,
        projectCode: myProjectCode,
        teamId: activeTeamId || null,
        scopeType: activeTeamId ? 'team' : isAdmin ? 'project' : 'user',
        createdByUid: requesterUid,
        requesterUid,
        requester: requesterFullName,
        requesterId: legacyRequesterId(currentUser),
        status: 'En attente',
        createdAt: getTodayDateString(),
        receivedDate: null
      });

      setShowAddRequestModal(false);
      setNewRequestData({ items: '', quantity: 1, urgency: 'Normal', description: '', attachmentName: '', attachmentData: '' });
    } catch (e) {
      console.error("Erreur création demande matériel :", e);
      showFeedbackToast(t('requests.sendError'), 'error');
    }
  };

  const handleUpdateRequestStatus = async (firestoreId, newStatus) => {
    try {
      await updateDoc(doc(db, "requests", firestoreId), { status: newStatus });
    } catch (e) {
      console.error("Erreur modification statut demande :", e);
      showFeedbackToast(t('requests.updateStatusError'), 'error');
    }
  };

  const isRequestReceived = (request) => Boolean(request.receivedDate) || request.status === 'Reçu au dépôt';

  const handleMarkRequestReceived = async (request) => {
    if (!isAdmin || markingRequestReceivedId || !request.firestoreId || request.status !== 'Validé / Commandé' || isRequestReceived(request)) return;
    if (!request.requesterUid && (request.requesterId === undefined || request.requesterId === null)) {
      showFeedbackToast(t('requests.missingRequester'), 'error');
      return;
    }

    const receivedDate = getTodayDateString();
    setMarkingRequestReceivedId(request.firestoreId);
    try {
      await updateDoc(doc(db, "requests", request.firestoreId), { receivedDate });
      // Le demandeur est prévenu côté serveur (Cloud Function notifyRequestReceived).
    } catch (e) {
      console.error("Erreur enregistrement réception matériel :", e);
      showFeedbackToast(t('requests.saveReceivedError'), 'error');
    } finally {
      setMarkingRequestReceivedId(null);
    }
  };

  const handleDeleteRequest = async (firestoreId) => {
    if (!firestoreId) return;
    if (!(await askConfirm({
      title: t('confirmActions.deleteRequestTitle'),
      body: t('confirmActions.deleteRequestBody'),
      confirmLabel: t('confirmActions.deleteRequestConfirm'),
      danger: true,
    }))) return;
    try {
      await deleteDoc(doc(db, "requests", firestoreId));
    } catch (e) {
      console.error("Erreur suppression demande matériel :", e);
      showFeedbackToast(t('requests.deleteError'), 'error');
    }
  };

  const filteredRequests = useMemo(() => {
    if (!currentUser) return [];
    const owner = { uid: authUserUid, legacyId: legacyRequesterId(currentUser) };
    let list = isAdmin || isTeamLead
      ? projectRequests
      : projectRequests.filter(request => isOwnRequest(request, owner));

    if (requestStatusFilter === 'received') {
      list = list.filter(r => Boolean(r.receivedDate) || r.status === 'Reçu au dépôt');
    } else if (requestStatusFilter !== 'all') {
      list = list.filter(r => r.status === requestStatusFilter);
    }

    if (isAdmin && requestWorkerFilter !== 'all') {
      const worker = approvedUsers.find(user => user.firestoreId === requestWorkerFilter);
      const workerOwner = { uid: requestWorkerFilter, legacyId: legacyRequesterId(worker) };
      list = list.filter(r => isOwnRequest(r, workerOwner));
    }

    if (requestSearch.trim()) {
      const query = requestSearch.toLowerCase().trim();
      list = list.filter(r => [
        r.items,
        r.requester || r.userName,
        r.description,
        r.attachmentName,
        r.urgency,
        r.status
      ].some(value => String(value || '').toLowerCase().includes(query)));
    }

    return [...list].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  }, [projectRequests, currentUser, authUserUid, approvedUsers, isAdmin, isTeamLead, requestStatusFilter, requestWorkerFilter, requestSearch]);

  const filteredWorkers = useMemo(() => {
    const teamNames = new Map(activeProjectTeams.map(team => [team.firestoreId, team.name]));
    return projectRoster.filter(user => {
      const fullName = `${user.firstName || ''} ${user.name || ''}`.trim().toLocaleLowerCase('fr-FR');
      const matchesSearch = fullName.includes(workerSearch.trim().toLocaleLowerCase('fr-FR'));
      const matchesRole = workerRoleFilter === 'all'
        || getProjectMembershipRoleKey(user) === workerRoleFilter;
      const matchesSpecialty = projectSpecialtyFilter === 'all' || user.specialty === projectSpecialtyFilter;
      return matchesSearch && matchesRole && matchesSpecialty;
    }).sort((a, b) => {
      if (!a.teamId && b.teamId) return 1;
      if (a.teamId && !b.teamId) return -1;
      const teamOrder = String(teamNames.get(a.teamId) || a.teamId || '')
        .localeCompare(String(teamNames.get(b.teamId) || b.teamId || ''), 'fr');
      return teamOrder || `${a.name || ''} ${a.firstName || ''}`.localeCompare(`${b.name || ''} ${b.firstName || ''}`, 'fr');
    });
  }, [projectRoster, workerSearch, workerRoleFilter, projectSpecialtyFilter, activeProjectTeams]);

  const workerRoles = useMemo(() => (
    [...new Set(projectRoster.map(getProjectMembershipRoleKey).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, 'fr'))
  ), [projectRoster]);

  const handleOpenUserModal = (userToEdit) => {
    const standardRoles = [...APPROVAL_ROLES.map(role => role.value), 'Employé', 'Intérimaire', 'Apprenti'];
    const currentRole = userToEdit.role || 'Employé';
    const isStandard = standardRoles.includes(currentRole);

    setUserModalData({ 
      firestoreId: userToEdit.firestoreId, 
      name: userToEdit.name || '', 
      firstName: userToEdit.firstName || '',
      phone: userToEdit.phone || '', 
      sharePhone: userToEdit.sharePhone ?? true,
      role: isStandard ? currentRole : 'Autre',
      customRole: isStandard ? '' : currentRole,
      password: userToEdit.password || '', 
      photoURL: userToEdit.photoURL || '',
      restModeEnabled: userToEdit.restModeEnabled ?? true,
      canViewPlanning: userToEdit.canViewPlanning ?? true,
      canViewRequests: userToEdit.canViewRequests ?? true,
      canViewReclamations: userToEdit.canViewReclamations ?? true,
      canViewWorkers: userToEdit.canViewWorkers ?? true,
      canViewTools: userToEdit.canViewTools ?? true,
      canViewPointage: userToEdit.canViewPointage ?? true,
      canAddReclamation: userToEdit.canAddReclamation ?? false,
      notifTabs: userToEdit.notifTabs || {
        planning: true,
        requests: true,
        reclamations: true,
        workers: true,
        tools: true,
        pointage: true
      }
    });
    setShowUserModal(true);
  };

  const handleSaveUserModal = async (e) => {
    e.preventDefault();
    if (!userModalData.firestoreId || !currentUser) return;

    const canEditMemberPermissions = isAdmin && userModalData.firestoreId !== authenticatedUserId;
    const finalRole = userModalData.role === 'Autre' ? userModalData.customRole.trim() : userModalData.role;
    if (canEditMemberPermissions && !isAllowedProfileRole(finalRole)) {
      showFeedbackToast(t('accounts.invalidProfileRole'), 'error');
      return;
    }

    try {
      const updatePayload = {
        name: userModalData.name,
        firstName: userModalData.firstName,
        sharePhone: userModalData.sharePhone,
        photoURL: userModalData.photoURL || '',
        restModeEnabled: userModalData.restModeEnabled,
        notifTabs: userModalData.notifTabs
      };

      if (canEditMemberPermissions) {
        updatePayload.role = finalRole;
        updatePayload.canViewPlanning = userModalData.canViewPlanning;
        updatePayload.canViewRequests = userModalData.canViewRequests;
        updatePayload.canViewReclamations = userModalData.canViewReclamations;
        updatePayload.canViewWorkers = userModalData.canViewWorkers;
        updatePayload.canViewTools = userModalData.canViewTools;
        updatePayload.canViewPointage = userModalData.canViewPointage;
        updatePayload.canAddReclamation = userModalData.canAddReclamation;
      }

      const profileUid = String(userModalData.firestoreId).trim();
      const profileBatch = writeBatch(db);
      profileBatch.update(doc(db, "users", profileUid), updatePayload);
      profileBatch.set(doc(db, "userPrivateContacts", profileUid), {
        phone: userModalData.phone.trim(),
        updatedAt: serverTimestamp(),
      }, { merge: true });
      await profileBatch.commit();
      const newPwd = (userModalData.password || '').trim();
      if (newPwd && userModalData.firestoreId === currentUser.firestoreId && authUser) {
        try {
          await updatePassword(authUser, newPwd);
        } catch (pwdErr) {
          console.error('Erreur changement mot de passe :', pwdErr);
          if (pwdErr.code === 'auth/requires-recent-login') {
            showFeedbackToast(t('accounts.reauthenticateForPassword'), 'error');
          } else {
            showFeedbackToast(t('accounts.passwordChangeFailed'), 'error');
          }
        }
      }
      if (userModalData.firestoreId === currentUser.firestoreId) {
        setCurrentUser(prev => ({ ...prev, ...updatePayload }));
      }
      setShowUserModal(false);
    } catch (e) { console.error(e); }
  };
  

  const handleDeleteUser = async (userObj) => {
    if (!isAdmin || !userObj || !myProjectCode) return;
    const targetUid = String(userObj.uid || userObj.firestoreId || '').trim();
    const currentUid = String(currentUser?.uid || currentUser?.firestoreId || '').trim();
    if (!targetUid || targetUid === currentUid) return;

    const targets = membershipsToRevoke({ uid: targetUid }, memberships, myProjectCode);
    if (targets.length === 0) {
      showFeedbackToast(t('accounts.membershipMissing'), 'error');
      return;
    }
    const memberName = `${userObj.firstName || ''} ${userObj.name || ''}`.trim();
    if (!(await askConfirm({
      title: t('confirmActions.removeMemberTitle', { name: memberName }),
      body: t('accounts.removeMemberConfirm', { name: memberName }),
      confirmLabel: t('confirmActions.removeMemberConfirm'),
      danger: true,
    }))) return;

    const removalEvent = {
      removedAt: new Date().toISOString(),
      removedBy: currentUid,
      removedByName: `${currentUser?.firstName || ''} ${currentUser?.name || ''}`.trim()
    };
    const results = await Promise.allSettled(targets.map(membership =>
      updateDoc(doc(db, "chantier_members", membership.firestoreId), {
        status: 'revoked',
        ...removalEvent,
        removedHistory: [...(Array.isArray(membership.removedHistory) ? membership.removedHistory : []), removalEvent]
      })
    ));
    const failure = results.find(result => result.status === 'rejected');
    if (failure) {
      console.error("Erreur révocation de l'accès au chantier :", failure.reason);
      showFeedbackToast(t('accounts.removeMembershipFailed'), 'error');
      return;
    }
    showFeedbackToast(t('accounts.memberRemoved', { name: memberName }), 'success');
  };

  const resetProjectTeamDraft = () => {
    setNewProjectTeamName('');
    setNewProjectTeamSpecialty('');
    setNewProjectTeamZone('');
    setNewProjectTeamLeadId('');
    setNewProjectTeamMemberIds([]);
    setProjectTeamMemberSearch('');
  };

  const closeCreateProjectTeamModal = () => {
    if (isCreatingProjectTeam) return;
    setShowCreateProjectTeamModal(false);
    resetProjectTeamDraft();
  };

  const handleCreateProjectTeam = async (event) => {
    event.preventDefault();
    const name = newProjectTeamName.trim();
    const specialty = newProjectTeamSpecialty.trim();
    const zone = newProjectTeamZone.trim();
    const createdByUid = String(authUserUid).trim();
    if (!isAdmin || !myProjectCode || !name || !createdByUid || isCreatingProjectTeam) return;
    if (!billingAllows(BILLING_ACTIONS.CREATE_TEAM, countActiveTeams(projectTeams, myProjectCode))) return;
    const newLeadMembership = memberships.find(record => record.firestoreId === newProjectTeamLeadId);
    if (newProjectTeamLeadId
      && String(newLeadMembership?.terrainRole || '').trim().toLowerCase() !== 'chef_equipe'
      && !billingAllows(BILLING_ACTIONS.ASSIGN_TEAM_LEAD, countTeamLeads(memberships, myProjectCode))) return;

    const selectedMembershipIds = [...new Set([
      ...newProjectTeamMemberIds,
      newProjectTeamLeadId,
    ].filter(Boolean))];
    const assignments = selectedMembershipIds.map(membershipId => {
      const member = approvedProjectTeamCandidates.find(candidate => candidate.membershipId === membershipId);
      const membership = memberships.find(record => record.firestoreId === membershipId);
      if (!member || !membership
        || membershipId !== canonicalMembershipId(membership.userUid, myProjectCode)
        || String(membership.projectCode || '').trim().toUpperCase() !== String(myProjectCode).trim().toUpperCase()
        || String(membership.status || '').trim().toLowerCase() !== 'approved'
        || String(membership.chantierRole || '').trim().toLowerCase() === 'admin') {
        return null;
      }
      return { member, membership };
    });

    if (assignments.some(assignment => !assignment)) {
      showFeedbackToast(t('accounts.memberListChanged'), 'error');
      return;
    }

    setIsCreatingProjectTeam(true);
    try {
      // Création côté serveur : quota d'équipes et de chefs, équipe et affectations dans une transaction.
      await callProjectAdmin('createProjectTeam', {
        projectCode: myProjectCode,
        name,
        specialty,
        zone,
        leadMembershipId: newProjectTeamLeadId || '',
        memberIds: assignments.map(({ membership }) => membership.firestoreId),
      });
      setShowCreateProjectTeamModal(false);
      resetProjectTeamDraft();
    } catch (error) {
      console.error("Erreur création équipe :", error);
      if (handleBillingError(error)) {
        setShowCreateProjectTeamModal(false);
      } else {
        showFeedbackToast(t(error?.details?.reason === 'member-list-changed'
          ? 'accounts.memberListChanged'
          : 'accounts.teamCreateFailed'), 'error');
      }
    } finally {
      setIsCreatingProjectTeam(false);
    }
  };

  const handleRenameProjectTeam = async (event, team) => {
    event.preventDefault();
    const name = renamingProjectTeamName.trim();
    if (!isAdmin || !team?.firestoreId || !name
      || String(team.projectCode || '').trim().toUpperCase() !== String(myProjectCode || '').trim().toUpperCase()) return;

    try {
      await updateDoc(doc(db, PROJECT_TEAM_COLLECTION, team.firestoreId), {
        name,
        updatedAt: new Date().toISOString(),
      });
      setRenamingProjectTeamId(null);
      setRenamingProjectTeamName('');
    } catch (error) {
      console.error("Erreur renommage équipe :", error);
      showFeedbackToast(t('accounts.teamRenameFailed'), 'error');
    }
  };

  const handleUpdateMembershipTeam = async (membership, teamId, terrainRole) => {
    const projectCode = String(myProjectCode || '').trim().toUpperCase();
    const normalizedTeamId = String(teamId || '').trim();
    const normalizedRole = String(terrainRole || '').trim().toLowerCase();
    // Le rattachement à une équipe ne concerne que les rôles terrain : direction de chantier et
    // bureau / coordination sont enregistrés sans équipe (teamId remis à null au changement de rôle).
    const effectiveTeamId = isFieldWorkerRole(normalizedRole) ? normalizedTeamId : '';
    const validTeam = !effectiveTeamId || projectTeams.some(team =>
      team.firestoreId === effectiveTeamId
      && String(team.projectCode || '').trim().toUpperCase() === projectCode
    );
    if (
      !isAdmin
      || !membership?.firestoreId
      || membership.firestoreId !== canonicalMembershipId(membership.userUid, projectCode)
      || String(membership.projectCode || '').trim().toUpperCase() !== projectCode
      || String(membership.status || '').trim().toLowerCase() !== 'approved'
      || String(membership.chantierRole || '').trim().toLowerCase() === 'admin'
      || !TERRAIN_ROLES.includes(normalizedRole)
      || !validTeam
    ) return;
    if (!isTerrainRoleAllowed(activeBillingPlanId, normalizedRole)) {
      openBillingLimit(BILLING_ACTIONS.ASSIGN_PRO_ROLE);
      return;
    }
    const becomesTeamLead = normalizedRole === 'chef_equipe'
      && String(membership.terrainRole || '').trim().toLowerCase() !== 'chef_equipe';
    if (becomesTeamLead
      && !billingAllows(BILLING_ACTIONS.ASSIGN_TEAM_LEAD, countTeamLeads(memberships, projectCode))) return;

    try {
      // En Essentiel, nommer un chef d'équipe passe par le serveur (quota) ; le reste est une écriture
      // directe que les règles Firestore limitent aux rôles de la formule.
      if (becomesTeamLead && activeBillingPlanId === BILLING_PLAN_IDS.ESSENTIEL) {
        await callProjectAdmin('updateMemberAssignment', {
          membershipId: membership.firestoreId,
          teamId: effectiveTeamId || null,
          terrainRole: normalizedRole,
        });
      } else {
        await updateDoc(doc(db, "chantier_members", membership.firestoreId), {
          teamId: effectiveTeamId || null,
          terrainRole: normalizedRole,
        });
      }
    } catch (error) {
      console.error("Erreur affectation équipe / rôle :", error);
      if (!handleBillingError(error)) showFeedbackToast(t('accounts.teamAssignmentFailed'), 'error');
    }
  };

  // Archivage : Cloud Functions (le statut n'est jamais écrit par le navigateur).
  const confirmArchiveDialog = async () => {
    if (!archiveDialog || archiveBusy) return;
    setArchiveBusy(true);
    try {
      if (archiveDialog.kind === 'project') {
        await callProjectAdmin('setChantierArchived', { projectCode: myProjectCode, archived: archiveDialog.archived });
        showFeedbackToast(t(archiveDialog.archived ? 'billing.archive.done' : 'billing.archive.undone'), 'success');
      } else {
        await callProjectAdmin('archiveProjectTeam', { teamId: archiveDialog.team.firestoreId });
        showFeedbackToast(t('billing.teamArchive.done'), 'success');
      }
      setArchiveDialog(null);
    } catch (error) {
      console.error('Erreur archivage :', error);
      setArchiveDialog(null);
      if (!handleBillingError(error, archiveDialog.kind === 'project' ? 'unarchiveProject' : undefined)) {
        showFeedbackToast(t(archiveDialog.kind === 'project' ? 'billing.archive.failed' : 'billing.teamArchive.failed'), 'error');
      }
    } finally {
      setArchiveBusy(false);
    }
  };

  const handleUpdateMembershipCapabilities = async (membership, updates) => {
    const projectCode = String(myProjectCode || '').trim().toUpperCase();
    const uid = String(membership?.userUid || '').trim();
    if (
      !isAdmin
      || !membership?.firestoreId
      || membership.firestoreId !== canonicalMembershipId(uid, projectCode)
      || String(membership.projectCode || '').trim().toUpperCase() !== projectCode
      || String(membership.status || '').trim().toLowerCase() !== 'approved'
      || String(membership.chantierRole || '').trim().toLowerCase() === 'admin'
    ) return;

    const payload = {};
    if (typeof updates.canManageEquipment === 'boolean') {
      payload.canManageEquipment = updates.canManageEquipment;
    }
    if (typeof updates.canDispatchReclamations === 'boolean') {
      payload.canDispatchReclamations = updates.canDispatchReclamations;
      if (!updates.canDispatchReclamations) payload.allowedTeamIds = [];
    }
    if (Array.isArray(updates.allowedTeamIds)) {
      const validTeamIds = new Set(activeProjectTeams.map(team => team.firestoreId));
      payload.allowedTeamIds = [...new Set(updates.allowedTeamIds
        .map(teamId => String(teamId || '').trim())
        .filter(teamId => validTeamIds.has(teamId)))];
    }
    if (Object.keys(payload).length === 0) return false;

    const nextDispatch = payload.canDispatchReclamations ?? (membership.canDispatchReclamations === true);
    const nextTeamIds = payload.allowedTeamIds
      ?? (Array.isArray(membership.allowedTeamIds) ? membership.allowedTeamIds : []);
    if (nextDispatch && nextTeamIds.length === 0) {
      showFeedbackToast(t('accounts.dispatchTeamsRequired'), 'error');
      return false;
    }

    try {
      await updateDoc(doc(db, "chantier_members", membership.firestoreId), payload);
      return true;
    } catch (error) {
      console.error("Erreur mise à jour des capacités du membre :", error);
      showFeedbackToast(t('accounts.capabilitiesUpdateFailed'), 'error');
      return false;
    }
  };

  const getDispatchDraft = (membership) => dispatchDraft[membership.firestoreId] || {
    enabled: membership.canDispatchReclamations === true,
    teamIds: Array.isArray(membership.allowedTeamIds) ? membership.allowedTeamIds : [],
    dirty: false,
  };

  const updateDispatchDraft = (membership, changes) => {
    setDispatchDraft(current => ({
      ...current,
      [membership.firestoreId]: { ...getDispatchDraft(membership), ...changes, dirty: true },
    }));
  };

  const handleSaveDispatchDraft = async (membership) => {
    const draft = getDispatchDraft(membership);
    const saved = await handleUpdateMembershipCapabilities(membership, draft.enabled
      ? { canDispatchReclamations: true, allowedTeamIds: draft.teamIds }
      : { canDispatchReclamations: false });
    if (saved) {
      setDispatchDraft(current => {
        const { [membership.firestoreId]: _saved, ...rest } = current;
        return rest;
      });
    }
  };

  // Demande d'un compte déjà validé : salarié (place comptée) ou mission (sans place), décidé dans
  // AccessDecisionSheet. Le serveur recompte les places et vérifie les droits sur chaque chantier.
  const handleApproveMembership = async (membership, decision = EMPTY_DECISION) => {
    if (!isAdmin || !membership?.firestoreId ||
      String(membership.projectCode || '').trim().toUpperCase() !== String(myProjectCode || '').trim().toUpperCase() ||
      String(membership.status || '').trim().toLowerCase() !== 'pending') return;
    if (membership.firestoreId !== canonicalMembershipId(membership.userUid, membership.projectCode)) {
      showFeedbackToast(t('accounts.membershipNeedsMigration'), 'error');
      return;
    }
    if (decisionErrors(decision).length) return;
    // Places de la formule (Essentiel : 5 salariés en plus de l'administrateur, 3 missions en cours),
    // recomptées par le serveur.
    if (!billingAllowsDecision(decision)) return;
    setAccessBusy(true);
    try {
      await callProjectAdmin('approveMember', decisionPayload(membership.firestoreId, decision));
      setAccessDecisionFor(null);
      showFeedbackToast(t(decision.type === 'permanent' ? 'access.approvedEmployee' : 'access.approvedMission'), 'success');
    } catch (e) {
      console.error("Erreur approbation de la demande d'accès :", e);
      if (!handleBillingError(e)) showFeedbackToast(t('accounts.approveFailed'), 'error');
    } finally {
      setAccessBusy(false);
    }
  };

  const billingAllowsDecision = decision => (decision.type === 'permanent'
    ? billingAllows(BILLING_ACTIONS.ADD_MEMBER, countApprovedMembers(memberships, myProjectCode))
    : billingAllows(BILLING_ACTIONS.ADD_MISSION, countActiveMissions(memberships, myProjectCode)));

  // Intérimaire / externe : ajout ou transfert vers un autre chantier administré, clôture, passage salarié.
  const runMissionAction = async (name, payload, successKey) => {
    setAccessBusy(true);
    try {
      await callProjectAdmin(name, payload);
      setMissionFor(null);
      showFeedbackToast(t(successKey), 'success');
    } catch (e) {
      console.error(`Erreur ${name} :`, e);
      if (!handleBillingError(e)) showFeedbackToast(t('access.actionFailed'), 'error');
    } finally {
      setAccessBusy(false);
    }
  };

  const handleAssignMission = (membership, { targetProjectCode, mode, endAt }) => runMissionAction(
    'assignInterim', { membershipId: membership.firestoreId, targetProjectCode, mode, endAt },
    mode === 'transfer' ? 'access.transferred' : 'access.added',
  );

  const handleEndMission = async membership => {
    const confirmed = await askConfirm({
      title: t('access.endMissionConfirmTitle'),
      body: t('access.endMissionConfirmBody'),
      confirmLabel: t('access.endMission'),
      danger: true,
    });
    if (confirmed) await runMissionAction('endMission', { membershipId: membership.firestoreId }, 'access.missionEnded');
  };

  const handlePromoteToEmployee = async membership => {
    if (!billingAllows(BILLING_ACTIONS.ADD_MEMBER, countApprovedMembers(memberships, myProjectCode))) return;
    await runMissionAction('promoteToEmployee', { membershipId: membership.firestoreId }, 'access.promoted');
  };

  const handleRejectMembership = async (membership) => {
    if (!isAdmin || !membership?.firestoreId ||
      String(membership.projectCode || '').trim().toUpperCase() !== String(myProjectCode || '').trim().toUpperCase() ||
      String(membership.status || '').trim().toLowerCase() !== 'pending') return;
    try {
      await updateDoc(doc(db, "chantier_members", membership.firestoreId), {
        status: 'rejected',
        rejectedAt: new Date().toISOString(),
        rejectedBy: String(currentUser?.uid || currentUser?.firestoreId || '').trim()
      });
    } catch (e) {
      console.error("Erreur refus de la demande d'accès :", e);
      showFeedbackToast(t('accounts.rejectFailed'), 'error');
    }
  };

  const handleOpenApproveModal = (user, membership = null) => {
    setUserToApprove(user);
    setMembershipToApprove(membership);
    setApproveDecision(EMPTY_DECISION);
    setApproveDecisionSubmitted(false);
    setSelectedRoleToAssign('Compagnon');
    setApprovePermissions({
      ...approvalAccessPreset('Compagnon'),
      notifTabs: {
        planning: true,
        requests: true,
        reclamations: true,
        workers: true,
        tools: true,
        pointage: true
      }
    });
    setShowApproveModal(true);
  };

  const handleConfirmApprove = async (e) => {
    e.preventDefault();
    if (!isAdmin || !userToApprove?.firestoreId ||
      String(userToApprove.status || '').trim().toLowerCase() !== 'pending') return;
    if (!membershipToApprove) {
      showFeedbackToast(t('accounts.canonicalMembershipRequired'), 'error');
      return;
    }

    const finalRole = selectedRoleToAssign;
    if (!APPROVAL_ROLES.some(role => role.value === finalRole) || !isAllowedProfileRole(finalRole)) {
      showFeedbackToast(t('accounts.invalidProfileRole'), 'error');
      return;
    }

    setApproveDecisionSubmitted(true);
    if (decisionErrors(approveDecision).length) return;
    // Salarié : place de membre ; mission : plafond de missions en cours (Essentiel).
    if (!billingAllowsDecision(approveDecision)) return;

    try {
      const activeProjectCode = String(myProjectCode || '').trim().toUpperCase();

      // Profil du nouveau compte, validé et écrit par la Cloud Function approveMember avec l'adhésion.
      const profile = {
        role: finalRole,
        canViewPlanning: approvePermissions.canViewPlanning,
        canViewRequests: approvePermissions.canViewRequests,
        canViewReclamations: approvePermissions.canViewReclamations,
        canViewWorkers: approvePermissions.canViewWorkers,
        canViewTools: approvePermissions.canViewTools,
        canViewPointage: approvePermissions.canViewPointage,
        canAddReclamation: approvePermissions.canAddReclamation,
        notifTabs: approvePermissions.notifTabs,
        canAddRequest: userToApprove.canAddRequest === true
      };

      const profileProjectCode = String(userToApprove.projectCode || '').trim().toUpperCase();
      const profileActiveCode = String(userToApprove.activeChantierCode || userToApprove.projectCode || '').trim().toUpperCase();
      if (!activeProjectCode || profileProjectCode !== activeProjectCode || profileActiveCode !== activeProjectCode) {
        showFeedbackToast(t('accounts.requestNoLongerPending'), 'error');
        return;
      }

      if (membershipToApprove) {
        const userUid = String(userToApprove.uid || userToApprove.firestoreId).trim();
        const membershipUid = String(membershipToApprove.userUid || '').trim();
        if (
          !membershipToApprove.firestoreId ||
          userUid !== membershipUid ||
          String(membershipToApprove.projectCode || '').trim().toUpperCase() !== activeProjectCode ||
          String(membershipToApprove.status || '').trim().toLowerCase() !== 'pending'
        ) {
          showFeedbackToast(t('accounts.requestNoLongerPending'), 'error');
          return;
        }
        if (membershipToApprove.firestoreId !== canonicalMembershipId(userUid, activeProjectCode)) {
          showFeedbackToast(t('accounts.membershipNeedsMigration'), 'error');
          return;
        }

      }

      await callProjectAdmin('approveMember', decisionPayload(membershipToApprove.firestoreId, approveDecision, profile));
      setShowApproveModal(false);
      setUserToApprove(null);
      setMembershipToApprove(null);
    } catch (e) {
      console.error("Erreur approbation :", e);
      if (!handleBillingError(e)) showFeedbackToast(t('accounts.approveFailed'), 'error');
    }
  };

  const handleRejectAccount = async (user, membership = null) => {
    const firestoreId = user?.firestoreId;
    if (!isAdmin || !firestoreId ||
      String(user.status || '').trim().toLowerCase() !== 'pending') return;

    try {
      const userUid = String(user.uid || firestoreId).trim();
      const activeProjectCode = String(myProjectCode || '').trim().toUpperCase();
      if (!membership) {
        const userProjectCodes = [
          user.projectCode,
          user.activeChantierCode,
          user.adminProjectCode
        ].map(code => String(code || '').trim().toUpperCase()).filter(Boolean);
        if (!userProjectCodes.includes(activeProjectCode)) {
          showFeedbackToast(t('accounts.memberNotPending'), 'error');
          return;
        }
        await deleteDoc(doc(db, "users", firestoreId));
        return;
      }

      if (
        !membership.firestoreId ||
        String(membership.userUid || '').trim() !== userUid ||
        String(membership.projectCode || '').trim().toUpperCase() !== activeProjectCode ||
        String(membership.status || '').trim().toLowerCase() !== 'pending'
      ) {
        showFeedbackToast(t('accounts.requestNoLongerPending'), 'error');
        return;
      }

      const rejectionBatch = writeBatch(db);
      rejectionBatch.delete(doc(db, "users", firestoreId));
      rejectionBatch.update(doc(db, "chantier_members", membership.firestoreId), {
        status: 'rejected',
        rejectedAt: new Date().toISOString(),
        rejectedBy: String(currentUser?.uid || currentUser?.firestoreId || '').trim()
      });
      await rejectionBatch.commit();
    } catch (error) {
      console.error("Erreur lors du refus du compte :", error);
      showFeedbackToast(t('accounts.rejectFailed'), 'error');
    }
  };

  const handleRequestPhoneNumber = async (worker) => {
    if (!currentUser || !myProjectCode) return;
    const myId = currentUser.userIdNum || currentUser.id;
    const workerId = worker.userIdNum || worker.id;
    const requesterUid = String(currentUser.uid || currentUser.firestoreId || '').trim();
    const targetUid = String(worker.uid || worker.firestoreId || '').trim();
    if (!requesterUid || !targetUid || requesterUid === targetUid) return;

    try {
      const requesterFullName = `${currentUser.firstName || ''} ${currentUser.name}`.trim();
      const requestRef = doc(
        db,
        "phoneRequests",
        phoneRequestDocumentId(myProjectCode, requesterUid, targetUid)
      );
      const existingRequest = await getDoc(requestRef);
      if (existingRequest.exists()) {
        if (existingRequest.data().status === 'refused') {
          await updateDoc(requestRef, { status: 'pending' });
          showFeedbackToast(t('workers.phoneRequestSent', { name: worker.name || worker.firstName || '' }), 'success');
        } else {
          showFeedbackToast(t('workers.phoneRequestAlreadySent'));
        }
        return;
      }

      await setDoc(requestRef, {
        projectCode: myProjectCode,
        requesterId: myId,
        requesterUid,
        requesterName: requesterFullName,
        targetUserId: workerId,
        targetUid,
        targetUserName: worker.name,
        status: 'pending',
        createdAt: serverTimestamp()
      });
      showFeedbackToast(t('workers.phoneRequestSent', { name: worker.name || worker.firstName || '' }), 'success');
    } catch (err) {
      reportFirebaseError('Impossible de demander l’accès à ce numéro', err);
    }
  };

  const handleAnswerPhoneRequest = async (requestId, accept) => {
    try {
      await updateDoc(doc(db, "phoneRequests", requestId), {
        status: accept ? 'accepted' : 'refused'
      });
    } catch (err) {
      console.error(err);
    }
  };

  const hasAccessToPhone = (worker) => {
    if (!currentUser) return false;
    const workerUid = String(worker.uid || worker.firestoreId || '').trim();
    const currentUid = String(currentUser.uid || currentUser.firestoreId || '').trim();
    if (isAdmin || (workerUid && workerUid === currentUid)) return true;
    if (worker.sharePhone !== false) return true;

    const acceptedReq = phoneRequests.find(req => 
      req.targetUid === workerUid
      && req.requesterUid === currentUid
      && req.status === 'accepted'
    );

    return !!acceptedReq;
  };

  const handleMultipleFilesChange = (e, updatePlanData = setNewPlanData) => {
    const selectedFiles = Array.from(e.target.files || []);
    if (selectedFiles.length === 0) return;

    let processedFiles = [];
    let loadedCount = 0;
    const acceptedFiles = selectedFiles.filter(file => {
      if (file.size <= 600 * 1024) return true;
      showFeedbackToast(t('common.fileTooLarge', { name: file.name }), 'error');
      return false;
    });

    if (acceptedFiles.length === 0) return;

    acceptedFiles.forEach((file) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (reader.result) {
          processedFiles.push({ name: file.name, data: reader.result });
          loadedCount++;
          if (loadedCount === acceptedFiles.length) {
            updatePlanData(prev => ({ ...prev, files: [...(prev.files || []), ...processedFiles] }));
          }
        }
      };
      reader.onerror = () => {
        console.error(`Erreur de lecture du fichier "${file.name}" :`, reader.error);
        showFeedbackToast(t('common.fileReadError', { name: file.name }), 'error');
        loadedCount++;
        if (loadedCount === acceptedFiles.length && processedFiles.length > 0) {
          updatePlanData(prev => ({ ...prev, files: [...(prev.files || []), ...processedFiles] }));
        }
      };
      reader.readAsDataURL(file);
    });
  };

 const buildPendingSmsText = (listeDemandes) => {
  const enAttente = (listeDemandes || []).filter(
    (req) => (req.status || 'En attente') === 'En attente'
  );

  if (enAttente.length === 0) {
    return '';
  }

  const lignes = enAttente.map((req) => {
    const demandeur = req.requester || req.userName || req.name || 'Compagnon';
    const materiel =
      req.items ||
      req.material ||
      req.materiel ||
      req.fourniture ||
      req.item ||
      req.label ||
      req.title ||
      req.designation ||
      'Non précisé';
    const quantite = req.quantity ?? req.quantite ?? req.qty ?? 1;
    const urgent =
      req.urgency === 'Urgent' || req.urgency === 'Critique'
        ? ` [${req.urgency.toUpperCase()}]`
        : '';
    const detail = req.description ? ` (${req.description})` : '';

    return `- ${demandeur} : ${materiel} — Qté : ${quantite}${urgent}${detail}`;
  });

  return [
    'Bonjour, voici les demandes de matériel en attente :',
    ...lignes,
  ].join('\n');
};

  const handleDownloadSinglePdf = (fileObj) => {
    if (!fileObj.data) return;
    
    try {
      // 1. Découpage du bloc data URI pour récupérer le type et les données brutes
      const arr = fileObj.data.split(',');
      const mime = arr[0].match(/:(.*?);/)[1] || 'application/pdf';
      const bstr = atob(arr[1]);
      let n = bstr.length;
      const u8arr = new Uint8Array(n);
      while (n--) {
        u8arr[n] = bstr.charCodeAt(n);
      }
      
      // 2. Création d'un Blob propre compatible avec iOS
      const blob = new Blob([u8arr], { type: mime });
      const blobUrl = URL.createObjectURL(blob);

      // 3. Sur iPhone (Safari PWA), ouvrir dans un nouvel onglet force l'affichage du lecteur PDF natif d'iOS
      const pdfWindow = window.open(blobUrl, '_blank');
      
      if (!pdfWindow) {
        // Fallback si le popup est bloqué : téléchargement direct via lien temporaire
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = fileObj.name || 'document.pdf';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      }
    } catch (e) {
      console.error("Erreur ouverture PDF sur mobile :", e);
      // Fallback de secours ultime
      const link = document.createElement('a');
      link.href = fileObj.data;
      link.download = fileObj.name || 'document.pdf';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  };

  const handleOpenEditPlan = (plan) => {
    const targetUserIds = planSelectedIds(plan);
    setEditingPlan({
      ...JSON.parse(JSON.stringify(plan)),
      targetUserIds,
      files: Array.isArray(plan.files) ? plan.files : [],
      tasksList: Array.isArray(plan.tasksList) && plan.tasksList.length > 0
        ? plan.tasksList.map((task, index) => ({ ...task, reminderTaskId: task.reminderTaskId || `legacy-${index}` }))
        : [{ reminderTaskId: 'legacy-0', slotType: plan.slotType || PLAN_SLOT_TYPES.FULL_DAY, timeLabel: plan.timeLabel || fallbackPlanTimeLabel(workSchedule, plan.date), title: plan.title || '', description: plan.description || '' }]
    });
  };

  // « Dupliquer » : formulaire de création pré-rempli (diffusion, compagnons, tâches, catégories),
  // daté du prochain jour travaillé et modifiable avant validation. Rien n'est écrit avant l'envoi.
  const handleDuplicatePlan = (plan) => {
    if (!canCreatePlans || !canManagePlan(plan, planManagementContext)) return;
    const date = nextPlanDate(plan.date || getTodayDateString(), day => isWorkingDay(day, workSchedule));
    const draft = planDuplicateDraft(plan, {
      date,
      availableIds: approvedProjectMembers.map(member => member.userIdNum || member.id).filter(Boolean),
    });
    const { droppedRecipients, ...data } = draft;
    setPlanningAssigneeSearch('');
    setNewPlanData({
      ...data,
      teamId: isTeamLead ? activeTeamId : data.teamId,
      tasksList: retimePlanTasks(data.tasksList, workSchedule, plan.date, date),
    });
    setShowAddPlanModal(true);
    if (droppedRecipients > 0) showFeedbackToast(t('planning.duplicate.dropped', { count: droppedRecipients }), 'info');
  };

  // Créneau par défaut d'une nouvelle tâche : le matin, ou la journée complète s'il n'y a pas de matin ce jour-là.
  const defaultPlanTask = (date, slotType = PLAN_SLOT_TYPES.MORNING) => {
    const timeLabel = planSlotLabel(workSchedule, date, slotType);
    return timeLabel
      ? { slotType, timeLabel }
      : { slotType: PLAN_SLOT_TYPES.FULL_DAY, timeLabel: fallbackPlanTimeLabel(workSchedule, date) };
  };

  const saveWorkSchedule = async (schedule) => {
    if (!isAdmin || !myProjectCode || !authUserUid) throw new Error('Not allowed to edit the site schedule');
    await updateDoc(doc(db, 'chantiers', myProjectCode), {
      workSchedule: schedule ?? deleteField(),
      workScheduleUpdatedAt: serverTimestamp(),
      workScheduleUpdatedBy: authUserUid,
    });
  };

  // Entrée par code : intérim d'office pour ce chantier (Cloud Function, champ fermé aux écritures directes).
  const saveEntryPolicy = async autoInterim => {
    if (!isAdmin || !myProjectCode) return;
    try {
      await callProjectAdmin('setChantierEntryPolicy', { projectCode: myProjectCode, autoInterim });
    } catch (e) {
      console.error('Erreur politique d\'entrée :', e);
      showFeedbackToast(t('access.actionFailed'), 'error');
    }
  };

  // Transfert d'un outil (vue multi-chantiers) : Cloud Function, contrôles de périmètre côté serveur.
  const handleTransferTool = async (row, target, keepAssignee = false) => {
    setTransferBusyId(row.id);
    try {
      const result = await callProjectAdmin('transferEquipment', target === DEPOT_SCOPE
        ? { equipmentId: row.id, toDepot: true }
        : { equipmentId: row.id, targetProjectCode: target, ...(keepAssignee ? { keepAssignee: true } : {}) });
      // keepAssignee refusé par le serveur (personne non membre validé du chantier cible) : affectation remise à zéro.
      showFeedbackToast(t(keepAssignee && !result?.keptAssignee ? 'dataScope.transferredReset' : 'dataScope.transferred'), 'success');
    } catch (e) {
      console.error('Erreur transfert outil :', e);
      showFeedbackToast(t('dataScope.transferFailed'), 'error');
    } finally {
      setTransferBusyId('');
    }
  };

  // Création sur un autre chantier : bascule, puis réouverture du formulaire (brouillon conservé).
  const switchChantierAndReopen = async (code, tab, reopen) => {
    await handleSwitchChantier(code);
    setActiveTab(tab);
    reopen();
  };

  const planManagementContext = { isAdmin, isTeamLead, teamId: activeTeamId, uid: String(authUserUid || '').trim() };

  const handleDeletePlan = async (plan) => {
    if (!canManagePlan(plan, planManagementContext)) return;
    try {
      const ids = plan.sourcePlanIds || [plan.firestoreId];
      if (ids.length > 500) throw new Error('Trop de feuilles pour une suppression atomique.');
      const batch = writeBatch(db);
      ids.filter(Boolean).forEach(id => batch.delete(doc(db, 'plans', id)));
      await batch.commit();
    } catch (error) {
      console.error('Erreur suppression du planning :', error);
      showFeedbackToast('Impossible de supprimer les feuilles du groupe.', 'error');
    }
  };

  const visiblePlans = useMemo(() => {
    if (!currentUser) return [];
    const myId = currentUser.userIdNum || currentUser.id;
    const planTargets = plan => Array.isArray(plan.targetUserIds)
      ? plan.targetUserIds
      : plan.targetUserId == null ? [] : [plan.targetUserId];
    const isAssignedTo = (plan, userId) => planTargets(plan).some(target =>
      target === 'all' || String(target) === String(userId)
    );
    
    let list = projectPlans;
    if (!isAdmin && !canViewAllPlanning) {
      list = filterProjectPlansForUser(projectPlans, {
        projectCode: myProjectCode,
        userId: myId,
        teamId: activeTeamId,
        isTeamLead,
      });
    } else if (selectedWorkerFilter !== 'all') {
      list = projectPlans.filter(plan => isAssignedTo(plan, selectedWorkerFilter));
    }

    if ((isAdmin || canViewAllPlanning) && planningTeamFilter !== 'all') {
      const teamMemberIds = approvedProjectMembers
        .filter(member => member.teamId === planningTeamFilter)
        .map(member => member.userIdNum || member.id)
        .filter(userId => userId != null);
      list = filterProjectPlansForTeam(list, {
        projectCode: myProjectCode,
        teamId: planningTeamFilter,
        memberUserIds: teamMemberIds,
      });
    }

    list = list.filter(p => p.date && sameIsoWeek(p.date, { year: selectedYear, week: selectedWeek }));

    if (selectedDayOfWeek !== null) {
      list = list.filter(p => {
        const d = parseDateOnly(p.date);
        let dayNum = d.getUTCDay();
        if (dayNum === 0) dayNum = 7;
        return dayNum.toString() === selectedDayOfWeek.toString();
      });
    }

    return list;
  }, [
    projectPlans,
    currentUser,
    isAdmin,
    canViewAllPlanning,
    isTeamLead,
    activeTeamId,
    selectedWorkerFilter,
    planningTeamFilter,
    approvedProjectMembers,
    myProjectCode,
    selectedWeek,
    selectedYear,
    selectedDayOfWeek
  ]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setAuthError('');
    if (!firebaseReady || !auth || !db) {
      setAuthError(firebaseError || 'auth.errors.notReady');
      return;
    }
    try {
      const userCredential = await signInWithEmailAndPassword(auth, loginEmail.trim(), loginPassword);
      const authUser = userCredential.user;

      const userDocRef = doc(db, "users", authUser.uid);
      const userSnap = await getDoc(userDocRef);

      if (!userSnap.exists()) {
        setAuthError('auth.errors.profileMissing');
        return;
      }

      const userData = userSnap.data();

      if (userData.status === 'pending' && userData.role !== 'admin') {
        setAuthMode('pending');
        await signOut(auth);
        return;
      }

      writeLocalStorage('loginTimestamp', Date.now().toString());
      writeLocalStorage('batirplus_has_account', 'true');
      setShowVitrine(false);
      
      setCurrentUser({
        ...userData,
        uid: authUser.uid,
        email: authUser.email || '',
        firestoreId: userSnap.id,
        activeChantierCode: userData.activeChantierCode || userData.projectCode || userData.adminProjectCode
      });
      setActiveTab('dashboard');
    } catch (error) {
      console.error(error);
      if (error.code === 'auth/user-not-found' || error.code === 'auth/wrong-password' || error.code === 'auth/invalid-credential') {
        setAuthError('auth.errors.invalidCredentials');
      } else if (error.code === 'auth/firebase-app-check-token-is-invalid' || String(error.code || '').startsWith('appcheck/')) {
        setAuthError('auth.appCheckBlocked');
      } else {
        setAuthError('auth.errors.loginFailed');
      }
    }
  };

  const handleForgotPassword = async () => {
    if (!firebaseReady || !auth) {
      setAuthError(firebaseError || 'auth.errors.notReady');
      return;
    }
    if (!loginEmail.trim()) {
      setAuthError('auth.errors.emailFirst');
      return;
    }
    setAuthError('');
    try {
      await sendPasswordResetEmail(auth, loginEmail.trim());
      setResetSent(true);
    } catch (error) {
      console.error(error);
      if (error.code === 'auth/user-not-found') {
        setAuthError('auth.errors.resetUnknownEmail');
      } else if (error.code === 'auth/invalid-email') {
        setAuthError('auth.errors.invalidEmail');
      } else {
        setAuthError('auth.errors.resetFailed');
      }
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setAuthError('');

    if (!firebaseReady || !auth || !db) {
      setAuthError(firebaseError || 'auth.errors.signupNotReady');
      return;
    }

    const isCreateMode = registrationType === 'create';
    if (!regName || !regFirstName || !regEmail || !regPhone || !regPassword) {
      setAuthError('auth.errors.missingFields');
      return;
    }
    if (!regAcceptTerms) {
      setAuthError('auth.termsRequired');
      return;
    }

    const assignedProjectCode = isCreateMode
      ? generateChantierCode()
      : normalizeProjectCode(regProjectCode);

    if (!assignedProjectCode) {
      setAuthError('auth.errors.invalidProjectCode');
      return;
    }

    let authUser = null;
    let registrationCommitted = false;
    try {
      removeLocalStorage('loginTimestamp');
      const userCredential = await createUserWithEmailAndPassword(
        auth,
        regEmail.trim(),
        regPassword
      );
      authUser = userCredential.user;
      const userIdNum = Date.now();
      const cleanFirstName = regFirstName.trim();
      const cleanLastName = regName.trim();
      const fullName = `${cleanFirstName} ${cleanLastName}`.trim();
      const registeredAt = new Date().toISOString();
      const membershipId = canonicalMembershipId(authUser.uid, assignedProjectCode);

      const newUser = {
        uid: authUser.uid,
        firestoreId: authUser.uid,
        id: userIdNum,
        userIdNum,
        name: cleanLastName,
        firstName: cleanFirstName,
        sharePhone: regSharePhone,
        language,
        ...(isCreateMode ? { createdProjectCode: assignedProjectCode, onboarding: { status: 'pending' } } : {}),
        role: isCreateMode ? 'Admin' : 'Employé',
        team: isCreateMode ? 'Direction' : 'Ouvriers',
        status: isCreateMode ? 'approved' : 'pending',
        projectCode: assignedProjectCode,
        activeChantierCode: assignedProjectCode,
        canCreateChantiers: isCreateMode,
        accountTier: isCreateMode ? 'creator' : 'member',
        createdChantiersCount: isCreateMode ? 1 : 0,
        joinedAt: registeredAt.split('T')[0],
        restModeEnabled: true,
        canViewPlanning: isCreateMode,
        canViewRequests: isCreateMode,
        canViewReclamations: isCreateMode,
        canViewWorkers: isCreateMode,
        canViewTools: isCreateMode,
        canViewPointage: isCreateMode,
        canAddReclamation: isCreateMode ? true : false,
        canAddRequest: isCreateMode,
        notifTabs: {
          planning: isCreateMode,
          requests: isCreateMode,
          reclamations: isCreateMode,
          workers: isCreateMode,
          tools: isCreateMode,
          pointage: isCreateMode
        }
      };

      const registrationBatch = writeBatch(db);
      registrationBatch.set(doc(db, "users", authUser.uid), newUser);
      registrationBatch.set(doc(db, "userPrivateContacts", authUser.uid), {
        phone: regPhone.trim(),
        updatedAt: serverTimestamp(),
      });
      registrationBatch.set(doc(db, "userPrivateEmails", authUser.uid), {
        email: regEmail.toLowerCase().trim(),
      });

      if (isCreateMode) {
        registrationBatch.set(doc(db, "chantiers", assignedProjectCode), {
          code: assignedProjectCode,
          name: `Chantier de ${fullName}`,
          createdBy: authUser.uid,
          createdByUid: authUser.uid,
          createdAt: registeredAt,
          status: 'active',
          // Toujours Essentiel à la création : Pro vient de l'abonnement Stripe (règles Firestore).
          billingPlan: BILLING_PLAN_IDS.ESSENTIEL,
        });
      }

      registrationBatch.set(doc(db, "chantier_members", membershipId), {
        userUid: authUser.uid,
        userIdNum,
        userName: fullName,
        firstName: cleanFirstName,
        name: cleanLastName,
        projectCode: assignedProjectCode,
        chantierRole: isCreateMode ? 'admin' : 'member',
         ...(isCreateMode
           ? buildProjectMembershipFields()
           : { specialty: 'intervenant' }),
        status: isCreateMode ? 'approved' : 'pending',
        approvedAt: isCreateMode ? registeredAt : null,
        requestedAt: registeredAt,
        requestedBy: authUser.uid
      });
      await registrationBatch.commit();
      registrationCommitted = true;
      writeLocalStorage('batirplus_has_account', 'true');
      setShowVitrine(false);
      if (isCreateMode) {
        writeLocalStorage('loginTimestamp', Date.now().toString());
        setAuthError('');
        setCurrentUser({ ...newUser, email: authUser.email || '' });
        setActiveTab('dashboard');
        setLoadingUser(false);
        // L'accueil (/onboarding) suit : parcours solo ou entreprise et 1er chantier. L'abonnement se
        // choisit ensuite dans l'application (modale Abonnement ouverte à la fin de l'accueil).
      } else {
        await signOut(auth);
        setCurrentUser(null);
        setAuthMode('pending');
      }
    } catch (error) {
      console.error(error);
      if (authUser && !registrationCommitted) {
        try {
          await deleteUser(authUser);
        } catch (cleanupError) {
          console.error("Erreur suppression du compte Auth après échec de l'inscription :", cleanupError);
          try {
            await signOut(auth);
          } catch (signOutError) {
            console.error("Erreur déconnexion après échec du nettoyage Auth :", signOutError);
          }
          setAuthError('auth.errors.signupCleanupFailed');
          return;
        }
      }

      if (error.code === 'auth/email-already-in-use') {
        setAuthError('auth.errors.emailInUse');
      } else if (error.code === 'auth/weak-password') {
        setAuthError('auth.errors.weakPassword');
      } else if (error.code === 'permission-denied') {
        setAuthError(isCreateMode ? 'auth.errors.createDenied' : 'auth.errors.joinDenied');
      } else {
        setAuthError('auth.errors.signupFailed');
      }
    }
  };

  const handleLogout = async () => {
    if (logoutInProgressRef.current) return;
    logoutInProgressRef.current = true;
    let notifications;
    let cleanedUserId;
    try {
      if (auth?.currentUser) {
        notifications = await import('./utils/notifications');
        const userId = auth.currentUser.uid;
        await notifications.preparerDeconnexionNotifications(userId);
        cleanedUserId = userId;
        await signOut(auth);
      }
      removeLocalStorage('loginTimestamp');
      setCurrentUser(null);
      setShowVitrine(false);
      setAuthMode('login');
      setLoginEmail('');
      setLoginPassword('');
      setResetSent(false);
    } catch (error) {
      reportFirebaseError("Impossible de fermer complètement la session", error);
      showFeedbackToast(t('auth.errors.logoutFailed'), 'error');
    } finally {
      notifications?.terminerDeconnexionNotifications();
      logoutInProgressRef.current = false;
    }
    if (cleanedUserId && auth?.currentUser?.uid === cleanedUserId) {
      try {
        await notifications.synchroniserNotificationsSession(cleanedUserId);
      } catch (error) {
        console.error("Impossible de rétablir les notifications après l'échec de déconnexion :", error);
        showFeedbackToast(t('auth.errors.logoutNotificationsFailed'), 'error');
      }
    }
  };

  if (loadingUser) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto"></div>
          <p className="text-xs text-slate-400 font-medium">Chargement de votre session BÂTIR+ PRO...</p>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    if (showVitrine) {
      return (
        <Vitrine
          onOpenAuth={(mode, type) => {
            pushAppPath(LOGIN_PATH);
            setAuthMode(mode);
            if (type === 'create' || type === 'join') setRegistrationType(type);
            setAuthError('');
            setShowVitrine(false);
          }}
        />
      );
    }

    return (
      <AuthScreen
        t={t}
        mode={authMode}
        onSelectMode={mode => {
          setAuthMode(mode);
          setAuthError('');
          if (mode === 'login') setResetSent(false);
        }}
        error={authError ? t(authError) : ''}
        resetSent={resetSent}
        login={{
          email: loginEmail,
          onEmail: setLoginEmail,
          password: loginPassword,
          onPassword: setLoginPassword,
          showPassword: showLoginPassword,
          onTogglePassword: () => setShowLoginPassword(value => !value),
          onSubmit: handleLogin,
          onForgot: handleForgotPassword,
        }}
        register={{
          type: registrationType,
          onType: type => { setRegistrationType(type); setAuthError(''); },
          projectCode: regProjectCode,
          onProjectCode: setRegProjectCode,
          lastName: regName,
          onLastName: setRegName,
          firstName: regFirstName,
          onFirstName: setRegFirstName,
          email: regEmail,
          onEmail: setRegEmail,
          phone: regPhone,
          onPhone: setRegPhone,
          sharePhone: regSharePhone,
          onSharePhone: setRegSharePhone,
          password: regPassword,
          onPassword: setRegPassword,
          showPassword: showRegPassword,
          onTogglePassword: () => setShowRegPassword(value => !value),
          acceptTerms: regAcceptTerms,
          onAcceptTerms: setRegAcceptTerms,
          onSubmit: handleRegister,
        }}
        onOpenLegal={openLegalDocument}
        onBackToLogin={() => { setAuthMode('login'); setAuthError(''); }}
        onOpenLanding={() => { pushAppPath(HOME_PATH); setShowVitrine(true); }}
      />
    );
  }

  // Grille du planning : mêmes données que la liste (aucune lecture ajoutée), lignes limitées au rôle.
  const planningGridActive = planningView === 'grid' && activeTab === 'planning';
  const planningScopedPlans = planningGridActive
    ? (isAdmin || canViewAllPlanning
      ? projectPlans
      : filterProjectPlansForUser(projectPlans, {
        projectCode: myProjectCode,
        userId: currentUser?.userIdNum || currentUser?.id,
        teamId: activeTeamId,
        isTeamLead,
      }))
    : [];
  const planningAbsences = planningGridActive ? absencesFromPointages(projectPointages) : new Map();
  const planningMatrix = planningGridActive
    ? buildPlanningMatrix({
      plans: planningScopedPlans.filter(plan => plan.date && sameIsoWeek(plan.date, { year: selectedYear, week: selectedWeek })),
      members: scopeMatrixMembers(approvedProjectMembers, {
        isAdmin,
        canViewAll: canViewAllPlanning,
        isTeamLead,
        teamId: activeTeamId,
        selfUid: authUserUid,
        selfId: currentUser?.userIdNum || currentUser?.id,
        teamFilter: isAdmin || canViewAllPlanning ? planningTeamFilter : 'all',
      }),
      dates: currentWeekDays.map(day => day.dateStr),
      teamNames: Object.fromEntries(activeProjectTeams.map(team => [team.firestoreId, team.name])),
      absences: planningAbsences,
      isWorkingDay: date => isWorkingDay(date, workSchedule),
      showSaturday: planningMatrixSaturday,
      filter: planningMatrixFilter,
      labels: { noTeam: t('planning.matrix.noTeam'), unknownTeam: t('planning.team') },
    })
    : null;
  const canCreatePlans = isAdmin || Boolean(isTeamLead && activeTeamId);
  // Case vide → création pré-remplie (membre + jour) ; case remplie → édition si autorisée, sinon la liste du jour.
  const openMatrixCreate = (row, date) => {
    if (!canCreatePlans) return;
    const memberId = Number(row.key);
    setPlanningAssigneeSearch('');
    setNewPlanData(prev => ({
      ...prev,
      duplicatedFrom: '',
      files: prev.duplicatedFrom ? [] : prev.files,
      date,
      teamId: isTeamLead ? activeTeamId : (row.teamId || ''),
      targetUserId: memberId,
      targetUserIds: [memberId],
      tasksList: [{ ...defaultPlanTask(date, PLAN_SLOT_TYPES.FULL_DAY), title: '', description: '' }],
    }));
    setShowAddPlanModal(true);
  };
  const openMatrixTask = (task, row, date) => {
    const [plan] = groupPlanningAssignments([task.plan], isAdmin || canViewAllPlanning ? projectPlans : [task.plan]);
    if (plan && canManagePlan(plan, planManagementContext)) {
      handleOpenEditPlan(plan);
      return;
    }
    showPlanningListFor(date, row);
  };
  // Liste du jour (ou de la semaine) concernée, filtrée sur le membre quand le rôle permet ce filtre.
  const showPlanningListFor = (date, row, wholeWeek = false) => {
    const week = isoWeekOf(date);
    if (week) {
      setSelectedYear(week.year);
      setSelectedWeek(week.week);
    }
    setSelectedDayOfWeek(wholeWeek ? null : isoWeekday(date));
    if ((isAdmin || canViewAllPlanning) && row?.key) setSelectedWorkerFilter(row.key);
    setPlanningMemberRow(null);
    setPlanningView('list');
  };
  // Détail d'une case (« +N ») : les feuilles de la case, rendues comme dans la vue Liste. Une feuille
  // partagée garde « Pour : … » avec tous ses destinataires ; la case, elle, reste celle du membre.
  const renderPlanningCellDetail = ({ tasks, close }) => {
    const seenPlans = new Set();
    const cellPlans = tasks.flatMap(task => {
      const key = task.plan?.assignmentGroupId || task.plan?.firestoreId;
      if (!task.plan || seenPlans.has(key)) return [];
      seenPlans.add(key);
      return groupPlanningAssignments([task.plan], isAdmin || canViewAllPlanning ? projectPlans : [task.plan]);
    });
    return (
      <div className="space-y-4">
        {cellPlans.map(plan => (
          <PlanningPlanCard
            key={plan.firestoreId || plan.assignmentGroupId}
            t={t}
            plan={plan}
            stacked
            isToday={plan.date === today}
            dateLabel={formatDateFr}
            slotLabel={translatePlanSlot}
            fallbackTimeLabel={date => fallbackPlanTimeLabel(workSchedule, date)}
            canManage={canManagePlan(plan, planManagementContext)}
            onOpenPdf={handleDownloadSinglePdf}
            onEdit={item => { close(); handleOpenEditPlan(item); }}
            onDuplicate={canCreatePlans ? item => { close(); handleDuplicatePlan(item); } : undefined}
            onDelete={item => { close(); handleDeletePlan(item); }}
          />
        ))}
      </div>
    );
  };
  const planningMemberData = planningGridActive && planningMemberRow
    ? memberWeeklyAssignments({
      plans: planningScopedPlans,
      memberKey: planningMemberRow.key,
      absences: planningAbsences,
      isWorkingDay: date => isWorkingDay(date, workSchedule),
    })
    : null;
  const planningIsCurrentWeek = (() => {
    const current = isoWeekOf(today);
    return current.year === selectedYear && current.week === selectedWeek;
  })();

  // Navigation du header : onglets prioritaires (toujours visibles) puis secondaires (« Plus » sous 1536px).
  const headerNavItems = [
    { tab: 'dashboard', label: t('nav.home'), Icon: Home, primary: true, activeClass: 'text-slate-900', visible: true, group: 'home' },
    { tab: 'planning', label: t('nav.planning'), Icon: CalendarIcon, primary: true, activeClass: 'text-cyan-700', visible: hasAccess('planning') },
    { tab: 'reclamations', label: t('nav.complaints'), Icon: AlertTriangle, primary: true, activeClass: 'text-red-700', visible: hasAccess('reclamations') },
    { tab: 'requests', label: t('nav.material'), Icon: ClipboardList, primary: true, activeClass: 'text-amber-700', visible: hasAccess('requests') },
    { tab: 'pointage', label: t('nav.attendance'), Icon: Clock, primary: true, badge: pointageBadge, activeClass: 'text-blue-700', visible: hasAccess('pointage') },
    { tab: 'workers', label: t('nav.workers'), Icon: Users, activeClass: 'text-emerald-700', visible: hasAccess('workers') },
    { tab: 'tools', label: t('nav.tools'), Icon: Wrench, activeClass: 'text-indigo-700', visible: hasAccess('tools') },
    { tab: 'documents', label: t('nav.documents'), Icon: FolderOpen, activeClass: 'text-amber-700', visible: hasAccess('documents') },
    { tab: 'security', label: t('nav.security'), Icon: Shield, activeClass: 'text-amber-700', visible: hasAccess('security'), badge: pendingSecurityTalkSignatureCount },
    { tab: 'accounts', label: t('nav.accounts'), Icon: Shield, activeClass: 'text-purple-700', visible: isAdmin, badge: pendingUsers.length, group: 'management' },
    { tab: 'company', label: t('nav.companyProject'), Icon: Briefcase, activeClass: 'text-indigo-700', visible: canOpenCompanyPage({ isAdmin, isCompanyAdmin, companyId: billingCompanyId }), group: 'management' },
    { tab: 'rehab', label: 'Réhab', Icon: Layers, activeClass: 'text-slate-900', visible: rehabEnabled },
  ].filter(item => item.visible);
  // Ordinateur : les modules autorisés passent dans la barre latérale (rien d'autre que l'accueil → pas de barre).
  const showSidebar = headerNavItems.length > 1;
  // Activité récente = notifications déjà chargées et filtrées (mêmes données que la cloche).
  const openDashboardActivity = async (notification) => {
    await markNotificationsAsRead([notification]);
    if (headerNavItems.some(item => item.tab === notification.tabName)) navigateToTab(notification.tabName);
  };

  const activeProjectCode = activeChantierObj?.code || myProjectCode;
  // Partage ciblé des documents : membres approuvés du chantier actif.
  const documentMembers = projectMembershipRecords
    .filter(membership => membership.status === 'approved' && membership.projectCode === myProjectCode && membership.userUid)
    .map(membership => ({
      uid: membership.userUid,
      name: `${membership.firstName || ''} ${membership.name || ''}`.trim() || membership.userName || membership.userUid,
    }))
    .sort((left, right) => left.name.localeCompare(right.name));
  const headerProject = hasProjectAccess
    ? {
        name: activeChantierObj?.name || activeChantierObj?.code || myProjectCode || 'CHANTIER',
        canCreate: canCreateChantiers,
        createLocked: projectCreationLocked,
        archived: activeProjectArchived,
        list: myApprovedChantiers.map(c => ({
          code: c.code, name: c.name || c.code, isCurrent: c.code === activeProjectCode, archived: isArchivedProject(c),
        })),
        onSwitch: handleSwitchChantier,
        onCreate: () => {
          if (!canCreateChantiers) setShowCreatorUpgradeModal(true);
          else if (projectCreationLocked) openBillingLimit(BILLING_ACTIONS.CREATE_PROJECT, BILLING_PLANS[newChantierPlanId].maxActiveProjects);
          else setShowCreateChantierModal(true);
        },
        onJoin: () => setShowJoinChantierModal(true),
      }
    : null;

  if (showOnboarding) {
    return (
      <Suspense fallback={<FullPageSkeleton />}>
        <Onboarding
          t={t}
          user={currentUser}
          project={activeChantierObj}
          company={billingCompany}
          callFunction={callProjectAdmin}
          onStarted={result => setCurrentUser(previous => previous && ({
            ...previous,
            companyId: result.companyId,
            companyRole: 'company_admin',
            onboarding: { ...(previous.onboarding || {}), status: result.status, path: result.scope === 'company' ? 'company' : 'solo' },
          }))}
          onFinished={({ path } = {}) => {
            setCurrentUser(previous => previous && ({ ...previous, onboarding: { ...(previous.onboarding || {}), status: 'completed' } }));
            setActiveTab('dashboard');
            showFeedbackToast(t('onboarding.done'), 'success');
            // Choix de l'abonnement : modale ouverte une fois, refermable ; ensuite menu « Abonnement ».
            if (path) openBillingPanel({ highlight: BILLING_PLAN_IDS.PRO, welcome: true });
          }}
          onLogout={handleLogout}
        />
      </Suspense>
    );
  }

  if (showCompanyView || companyViewPending) {
    return (
      <Suspense fallback={<FullPageSkeleton />}>
        {companyViewPending ? <FullPageSkeleton /> : (
          <CompanyWorkspace
            t={t}
            locale={dateLocale}
            company={billingCompany}
            callFunction={callProjectAdmin}
            onOpenChantier={openCompanyChantier}
            onBack={closeCompanyView}
            onOpenBilling={canManageBilling ? () => { closeCompanyView(); openBillingPanel(); } : null}
          />
        )}
      </Suspense>
    );
  }

  return (
    <div className="min-h-screen overflow-x-clip bg-slate-100 text-slate-800 flex flex-col font-sans dark:bg-white dark:text-slate-900">
      <AppHeader
        t={t}
        navItems={headerNavItems}
        sidebar={showSidebar}
        activeTab={activeTab}
        onNavigate={navigateToTab}
        project={headerProject}
        plan={activeBillingPlanId ? {
          id: activeBillingPlanId,
          // Seulement sur un chantier payé par l'entreprise de l'utilisateur (le sien ou rattaché).
          onUpgrade: canManageBilling && canUpgradeToPro(activeBillingPlanId) && (
            String(activeChantierObj?.createdByUid || '').trim() === authUserUid
            || (billingCompanyId && String(activeChantierObj?.billingCompanyId || '').trim() === billingCompanyId)
          )
            ? () => openBillingPanel({ highlight: BILLING_PLAN_IDS.PRO })
            : null,
        } : null}
        chat={{
          visible: hasProjectAccess,
          unread: chatUnreadCount,
          ariaLabel: chatUnreadCount > 0
            ? `${t('nav.chat')}, ${t('chat.unreadMessages', { count: chatUnreadCount })}`
            : t('nav.chat'),
        }}
        phoneRequests={{
          count: myIncomingPhoneRequests.length,
          label: `Demande tél (${myIncomingPhoneRequests.length})`,
          onOpen: () => setShowPhoneRequestModal(true),
        }}
        notifications={{
          unread: unreadNotifCount,
          open: showNotifPanel,
          onToggle: () => setShowNotifPanel(open => !open),
          panel: (
              <div
                id="notification-popover"
                className="absolute right-0 top-full z-50 mt-2 w-80 max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:bg-white animate-fadeIn sm:w-96"
              >
                <div className="p-4 bg-slate-900 text-white flex justify-between items-center">
                  <div className="flex items-center gap-2">
                    <Bell className="w-4 h-4 text-blue-400" />
                    <span className="text-xs font-bold uppercase tracking-wider">{t('notifications.title')}</span>
                  </div>
                  {unreadNotifCount > 0 && (
                    <button 
                      onClick={markAllNotificationsAsRead}
                      className="text-[10px] bg-blue-600 hover:bg-blue-500 text-white px-2.5 py-1 rounded-lg font-bold transition-colors"
                    >
                      {t('notifications.markAllRead')}
                    </button>
                  )}
                </div>
      
                <div className="space-y-2 border-b border-slate-100 bg-white p-3">
                  <p className="text-[10px] leading-4 text-slate-500">
                    {!quietHoursEnabled(workSchedule)
                      ? t('workSchedule.restModeProjectOff')
                      : restModeEnabled
                        ? t('notifications.restModeEnabledDescription')
                        : t('notifications.restModeDisabledDescription')}
                    {quietHoursEnabled(workSchedule) && restModeEnabled && (
                      <span className="block">{t('workSchedule.restModeHours', { hours: restModeHoursSummary })}</span>
                    )}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {firebaseReady && (
                      <Suspense fallback={null}>
                        <BoutonNotifications
                          userId={authUserUid || null}
                          canDeliverNow={notificationDeliveryAllowed}
                          onNotify={showFeedbackToast}
                          notifTabs={currentUser?.notifTabs}
                        />
                      </Suspense>
                    )}
                    <label className="flex min-h-9 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 transition-colors hover:bg-slate-100">
                      <input
                        type="checkbox"
                        checked={restModeEnabled}
                        onChange={event => handleToggleRestMode(event.target.checked)}
                        className="h-4 w-4 cursor-pointer rounded text-blue-600 focus:ring-blue-500"
                      />
                      <span className="flex items-center gap-1.5 text-[10px] font-bold text-slate-800">
                        {t('notifications.restMode')}
                        <span className={`rounded-full px-1.5 py-0.5 text-[9px] ${restModeEnabled ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-200 text-slate-600'}`}>
                          {restModeEnabled ? t('notifications.on') : t('notifications.off')}
                        </span>
                      </span>
                    </label>
                  </div>
                </div>
      
                <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 p-2 space-y-1">
                  {projectNotifications.length > 0 ? (
                    projectNotifications.map(n => (
                      <div 
                        key={n.firestoreId} 
                        onClick={async () => {
                          await markNotificationsAsRead([n]);
                          if (n.tabName === 'security') {
                            setActiveTab('security');
                            setShowNotifPanel(false);
                          }
                        }}
                        className={`p-3 rounded-2xl transition-colors cursor-pointer text-xs space-y-1 ${
                          isNotificationRead(n, authUserUid) ? 'bg-white hover:bg-slate-50 text-slate-600' : 'bg-blue-50/70 hover:bg-blue-50 text-slate-900 font-semibold border-l-4 border-blue-600'
                        }`}
                      >
                        <div className="flex justify-between items-start">
                          <span className="font-bold text-slate-900">{n.title}</span>
                          <span className="text-[10px] text-slate-400 font-mono">
                            {n.createdAt ? new Date(n.createdAt).toLocaleTimeString(dateLocale, { hour: '2-digit', minute: '2-digit' }) : ''}
                          </span>
                        </div>
                        <p className="text-[11px] leading-relaxed">{n.message}</p>
                      </div>
                    ))
                  ) : (
                    <div className="py-12 text-center text-xs text-slate-400 space-y-2">
                      <BellOff className="w-8 h-8 mx-auto text-slate-300" />
                      <p>{t('notifications.none')}</p>
                    </div>
                  )}
                </div>
      
                <div className="p-3 bg-slate-50 border-t border-slate-100 text-center">
                  <button 
                    onClick={() => setShowNotifPanel(false)}
                    className="text-xs text-slate-600 font-bold hover:text-slate-900"
                  >
                    {t('common.close')}
                  </button>
                </div>
              </div>
          ),
        }}
        user={{
          initial: currentUser?.name ? currentUser.name.charAt(0).toUpperCase() : 'U',
          photoURL: currentUser?.photoURL || '',
          fullName: `${currentUser?.firstName || ''} ${currentUser?.name || ''}`.trim(),
          // Même libellé que la bannière du tableau de bord (rôle sur le chantier, pas le métier du profil).
          roleLabel: activeRoleLabel,
        }}
        help={{ onOpen: () => setShowHelp(true) }}
        restMode={{ enabled: restModeEnabled, onToggle: handleToggleRestMode }}
        onOpenProfile={() => handleOpenUserModal(currentUser)}
        onOpenBilling={canManageBilling ? () => openBillingPanel() : null}
        onOpenCompany={isEnterpriseCompany ? openCompanyView : null}
        onLogout={handleLogout}
      />

      {billingPanel && canManageBilling && (
        <BillingPanel
          t={t}
          locale={dateLocale}
          language={language}
          company={billingCompany}
          reason={billingPanel.reason}
          highlightPlan={billingPanel.highlight}
          welcome={billingPanel.welcome}
          callBilling={callProjectAdmin}
          onClose={() => setBillingPanel(null)}
        />
      )}
      {archiveDialog && (
        <ConfirmSheet
          t={t}
          busy={archiveBusy}
          title={archiveDialog.kind === 'team'
            ? t('billing.teamArchive.confirmTitle', { name: archiveDialog.team.name })
            : t(archiveDialog.archived ? 'billing.archive.confirmTitle' : 'billing.archive.unarchiveTitle')}
          body={t(archiveDialog.kind === 'team'
            ? 'billing.teamArchive.confirmBody'
            : archiveDialog.archived ? 'billing.archive.confirmBody' : 'billing.archive.unarchiveBody')}
          confirmLabel={t(archiveDialog.kind === 'team'
            ? 'billing.teamArchive.confirm'
            : archiveDialog.archived ? 'billing.archive.confirm' : 'billing.archive.confirmUnarchive')}
          onConfirm={confirmArchiveDialog}
          onCancel={() => setArchiveDialog(null)}
        />
      )}
      {accessDecisionFor && (
        <AccessDecisionSheet
          t={t}
          request={{
            name: accessDecisionFor.userName || t('common.worker'),
            projectCode: accessDecisionFor.projectCode,
            requestedAt: String(accessDecisionFor.requestedAt || '').slice(0, 10),
          }}
          projects={accessTargetProjects}
          missionQuota={missionQuota}
          busy={accessBusy}
          onConfirm={decision => handleApproveMembership(accessDecisionFor, decision)}
          onReject={async () => {
            await handleRejectMembership(accessDecisionFor);
            setAccessDecisionFor(null);
          }}
          onClose={() => setAccessDecisionFor(null)}
        />
      )}
      {missionFor && (
        <MissionSheet
          t={t}
          member={{
            name: missionFor.userName || t('common.worker'),
            type: missionBadge(missionFor)?.type || 'interim',
            endAt: missionBadge(missionFor)?.endAt || '',
          }}
          projects={accessTargetProjects}
          busy={accessBusy}
          onAssign={choice => handleAssignMission(missionFor, choice)}
          onEnd={() => handleEndMission(missionFor)}
          onPromote={() => handlePromoteToEmployee(missionFor)}
          onClose={() => setMissionFor(null)}
        />
      )}
      {confirmRequest && (
        <ConfirmSheet
          t={t}
          title={confirmRequest.title}
          body={confirmRequest.body}
          confirmLabel={confirmRequest.confirmLabel}
          danger={confirmRequest.danger}
          onConfirm={() => settleConfirm(true)}
          onCancel={() => settleConfirm(false)}
        />
      )}
      {showEditChantierDetails && activeChantierObj && (
        <EditChantierDetailsSheet
          t={t}
          project={activeChantierObj}
          loadPrivateDetails={loadChantierPrivateDetails}
          onSave={saveChantierDetails}
          onClose={() => setShowEditChantierDetails(false)}
          onNotify={showFeedbackToast}
        />
      )}
      {showHelp && (
        <HelpAssistant
          t={t}
          audience={helpAudience({
            isAdmin,
            isTeamLead: isTeamLead && Boolean(activeTeamId),
            canManageEquipment: hasEquipmentManagementCapability,
          })}
          canAccess={tab => (tab === 'chat' ? hasProjectAccess : hasAccess(tab))}
          onNavigate={navigateToTab}
          onClose={() => setShowHelp(false)}
        />
      )}

      <div className="flex min-w-0 flex-1">
      {showSidebar && <AppSidebar t={t} items={headerNavItems} activeTab={activeTab} onNavigate={navigateToTab} />}
      <main className={`min-w-0 flex-1 max-w-7xl w-full mx-auto md:p-6 ${activeTab === 'dashboard' ? 'p-3 sm:p-4 space-y-5 md:space-y-8' : 'p-4 space-y-8'}`}>
        {activeProjectArchived && (
          <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-300 bg-slate-50 px-4 py-3">
            <p className="flex min-w-0 items-center gap-2 text-xs font-semibold text-slate-700">
              <Archive className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
              {t('billing.archive.banner')}
            </p>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setArchiveDialog({ kind: 'project', archived: false })}
                className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100"
              >
                {t('billing.archive.unarchive')}
              </button>
            )}
          </div>
        )}
        {activeTab === 'rehab' && rehabEnabled && (
          <Suspense fallback={null}>
            <RehabModule
              chantier={String(myProjectCode || 'Chantier')}
              operateur={`${currentUser?.firstName || ''} ${currentUser?.name || ''}`.trim() || currentUser?.email || 'Opérateur'}
              canManageQuitusModels={isAdmin}
            />
          </Suspense>
        )}
        {activeTab === 'chat' && hasProjectAccess && (
          <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center gap-3 border-b border-slate-200 bg-slate-900 px-5 py-4 text-white">
              <div className="rounded-xl bg-blue-500/20 p-2 text-blue-300">
                <MessageCircle className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h1 className="text-base font-black">{t('chat.title')}</h1>
                <p className="text-xs text-slate-300">{t('chat.description')}</p>
              </div>
            </div>
            <div className="grid min-h-[420px] md:grid-cols-[260px_minmax(0,1fr)]">
              <nav aria-label={t('chat.channels')} className="border-b border-slate-200 p-3 md:border-b-0 md:border-r">
                <p className="px-3 pb-2 pt-1 text-[10px] font-black uppercase tracking-wider text-slate-400">{t('chat.channels')}</p>
                <button
                  type="button"
                  onClick={() => handleChatChannelSelect('general')}
                  aria-current={currentChatChannelId === 'general' ? 'page' : undefined}
                  className={`flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-bold ${
                    currentChatChannelId === 'general' ? 'bg-blue-50 text-blue-800' : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  {t('chat.general')}
                </button>
                {chatVisibleTeams.map(team => (
                  <button
                    key={team.firestoreId}
                    type="button"
                    onClick={() => handleChatChannelSelect(team.firestoreId)}
                    aria-current={currentChatChannelId === team.firestoreId ? 'page' : undefined}
                    className={`mt-1 flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-semibold ${
                      currentChatChannelId === team.firestoreId ? 'bg-blue-50 text-blue-800' : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{team.name || team.teamName || team.specialty || t('chat.teamFallback')}</span>
                  </button>
                ))}
              </nav>
              <div className="flex min-h-[420px] min-w-0 flex-col">
                <div className="border-b border-slate-100 px-4 py-3">
                  <p className="text-sm font-bold text-slate-800">{selectedChatChannelLabel}</p>
                </div>
                <div role="log" aria-live="polite" className="flex-1 space-y-3 overflow-y-auto p-4">
                  {chatLoading && (
                    <p className="py-8 text-center text-sm text-slate-500">{t('chat.loading')}</p>
                  )}
                  {!chatLoading && !chatError && chatMessages.length === 0 && (
                    <p className="py-8 text-center text-sm text-slate-500">{t('chat.empty')}</p>
                  )}
                  {chatMessages.map(message => {
                    const isOwnMessage = message.authorUid === authUserUid;
                    const authorUid = String(message.authorUid || '');
                    const authorProfile = projectRoster.find(member =>
                      String(member.uid || member.firestoreId || '') === authorUid
                    );
                    const authorDisplayName = authorProfile
                      ? `${authorProfile.firstName || ''} ${authorProfile.name || ''}`.trim() || authorUid
                      : authorUid;
                    return (
                      <div key={message.firestoreId} className={`flex ${isOwnMessage ? 'justify-end' : 'justify-start'}`}>
                        <article className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 ${
                          isOwnMessage ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-800'
                        }`}>
                          <div className="mb-1 flex items-center gap-3">
                            <p className={`text-[10px] font-bold ${isOwnMessage ? 'text-blue-100' : 'text-slate-500'}`}>
                              {authorDisplayName}
                            </p>
                            {message.createdAt && (
                              <time className={`text-[9px] ${isOwnMessage ? 'text-blue-100' : 'text-slate-400'}`}>
                                {message.createdAt.toLocaleString(dateLocale, {
                                  day: 'numeric',
                                  month: 'short',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </time>
                            )}
                          </div>
                          <p className="whitespace-pre-wrap break-words text-sm">{message.text}</p>
                        </article>
                      </div>
                    );
                  })}
                </div>
                {chatError && (
                  <p role="alert" className="mx-4 mb-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    {chatError}
                  </p>
                )}
                <form onSubmit={handleSendChatMessage} className="flex gap-2 border-t border-slate-200 p-3">
                  <label htmlFor="chat-message-input" className="sr-only">{t('chat.messagePlaceholder')}</label>
                  <input
                    id="chat-message-input"
                    type="text"
                    value={chatDraft}
                    onChange={event => setChatDraft(event.target.value)}
                    maxLength={2000}
                    placeholder={t('chat.messagePlaceholder')}
                    className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                  />
                  <button
                    type="submit"
                    disabled={chatLoading || chatSending || !chatDraft.trim()}
                    className="flex shrink-0 items-center justify-center gap-2 rounded-xl bg-blue-600 px-3 py-2.5 text-sm font-bold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                    <span className="hidden sm:inline">{chatSending ? t('chat.sending') : t('chat.send')}</span>
                  </button>
                </form>
              </div>
            </div>
          </section>
        )}
        {firebaseError && (
          <section role="alert" className="flex items-start justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <p>{t(firebaseError)}</p>
            <button type="button" onClick={() => setFirebaseError('')} className="shrink-0 rounded-lg px-2 py-1 text-xs font-semibold hover:bg-amber-100">
              {t('common.close')}
            </button>
          </section>
        )}
        
        {currentUser && myProjectCode && !membershipsLoaded && (
          <section className="max-w-2xl mx-auto bg-white border border-slate-200 rounded-3xl p-6 text-center shadow-sm">
            <p className="text-sm font-semibold text-slate-600">Vérification de votre accès au chantier…</p>
          </section>
        )}

        {currentUser && membershipsLoaded && !hasProjectAccess && (
          <section className="max-w-2xl mx-auto bg-white border border-amber-200 rounded-3xl p-6 md:p-8 text-center shadow-sm">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center text-2xl">🔒</div>
            <h2 className="mt-4 text-lg font-black text-slate-900">
              {membershipVerificationFailed ? "Impossible de vérifier votre accès" : t('dashboard.accessUnavailable')}
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              {membershipVerificationFailed
                ? "L'accès n'a pas pu être confirmé. Les données du chantier restent masquées ; reconnectez-vous ou réessayez plus tard."
                : t('dashboard.accessPendingOrRevoked')}
            </p>
            {membershipVerificationFailed ? (
              <button onClick={handleLogout} className="mt-5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-700">
                Se reconnecter
              </button>
            ) : (
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <button onClick={() => { setJoinChantierCodeInput(myProjectCode || ''); setShowJoinChantierModal(true); }} className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl">
                  {t('dashboard.requestJoin')}
                </button>
                <button onClick={() => setShowJoinChantierModal(true)} className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl">
                  {t('dashboard.enterAnotherCode')}
                </button>
              </div>
            )}
            {myApprovedChantiers.length > 0 && (
              <div className="mt-6 pt-5 border-t border-slate-100">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-3">{t('dashboard.accessibleProjects')}</p>
                <div className="flex flex-wrap justify-center gap-2">
                  {myApprovedChantiers.map(chantier => (
                    <button key={chantier.code || chantier.firestoreId} onClick={() => handleSwitchChantier(chantier.code || chantier.firestoreId)} className="px-3 py-2 bg-blue-50 hover:bg-blue-100 text-blue-800 text-xs font-bold rounded-xl">
                      {chantier.name || chantier.code}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {activeTab === 'security' && hasAccess('security') && (
          <section className="space-y-5">
            <header className="flex flex-col gap-3 rounded-3xl border border-amber-200 bg-gradient-to-r from-amber-50 via-white to-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-3">
                <span className="rounded-2xl bg-amber-100 p-3 text-amber-700">
                  <Shield className="h-6 w-6" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h1 className="text-lg font-black text-slate-900">{t('security.title')}</h1>
                  <p className="mt-1 text-xs text-slate-600">{t('security.description')}</p>
                </div>
              </div>
              <span className="w-fit rounded-full border border-amber-200 bg-white px-3 py-1.5 text-xs font-bold text-amber-800">
                {activeChantierObj?.name || myProjectCode}
              </span>
            </header>

            <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(300px,380px)]">
              <section className="min-w-0 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm md:p-5">
                <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
                  <h2 className="text-sm font-black text-slate-900">{t('security.filters')}</h2>
                  <div className="flex flex-wrap gap-2" role="group" aria-label={t('security.filters')}>
                    {[
                      ['all', t('security.filterAll')],
                      ['everyone', t('security.filterProject')],
                      ['team', t('security.filterTeam')],
                    ].map(([filter, label]) => (
                      <button
                        key={filter}
                        type="button"
                        aria-pressed={securityTalkFilter === filter}
                        onClick={() => setSecurityTalkFilter(filter)}
                        className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                          securityTalkFilter === filter
                            ? 'border-amber-600 bg-amber-600 text-white'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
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
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-800"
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
                  <p className="py-10 text-center text-sm text-slate-500">{t('security.loading')}</p>
                ) : visibleSecurityTalks.length === 0 ? (
                  <p className="py-10 text-center text-sm text-slate-500">{t('security.empty')}</p>
                ) : (
                  <div className="mt-4 space-y-3">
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
                        <article key={talk.firestoreId} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h3 className="break-words text-sm font-black text-slate-900">{talk.title}</h3>
                              <p className="mt-1 text-xs font-semibold text-slate-500">
                                {Number.isNaN(meetingDate.getTime())
                                  ? talk.meetingDate
                                  : meetingDate.toLocaleDateString(dateLocale, { dateStyle: 'long' })}
                              </p>
                            </div>
                            <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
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
                            <p className="text-[10px] font-black uppercase tracking-wide text-slate-500">
                              {t('security.attendeeList')} · {attendeeNames.length}
                            </p>
                            <p className="mt-1 break-words text-xs text-slate-700">
                              {attendeeNames.join(', ') || '—'}
                            </p>
                          </div>
                          <div className="mt-3 border-t border-slate-200 pt-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-[10px] font-black uppercase tracking-wide text-slate-500">
                                {t('security.signatures')} · {signatures.length}
                              </p>
                              {currentUserCanSign && (
                                <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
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
                                            className="block text-[9px] text-slate-500"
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
                                    className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-amber-700"
                                  >
                                    <PenLine className="h-4 w-4" aria-hidden="true" />
                                    {t('security.sign')}
                                  </button>
                                ) : (
                                  <div className="space-y-2 rounded-xl border border-amber-200 bg-white p-3">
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
                                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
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
                                        className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                      >
                                        {t('common.cancel')}
                                      </button>
                                      <button
                                        type="button"
                                        disabled={!securitySignatureHasInk || securitySignatureSavingTalkId === talk.firestoreId}
                                        onClick={() => handleSecuritySignatureSubmit(talk)}
                                        className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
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
                          <p className="mt-3 text-[10px] text-slate-500">
                            {t('security.author')} {talk.authorName || talk.authorUid}
                            {createdAt && ` · ${createdAt.toLocaleString(dateLocale)}`}
                          </p>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>

              <form onSubmit={handleCreateSecurityTalk} className="h-fit space-y-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm md:p-5">
                <h2 className="text-sm font-black text-slate-900">{t('security.createTitle')}</h2>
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
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900"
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
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900"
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
                    className="w-full resize-y rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900"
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
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900"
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
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900"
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
                <fieldset className="max-h-48 space-y-2 overflow-y-auto rounded-xl border border-slate-200 p-3">
                  <legend className="px-1 text-xs font-semibold text-slate-700">{t('security.attendees')}</legend>
                  {securityTalkAttendeeOptions.length === 0 ? (
                    <p className="py-2 text-xs text-slate-500">{t('security.noAttendees')}</p>
                  ) : securityTalkAttendeeOptions.map(member => (
                    <label key={member.uid} className="flex items-center gap-2 text-xs text-slate-700">
                      <input
                        type="checkbox"
                        checked={securityTalkForm.attendeeUids.includes(member.uid)}
                        onChange={event => setSecurityTalkForm(form => ({
                          ...form,
                          attendeeUids: event.target.checked
                            ? [...new Set([...form.attendeeUids, member.uid])]
                            : form.attendeeUids.filter(uid => uid !== member.uid),
                        }))}
                        className="h-4 w-4 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                      />
                      <span>{member.name}</span>
                    </label>
                  ))}
                </fieldset>
                {securityTalkFormError && (
                  <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                    {securityTalkFormError}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={securityTalkSaving}
                  className="w-full rounded-xl bg-amber-600 px-4 py-3 text-xs font-black text-white transition hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {securityTalkSaving ? t('common.saving') : t('security.save')}
                </button>
              </form>
            </div>
          </section>
        )}

        {activeTab === 'dashboard' && hasProjectAccess && (
          <div className="min-w-0 space-y-4 md:space-y-6">
            <div className="relative flex min-w-0 flex-col items-start justify-between gap-4 overflow-hidden rounded-2xl border border-blue-800/50 bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 px-4 py-4 text-white shadow-xl md:flex-row md:items-center md:rounded-3xl md:px-8 md:py-6">
              <div className="pointer-events-none absolute right-0 top-0 hidden h-48 w-48 translate-x-8 -translate-y-8 rounded-full bg-blue-500/10 blur-2xl md:block"></div>
              
              <div className="relative z-10 min-w-0 space-y-1">
                <div className="mb-1 inline-flex items-center gap-2 rounded-2xl border border-blue-400/30 bg-blue-500/20 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-blue-300 md:text-[11px]">
                  ✨ {t('dashboard.dashboardTitle')} • {t('common.active')}
                </div>
                <h1 className="break-words text-lg font-black tracking-tight sm:text-xl md:text-2xl">
                  {t('dashboard.welcome', { name: `${currentUser?.firstName || ''} ${currentUser?.name || ''}`.trim() })}
                </h1>
                <p className="text-xs leading-5 text-slate-300">{t('dashboard.intro')}</p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[10px] font-bold capitalize text-slate-100">
                    {activeRoleLabel}
                  </span>
                  {canManageActiveProject && (
                    <span className="rounded-full border border-emerald-300/20 bg-emerald-400/10 px-2.5 py-1 text-[10px] font-bold text-emerald-200">
                      {t('scope.projectManager')}
                    </span>
                  )}
                </div>
                <ChantierSummaryLine
                  t={t}
                  project={activeChantierObj}
                  locale={dateLocale}
                  onEdit={isAdmin && !activeProjectArchived ? () => setShowEditChantierDetails(true) : null}
                />
              </div>

              {canManageActiveProject && (
              <div className="relative z-10 flex w-fit max-w-full items-center gap-2 rounded-xl border border-white/20 bg-black/40 px-3 py-2 shadow-inner backdrop-blur-md md:gap-3 md:rounded-2xl md:px-4">
                <Key className="h-4 w-4 shrink-0 text-blue-400" />
                <div className="min-w-0 text-xs">
                  <span className="text-[10px] font-bold text-slate-300 md:hidden">{t('dashboard.projectCode')}</span>
                  <span className="hidden text-[10px] font-bold uppercase tracking-wider text-slate-400 md:block">{t('dashboard.projectCode')}</span>
                  <strong
                    className={`hidden break-all font-mono tracking-widest text-white transition-all duration-300 select-none md:block md:break-normal ${
                      showProjectCode ? 'blur-none' : 'blur-sm'
                    }`}
                  >
                    {myProjectCode}
                  </strong>
                  {showProjectCode && (
                    <strong className="block max-w-[11rem] break-all font-mono text-[10px] tracking-wide text-white md:hidden">
                      {myProjectCode}
                    </strong>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setShowProjectCode((prev) => !prev)}
                  title={showProjectCode ? t('dashboard.hideCode') : t('dashboard.showCode')}
                  aria-label={showProjectCode ? t('dashboard.hideCode') : t('dashboard.showCode')}
                  aria-expanded={showProjectCode}
                  className="rounded-lg bg-white/10 px-2.5 py-2 text-slate-200 transition hover:bg-white/20 hover:text-white md:p-1.5"
                >
                  {showProjectCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              )}
            </div>

            <div className={`grid min-w-0 gap-4 md:gap-6 ${projectNotifications.length ? 'xl:grid-cols-[minmax(0,1fr)_19rem]' : ''}`}>
            {/* Compagnon : « Mes actions » sous le résumé du jour sur téléphone, au-dessus sur ordinateur. */}
            <div className="flex min-w-0 flex-col gap-4 md:gap-6">
            <div className={`min-w-0 empty:hidden ${dashboardTodayProfile === 'terrain' ? 'order-2 md:order-1' : ''}`}>
              <DashboardToday t={t} view={dashboardTodayView} onNavigate={openDashboardTarget} hints={dashboardTodayHints} />
            </div>

            <section className={`rounded-2xl border border-slate-200 bg-white p-4 shadow-sm ${dashboardTodayProfile === 'terrain' ? 'order-1 md:order-2 md:rounded-3xl md:p-5' : 'md:hidden'}`}>
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 className="text-sm font-black text-slate-900">{t('dashboard.summary')}</h2>
                <span className="shrink-0 text-[10px] font-semibold text-slate-500">
                  {new Date(`${today}T12:00:00`).toLocaleDateString(dateLocale, { weekday: 'short', day: 'numeric', month: 'short' })}
                </span>
              </div>
              <div className={`grid grid-cols-2 gap-2 md:gap-3 ${dashboardTodayProfile === 'terrain' ? 'md:grid-cols-3' : ''}`}>
                {hasAccess('planning') && (
                  (() => {
                    const task = todayPlanTasks[0];
                    const plan = task?.plan;
                    const planFiles = Array.isArray(plan?.files) ? plan.files.filter(file => file?.data) : [];
                    const badgeColor = task?.slotType === 'Matin'
                      ? 'bg-amber-100 text-amber-800 border-amber-200'
                      : task?.slotType === 'Après-midi'
                        ? 'bg-indigo-100 text-indigo-800 border-indigo-200'
                        : task?.slotType === 'Journée complète'
                          ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                          : 'bg-blue-100 text-blue-800 border-blue-200';

                    return (
                      <article className="col-span-2 rounded-2xl border border-cyan-500 bg-gradient-to-r from-cyan-50/50 to-white p-3.5 shadow-sm ring-2 ring-cyan-500/15 md:row-span-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-base font-black tracking-tight text-slate-950">{t('dashboard.todayPlanning')}</h3>
                          <span className="flex items-center gap-1.5 rounded-xl bg-cyan-600 px-2.5 py-1 font-mono text-[10px] font-black text-white shadow-sm">
                            <CalendarIcon className="h-3.5 w-3.5" /> <span className="uppercase">{t('common.today')}</span>
                          </span>
                        </div>

                        {task ? (
                          <div className="mt-3 space-y-2.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded-lg border border-slate-200 bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-700">
                                👥 {t('planning.for')} <strong className="text-slate-900">{planRecipientName(plan) || t('planning.team')}</strong>
                              </span>
                              <span className={`rounded-lg border px-2 py-1 text-[10px] font-black uppercase tracking-wide ${badgeColor}`}>
                                {translatePlanSlot(task.slotType || PLAN_SLOT_TYPES.FULL_DAY)} · {task.timeLabel || fallbackPlanTimeLabel(workSchedule, plan.date)}
                              </span>
                            </div>

                            <div className="space-y-1 rounded-xl border border-slate-200/80 bg-white/80 p-3">
                              <h4 className="flex items-start gap-2 text-sm font-black text-slate-900">
                                <Home className="mt-0.5 h-4 w-4 shrink-0 text-cyan-600" />
                                <span>{task.title || t('planning.untitled')}</span>
                              </h4>
                              {task.description && (
                                <p className="whitespace-pre-line pl-6 text-xs leading-relaxed text-slate-600">
                                  {task.description}
                                </p>
                              )}
                            </div>
                            {todayPlanTasks.length > 1 && (
                              <p className="text-[10px] font-semibold text-cyan-800">
                                {t('planning.tasksToday', { count: todayPlanTasks.length })}
                              </p>
                            )}
                          </div>
                        ) : (
                          <p className="mt-3 rounded-xl border border-slate-200 bg-white/80 p-3 text-xs font-semibold text-slate-700">
                            {t('dashboard.noTask')}
                          </p>
                        )}

                        <div className="mt-3 space-y-2 rounded-xl border border-slate-200/70 bg-slate-50 p-3">
                          <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                            {t('planning.technicalRoute')}
                          </span>
                          {planFiles.length > 0 ? (
                            planFiles.slice(0, 2).map((file, index) => (
                              <div key={`${file.name || 'document'}-${index}`} className="flex items-center justify-between gap-2">
                                <span className="flex min-w-0 items-center gap-2 truncate text-xs font-bold text-slate-800">
                                  <FileText className="h-4 w-4 shrink-0 text-red-600" />
                                  <span className="truncate">{file.name || t('planning.pdfDocument')}</span>
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleDownloadSinglePdf(file)}
                                  className="shrink-0 rounded-lg bg-cyan-600 px-2.5 py-1.5 text-[10px] font-bold text-white transition-colors hover:bg-cyan-500"
                                >
                                  <Download className="mr-1 inline h-3 w-3" /> {t('common.open')}
                                </button>
                              </div>
                            ))
                          ) : (
                            <p className="text-[10px] italic text-slate-500">{t('planning.noDocument')}</p>
                          )}
                          {planFiles.length > 2 && (
                            <p className="text-[10px] text-slate-500">{t('planning.moreDocuments', { count: planFiles.length - 2 })}</p>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            goToTodayPlanning();
                            setActiveTab('planning');
                          }}
                          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-600 px-3 py-2.5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-cyan-500"
                        >
                          {t('dashboard.openPlanning')} <ArrowUpRight className="h-4 w-4" />
                        </button>
                      </article>
                    );
                  })()
                )}
                {hasAccess('requests') && dashboardTodayProfile === 'terrain' && (
                  <button
                    type="button"
                    onClick={() => {
                      setRequestStatusFilter('En attente');
                      setRequestSearch('');
                      setRequestWorkerFilter('all');
                      setActiveTab('requests');
                    }}
                    className="group flex min-h-[148px] min-w-0 flex-col justify-between rounded-2xl border border-slate-200 bg-white p-3 text-left shadow-sm transition active:scale-[0.99] hover:border-amber-300 hover:shadow-md md:min-h-[160px] md:p-4"
                  >
                    <span className="min-w-0">
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-[10px] font-bold text-slate-700 sm:text-xs">{t('dashboard.pendingMaterial')}</span>
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                          <ClipboardList className="h-4 w-4" aria-hidden="true" />
                        </span>
                      </span>
                      <span className="mt-1 block text-2xl font-black leading-none tracking-tight text-slate-950">{pendingRequestCount}</span>
                      <span className="mt-1 flex min-h-8 items-start text-[10px] leading-4 text-slate-600">
                        {t('dashboard.requestsToProcess', { count: pendingRequestCount })}
                      </span>
                    </span>
                    <span className="mt-3 flex items-center justify-between gap-1 border-t border-slate-100 pt-2 text-[10px] font-bold text-amber-700 sm:text-xs">
                      <span className="truncate">{t('dashboard.filterRequests')}</span>
                      <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    </span>
                  </button>
                )}
                {hasAccess('reclamations') && dashboardTodayProfile === 'terrain' && (
                  <button
                    type="button"
                    onClick={() => {
                      setReclamationView('cards');
                      setReclamationStatusFilter('À faire');
                      setReclamationSearch('');
                      setActiveTab('reclamations');
                    }}
                    className="group flex min-h-[148px] min-w-0 flex-col justify-between rounded-2xl border border-slate-200 bg-white p-3 text-left shadow-sm transition active:scale-[0.99] hover:border-rose-300 hover:shadow-md md:min-h-[160px] md:p-4"
                  >
                    <span className="min-w-0">
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-[10px] font-bold text-slate-700 sm:text-xs">{t('dashboard.activeComplaints')}</span>
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-700">
                          <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                        </span>
                      </span>
                      <span className="mt-1 block text-2xl font-black leading-none tracking-tight text-slate-950">
                        {projectActiveReclamations.filter(item => item.status !== 'Fait').length}
                      </span>
                      <span
                        className={`mt-1 flex min-h-8 min-w-0 items-center gap-1.5 rounded-lg border px-2 py-1 text-[9px] leading-3 ${
                          reclamationRdvSummary.upcomingCount > 0
                            ? 'border-rose-100 bg-rose-50 text-rose-700'
                            : 'border-slate-200 bg-slate-50 text-slate-600'
                        }`}
                        title={upcomingAppointmentReminder}
                      >
                        <CalendarIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span className="line-clamp-2 min-w-0">{upcomingAppointmentReminder}</span>
                      </span>
                    </span>
                    <span className="mt-3 flex items-center justify-between gap-1 border-t border-slate-100 pt-2 text-[10px] font-bold text-rose-700 sm:text-xs">
                      <span className="truncate">{t('dashboard.viewComplaints')}</span>
                      <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    </span>
                  </button>
                )}
              </div>
            </section>

            </div>
            <DashboardActivity
              t={t}
              items={projectNotifications}
              locale={dateLocale}
              isRead={notification => isNotificationRead(notification, authUserUid)}
              onOpen={openDashboardActivity}
            />
            </div>
          </div>
        )}

        {activeTab === 'pointage' && hasAccess('pointage') && (
          <PointageTab
            t={t}
            locale={dateLocale}
            today={today}
            week={pointageWeek}
            onWeekChange={setPointageWeek}
            mode={pointageMode}
            records={projectPointages}
            draftScope={`${myProjectCode}:${currentUser?.userIdNum || currentUser?.id || ''}`}
            workers={pointageWorkers}
            teams={pointageTeams}
            showTeamFilter={isAdmin}
            actions={pointageActions}
            workSchedule={workSchedule}
            projectName={String(activeChantierObj?.name || '').trim()}
            selfName={`${currentUser?.firstName || ''} ${currentUser?.name || ''}`.trim()}
          />
        )}

        {activeTab === 'requests' && hasAccess('requests') && scopeChoiceLists.requests.length > 0 && (
          <div className="mb-4">
            <ScopeBar t={t} kind="requests" choices={scopeChoiceLists.requests} value={currentScope('requests')} onChange={value => setDataScopes(current => ({ ...current, requests: value }))} />
          </div>
        )}
        {activeTab === 'requests' && hasAccess('requests') && currentScope('requests') !== ACTIVE_SCOPE && (
          <ScopedOverview
            t={t}
            kind="requests"
            documents={scopedDocuments.requests.documents}
            loading={scopedDocuments.requests.loading}
            error={scopedDocuments.requests.error}
            projectNames={scopeProjectNames}
          />
        )}
        {activeTab === 'requests' && hasAccess('requests') && currentScope('requests') === ACTIVE_SCOPE && (
          <div className="space-y-6">
            <div className="bg-gradient-to-r from-slate-900 via-amber-950 to-slate-900 text-white p-6 md:p-8 rounded-3xl shadow-lg border border-amber-900/40 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div className="flex items-center gap-4">
                <div className="p-4 bg-amber-600/20 border border-amber-400/30 rounded-2xl">
                  <ClipboardList className="w-7 h-7 text-amber-400" />
                </div>
                <div>
                  <h2 className="text-xl font-black tracking-wide">{t('requests.title')}</h2>
                  <p className="text-xs text-slate-300 mt-0.5">
                    {isAdmin ? t('requests.adminDescription') : t('requests.userDescription')}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <button onClick={() => setShowAddRequestModal(true)} className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold rounded-xl flex items-center gap-2 shadow-lg shadow-amber-500/20 transition-all">
                  <Plus className="w-4 h-4" /> {t('requests.newRequest')}
                </button>
              </div>
            </div>

            <div className="bg-white border border-slate-200/80 p-4 rounded-3xl shadow-sm flex flex-wrap items-center gap-3 dark:bg-white dark:border-slate-200">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="text"
                  value={requestSearch}
                  onChange={e => setRequestSearch(e.target.value)}
                  placeholder={t('requests.searchPlaceholder')}
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:bg-white outline-none font-medium"
                />
              </div>

              <select
                value={requestStatusFilter}
                onChange={e => setRequestStatusFilter(e.target.value)}
                className="px-3.5 py-2 bg-slate-50 border border-slate-200 text-xs text-slate-800 font-semibold rounded-xl focus:bg-white outline-none"
              >
                <option value="all">🔍 {t('requests.allStatuses')}</option>
                <option value="En attente">⏳ {t('requests.pending')}</option>
                <option value="Validé / Commandé">✅ {t('requests.validated')}</option>
                <option value="received">📦 {t('requests.received')}</option>
                <option value="Refusé">❌ {t('requests.rejected')}</option>
              </select>

              {isAdmin && (
                <select
                  value={requestWorkerFilter}
                  onChange={e => setRequestWorkerFilter(e.target.value)}
                  className="px-3.5 py-2 bg-slate-50 border border-slate-200 text-xs text-slate-800 font-semibold rounded-xl focus:bg-white outline-none"
                >
                  <option value="all">👷‍♂️ {t('common.allWorkers')}</option>
                  {approvedUsers.map(u => (
                    <option key={u.firestoreId} value={u.firestoreId}>👷‍♂️ {u.firstName} {u.name}</option>
                  ))}
                </select>
              )}

              <span className="text-xs font-semibold text-slate-500">
                {t('common.request', { count: filteredRequests.length })}
              </span>
              {(requestSearch || requestStatusFilter !== 'all' || (isAdmin && requestWorkerFilter !== 'all')) && (
                <button
                  type="button"
                  onClick={() => {
                    setRequestSearch('');
                    setRequestStatusFilter('all');
                    setRequestWorkerFilter('all');
                  }}
                  className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors"
                >
                  {t('requests.clearFilters')}
                </button>
              )}
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setCopiedSms(false);
                    setShowSmsModal(true);
                  }}
                  className="px-4 py-2 rounded-xl bg-amber-500 text-white text-xs font-bold hover:bg-amber-600 transition"
                >
                  {t('requests.waitingSms')}
                </button>
              )}
            </div>

            <div className="hidden md:block bg-white border border-slate-200/80 rounded-3xl overflow-hidden shadow-sm dark:bg-white dark:border-slate-200">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 text-slate-500 border-b border-slate-200 uppercase tracking-wider text-[10px] font-black">
                      <th className="p-4">{t('common.date')}</th>
                      <th className="p-4">{t('requests.requester')}</th>
                      <th className="p-4">{t('requests.material')}</th>
                      <th className="p-4 text-center">{t('requests.quantity')}</th>
                      <th className="p-4 text-center">{t('requests.urgency')}</th>
                      <th className="p-4">{t('requests.statusAction')}</th>
                      {isAdmin && <th className="p-4 text-right">{t('requests.actions')}</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {filteredRequests.map(req => {
                      const requesterName = req.requester || req.userName || "Compagnon";
                      const status = req.status === 'Reçu au dépôt' ? 'Validé / Commandé' : (req.status || 'En attente');
                      const received = isRequestReceived(req);
                      return (
                        <tr key={req.firestoreId} className="hover:bg-slate-50/80 transition-colors">
                          <td className="p-4 text-slate-500 font-mono">
                            {req.createdAt ? new Date(req.createdAt).toLocaleDateString(dateLocale) : '-'}
                          </td>
                          <td className="p-4 font-bold text-slate-900 flex items-center gap-1.5 pt-5">
                            👷‍♂️ {requesterName}
                          </td>
                          <td className="p-4">
                            <strong className="text-slate-900 font-black uppercase block">{req.items}</strong>
                            {req.description && <span className="text-slate-500 text-[11px] block mt-0.5">{req.description}</span>}
                            {req.attachmentData && (
                              <a
                                href={req.attachmentData}
                                target="_blank"
                                rel="noreferrer"
                                className="text-cyan-700 hover:text-cyan-900 text-[11px] font-bold inline-block mt-1"
                              >
                                📎 {req.attachmentName || t('requests.attachment')}
                              </a>
                            )}
                          </td>
                          <td className="p-4 text-center">
                            <span className="px-2.5 py-1 bg-amber-50 text-amber-800 border border-amber-200 font-mono font-bold rounded-lg">
                              {req.quantity}
                            </span>
                          </td>
                          <td className="p-4 text-center">
                            <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                              req.urgency === 'Critique' ? 'bg-red-100 text-red-800 border border-red-200' :
                              req.urgency === 'Urgent' ? 'bg-amber-100 text-amber-800' :
                              'bg-slate-100 text-slate-600'
                            }`}>
                              {translateUrgency(req.urgency)}
                            </span>
                          </td>
                          <td className="p-4">
                            {isAdmin ? (
                              <div className="space-y-1">
                                <select
                                  value={status}
                                  onChange={(e) => handleUpdateRequestStatus(req.firestoreId, e.target.value)}
                                  className={`px-3 py-1.5 rounded-xl font-bold text-xs outline-none border cursor-pointer ${
                                    status === 'Validé / Commandé' ? 'bg-emerald-50 text-emerald-800 border-emerald-300' :
                                    status === 'Refusé' ? 'bg-red-50 text-red-800 border-red-300' :
                                    'bg-amber-50 text-amber-800 border-amber-300'
                                  }`}
                                >
                                  <option value="En attente">⏳ {t('requests.pending')}</option>
                                  <option value="Validé / Commandé">✅ {t('requests.validated')}</option>
                                  <option value="Refusé">❌ {t('requests.rejected')}</option>
                                </select>
                                {received && (
                                  <span className="block text-[10px] text-blue-700 font-bold">
                                    📦 {t('requests.receivedLabel')} {req.receivedDate ? `${t('requests.onDate')} ${formatDateFr(req.receivedDate)}` : t('requests.atDepot')}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <div className="space-y-1">
                                <span className={`px-3 py-1 rounded-full text-[11px] font-bold inline-block ${
                                status === 'Validé / Commandé' ? 'bg-emerald-100 text-emerald-800' :
                                status === 'Refusé' ? 'bg-red-100 text-red-800' :
                                'bg-amber-100 text-amber-800'
                              }`}>
                                  {translateRequestStatus(status)}
                                </span>
                                {received && (
                                  <span className="block text-[10px] text-blue-700 font-bold">
                                    📦 {t('requests.receivedLabel')} {req.receivedDate ? `${t('requests.onDate')} ${formatDateFr(req.receivedDate)}` : t('requests.atDepot')}
                                  </span>
                                )}
                              </div>
                            )}
                          </td>
                          {isAdmin && (
                            <td className="p-4 text-right">
                              <div className="flex items-center justify-end gap-2">
                                {status === 'Validé / Commandé' && !received && (
                                  <button
                                    type="button"
                                    disabled={Boolean(markingRequestReceivedId)}
                                    onClick={() => handleMarkRequestReceived(req)}
                                    className="px-3 py-2 bg-blue-50 hover:bg-blue-100 disabled:opacity-50 text-blue-700 rounded-xl text-[10px] font-bold whitespace-nowrap"
                                  >
                                    {markingRequestReceivedId === req.firestoreId ? t('common.saving') : `📦 ${t('requests.markReceived')}`}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleDeleteRequest(req.firestoreId)}
                                  className="p-2 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl transition-colors font-bold"
                                  title={t('requests.deleteRequest')}
                                >
                                  🗑️
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {filteredRequests.length === 0 && (
                <div className="py-16 text-center space-y-3">
                  <div className="w-12 h-12 bg-amber-50 text-amber-600 rounded-2xl mx-auto flex items-center justify-center">
                    <ClipboardList className="w-6 h-6" />
                  </div>
                  <h4 className="text-sm font-bold text-slate-800">{t('requests.noRequests')}</h4>
                  <p className="text-xs text-slate-400 max-w-xs mx-auto">{t('requests.emptyDescription')}</p>
                </div>
              )}
            </div>

            <div className="md:hidden bg-white border border-slate-200/80 rounded-3xl shadow-sm dark:bg-white dark:border-slate-200">
              <div className="p-3 space-y-3">
                {filteredRequests.map(req => {
                  const requesterName = req.requester || req.userName || 'Compagnon';
                  const status = req.status === 'Reçu au dépôt' ? 'Validé / Commandé' : (req.status || 'En attente');
                  const received = isRequestReceived(req);
                  return (
                    <article key={req.firestoreId} className="p-4 bg-white border border-slate-200 rounded-2xl shadow-sm space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-[11px] text-slate-500 font-mono">
                            {req.createdAt ? new Date(req.createdAt).toLocaleDateString(dateLocale) : t('common.unknownDate')}
                          </p>
                          <p className="text-xs text-slate-800 font-bold mt-1">👷‍♂️ {requesterName}</p>
                        </div>
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold shrink-0 ${
                          req.urgency === 'Critique' ? 'bg-red-100 text-red-800 border border-red-200' :
                          req.urgency === 'Urgent' ? 'bg-amber-100 text-amber-800' :
                          'bg-slate-100 text-slate-600'
                        }`}>
                          {translateUrgency(req.urgency)}
                        </span>
                      </div>

                      <div>
                        <p className="text-sm text-slate-900 font-black uppercase">{req.items}</p>
                        <p className="text-xs text-amber-800 font-bold mt-1">{t('requests.quantity')}: {req.quantity}</p>
                        {req.description && <p className="text-xs text-slate-600 mt-2 whitespace-pre-wrap">{req.description}</p>}
                        {req.attachmentData && (
                          <a
                            href={req.attachmentData}
                            target="_blank"
                            rel="noreferrer"
                            className="text-cyan-700 hover:text-cyan-900 text-xs font-bold inline-block mt-2"
                          >
                            📎 {req.attachmentName || t('requests.attachment')}
                          </a>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                        {isAdmin ? (
                          <select
                            value={status}
                            onChange={e => handleUpdateRequestStatus(req.firestoreId, e.target.value)}
                            className={`min-w-0 px-3 py-2 rounded-xl font-bold text-xs outline-none border ${
                              status === 'Validé / Commandé' ? 'bg-emerald-50 text-emerald-800 border-emerald-300' :
                              status === 'Refusé' ? 'bg-red-50 text-red-800 border-red-300' :
                              'bg-amber-50 text-amber-800 border-amber-300'
                            }`}
                          >
                            <option value="En attente">⏳ {t('requests.pending')}</option>
                            <option value="Validé / Commandé">✅ {t('requests.validated')}</option>
                            <option value="Refusé">❌ {t('requests.rejected')}</option>
                          </select>
                        ) : (
                          <span className={`px-3 py-1 rounded-full text-[11px] font-bold ${
                            status === 'Validé / Commandé' ? 'bg-emerald-100 text-emerald-800' :
                            status === 'Refusé' ? 'bg-red-100 text-red-800' :
                            'bg-amber-100 text-amber-800'
                          }`}>
                            {translateRequestStatus(status)}
                          </span>
                        )}
                      </div>
                      {received && (
                        <p className="text-[11px] text-blue-700 font-bold">
                          📦 {t('requests.receivedLabel')} {req.receivedDate ? `${t('requests.onDate')} ${formatDateFr(req.receivedDate)}` : t('requests.atDepot')}
                        </p>
                      )}
                      {isAdmin && (
                        <div className="flex flex-wrap justify-end gap-2">
                          {status === 'Validé / Commandé' && !received && (
                            <button
                              type="button"
                              disabled={Boolean(markingRequestReceivedId)}
                              onClick={() => handleMarkRequestReceived(req)}
                              className="px-3 py-2 bg-blue-50 hover:bg-blue-100 disabled:opacity-50 text-blue-700 rounded-xl text-xs font-bold"
                            >
                              {markingRequestReceivedId === req.firestoreId ? t('common.saving') : `📦 ${t('requests.markReceived')}`}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteRequest(req.firestoreId)}
                            className="px-3 py-2 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl text-xs font-bold"
                            title={t('requests.deleteRequest')}
                          >
                            🗑️ {t('common.delete')}
                          </button>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>

              {filteredRequests.length === 0 && (
                <div className="md:hidden py-12 text-center space-y-2">
                  <div className="w-12 h-12 bg-amber-50 text-amber-600 rounded-2xl mx-auto flex items-center justify-center">
                    <ClipboardList className="w-6 h-6" />
                  </div>
                  <h4 className="text-sm font-bold text-slate-800">{t('requests.noRequests')}</h4>
                  <p className="text-xs text-slate-400">{t('requests.emptyMobileDescription')}</p>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'reclamations' && hasAccess('reclamations') && scopeChoiceLists.reclamations.length > 0 && (
          <div className="mb-4">
            <ScopeBar t={t} kind="reclamations" choices={scopeChoiceLists.reclamations} value={currentScope('reclamations')} onChange={value => setDataScopes(current => ({ ...current, reclamations: value }))} />
          </div>
        )}
        {activeTab === 'reclamations' && hasAccess('reclamations') && currentScope('reclamations') !== ACTIVE_SCOPE && (
          <ScopedOverview
            t={t}
            kind="reclamations"
            documents={scopedDocuments.reclamations.documents}
            loading={scopedDocuments.reclamations.loading}
            error={scopedDocuments.reclamations.error}
            projectNames={scopeProjectNames}
          />
        )}
        {activeTab === 'reclamations' && hasAccess('reclamations') && currentScope('reclamations') === ACTIVE_SCOPE && (
          <div className="space-y-6">
            <div className="bg-gradient-to-r from-slate-900 via-red-950 to-slate-900 text-white p-6 md:p-8 rounded-3xl shadow-lg border border-red-900/40 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div className="flex items-center gap-4">
                <div className="p-4 bg-red-600/20 border border-red-400/30 rounded-2xl">
                  <AlertTriangle className="w-7 h-7 text-red-400" />
                </div>
                <div>
                  <h2 className="text-xl font-black tracking-wide">{t('complaints.title')}</h2>
                  <p className="text-xs text-slate-300 mt-0.5">{t('complaints.description')}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-48">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    value={reclamationSearch}
                    onChange={e => setReclamationSearch(e.target.value)}
                    placeholder={t('complaints.searchPlaceholder')}
                    className="w-full pl-9 pr-3 py-2 bg-black/40 border border-white/20 rounded-xl text-xs text-white placeholder-slate-400 focus:outline-none"
                  />
                </div>

                {reclamationView === 'cards' && (
                  <select
                    value={reclamationStatusFilter}
                    onChange={e => setReclamationStatusFilter(e.target.value)}
                    className="px-3 py-2 bg-black/40 border border-white/20 text-xs text-white rounded-xl focus:outline-none"
                  >
                    <option value="all" className="bg-slate-900">🔍 {t('complaints.allStatuses')}</option>
                    <option value="À faire" className="bg-slate-900">⚠️ {t('complaints.inProgress')}</option>
                    <option value="Fait" className="bg-slate-900">✅ {t('complaints.resolved')}</option>
                  </select>
                )}

                <div className="flex items-center gap-1 p-1 bg-black/30 border border-white/10 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setReclamationView('cards')}
                    className={`px-3 py-2 text-xs font-bold rounded-lg transition-colors ${reclamationView === 'cards' ? 'bg-white text-red-700' : 'text-white/80 hover:text-white'}`}
                  >
                    {t('complaints.reports')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setReclamationView('agenda')}
                    className={`px-3 py-2 text-xs font-bold rounded-lg transition-colors ${reclamationView === 'agenda' ? 'bg-white text-red-700' : 'text-white/80 hover:text-white'}`}
                  >
                    📅 {t('complaints.agenda')} ({reclamationAppointments.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setReclamationView('archives')}
                    className={`px-3 py-2 text-xs font-bold rounded-lg transition-colors ${reclamationView === 'archives' ? 'bg-white text-red-700' : 'text-white/80 hover:text-white'}`}
                  >
                    <Archive className="w-3.5 h-3.5 inline mr-1" />
                    {t('complaints.archives')} ({projectArchivedReclamations.length})
                  </button>
                </div>

                 {(isAdmin || isTeamLead || currentUser?.canAddReclamation || canDispatchReclamations) && (
                  <button 
                    onClick={() => setShowAddReclamationModal(true)} 
                    className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white text-xs font-bold rounded-xl flex items-center gap-2 shadow-lg shadow-red-600/30 transition-all"
                  >
                    <Plus className="w-4 h-4" /> {t('complaints.add')}
                  </button>
                )}
              </div>
            </div>

            {reclamationView === 'agenda' && (
              <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] gap-5">
                <section className="bg-white border border-slate-200/80 rounded-3xl p-5 shadow-sm dark:bg-white dark:border-slate-200">
                  <div className="flex items-center justify-between gap-3 mb-5">
                    <div>
                      <h3 className="text-sm font-black text-slate-900">{t('complaints.appointments')}</h3>
                      <p className="text-[11px] text-slate-500 mt-1">{t('complaints.activeAppointments', { count: reclamationAppointments.length })}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setRdvCalendarOffset(offset => offset - 1)}
                        className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl"
                        aria-label={t('complaints.previousMonth')}
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <span className="min-w-32 text-center text-xs font-black text-slate-800 capitalize">
                        {reclamationCalendarMonth.label}
                      </span>
                      <button
                        type="button"
                        onClick={() => setRdvCalendarOffset(offset => offset + 1)}
                        className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl"
                        aria-label={t('complaints.nextMonth')}
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-7 gap-1.5 mb-2">
                    {CALENDAR_WEEKDAY_DATES.map(date => {
                      const weekday = date.toLocaleDateString(dateLocale, { weekday: 'short' });
                      return (
                        <span key={weekday} className="text-center text-[10px] font-bold text-slate-400 py-1">{weekday}</span>
                      );
                    })}
                  </div>
                  <div className="grid grid-cols-7 gap-1.5">
                    {reclamationCalendarMonth.cells.map((cell, index) => {
                      if (!cell) return <div key={`empty-${index}`} />;
                      const count = appointmentCountsByDate[cell.dateString] || 0;
                      const isSelected = agendaSelectedDate === cell.dateString;
                      const isToday = today === cell.dateString;
                      const hasOverdue = cell.dateString < today && count > 0;
                      return (
                        <button
                          key={cell.dateString}
                          type="button"
                          onClick={() => setSelectedRdvDate(cell.dateString)}
                          title={count ? t('complaints.appointmentCount', { count }) : t('complaints.noAppointments')}
                          className={`min-h-14 rounded-xl border flex flex-col items-center justify-center gap-0.5 transition-colors ${
                            isSelected ? 'bg-red-600 border-red-600 text-white' :
                            isToday ? 'bg-red-50 border-red-300 text-red-800' :
                            'bg-white border-slate-100 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span className="text-xs font-bold">{cell.day}</span>
                          {count > 0 && (
                            <span className={`text-[9px] font-black ${isSelected ? 'text-red-100' : hasOverdue ? 'text-rose-600' : 'text-blue-600'}`}>
                              {t('complaints.appointmentAbbreviation', { count })}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center gap-3 text-[10px] font-semibold text-slate-500">
                    <span><i className="inline-block w-2 h-2 rounded-full bg-blue-500 mr-1.5" />{t('complaints.upcoming')}</span>
                    <span><i className="inline-block w-2 h-2 rounded-full bg-rose-500 mr-1.5" />{t('complaints.overdue')}</span>
                  </div>
                </section>

                <section className="bg-white border border-slate-200/80 rounded-3xl p-5 shadow-sm space-y-4 dark:bg-white dark:border-slate-200">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-black text-slate-900">{formatDateFr(agendaSelectedDate)}</h3>
                      <p className="text-[11px] text-slate-500 mt-1">
                        {t('complaints.appointmentsToday', { count: appointmentsForSelectedDay.length })}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedRdvDate(today);
                          setRdvCalendarOffset(0);
                        }}
                        className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-[10px] font-bold"
                      >
                        {t('common.today')}
                      </button>
                      {overdueAppointments.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const latestOverdueDate = overdueAppointments[overdueAppointments.length - 1].rdvDate;
                            setSelectedRdvDate(latestOverdueDate);
                            setRdvCalendarOffset(getMonthOffset(today, latestOverdueDate));
                          }}
                          className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-xl text-[10px] font-bold"
                        >
                          {t('complaints.viewDelays', { count: overdueAppointments.length })}
                        </button>
                      )}
                    </div>
                  </div>

                  {appointmentsForSelectedDay.length > 0 ? (
                    <div className="space-y-3">
                      {appointmentsForSelectedDay.map(appointment => {
                        const urgencyClass = appointment.urgency === 'Critique'
                          ? 'border-red-500'
                          : appointment.urgency === 'Urgent'
                            ? 'border-amber-500'
                            : 'border-blue-400';
                        const isOverdue = appointment.rdvDate < today;
                        return (
                          <article key={appointment.firestoreId} className={`p-4 bg-slate-50 border border-slate-200 border-l-4 ${urgencyClass} rounded-2xl space-y-3`}>
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <p className="text-xs font-black text-slate-900">
                                  {appointment.rdvTime || 'Heure à préciser'}
                                  {' · '}
                                  {appointment.building ? `Bâtiment ${appointment.building}, ` : ''}
                                  Logement {appointment.apartment}
                                </p>
                                <p className="text-[11px] text-slate-500 mt-1">
                                  {appointment.clientName ? `${appointment.clientName} · ` : ''}
                                  Étage {appointment.floor || 'non précisé'}
                                </p>
                              </div>
                              <div className="flex flex-col items-end gap-1 shrink-0">
                                <span className={`px-2 py-1 rounded-lg text-[9px] font-black ${
                                  appointment.urgency === 'Critique' ? 'bg-red-100 text-red-800' :
                                  appointment.urgency === 'Urgent' ? 'bg-amber-100 text-amber-800' :
                                  'bg-slate-200 text-slate-700'
                                }`}>
                                  {appointment.urgency || 'Normal'}
                                </span>
                                {isOverdue && (
                                  <span className="px-2 py-1 rounded-lg bg-rose-100 text-rose-800 text-[9px] font-black">
                                    {t('complaints.overdue')}
                                  </span>
                                )}
                              </div>
                            </div>
                            <p className="text-xs text-slate-700 whitespace-pre-wrap">{appointment.observation}</p>
                            <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-200">
                              {canUpdateReclamationStatus(appointment) && (
                                <button
                                  type="button"
                                  onClick={() => { setResolvingReclamation(appointment); setResolutionText(''); }}
                                  className="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-[10px] font-bold"
                                >
                                  Mettre à jour
                                </button>
                              )}
                              {canUpdateReclamation(appointment) && (
                                <button
                                  type="button"
                                  onClick={() => openReclamationEditor(appointment)}
                                  className="px-3 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-xl text-[10px] font-bold"
                                >
                                  {t('complaints.editAppointment')}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setSelectedReclamationHistory([appointment])}
                                className="px-3 py-2 bg-amber-100 hover:bg-amber-200 text-amber-800 rounded-xl text-[10px] font-bold"
                              >
                                Historique ({(appointment.passages || []).length})
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="py-12 text-center bg-slate-50 border border-slate-200 rounded-2xl">
                      <CalendarIcon className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                      <p className="text-xs font-bold text-slate-700">{t('complaints.noAppointmentsToday')}</p>
                      <p className="text-[11px] text-slate-500 mt-1">Choisissez une date avec un indicateur dans le calendrier.</p>
                    </div>
                  )}
                </section>
              </div>
            )}

            {(reclamationView === 'cards' || reclamationView === 'archives') && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {[...filteredGroupedReclamations]
                .sort((a, b) => {
                  const aPending = a.pendingCount > 0;
                  const bPending = b.pendingCount > 0;
                  if (aPending !== bPending) return aPending ? -1 : 1;
                  const urgencyRank = { Critique: 0, Urgent: 1, Normal: 2 };
                  const aRank = urgencyRank[a.highestPriorityItem?.urgency] ?? 2;
                  const bRank = urgencyRank[b.highestPriorityItem?.urgency] ?? 2;
                  if (aRank !== bRank) return aRank - bRank;
                  return new Date(b.highestPriorityItem?.createdAt || 0) - new Date(a.highestPriorityItem?.createdAt || 0);
                })
                .map(group => {
                  const pendingItemsCount = group.items ? group.items.filter(i => i.status !== 'Fait').length : (group.pendingCount || 0);
                  const hasPending = pendingItemsCount > 0;
                  return (
                    <div key={group.key} className="bg-white border border-slate-200/80 hover:border-red-500/50 p-4 sm:p-5 rounded-3xl space-y-4 shadow-sm hover:shadow-xl transition-all flex flex-col justify-between dark:bg-white dark:border-slate-200">
                      <div>
                        <div className="flex justify-between items-start gap-3 pb-3 border-b border-slate-100">
                          <div>
                            {group.building ? (
                              <span className="inline-block px-2.5 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-lg text-xs font-black uppercase tracking-wider">
                                🏢 Bâtiment {group.building}
                              </span>
                            ) : (
                              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                                Bâtiment non précisé
                              </span>
                            )}
                            <h3 className="text-lg font-black text-slate-900 flex items-center gap-1.5 mt-1">
                              <Home className="w-4 h-4 text-blue-600" /> Logement {group.apartment}
                            </h3>
                            <p className="text-xs text-slate-500 mt-0.5">Étage : <strong>{group.floor || 'Non précisé'}</strong> {group.clientName && `| Occupant : ${group.clientName}`}</p>
                          </div>

                          <span className={`px-2.5 py-1 text-[10px] font-bold rounded-full text-right shrink-0 ${reclamationView === 'archives' ? 'bg-slate-100 text-slate-700 border border-slate-200' : hasPending ? 'bg-amber-50 text-amber-700 border border-amber-200' : 'bg-emerald-50 text-emerald-700'}`}>
                           {reclamationView === 'archives' ? `${group.items.length} archivé(s)` : hasPending ? `${pendingItemsCount} en cours` : 'Tout résolu'}
                          </span>
                        </div>

                        <div className="mt-3 space-y-3">
                          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                            {reclamationView === 'archives' ? t('complaints.archivedClaims') : group.displayItems.filter(i => i.status !== 'Fait').length ? t('dashboard.activeComplaints') : t('complaints.recentResolved')}
                          </span>
                          
                          {group.displayItems.map((sig, sIdx) => {
                            const urgencyColor = 
                              sig.urgency === 'Critique' ? 'bg-red-100 text-red-800 border-red-200' :
                              sig.urgency === 'Urgent' ? 'bg-amber-100 text-amber-800 border-amber-200' :
                              'bg-slate-100 text-slate-600 border-slate-200';

                            return (
                              <div key={sig.firestoreId || sIdx} className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/70 space-y-2.5 relative">
                                <div className="flex justify-between items-start gap-2">
                                  <div className="space-y-1 flex-1">
                                    <div className="flex items-center gap-2">
                                      <span className={`px-2 py-0.5 rounded-md text-[9px] font-bold border ${urgencyColor}`}>
                                        Urgence : {sig.urgency || 'Normal'}
                                      </span>
                                    </div>
                                    {getReclamationTargetTeamLabels(sig).length > 0 && (
                                      <div className="flex flex-wrap gap-1">
                                        {getReclamationTargetTeamLabels(sig).map(teamName => (
                                          <span key={teamName} className="rounded-full bg-indigo-50 px-2 py-0.5 text-[9px] font-bold text-indigo-700">
                                            {teamName}
                                          </span>
                                        ))}
                                      </div>
                                    )}
                                    {reclamationView === 'cards' && sig.status !== 'Fait' && sig.hasRdv && sig.rdvDate && (() => {
                                      const isOverdue = sig.rdvDate < today;
                                      const isRdvToday = sig.rdvDate === today;
                                      const formattedRdvDate = new Date(`${sig.rdvDate}T00:00:00`).toLocaleDateString(dateLocale, {
                                        day: '2-digit',
                                        month: 'short',
                                        year: 'numeric'
                                      });
                                      return (
                                        <div className={`inline-flex flex-wrap items-center gap-x-1.5 px-2.5 py-1 rounded-lg text-[10px] font-black border ${
                                          isOverdue ? 'bg-red-100 text-red-800 border-red-200' : 'bg-blue-50 text-blue-800 border-blue-200'
                                        }`}>
                                          <span>{isOverdue ? `${t('complaints.overdue')}:` : isRdvToday ? `${t('common.today')}:` : `${t('complaints.upcoming')}:`}</span>
                                          <span>{isRdvToday ? t('common.today') : formattedRdvDate}</span>
                                          {sig.rdvTime && <span className="font-mono">à {sig.rdvTime}</span>}
                                        </div>
                                      );
                                    })()}
                                    <p className="text-xs text-slate-800 font-semibold leading-relaxed">
                                      "{sig.observation}"
                                    </p>
                                  </div>

                                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                                    sig.status === 'Fait' ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' : sig.urgency === 'Critique' ? 'bg-red-100 text-red-800 border border-red-200' : 'bg-amber-100 text-amber-800 border border-amber-200'
                                  }`}>
                                    {translateReclamationStatus(sig.status || 'À faire')}
                                  </span>
                                </div>

                                <div className="flex flex-wrap justify-between items-center text-[11px] text-slate-500 pt-2 border-t border-slate-200/60 gap-2">
                                  <span>{t('complaints.createdBy')}: <strong>{sig.createdBy}</strong> ({new Date(sig.createdAt).toLocaleDateString(dateLocale)})</span>
                                  
                                  <div className="flex flex-wrap items-center justify-end gap-1.5">
                                    {reclamationView === 'cards' ? (
                                      <>
                                        {canUpdateReclamationStatus(sig) && (
                                          <button
                                            onClick={() => { setResolvingReclamation(sig); setResolutionText(''); }}
                                            className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl transition-all flex items-center gap-1.5 shadow-xs"
                                            title="Mettre à jour le statut ou noter le passage"
                                          >
                                            <CheckCircle2 className="w-3.5 h-3.5" /> Mettre à jour
                                          </button>
                                        )}

                                        {canUpdateReclamation(sig) && (
                                          <button
                                            onClick={() => openReclamationEditor(sig)}
                                            className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl transition-colors"
                                            title="Modifier le contenu du signalement"
                                          >
                                            <Edit3 className="w-3.5 h-3.5" />
                                          </button>
                                        )}

                                        <button
                                          onClick={() => setSelectedReclamationHistory([sig])}
                                          className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl transition-colors flex items-center gap-1 font-bold"
                                          title="Voir l'historique des passages de ce signalement"
                                        >
                                          <History className="w-3.5 h-3.5" />
                                          <span>({(sig.passages || []).length})</span>
                                        </button>
                                        {isAdmin && (
                                          <button
                                            onClick={() => handleArchiveReclamation(sig)}
                                            className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl transition-colors"
                                            title="Archiver cette réclamation"
                                          >
                                            <Archive className="w-3.5 h-3.5" />
                                          </button>
                                        )}
                                      </>
                                    ) : (
                                      <>
                                        <button
                                          onClick={() => setSelectedReclamationHistory([sig])}
                                          className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl transition-colors flex items-center gap-1 font-bold text-[10px]"
                                          title="Consulter l'historique"
                                        >
                                          <History className="w-3.5 h-3.5" /> Historique
                                        </button>
                                        {isAdmin && (
                                          <button
                                            onClick={() => handleRestoreReclamation(sig)}
                                            className="px-2.5 py-1.5 bg-emerald-100 hover:bg-emerald-200 text-emerald-800 rounded-xl transition-colors flex items-center gap-1 font-bold text-[10px]"
                                          >
                                            <CheckCircle2 className="w-3.5 h-3.5" /> Restaurer
                                          </button>
                                        )}
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
                        <button
                          onClick={() => setSelectedReclamationHistory(group.items)}
                          className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors flex items-center justify-center gap-2"
                        >
                          <History className="w-4 h-4" /> Voir tous les signalements ({group.items.length})
                        </button>
                      </div>
                    </div>
                  );
                })}

              {filteredGroupedReclamations.length === 0 && (
                <div className="col-span-full py-16 text-center bg-white border border-slate-200/80 rounded-3xl shadow-sm space-y-3 dark:bg-white dark:border-slate-200">
                  <div className="w-12 h-12 bg-red-50 text-red-600 rounded-2xl mx-auto flex items-center justify-center">
                    {reclamationView === 'archives' ? <Archive className="w-6 h-6" /> : <AlertTriangle className="w-6 h-6" />}
                  </div>
                  <h4 className="text-sm font-bold text-slate-800">
                    {reclamationView === 'archives' ? t('complaints.noArchived') : t('complaints.noFound')}
                  </h4>
                  <p className="text-xs text-slate-400 max-w-xs mx-auto">
                    {reclamationView === 'archives'
                      ? t('complaints.noArchivedDescription')
                      : t('complaints.noFoundDescription')}
                  </p>
                </div>
              )}
            </div>
            )}
          </div>
        )}

        {activeTab === 'planning' && hasAccess('planning') && (
          <div className="space-y-6">
            <div className="bg-gradient-to-r from-slate-900 via-cyan-950 to-slate-900 text-white p-6 md:p-8 rounded-3xl shadow-lg border border-cyan-900/40 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div className="flex items-center gap-4">
                <div className="p-4 bg-cyan-600/20 border border-cyan-400/30 rounded-2xl">
                  <CalendarIcon className="w-7 h-7 text-cyan-400" />
                </div>
                <div>
                  <h2 className="text-xl font-black tracking-wide">{t('planning.title')}</h2>
                  <p className="text-xs text-slate-300 mt-0.5">{t('planning.description')}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
                <select 
                  value={selectedWorkerFilter} 
                  onChange={e => setSelectedWorkerFilter(e.target.value)}
                  className="px-3.5 py-2.5 bg-black/40 border border-white/20 text-xs text-white rounded-xl focus:outline-none font-semibold"
                >
                  <option value="all" className="bg-slate-900">👥 {t('planning.allPlanning')}</option>
                  {approvedProjectMembers.filter(member => member.isFieldWorker).map(u => (
                    <option key={u.firestoreId} value={u.userIdNum || u.id} className="bg-slate-900">
                      👷‍♂️ {u.firstName} {u.name}
                    </option>
                  ))}
                </select>

                {(isAdmin || canViewAllPlanning) && activeProjectTeams.length > 0 && (
                  <select
                    value={planningTeamFilter}
                    onChange={e => setPlanningTeamFilter(e.target.value)}
                    aria-label={t('planning.teamFilter')}
                    className="max-w-full px-3.5 py-2.5 bg-black/40 border border-white/20 text-xs text-white rounded-xl focus:outline-none font-semibold"
                  >
                    <option value="all" className="bg-slate-900">{t('planning.allTeams')}</option>
                    {activeProjectTeams.map(team => (
                      <option key={team.firestoreId} value={team.firestoreId} className="bg-slate-900">
                        {team.name}
                      </option>
                    ))}
                  </select>
                )}

                {(isAdmin || (isTeamLead && activeTeamId)) && (
                  <button onClick={() => { setPlanningAssigneeSearch(''); setNewPlanData(prev => prev.duplicatedFrom ? { targetUserId: 'all', targetUserIds: ['all'], teamId: isTeamLead ? activeTeamId : '', date: getTodayDateString(), tasksList: [{ ...defaultPlanTask(getTodayDateString(), PLAN_SLOT_TYPES.FULL_DAY), title: '', description: '' }], files: [] } : ({ ...prev, teamId: isTeamLead ? activeTeamId : '', targetUserIds: ['all'], tasksList: prev.tasksList.length === 1 && !prev.tasksList[0].title && !prev.tasksList[0].description ? [{ ...prev.tasksList[0], ...defaultPlanTask(prev.date, PLAN_SLOT_TYPES.FULL_DAY) }] : prev.tasksList })); setShowAddPlanModal(true); }} className="px-4 py-2.5 bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold rounded-xl flex items-center gap-2 shadow-lg shadow-cyan-500/20 transition-all">
                    <Plus className="w-4 h-4" /> {t('planning.assignDay')}
                  </button>
                )}
              </div>
            </div>

            <div className="bg-white border border-slate-200/80 p-4 rounded-3xl shadow-sm flex flex-col md:flex-row justify-between items-center gap-4 dark:bg-white dark:border-slate-200">
              <div className="flex items-center gap-3">
                <button
                  onClick={() => {
                    const previousWeek = shiftIsoWeek({ year: selectedYear, week: selectedWeek }, -1);
                    setSelectedYear(previousWeek.year);
                    setSelectedWeek(previousWeek.week);
                    setSelectedDayOfWeek(null);
                  }}
                  className="p-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl transition-colors font-bold flex items-center gap-1 text-xs"
                >
                  <ChevronLeft className="w-4 h-4" /> {t('common.previousWeek')}
                </button>

                <div className="px-4 py-2 bg-cyan-50 text-cyan-800 border border-cyan-200 rounded-2xl text-xs font-black uppercase tracking-wider">
                  📅 {t('common.week')} {selectedWeek} ({selectedYear})
                </div>

                <button
                  onClick={() => {
                    const nextWeek = shiftIsoWeek({ year: selectedYear, week: selectedWeek }, 1);
                    setSelectedYear(nextWeek.year);
                    setSelectedWeek(nextWeek.week);
                    setSelectedDayOfWeek(null);
                  }}
                  className="p-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl transition-colors font-bold flex items-center gap-1 text-xs"
                >
                  {t('common.nextWeek')} <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-3">
              <div className={`flex flex-wrap items-center gap-1.5 ${planningView === 'grid' ? 'lg:hidden' : ''}`}>
                <button
                  onClick={() => setSelectedDayOfWeek(null)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    selectedDayOfWeek === null ? 'bg-cyan-600 text-white shadow-md' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {t('planning.weekView')}
                </button>

                {currentWeekDays.map(day => {
                  const isToday = day.dateStr === getTodayDateString();
                  const isSelected = selectedDayOfWeek === day.dayIndex;
                  return (
                    <button
                      key={day.dayIndex}
                      onClick={() => setSelectedDayOfWeek(day.dayIndex)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex flex-col items-center ${
                        isSelected 
                          ? 'bg-slate-900 text-white shadow-md' 
                          : isToday 
                            ? 'bg-cyan-100 text-cyan-900 border border-cyan-300' 
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      <span>{day.name.substring(0, 3)}</span>
                      <span className="text-[9px] opacity-85">{day.formattedShort}</span>
                    </button>
                  );
                })}
              </div>
              {/* Bascule Liste / Grille : ordinateur uniquement (la grille serait illisible sur téléphone). */}
              <div className="hidden rounded-xl bg-slate-100 p-1 lg:flex" role="group" aria-label={t('planning.matrix.viewLabel')}>
                {['list', 'grid'].map(view => (
                  <button
                    key={view}
                    type="button"
                    aria-pressed={planningView === view}
                    onClick={() => setPlanningView(view)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${planningView === view ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
                  >
                    {t(`planning.matrix.views.${view}`)}
                  </button>
                ))}
              </div>
              </div>
            </div>

            {planningMatrix && (
              <div className="hidden lg:block">
                <PlanningMatrix
                  t={t}
                  locale={dateLocale}
                  today={today}
                  matrix={planningMatrix}
                  filter={planningMatrixFilter}
                  onFilterChange={setPlanningMatrixFilter}
                  showSaturday={planningMatrixSaturday}
                  onToggleSaturday={setPlanningMatrixSaturday}
                  isCurrentWeek={planningIsCurrentWeek}
                  onToday={() => {
                    const current = isoWeekOf(today);
                    setSelectedYear(current.year);
                    setSelectedWeek(current.week);
                    setSelectedDayOfWeek(null);
                  }}
                  canCreate={canCreatePlans}
                  onCreate={openMatrixCreate}
                  onOpenTask={openMatrixTask}
                  onOpenMember={setPlanningMemberRow}
                  slotLabel={translatePlanSlot}
                  renderCellDetail={renderPlanningCellDetail}
                />
              </div>
            )}

            {planningMemberRow && planningMemberData && (
              <PlanningMemberSheet
                t={t}
                locale={dateLocale}
                name={planningMemberRow.name}
                data={planningMemberData}
                slotLabel={translatePlanSlot}
                canEdit={canCreatePlans}
                onOpenTask={(task, date) => {
                  setPlanningMemberRow(null);
                  openMatrixTask(task, planningMemberRow, date);
                }}
                onShowWeek={week => showPlanningListFor(week.dates[0], planningMemberRow, true)}
                onClose={() => setPlanningMemberRow(null)}
              />
            )}

            <div className={`space-y-4 max-w-4xl mx-auto ${planningView === 'grid' ? 'lg:hidden' : ''}`}>
              {(() => {
                const mergedPlans = groupPlanningAssignments(visiblePlans, isAdmin || canViewAllPlanning ? projectPlans : visiblePlans)
                  .sort((a, b) => new Date(a.date || 0) - new Date(b.date || 0));

                if (mergedPlans.length === 0) {
                  return (
                    <div className="py-16 text-center bg-white border border-slate-200/80 rounded-3xl shadow-sm space-y-3 dark:bg-white dark:border-slate-200">
                      <div className="w-12 h-12 bg-cyan-50 text-cyan-600 rounded-2xl mx-auto flex items-center justify-center">
                        <FolderOpen className="w-6 h-6" />
                      </div>
                      <h4 className="text-sm font-bold text-slate-800">{t('planning.noTask')}</h4>
                      <p className="text-xs text-slate-400 max-w-xs mx-auto">{t('planning.noTaskDescription', { week: selectedWeek })}{selectedDayOfWeek ? ` (${t('planning.day')} ${selectedDayOfWeek})` : ''}.</p>
                    </div>
                  );
                }

                return mergedPlans.map(plan => {
                  const isToday = plan.date === getTodayDateString();
                  return (
                    <PlanningPlanCard
                      key={plan.firestoreId || plan.assignmentGroupId}
                      t={t}
                      plan={plan}
                      isToday={isToday}
                      dateLabel={formatDateFr}
                      slotLabel={translatePlanSlot}
                      fallbackTimeLabel={date => fallbackPlanTimeLabel(workSchedule, date)}
                      canManage={canManagePlan(plan, planManagementContext)}
                      onOpenPdf={handleDownloadSinglePdf}
                      onEdit={handleOpenEditPlan}
                      onDuplicate={canCreatePlans ? handleDuplicatePlan : undefined}
                      onDelete={handleDeletePlan}
                    />
                  );
                });
              })()}
            </div>
          </div>
        )}

        {activeTab === 'workers' && hasAccess('workers') && (
          <div className="space-y-6">
            <div className="bg-gradient-to-r from-slate-900 via-emerald-950 to-slate-900 text-white p-6 md:p-8 rounded-3xl shadow-lg border border-emerald-900/40 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div className="flex items-center gap-4">
                <div className="p-4 bg-emerald-600/20 border border-emerald-400/30 rounded-2xl">
                  <Users className="w-7 h-7 text-emerald-400" />
                </div>
                <div>
                  <h2 className="text-xl font-black tracking-wide">{t('workers.title')}</h2>
                  <p className="text-xs text-slate-300 mt-0.5">{t('workers.description')}</p>
                </div>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input type="text" value={workerSearch} onChange={e => setWorkerSearch(e.target.value)} placeholder={t('workers.searchPlaceholder')} className="w-full pl-10 pr-4 py-2.5 bg-black/40 border border-white/20 rounded-xl text-xs text-white placeholder-slate-400 focus:outline-none" />
              </div>
            </div>

            {isAdmin && (
              <section className="space-y-4 rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm md:p-6">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Équipes du chantier</h3>
                  <p className="mt-1 text-xs text-slate-500">Les affectations et rôles sont enregistrés sur l’adhésion de chaque membre.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={activeProjectArchived}
                    onClick={() => {
                      if (!billingAllows(BILLING_ACTIONS.CREATE_TEAM, countActiveTeams(projectTeams, myProjectCode))) return;
                      resetProjectTeamDraft();
                      setShowCreateProjectTeamModal(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    Créer une équipe
                    {!checkBillingLimit({
                      action: BILLING_ACTIONS.CREATE_TEAM,
                      plan: resolveBillingPlan({ project: activeChantierObj }),
                      used: countActiveTeams(projectTeams, myProjectCode),
                    }).allowed && (
                      <span title={t('billing.locked')} className="inline-flex items-center gap-0.5 rounded-full bg-white/20 px-1.5 py-0.5 text-[10px]">
                        <Lock className="h-3 w-3" aria-hidden="true" /> {t('billing.proOnly')}
                      </span>
                    )}
                  </button>
                  {!activeProjectArchived && (
                    <button
                      type="button"
                      onClick={() => setArchiveDialog({ kind: 'project', archived: true })}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      <Archive className="h-3.5 w-3.5" aria-hidden="true" /> {t('billing.archive.action')}
                    </button>
                  )}
                  <WorkScheduleSettings
                    t={t}
                    locale={dateLocale}
                    schedule={hasCustomWorkSchedule ? activeChantierObj.workSchedule : null}
                    isCustom={hasCustomWorkSchedule}
                    onSave={saveWorkSchedule}
                    onReset={() => saveWorkSchedule(null)}
                    onNotify={showFeedbackToast}
                  />
                </div>

                {projectTeams.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {projectTeams.map(team => (
                      <div key={team.firestoreId} className="flex min-w-0 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                        {renamingProjectTeamId === team.firestoreId ? (
                          <form onSubmit={event => handleRenameProjectTeam(event, team)} className="flex min-w-0 items-center gap-2">
                            <input
                              value={renamingProjectTeamName}
                              onChange={event => setRenamingProjectTeamName(event.target.value)}
                              maxLength={80}
                              required
                              autoFocus
                              className="w-32 rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-900"
                            />
                            <button type="submit" className="text-[10px] font-bold text-emerald-700">OK</button>
                            <button type="button" onClick={() => setRenamingProjectTeamId(null)} className="text-[10px] text-slate-500">Annuler</button>
                          </form>
                        ) : (
                          <div className="flex min-w-0 items-center gap-2">
                            <span className={`max-w-40 truncate text-xs font-semibold ${team.status === 'active' ? 'text-slate-700' : 'text-slate-400'}`}>{team.name}</span>
                            {team.status !== 'active' && (
                              <span className="shrink-0 rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-600">{t('billing.teamArchive.badge')}</span>
                            )}
                            <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[10px] text-slate-500">
                              {projectRoster.filter(member => member.teamId === team.teamId).length}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingProjectTeamId(team.firestoreId);
                                setRenamingProjectTeamName(team.name);
                              }}
                              className="shrink-0 text-[10px] font-semibold text-slate-500 hover:text-emerald-700"
                            >
                              Renommer
                            </button>
                            {team.status === 'active' && !activeProjectArchived && (
                              <button
                                type="button"
                                onClick={() => setArchiveDialog({ kind: 'team', team })}
                                className="shrink-0 text-[10px] font-semibold text-slate-500 hover:text-red-700"
                              >
                                {t('billing.teamArchive.action')}
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            <div className="bg-white border border-slate-200/80 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
              <p className="text-xs font-semibold text-slate-600" aria-live="polite">
                {t('workers.activeMembers', { count: projectRoster.length })}
                <span className="mx-2 text-slate-300">•</span>
                {t('workers.fieldWorkersCount', { count: projectRoster.filter(member => member.isFieldWorker).length })}
                <span className="mx-2 text-slate-300">•</span>
                {t('workers.results', { count: filteredWorkers.length })}
              </p>
              <div className="flex flex-wrap gap-2">
                {projectSpecialties.length > 0 && (
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                    <span>{t('scope.specialtyFilter')}</span>
                    <select value={projectSpecialtyFilter} onChange={e => setProjectSpecialtyFilter(e.target.value)} className="min-w-40 max-w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:bg-white outline-none">
                      <option value="all">{t('scope.allSpecialties')}</option>
                      {projectSpecialties.map(specialty => <option key={specialty} value={specialty}>{specialty}</option>)}
                    </select>
                  </label>
                )}
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                  <span>{t('workers.filterRole')}</span>
                  <select value={workerRoleFilter} onChange={e => setWorkerRoleFilter(e.target.value)} className="min-w-40 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:bg-white outline-none">
                    <option value="all">{t('workers.allRoles')}</option>
                    {workerRoles.map(role => (
                      <option key={role} value={role}>
                        {getAssignedWorkerRoleLabel({
                          projectMembership: role === 'admin'
                            ? { chantierRole: 'admin' }
                            : { terrainRole: role },
                        })}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-2 lg:grid-cols-3">
              {filteredWorkers.map(user => {
                const canSeePhone = hasAccessToPhone(user);
                const membership = memberships.find(record => record.firestoreId === user.membershipId);
                const canManageTeamAssignment = isAdmin
                  && !activeProjectArchived
                  && user.membershipStatus === 'approved'
                  && user.membershipId
                  && user.chantierRole !== 'admin'
                  && user.membershipId === canonicalMembershipId(user.uid || user.firestoreId, myProjectCode)
                  && membership;
                const workerCardKey = `${myProjectCode}:${user.uid || user.firestoreId}`;
                const workerDetailsId = `worker-details-${encodeURIComponent(workerCardKey)}`;
                const isWorkerCardExpanded = expandedWorkerCards[workerCardKey] === true;
                const assignedTeam = activeProjectTeams.find(team =>
                  team.firestoreId === user.teamId || team.teamId === user.teamId
                );
                // Direction de chantier / bureau : pas d'équipe affichée ni modifiable (un ancien teamId est ignoré ici).
                const userIsFieldRole = isFieldWorkerRole(user.terrainRole || 'compagnon');
                // Intérimaire / externe : étiquette avec la fin de mission (anciens membres : salariés, rien affiché).
                const mission = membership ? missionBadge(membership) : null;
                return (
                  <div key={user.firestoreId} className="bg-white border border-slate-200/80 hover:border-emerald-500/50 p-5 md:p-6 rounded-3xl shadow-sm hover:shadow-xl transition-all flex flex-col dark:bg-white dark:border-slate-200">
                    <div className="space-y-4">
                      <div className="flex items-start gap-3">
                        <div className="min-w-0 flex-1">
                          <h3 className="text-lg font-extrabold leading-tight text-slate-900">{user.firstName} {user.name}</h3>
                          <div className="mt-2 flex flex-wrap gap-2">
                            <span className="rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
                              {getAssignedWorkerRoleLabel(user)}
                            </span>
                            {userIsFieldRole && (
                              <span className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                                {assignedTeam?.name || 'Sans équipe'}
                              </span>
                            )}
                            {mission && (
                              <span className={`rounded-xl border px-2.5 py-1 text-[11px] font-semibold ${
                                mission.overdue ? 'border-red-200 bg-red-50 text-red-700' : 'border-amber-200 bg-amber-50 text-amber-800'
                              }`}>
                                {t(`access.type.${mission.type}`)}{mission.endAt ? ` · ${t(mission.overdue ? 'access.overdue' : 'access.until', { date: mission.endAt })}` : ''}
                              </span>
                            )}
                            {mission && canManageTeamAssignment && (
                              <button
                                type="button"
                                onClick={() => setMissionFor(membership)}
                                className="rounded-xl border border-indigo-200 bg-white px-2.5 py-1 text-[11px] font-bold text-indigo-700 transition-colors hover:bg-indigo-50"
                              >
                                {t('access.manageMission')}
                              </button>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          aria-expanded={isWorkerCardExpanded}
                          aria-controls={workerDetailsId}
                          aria-label={`${isWorkerCardExpanded ? 'Masquer' : 'Afficher'} les options de ${user.firstName} ${user.name}`}
                          onClick={() => setExpandedWorkerCards(current => ({
                            ...current,
                            [workerCardKey]: !current[workerCardKey],
                          }))}
                          className="shrink-0 rounded-xl border border-slate-200 p-2 text-slate-500 transition-colors hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700"
                        >
                          <ChevronDown className={`h-4 w-4 transition-transform ${isWorkerCardExpanded ? 'rotate-180' : ''}`} aria-hidden="true" />
                        </button>
                      </div>

                      {canSeePhone && user.phone ? (
                        <a 
                          href={`tel:${user.phone.replace(/\s+/g, '')}`}
                          className="flex items-center gap-3 rounded-2xl border border-emerald-200/70 bg-emerald-50/60 p-3 text-xs text-slate-700 transition-colors hover:bg-emerald-100/80"
                          title={t('workers.phoneDirect')}
                        >
                          <span className="rounded-xl bg-emerald-600 p-2 text-white shadow-sm">
                            <Phone className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <span>
                            <span className="block text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                              {t('workers.phoneDirect')}
                            </span>
                            <span className="font-mono text-sm font-bold text-slate-900">
                              {formatPhoneFr(user.phone)}
                            </span>
                          </span>
                        </a>
                      ) : (
                        <span className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-slate-500">
                          <span className="rounded-xl bg-amber-500 p-2 text-white">
                            <Phone className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <span>{canSeePhone ? 'Téléphone non renseigné' : t('workers.hiddenNumber')}</span>
                        </span>
                      )}

                      <div
                        id={workerDetailsId}
                        hidden={!isWorkerCardExpanded}
                        className="space-y-4 border-t border-slate-100 pt-4"
                      >
                          {canManageTeamAssignment && (
                            <>
                              <div className="grid gap-2 rounded-2xl border border-slate-100 bg-slate-50 p-3 sm:grid-cols-2">
                                {userIsFieldRole ? (
                                <label className="block min-w-0">
                                  <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-500">Équipe</span>
                                  <select
                                    value={user.teamId || ''}
                                    onChange={event => {
                                      const nextTeamId = event.target.value;
                                      const nextRole = !nextTeamId && user.terrainRole === 'chef_equipe'
                                        ? 'compagnon'
                                        : user.terrainRole || 'compagnon';
                                      handleUpdateMembershipTeam(membership, nextTeamId, nextRole);
                                    }}
                                    className="w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs text-slate-800"
                                  >
                                    <option value="">Sans équipe</option>
                                    {projectTeams.map(team => (
                                      <option key={team.firestoreId} value={team.firestoreId} disabled={team.status !== 'active'}>{team.name}</option>
                                    ))}
                                  </select>
                                </label>
                                ) : (
                                <div className="min-w-0">
                                  <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-500">Équipe</span>
                                  <p className="rounded-lg border border-dashed border-slate-200 bg-white px-2 py-2 text-xs text-slate-500">
                                    {t('workers.teamNotApplicable')}
                                  </p>
                                </div>
                                )}
                                <label className="block min-w-0">
                                  <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-500">Rôle terrain</span>
                                  <select
                                    value={user.terrainRole || 'compagnon'}
                                    onChange={event => {
                                      if (event.target.value === '__create_team__') {
                                        resetProjectTeamDraft();
                                        setNewProjectTeamLeadId(membership.firestoreId);
                                        setNewProjectTeamMemberIds([membership.firestoreId]);
                                        setShowCreateProjectTeamModal(true);
                                      } else {
                                        handleUpdateMembershipTeam(membership, user.teamId || '', event.target.value);
                                      }
                                    }}
                                    className="w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs text-slate-800"
                                  >
                                    <option value="compagnon">Compagnon</option>
                                    <option value="compagnon_interimaire">{t('scope.roles.interimCompanion')}</option>
                                    <option value="chef_equipe" disabled={!user.teamId}>Chef d'équipe</option>
                                    {!user.teamId && <option value="__create_team__">Créer une équipe et nommer chef</option>}
                                    {['direction_chantier', 'bureau_coordination'].map(role => (
                                      <option key={role} value={role}>
                                        {t(role === 'direction_chantier' ? 'scope.roles.siteDirection' : 'scope.roles.officeCoordination')}
                                        {isTerrainRoleAllowed(activeBillingPlanId, role) ? '' : ` · ${t('billing.proOnly')}`}
                                      </option>
                                    ))}
                                    <option value="intervenant">{t('scope.roles.intervenant')}</option>
                                  </select>
                                </label>
                              </div>

                              <div className="space-y-2 rounded-2xl border border-indigo-100 bg-indigo-50/50 p-3">
                                <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-700">
                                  <input
                                    type="checkbox"
                                    checked={membership.canManageEquipment === true}
                                    onChange={event => handleUpdateMembershipCapabilities(membership, {
                                      canManageEquipment: event.target.checked,
                                    })}
                                  />
                                  Peut gérer les affectations d'outillage
                                </label>
                                <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-700">
                                  <input
                                    type="checkbox"
                                    checked={getDispatchDraft(membership).enabled}
                                    onChange={event => updateDispatchDraft(membership, {
                                      enabled: event.target.checked,
                                    })}
                                  />
                                  Peut dispatcher les réclamations
                                </label>
                                {getDispatchDraft(membership).enabled && (
                                  <fieldset className="space-y-1 border-t border-indigo-100 pt-2">
                                    <legend className="mb-1 text-[10px] font-bold uppercase tracking-wide text-slate-500">
                                      Équipes autorisées
                                    </legend>
                                    {activeProjectTeams.map(team => {
                                      const draftTeamIds = getDispatchDraft(membership).teamIds;
                                      const checked = draftTeamIds.includes(team.firestoreId);
                                      return (
                                        <label key={team.firestoreId} className="flex items-center gap-2 text-[11px] text-slate-700">
                                          <input
                                            type="checkbox"
                                            checked={checked}
                                            onChange={event => updateDispatchDraft(membership, {
                                              teamIds: event.target.checked
                                                ? [...new Set([...draftTeamIds, team.firestoreId])]
                                                : draftTeamIds.filter(teamId => teamId !== team.firestoreId),
                                            })}
                                          />
                                          {team.name}
                                        </label>
                                      );
                                    })}
                                  </fieldset>
                                )}
                                {getDispatchDraft(membership).enabled && getDispatchDraft(membership).teamIds.length === 0 && (
                                  <p role="alert" className="text-[11px] font-semibold text-amber-700">
                                    {t('accounts.dispatchTeamsRequired')}
                                  </p>
                                )}
                                {getDispatchDraft(membership).dirty && (
                                  <div className="flex gap-2">
                                    <button
                                      type="button"
                                      disabled={getDispatchDraft(membership).enabled && getDispatchDraft(membership).teamIds.length === 0}
                                      onClick={() => handleSaveDispatchDraft(membership)}
                                      className="rounded-lg bg-indigo-600 px-3 py-1.5 text-[11px] font-bold text-white disabled:cursor-not-allowed disabled:opacity-40"
                                    >
                                      {t('accounts.dispatchSave')}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setDispatchDraft(current => {
                                        const { [membership.firestoreId]: _discarded, ...rest } = current;
                                        return rest;
                                      })}
                                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-600"
                                    >
                                      {t('accounts.dispatchCancel')}
                                    </button>
                                  </div>
                                )}
                              </div>
                            </>
                          )}

                          {!canSeePhone && (
                            <button
                              type="button"
                              onClick={() => handleRequestPhoneNumber(user)}
                              className="text-xs font-semibold text-amber-800 hover:underline"
                            >
                              {t('workers.requestPhone')}
                            </button>
                          )}

                          <div className="text-[11px] font-medium text-slate-400">
                            {t('workers.registeredOn')} {user.joinedAt || t('common.unknownDate')}
                          </div>

                          {(isAdmin || String(user.uid || user.firestoreId) === String(currentUser.uid || currentUser.firestoreId)) && (
                            <div className="flex flex-col gap-2 border-t border-slate-100 pt-3 sm:flex-row">
                              <button onClick={() => handleOpenUserModal(user)} className="flex-1 rounded-xl bg-slate-100 py-2 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-200">{t('common.edit')}</button>
                              {isAdmin && String(user.uid || user.firestoreId) !== String(currentUser.uid || currentUser.firestoreId) && (
                                <button onClick={() => handleDeleteUser(user)} className="rounded-xl bg-red-50 px-3 py-2 text-xs font-bold text-red-700 transition-colors hover:bg-red-100" title={t('workers.removeFromProject')}>{t('workers.removeFromProject')}</button>
                              )}
                            </div>
                          )}
                      </div>
                    </div>
                  </div>
                );
              })}

              {filteredWorkers.length === 0 && (
                <div className="col-span-full py-16 text-center bg-white border border-slate-200/80 rounded-3xl shadow-sm space-y-3 dark:bg-white dark:border-slate-200">
                  <div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-2xl mx-auto flex items-center justify-center">
                    <Users className="w-6 h-6" />
                  </div>
                  <h4 className="text-sm font-bold text-slate-800">{t('workers.noWorkers')}</h4>
                  <p className="text-xs text-slate-400 max-w-xs mx-auto">{t('workers.noWorkersDescription')}</p>
                </div>
              )}
            </div>

            {isAdmin && projectArchivedUsers.length > 0 && (
              <div className="mt-12 space-y-4 pt-8 border-t border-slate-200">
                <div className="flex items-center gap-2 text-slate-700">
                  <Archive className="w-5 h-5 text-slate-500" />
                  <h3 className="text-base font-bold">{t('workers.accessHistory')}</h3>
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm dark:bg-white dark:border-slate-200">
                  <div className="divide-y divide-slate-100">
                    {projectArchivedUsers.map((arch, idx) => (
                      <div key={arch.historyKey || arch.firestoreId || `${arch.userUid || arch.email}-${idx}`} className="p-4 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2 text-xs">
                        <div>
                          <span className="font-bold text-slate-800 text-sm">{arch.firstName} {arch.name}</span>
                          <span className="ml-2 px-2 py-0.5 bg-slate-100 text-slate-600 rounded-lg">{arch.role}</span>
                          <p className="text-slate-400 mt-0.5">
                            {arch.historyType === 'membership'
                              ? `Accès retiré le : ${(arch.removedAt || '').slice(0, 10) || 'Date inconnue'}`
                              : `Ancienne archive de compte · Supprimé le : ${arch.deletedAt || 'Date inconnue'}`}
                          </p>
                        </div>
                        <span className={`self-start sm:self-auto px-2.5 py-1 font-semibold rounded-xl border ${arch.historyType === 'membership' ? 'bg-red-50 text-red-700 border-red-100' : 'bg-slate-50 text-slate-600 border-slate-200'}`}>
                          {arch.historyType === 'membership'
                            ? (arch.currentlyRevoked ? 'Accès actuellement révoqué' : 'Ancienne révocation')
                            : 'Archive historique'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'tools' && hasAccess('tools') && scopeChoiceLists.tools.length > 0 && (
          <div className="mb-4">
            <ScopeBar t={t} kind="tools" choices={scopeChoiceLists.tools} value={currentScope('tools')} onChange={value => setDataScopes(current => ({ ...current, tools: value }))} />
          </div>
        )}
        {activeTab === 'tools' && hasAccess('tools') && currentScope('tools') !== ACTIVE_SCOPE && (
          <ScopedOverview
            t={t}
            kind="tools"
            documents={scopedDocuments.tools.documents}
            loading={scopedDocuments.tools.loading}
            error={scopedDocuments.tools.error}
            projectNames={scopeProjectNames}
            managed={scopeManaged.tools}
            depotCompanyId={depotCompanyId}
            canTransfer
            busyId={transferBusyId}
            onTransfer={handleTransferTool}
          />
        )}
        {activeTab === 'tools' && hasAccess('tools') && currentScope('tools') === ACTIVE_SCOPE && (
          <EquipmentModeGate
            t={t}
            projectCode={myProjectCode}
            call={callProjectAdmin}
            // Mode « par personne » : vue de l'entreprise, sans verrou par chantier.
            renderAssignee={setup => (
              <CompanyEquipmentView
                t={t}
                locale={dateLocale}
                setup={setup}
                uid={authenticatedUserId}
                teamLead={isTeamLead && activeTeamId ? { projectCode: myProjectCode, teamId: activeTeamId } : null}
                call={callProjectAdmin}
                projectName={equipmentContext.projectName}
                onNotify={showFeedbackToast}
              />
            )}
          >
            <EquipmentTab
              projectField={<ProjectField t={t} activeCode={myProjectCode} projects={creationProjects} hint={creationProjects.length > 1 ? t('dataScope.toolProjectHint') : ''} />}
              t={t}
              locale={dateLocale}
              tools={projectEquipment}
              models={projectEquipmentModels}
              members={projectRoster}
              assignees={approvedEquipmentAssignees}
              teams={activeProjectTeams}
              context={equipmentContext}
              actions={equipmentActions}
              loanedIn={projectLoanedInEquipment}
            />
          </EquipmentModeGate>
        )}

        {/* Documents : la lecture exige une adhésion approuvée (règles) ; révoqué = onglet masqué et abonnement coupé. */}
        {activeTab === 'documents' && hasAccess('documents') && (
          <Suspense fallback={null}>
            <DocumentsPanel
              key={myProjectCode}
              t={t}
              locale={dateLocale}
              db={db}
              projectCode={myProjectCode}
              uid={authenticatedUserId}
              userName={`${currentUser?.firstName || ''} ${currentUser?.name || ''}`.trim()}
              isManager={isDocumentManager(activeMembership)}
              readOnly={activeProjectArchived}
              members={documentMembers}
              projectName={activeChantierObj?.name || myProjectCode}
            />
          </Suspense>
        )}

        {activeTab === 'company' && canOpenCompanyPage({ isAdmin, isCompanyAdmin, companyId: billingCompanyId }) && (
          <CompanyProjectPage
            key={billingCompany ? 'company-loaded' : 'company-pending'}
            t={t}
            company={billingCompany}
            canEditCompany={Boolean(isCompanyAdmin && billingCompanyId)}
            onSaveCompany={saveCompanyProfile}
            project={activeChantierObj}
            canEditProject={isAdmin && Boolean(activeChantierObj) && !activeProjectArchived}
            onEditProject={() => setShowEditChantierDetails(true)}
            onChangeEntryPolicy={saveEntryPolicy}
            scheduleSettings={isAdmin && activeChantierObj && !activeProjectArchived ? (
              <WorkScheduleSettings
                t={t}
                locale={dateLocale}
                schedule={hasCustomWorkSchedule ? activeChantierObj.workSchedule : null}
                isCustom={hasCustomWorkSchedule}
                onSave={saveWorkSchedule}
                onReset={() => saveWorkSchedule(null)}
                onNotify={showFeedbackToast}
              />
            ) : null}
            projects={companyProjectList(myApprovedChantiers, activeProjectCode)}
            onSwitchProject={handleSwitchChantier}
            companyWorkspace={isEnterpriseCompany ? { count: companyVisibleChantiers.length, onOpen: openCompanyView } : null}
            // Outillage : mode de gestion et gestionnaires du parc (le serveur vérifie l'administrateur d'entreprise).
            equipmentDepot={depotCompanyId ? (
              <section aria-labelledby="company-depot-title" data-company-depot className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div>
                  <h3 id="company-depot-title" className="text-sm font-black text-slate-900">{t('dataScope.depot')}</h3>
                  <p className="text-xs text-slate-500">{t('dataScope.depotHint')}</p>
                </div>
                <ScopedOverview
                  t={t}
                  kind="tools"
                  documents={scopedDocuments.depot.documents}
                  loading={scopedDocuments.depot.loading}
                  error={scopedDocuments.depot.error}
                  projectNames={scopeProjectNames}
                  managed={scopeManaged.tools}
                  depotCompanyId={depotCompanyId}
                  canTransfer
                  busyId={transferBusyId}
                  onTransfer={handleTransferTool}
                />
              </section>
            ) : null}
            equipmentSettings={isCompanyAdmin && myProjectCode && equipmentModesEnabled() ? (
              <EquipmentSettings t={t} projectCode={myProjectCode} call={callProjectAdmin} onNotify={showFeedbackToast} />
            ) : null}
            // Bandeau : formule du projet actif, même source que la barre du haut (un projet historique
            // reste Pro). Quota : formule réelle du compte (abonnement, comme le serveur), une fois
            // l'entreprise chargée.
            projectPlanId={activeBillingPlanId}
            legacyProject={isLegacyProject(activeChantierObj)}
            plan={canCreateChantiers && !companyLoading ? {
              id: newChantierPlanId,
              used: countActiveProjects(chantiers, ownedProjectsScope),
              limit: BILLING_PLANS[newChantierPlanId].maxActiveProjects,
              locked: projectCreationLocked,
              canCreate: true,
            } : null}
            onCreateChantier={() => {
              if (projectCreationLocked) openBillingLimit(BILLING_ACTIONS.CREATE_PROJECT, BILLING_PLANS[newChantierPlanId].maxActiveProjects);
              else setShowCreateChantierModal(true);
            }}
            onUpgrade={canManageBilling ? () => openBillingPanel({ highlight: BILLING_PLAN_IDS.PRO }) : null}
            onNotify={showFeedbackToast}
          />
        )}

        {activeTab === 'accounts' && isAdmin && (
          <div className="space-y-6">
            <div className="bg-gradient-to-r from-slate-900 via-purple-950 to-slate-900 text-white p-6 md:p-8 rounded-3xl shadow-lg border border-purple-900/40 flex items-center gap-4">
              <div className="p-4 bg-purple-600/20 border border-purple-400/30 rounded-2xl">
                <UserCheck className="w-7 h-7 text-purple-400" />
              </div>
              <div>
                <h2 className="text-xl font-black tracking-wide">{t('accounts.title')}</h2>
                <p className="text-xs text-slate-300 mt-0.5">{t('accounts.description')} <strong className="font-mono text-white">{myProjectCode}</strong></p>
              </div>
            </div>

            <div className="space-y-4">
              {pendingUsers.map(user => {
                const linkedMembership = pendingMembershipsByUserUid.get(String(user.uid || user.firestoreId || '').trim());
                return (
                  <div key={user.firestoreId} className="bg-white border border-slate-200/80 p-6 rounded-3xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 shadow-sm dark:bg-white dark:border-slate-200">
                    <div>
                      <h3 className="text-base font-bold text-slate-900">{user.firstName} {user.name} <span className="text-xs font-normal text-slate-500">({user.email})</span></h3>
                      <p className="text-xs text-slate-500 mt-1 flex items-center gap-1.5"><Phone className="w-3.5 h-3.5 text-emerald-600" /> <span className="font-mono">{formatPhoneFr(user.phone)}</span></p>
                      <p className="text-xs text-slate-500 mt-1">{t('access.origin')} <span className="font-mono text-slate-700">{myProjectCode}</span> · {t('accounts.requestedOn')} {String(linkedMembership?.requestedAt || user.createdAt || '').slice(0, 10) || t('common.unknownDate')}</p>
                      {linkedMembership && <p className="mt-2 text-[10px] font-bold uppercase tracking-wide text-amber-700">{t('accounts.pendingAccount')}</p>}
                    </div>
                    <div className="flex items-center gap-2 w-full sm:w-auto">
                      <button onClick={() => handleOpenApproveModal(user, linkedMembership || null)} className="flex-1 sm:flex-none px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl shadow-md shadow-emerald-600/20 transition-all">{t('accounts.approveAssign')}</button>
                      <button onClick={() => handleRejectAccount(user, linkedMembership || null)} className="flex-1 sm:flex-none px-4 py-2.5 bg-red-50 hover:bg-red-100 text-red-600 text-xs font-bold rounded-xl transition-colors">{t('common.reject')}</button>
                    </div>
                  </div>
                );
              })}

              {standalonePendingMemberships.map(membership => (
                <div key={membership.firestoreId} className="bg-white border border-amber-200/80 p-6 rounded-3xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 shadow-sm dark:bg-white">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">{membership.userName || t('common.worker')} <span className="ml-2 text-[10px] font-bold uppercase tracking-wide text-amber-700">{t('accounts.projectAccessRequest')}</span></h3>
                    <p className="text-xs text-slate-500 mt-1">{t('access.origin')} <span className="font-mono text-slate-700">{membership.projectCode}</span> · {t('accounts.requestedOn')} {(membership.requestedAt || '').slice(0, 10) || t('common.unknownDate')}</p>
                  </div>
                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    <button onClick={() => setAccessDecisionFor(membership)} className="flex-1 sm:flex-none px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl shadow-md shadow-emerald-600/20 transition-all">{t('access.decide')}</button>
                    <button onClick={() => handleRejectMembership(membership)} className="flex-1 sm:flex-none px-4 py-2.5 bg-red-50 hover:bg-red-100 text-red-600 text-xs font-bold rounded-xl transition-colors">{t('common.reject')}</button>
                  </div>
                </div>
              ))}

              {pendingUsers.length === 0 && standalonePendingMemberships.length === 0 && (
                <div className="py-16 text-center bg-white border border-slate-200/80 rounded-3xl shadow-sm space-y-3 dark:bg-white dark:border-slate-200">
                  <div className="w-12 h-12 bg-purple-50 text-purple-600 rounded-2xl mx-auto flex items-center justify-center">
                    <UserCheck className="w-6 h-6" />
                  </div>
                  <h4 className="text-sm font-bold text-slate-800">{t('accounts.noPending')}</h4>
                  <p className="text-xs text-slate-400 max-w-xs mx-auto">{t('accounts.noPendingDescription')}</p>
                </div>
              )}
            </div>
          </div>
        )}
      </main>
      </div>

      <PrivacyFooter />

      {showCreateProjectTeamModal && isAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={handleCreateProjectTeam}
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl bg-white shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-project-team-title"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 sm:px-6">
              <div>
                <h3 id="create-project-team-title" className="text-base font-bold text-slate-900">Créer une équipe</h3>
                <p className="mt-1 text-xs text-slate-500">Les membres resteront enregistrés sur leurs adhésions au chantier.</p>
              </div>
              <button
                type="button"
                onClick={closeCreateProjectTeamModal}
                disabled={isCreatingProjectTeam}
                aria-label="Fermer"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-5 p-5 sm:p-6">
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-slate-700">Nom de l'équipe *</span>
                <input
                  type="text"
                  value={newProjectTeamName}
                  onChange={event => setNewProjectTeamName(event.target.value)}
                  maxLength={80}
                  required
                  autoFocus
                  placeholder="Ex. Équipe Plombiers"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-emerald-500"
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-slate-700">Spécialité / corps d'état</span>
                  <input
                    type="text"
                    value={newProjectTeamSpecialty}
                    onChange={event => setNewProjectTeamSpecialty(event.target.value)}
                    maxLength={80}
                    placeholder="Ex. Plomberie"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-emerald-500"
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-slate-700">Zone / secteur</span>
                  <input
                    type="text"
                    value={newProjectTeamZone}
                    onChange={event => setNewProjectTeamZone(event.target.value)}
                    maxLength={100}
                    placeholder="Ex. Bâtiment B — étage 2"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-emerald-500"
                  />
                </label>
              </div>

              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-slate-700">Chef d'équipe (facultatif)</span>
                <select
                  value={newProjectTeamLeadId}
                  onChange={event => setNewProjectTeamLeadId(event.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-emerald-500"
                >
                  <option value="">Aucun chef d'équipe pour le moment</option>
                  {approvedProjectTeamCandidates.map(member => (
                    <option key={member.membershipId} value={member.membershipId}>
                      {`${member.firstName || ''} ${member.name || ''}`.trim()}
                    </option>
                  ))}
                </select>
                <span className="mt-1.5 block text-[11px] text-slate-500">
                  Le chef sélectionné sera automatiquement affecté à cette équipe.
                </span>
              </label>

              <div>
                <div className="mb-2 flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-slate-700">Membres à affecter (facultatif)</span>
                  <span className="text-[11px] text-slate-500">{selectedProjectTeamCandidates.length} sélectionné(s)</span>
                </div>
                <div className="relative">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="search"
                    value={projectTeamMemberSearch}
                    onChange={event => setProjectTeamMemberSearch(event.target.value)}
                    placeholder="Rechercher un membre approuvé..."
                    className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 outline-none focus:border-emerald-500"
                  />
                  {projectTeamMemberSearch.trim() && (
                    <div className="absolute inset-x-0 top-full z-20 mt-1 max-h-44 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg">
                      {filteredProjectTeamCandidates.length > 0 ? filteredProjectTeamCandidates.map(member => {
                        const isSelected = selectedProjectTeamCandidates.some(
                          selectedMember => selectedMember.membershipId === member.membershipId
                        );
                        const fullName = `${member.firstName || ''} ${member.name || ''}`.trim();
                        return (
                          <button
                            key={member.membershipId}
                            type="button"
                            onClick={() => {
                              if (isSelected) {
                                setNewProjectTeamMemberIds(current => current.filter(id => id !== member.membershipId));
                                if (newProjectTeamLeadId === member.membershipId) setNewProjectTeamLeadId('');
                              } else {
                                setNewProjectTeamMemberIds(current => [...new Set([...current, member.membershipId])]);
                              }
                              setProjectTeamMemberSearch('');
                            }}
                            className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left hover:bg-emerald-50"
                          >
                            <span className="min-w-0">
                              <span className="block truncate text-xs font-semibold text-slate-800">{fullName}</span>
                              {member.specialty && (
                                <span className="block truncate text-[10px] text-slate-500">{member.specialty}</span>
                              )}
                            </span>
                            <span className={`shrink-0 text-[10px] font-semibold ${isSelected ? 'text-emerald-700' : 'text-slate-500'}`}>
                              {isSelected ? 'Sélectionné' : 'Ajouter'}
                            </span>
                          </button>
                        );
                      }) : (
                        <p className="px-3 py-3 text-xs text-slate-500">Aucun membre trouvé.</p>
                      )}
                    </div>
                  )}
                </div>
                <div className="mt-2 flex min-h-7 flex-wrap gap-1.5">
                  {selectedProjectTeamCandidates.map(member => {
                    const fullName = `${member.firstName || ''} ${member.name || ''}`.trim();
                    const isTeamLead = member.membershipId === newProjectTeamLeadId;
                    return (
                      <span key={member.membershipId} className="inline-flex max-w-full items-center gap-1 rounded-full bg-emerald-50 py-1 pl-2.5 pr-1 text-[10px] font-semibold text-emerald-800">
                        <span className="max-w-40 truncate">{fullName}{isTeamLead ? ' · Chef' : ''}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setNewProjectTeamMemberIds(current => current.filter(id => id !== member.membershipId));
                            if (isTeamLead) setNewProjectTeamLeadId('');
                          }}
                          aria-label={`Retirer ${fullName}`}
                          className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-emerald-700 hover:bg-emerald-100"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    );
                  })}
                  {selectedProjectTeamCandidates.length === 0 && (
                    <span className="text-[11px] text-slate-400">Aucun membre sélectionné.</span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-col-reverse gap-2 border-t border-slate-100 px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
              <button
                type="button"
                onClick={closeCreateProjectTeamModal}
                disabled={isCreatingProjectTeam}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={isCreatingProjectTeam || !newProjectTeamName.trim()}
                className="rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isCreatingProjectTeam ? "Création..." : "Créer l'équipe"}
              </button>
            </div>
          </form>
        </div>
      )}

      {showPhoneRequestModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl border border-slate-100 overflow-hidden dark:bg-white">
            <div className="px-6 py-4 bg-amber-500 text-slate-950 flex justify-between items-center">
              <h3 className="text-base font-bold flex items-center gap-2">
                <Phone className="w-4 h-4" /> {t('accounts.phoneRequestTitle')}
              </h3>
              <button type="button" onClick={() => setShowPhoneRequestModal(false)} className="w-8 h-8 rounded-full bg-black/10 hover:bg-black/20 flex items-center justify-center text-xs font-bold">✕</button>
            </div>

            <div className="p-6 space-y-4">
              {myIncomingPhoneRequests.length > 0 ? (
                myIncomingPhoneRequests.map(req => (
                  <div key={req.firestoreId} className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                    <p className="text-xs text-slate-800">
                      {t('accounts.phoneRequestMessage', { name: req.requesterName })}
                    </p>
                    <div className="flex gap-2 justify-end">
                      <button 
                        onClick={() => handleAnswerPhoneRequest(req.firestoreId, false)}
                        className="px-3 py-1.5 bg-red-100 text-red-700 text-xs font-bold rounded-xl hover:bg-red-200"
                      >
                        {t('common.reject')}
                      </button>
                      <button 
                        onClick={() => handleAnswerPhoneRequest(req.firestoreId, true)}
                        className="px-3 py-1.5 bg-emerald-600 text-white text-xs font-bold rounded-xl hover:bg-emerald-500"
                      >
                        {t('accounts.acceptPhoneRequest')}
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-xs text-slate-500 text-center py-6">{t('accounts.noPhoneRequests')}</p>
              )}

              <div className="flex justify-end pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setShowPhoneRequestModal(false)} className="px-5 py-2.5 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl">{t('common.close')}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {resolvingReclamation && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <form onSubmit={handleConfirmResolveReclamation} className="bg-white rounded-3xl w-full max-w-md shadow-2xl border border-slate-100 overflow-hidden dark:bg-white">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-100 flex justify-between items-center">
              <div>
                <h3 className="text-base font-bold text-slate-900">Mettre à jour le signalement</h3>
                <p className="text-xs text-slate-500 truncate max-w-[280px]">"{resolvingReclamation.observation}"</p>
              </div>
              <button type="button" onClick={() => setResolvingReclamation(null)} className="w-8 h-8 rounded-full bg-slate-200/60 hover:bg-slate-200 text-slate-600 flex items-center justify-center text-xs font-bold">✕</button>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Statut de l'intervention *</label>
                <select 
                  id="interventionStatus"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 font-semibold focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none"
                >
                  <option value="Fait">🟢 Résolu / Fait</option>
                  <option value="Occupant absent">🚨 Client / Occupant Absent</option>
                  <option value="Réintervenir">⚠️ À réintervenir</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Note de suivi des équipes *</label>
                <textarea
                  id="resolutionText"
                  required
                  value={resolutionText}
                  onChange={e => setResolutionText(e.target.value)}
                  placeholder="Ex : Personne ne répond à l'interphone / Changement du siphon effectué / Fuite persistante..."
                  className="w-full p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 h-28 focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none resize-none"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setResolvingReclamation(null)} className="px-5 py-2.5 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors">Annuler</button>
                <button type="submit" className="px-5 py-2.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl shadow-lg shadow-emerald-600/20 transition-all">Enregistrer l'intervention</button>
              </div>
            </div>
          </form>
        </div>
      )}

      {editingSignalement && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <form onSubmit={handleSaveEditSignalement} className="bg-white rounded-3xl w-full max-w-md max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-100 dark:bg-white">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-100 flex justify-between items-center">
              <div>
                <h3 className="text-base font-bold text-slate-900">Modifier le signalement</h3>
                <p className="text-xs text-slate-500">Logement {editingSignalement.apartment}</p>
              </div>
              <button type="button" onClick={() => setEditingSignalement(null)} className="w-8 h-8 rounded-full bg-slate-200/60 hover:bg-slate-200 text-slate-600 flex items-center justify-center text-xs font-bold">✕</button>
            </div>

            <div className="p-6 space-y-4">
              {canTransferReclamation(editingSignalement) && (
                <fieldset className="p-3.5 border border-slate-200 rounded-xl space-y-2">
                  <legend className="text-xs font-bold text-slate-800">Équipes affectées (5 maximum)</legend>
                  {isTeamLead && <p className="text-xs text-slate-500">Les autres équipes déjà affectées sont conservées.</p>}
                  {activeProjectTeams.filter(team =>
                    isAdmin || isTeamLead || allowedReclamationTeamIds.includes(team.firestoreId)
                  ).map(team => {
                    const teamId = team.firestoreId;
                    const locked = isTeamLead && teamId !== activeTeamId
                      && reclamationTeamIds(editingSignalement).includes(teamId);
                    return (
                      <label key={teamId} className="flex items-center gap-2 text-xs text-slate-700">
                        <input type="checkbox" checked={editReclamationTeamIds.includes(teamId)} disabled={locked}
                          onChange={event => setEditReclamationTeamIds(previous => event.target.checked
                            ? [...previous, teamId]
                            : previous.filter(id => id !== teamId))} />
                        {team.name}
                      </label>
                    );
                  })}
                </fieldset>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Contenu de la réclamation *</label>
                <textarea
                  required
                  value={editSignalementText}
                  onChange={e => setEditSignalementText(e.target.value)}
                  className="w-full p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 h-28 focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none resize-none"
                />
              </div>

              <div className="p-3.5 bg-blue-50/60 border border-blue-200/70 rounded-2xl space-y-3">
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <span className="text-xs font-bold text-slate-800">📅 Prévoir un rendez-vous</span>
                  <input
                    type="checkbox"
                    checked={Boolean(editingSignalement.hasRdv)}
                    onChange={e => setEditingSignalement({
                      ...editingSignalement,
                      hasRdv: e.target.checked,
                      rdvDate: e.target.checked ? (editingSignalement.rdvDate || today) : '',
                      rdvTime: e.target.checked ? (editingSignalement.rdvTime || '09:00') : ''
                    })}
                    className="w-4 h-4 rounded text-blue-600 border-slate-300"
                  />
                </label>
                {editingSignalement.hasRdv && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">Date *</label>
                      <input
                        type="date"
                        required
                        value={editingSignalement.rdvDate || ''}
                        onChange={e => setEditingSignalement({ ...editingSignalement, rdvDate: e.target.value })}
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">Heure *</label>
                      <input
                        type="time"
                        required
                        value={editingSignalement.rdvTime || ''}
                        onChange={e => setEditingSignalement({ ...editingSignalement, rdvTime: e.target.value })}
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setEditingSignalement(null)} className="px-5 py-2.5 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors">Annuler</button>
                <button type="submit" className="px-5 py-2.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-500 rounded-xl shadow-lg shadow-blue-600/20 transition-all">Enregistrer les modifications</button>
              </div>
            </div>
          </form>
        </div>
      )}

      {showAddReclamationModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <form onSubmit={handleCreateReclamation} className="bg-white p-6 rounded-3xl w-full max-w-md space-y-4 shadow-2xl dark:bg-white">
            <div className="flex justify-between items-center pb-2 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900">Nouvelle Réclamation</h3>
              <button type="button" onClick={() => setShowAddReclamationModal(false)}>✕</button>
            </div>

            <ProjectField
              t={t}
              activeCode={myProjectCode}
              projects={creationProjects}
              onChange={code => {
                setShowAddReclamationModal(false);
                setNewReclamationTargetTeamIds([]);
                switchChantierAndReopen(code, 'reclamations', () => setShowAddReclamationModal(true));
              }}
            />

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Bâtiment / Résidence</label>
              <input
                type="text"
                placeholder="ex: Bâtiment A"
                value={newReclamation.building}
                onChange={e => setNewReclamation({ ...newReclamation, building: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">N° Appartement / Logement *</label>
              <input
                type="text"
                required
                placeholder="ex: A-102"
                value={newReclamation.apartment}
                onChange={e => setNewReclamation({ ...newReclamation, apartment: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Étage</label>
                <input
                  type="text"
                  placeholder="ex: 2ème"
                  value={newReclamation.floor}
                  onChange={e => setNewReclamation({ ...newReclamation, floor: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Nom Client / Lot</label>
                <input
                  type="text"
                  placeholder="ex: Dupont"
                  value={newReclamation.clientName}
                  onChange={e => setNewReclamation({ ...newReclamation, clientName: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Niveau d'urgence *</label>
              <select
                value={newReclamation.urgency}
                onChange={e => setNewReclamation({ ...newReclamation, urgency: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold outline-none"
              >
                <option value="Normal">🟢 Normal</option>
                <option value="Urgent">⚠️ Urgent</option>
                <option value="Critique">🚨 Critique</option>
              </select>
            </div>

            {(isAdmin || canDispatchReclamations) && (
              <fieldset className="rounded-2xl border border-indigo-100 bg-indigo-50/50 p-3">
                <legend className="px-1 text-xs font-bold text-slate-800">
                  Équipes destinataires {isAdmin ? '(optionnel)' : '*'}
                </legend>
                <div className="max-h-28 space-y-1 overflow-y-auto">
                  {reclamationTargetTeamOptions.map(team => (
                    <label key={team.firestoreId} className="flex items-center gap-2 text-xs text-slate-700">
                      <input
                        type="checkbox"
                        checked={newReclamationTargetTeamIds.includes(team.firestoreId)}
                        onChange={event => setNewReclamationTargetTeamIds(current =>
                          event.target.checked
                            ? [...new Set([...current, team.firestoreId])]
                            : current.filter(teamId => teamId !== team.firestoreId)
                        )}
                      />
                      {team.name}
                    </label>
                  ))}
                  {reclamationTargetTeamOptions.length === 0 && (
                    <p className="text-[11px] text-slate-500">{t('complaints.dispatchNoAllowedTeams')}</p>
                  )}
                </div>
              </fieldset>
            )}

            <div className="p-3.5 bg-blue-50/60 border border-blue-200/70 rounded-2xl space-y-3">
  <label className="flex items-center justify-between cursor-pointer">
    <span className="text-xs font-bold text-slate-800">📅 Y a-t-il un RDV prévu pour cette réclamation ?</span>
    <input
      type="checkbox"
      checked={!!newReclamation.hasRdv}
      onChange={e => setNewReclamation({
        ...newReclamation,
        hasRdv: e.target.checked,
        rdvDate: e.target.checked ? (newReclamation.rdvDate || getTodayDateString()) : '',
        rdvTime: e.target.checked ? (newReclamation.rdvTime || '09:00') : ''
      })}
      className="w-4 h-4 rounded text-blue-600 border-slate-300 focus:ring-blue-500 cursor-pointer"
    />
  </label>

  {newReclamation.hasRdv && (
    <div className="grid grid-cols-2 gap-3 pt-1">
      <div>
        <label className="block text-[11px] font-semibold text-slate-700 mb-1">Date du RDV *</label>
        <input
          type="date"
          required={newReclamation.hasRdv}
          value={newReclamation.rdvDate}
          onChange={e => setNewReclamation({ ...newReclamation, rdvDate: e.target.value })}
          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold outline-none"
        />
      </div>

      <div>
        <label className="block text-[11px] font-semibold text-slate-700 mb-1">Heure du RDV *</label>
        <input
          type="time"
          required={newReclamation.hasRdv}
          value={newReclamation.rdvTime}
          onChange={e => setNewReclamation({ ...newReclamation, rdvTime: e.target.value })}
          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold outline-none"
        />
      </div>
    </div>
  )}
</div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Observation / Problème constaté *</label>
              <textarea
                required
                placeholder="Ex: Fuite sous lavabo salle de bain..."
                value={newReclamation.observation}
                onChange={e => setNewReclamation({ ...newReclamation, observation: e.target.value })}
                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs h-24"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAddReclamationModal(false)} className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl">Annuler</button>
              <button type="submit" className="px-4 py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-500 rounded-xl shadow-md shadow-red-600/20">Enregistrer</button>
            </div>
          </form>
        </div>
      )}

      {showUserModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl border border-slate-100 overflow-hidden max-h-[90vh] overflow-y-auto dark:bg-white">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-100 flex justify-between items-center">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-sm">
                  ⚙️
                </div>
                <h3 className="text-base font-bold text-slate-900">Modifier le profil</h3>
              </div>
              <button 
                type="button" 
                onClick={() => setShowUserModal(false)}
                className="w-8 h-8 rounded-full bg-slate-200/60 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition-colors text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveUserModal} className="p-6 space-y-4">
              <div className="flex flex-col items-center justify-center space-y-3 pb-2 border-b border-slate-100">
                <div className="relative group">
                  {userModalData.photoURL ? (
                    <img 
                      src={userModalData.photoURL} 
                      alt="Aperçu profil" 
                      className="w-20 h-20 rounded-2xl object-cover border-2 border-slate-200 shadow-md" 
                    />
                  ) : (
                    <div className="w-20 h-20 rounded-2xl bg-blue-600 text-white flex items-center justify-center font-black text-2xl shadow-md">
                      {userModalData.name ? userModalData.name.charAt(0).toUpperCase() : 'U'}
                    </div>
                  )}
                </div>

                <div className="flex flex-col items-center">
                  <label className="cursor-pointer px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-all border border-slate-200 shadow-xs flex items-center gap-2">
                    <span>📷 Choisir une photo</span>
                    <input 
                      type="file" 
                      accept="image/*" 
                      onChange={(e) => {
                        const file = e.target.files[0];
                        if (file) {
                          const reader = new FileReader();
                          reader.onloadend = () => {
                            setUserModalData({ ...userModalData, photoURL: reader.result });
                          };
                          reader.readAsDataURL(file);
                        }
                      }} 
                      className="hidden" 
                    />
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nom *</label>
                <input 
                  type="text" 
                  value={userModalData.name} 
                  onChange={e => setUserModalData({...userModalData, name: e.target.value})} 
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all font-medium" 
                  required 
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Prénom *</label>
                <input 
                  type="text" 
                  value={userModalData.firstName} 
                  onChange={e => setUserModalData({...userModalData, firstName: e.target.value})} 
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all font-medium" 
                  required 
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Numéro de téléphone *</label>
                <input 
                  type="tel" 
                  value={userModalData.phone} 
                  onChange={e => setUserModalData({...userModalData, phone: e.target.value})} 
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all font-medium" 
                  required 
                />
              </div>

              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-slate-800 block">Partager mon numéro</span>
                  <span className="text-[10px] text-slate-500">Autoriser son affichage public dans l'onglet Effectifs.</span>
                </div>
                <input 
                  type="checkbox" 
                  checked={userModalData.sharePhone} 
                  onChange={e => setUserModalData({...userModalData, sharePhone: e.target.checked})} 
                  className="w-4 h-4 rounded text-blue-600 border-slate-300 focus:ring-blue-500 cursor-pointer" 
                />
              </div>

              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-slate-800 block">Mode Repos (Horaires de travail)</span>
                  <span className="text-[10px] text-slate-500">Suspendre les alertes hors horaires chantier.</span>
                </div>
                <input 
                  type="checkbox" 
                  checked={userModalData.restModeEnabled} 
                  onChange={e => setUserModalData({...userModalData, restModeEnabled: e.target.checked})} 
                  className="w-4 h-4 rounded text-blue-600 border-slate-300 focus:ring-blue-500 cursor-pointer" 
                />
              </div>

              {isAdmin && userModalData.firestoreId !== authenticatedUserId && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Rôle</label>
                  <select 
                    value={userModalData.role} 
                    onChange={e => setUserModalData({...userModalData, role: e.target.value})}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none font-semibold mb-2"
                  >
                    {APPROVAL_ROLES.map(role => (
                      <option key={role.value} value={role.value}>{t(role.label)}</option>
                    ))}
                    <option value="Employé">👷‍♂️ Employé</option>
                    <option value="Intérimaire">⚡ Intérimaire</option>
                    <option value="Apprenti">📘 Apprenti</option>
                    <option value="Autre">✍️ Autre (Personnalisé)</option>
                  </select>

                  {userModalData.role === 'Autre' && (
                    <input 
                      type="text" 
                      required
                      value={userModalData.customRole} 
                      onChange={e => setUserModalData({...userModalData, customRole: e.target.value})}
                      placeholder="Tapez le rôle personnalisé..."
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none font-semibold"
                    />
                  )}
                </div>
              )}

              {/* SECTION GESTION DES NOTIFICATIONS PAR ONGLET PAR L'ADMIN */}
              {isAdmin && (
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                    <Bell className="w-3.5 h-3.5 text-blue-600" />
                    <span>Activer les notifications par onglet :</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 bg-slate-50 p-3 rounded-2xl border border-slate-200/70 text-xs">
                    <label className="flex items-center gap-2 cursor-pointer font-medium">
                      <input 
                        type="checkbox" 
                        checked={userModalData.notifTabs?.planning ?? true} 
                        onChange={e => setUserModalData({
                          ...userModalData, 
                          notifTabs: {...userModalData.notifTabs, planning: e.target.checked}
                        })} 
                        className="rounded text-blue-600 w-4 h-4" 
                      />
                      <span>📅 Planning</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer font-medium">
                      <input 
                        type="checkbox" 
                        checked={userModalData.notifTabs?.requests ?? true} 
                        onChange={e => setUserModalData({
                          ...userModalData, 
                          notifTabs: {...userModalData.notifTabs, requests: e.target.checked}
                        })} 
                        className="rounded text-blue-600 w-4 h-4" 
                      />
                      <span>📦 Matériel</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer font-medium">
                      <input 
                        type="checkbox" 
                        checked={userModalData.notifTabs?.reclamations ?? true} 
                        onChange={e => setUserModalData({
                          ...userModalData, 
                          notifTabs: {...userModalData.notifTabs, reclamations: e.target.checked}
                        })} 
                        className="rounded text-blue-600 w-4 h-4" 
                      />
                      <span>⚠️ Réclamations</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer font-medium">
                      <input 
                        type="checkbox" 
                        checked={userModalData.notifTabs?.workers ?? true} 
                        onChange={e => setUserModalData({
                          ...userModalData, 
                          notifTabs: {...userModalData.notifTabs, workers: e.target.checked}
                        })} 
                        className="rounded text-blue-600 w-4 h-4" 
                      />
                      <span>👥 Effectifs</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer font-medium">
                      <input 
                        type="checkbox" 
                        checked={userModalData.notifTabs?.tools ?? true} 
                        onChange={e => setUserModalData({
                          ...userModalData, 
                          notifTabs: {...userModalData.notifTabs, tools: e.target.checked}
                        })} 
                        className="rounded text-blue-600 w-4 h-4" 
                      />
                      <span>🔧 Outillage</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer font-medium">
                      <input 
                        type="checkbox" 
                        checked={userModalData.notifTabs?.pointage ?? true} 
                        onChange={e => setUserModalData({
                          ...userModalData, 
                          notifTabs: {...userModalData.notifTabs, pointage: e.target.checked}
                        })} 
                        className="rounded text-blue-600 w-4 h-4" 
                      />
                      <span>⏱️ Pointage</span>
                    </label>
                  </div>
                </div>
              )}

              {isAdmin && userModalData.firestoreId !== authenticatedUserId && (
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                    <Shield className="w-3.5 h-3.5 text-blue-600" />
                    <span>Autorisations d'accès aux onglets :</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 bg-slate-50 p-3 rounded-2xl border border-slate-200/70 text-xs">
                    <label className="flex items-center gap-2 cursor-pointer font-medium">
                      <input type="checkbox" checked={userModalData.canViewPlanning} onChange={e => setUserModalData({...userModalData, canViewPlanning: e.target.checked})} className="rounded text-blue-600 w-4 h-4" />
                      <span>📅 Planning</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer font-medium">
                      <input type="checkbox" checked={userModalData.canViewRequests} onChange={e => setUserModalData({...userModalData, canViewRequests: e.target.checked})} className="rounded text-blue-600 w-4 h-4" />
                      <span>📦 Matériel</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer font-medium">
                      <input type="checkbox" checked={userModalData.canViewReclamations} onChange={e => setUserModalData({...userModalData, canViewReclamations: e.target.checked})} className="rounded text-blue-600 w-4 h-4" />
                      <span>⚠️ Réclamations (Voir)</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer font-medium">
                      <input type="checkbox" checked={userModalData.canViewWorkers} onChange={e => setUserModalData({...userModalData, canViewWorkers: e.target.checked})} className="rounded text-blue-600 w-4 h-4" />
                      <span>👥 Effectifs</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer font-medium">
                      <input type="checkbox" checked={userModalData.canViewTools} onChange={e => setUserModalData({...userModalData, canViewTools: e.target.checked})} className="rounded text-blue-600 w-4 h-4" />
                      <span>🔧 Outillage</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer font-medium">
                      <input type="checkbox" checked={userModalData.canViewPointage} onChange={e => setUserModalData({...userModalData, canViewPointage: e.target.checked})} className="rounded text-blue-600 w-4 h-4" />
                      <span>⏱️ Pointage</span>
                    </label>
                  </div>

                  <div className="bg-red-50/60 p-3 rounded-2xl border border-red-200/60 mt-2">
                    <label className="flex items-center gap-2 cursor-pointer font-bold text-xs text-red-900">
                      <input type="checkbox" checked={userModalData.canAddReclamation} onChange={e => setUserModalData({...userModalData, canAddReclamation: e.target.checked})} className="rounded text-red-600 w-4 h-4" />
                      <span>➕ Autoriser à créer des réclamations</span>
                    </label>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nouveau mot de passe (optionnel)</label>
                <input 
                  type="password" 
                  placeholder="Laisser vide pour ne pas changer" 
                  value={userModalData.password} 
                  onChange={e => setUserModalData({...userModalData, password: e.target.value})} 
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all" 
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                <button 
                  type="button" 
                  onClick={() => setShowUserModal(false)} 
                  className="px-5 py-2.5 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
                >
                  Annuler
                </button>
                <button 
                  type="submit" 
                  className="px-5 py-2.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl shadow-lg shadow-emerald-600/20 transition-all"
                >
                  Enregistrer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showApproveModal && userToApprove && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center overflow-x-clip p-4 z-50">
          <form onSubmit={handleConfirmApprove} className="bg-white p-6 rounded-3xl w-full max-w-md min-w-0 space-y-4 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto overflow-x-clip dark:bg-white">
            <div>
              <h3 className="text-lg font-bold text-slate-900">Approuver {userToApprove.firstName} {userToApprove.name}</h3>
              <p className="text-xs text-slate-500 mt-0.5">Définissez son rôle, ses accès et ses notifications par onglet.</p>
            </div>
            
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">{t('accounts.approvalProfileRole')}</label>
              <select 
                value={selectedRoleToAssign} 
                onChange={e => {
                  const role = e.target.value;
                  setSelectedRoleToAssign(role);
                  setApprovePermissions(current => ({ ...current, ...approvalAccessPreset(role) }));
                }}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none font-semibold mb-2"
              >
                {APPROVAL_ROLES.map(role => (
                  <option key={role.value} value={role.value}>{t(role.label)}</option>
                ))}
              </select>
              <p className="text-xs text-slate-600">{t('accounts.approvalRoleHint')}</p>
              <p className="mt-1 text-xs text-slate-600">{t('accounts.approvalPresetHint')}</p>
            </div>

            <div className="pt-2 border-t border-slate-100">
              <AccessDecisionFields
                t={t}
                value={approveDecision}
                onChange={setApproveDecision}
                projects={accessTargetProjects}
                missionQuota={missionQuota}
                showErrors={approveDecisionSubmitted}
              />
            </div>

            <div className="pt-2 border-t border-slate-100 space-y-2">
              <span className="text-xs font-bold text-slate-800 block">Activer les notifications par onglet :</span>
              <div className="grid grid-cols-2 gap-2 bg-slate-50 p-3 rounded-2xl border border-slate-200/70 text-xs">
                <label className="flex items-center gap-2 cursor-pointer font-medium">
                  <input type="checkbox" checked={approvePermissions.notifTabs.planning} onChange={e => setApprovePermissions({...approvePermissions, notifTabs: {...approvePermissions.notifTabs, planning: e.target.checked}})} className="rounded text-blue-600 w-4 h-4" />
                  <span>📅 Planning</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer font-medium">
                  <input type="checkbox" checked={approvePermissions.notifTabs.requests} onChange={e => setApprovePermissions({...approvePermissions, notifTabs: {...approvePermissions.notifTabs, requests: e.target.checked}})} className="rounded text-blue-600 w-4 h-4" />
                  <span>📦 Matériel</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer font-medium">
                  <input type="checkbox" checked={approvePermissions.notifTabs.reclamations} onChange={e => setApprovePermissions({...approvePermissions, notifTabs: {...approvePermissions.notifTabs, reclamations: e.target.checked}})} className="rounded text-blue-600 w-4 h-4" />
                  <span>⚠️ Réclamations</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer font-medium">
                  <input type="checkbox" checked={approvePermissions.notifTabs.workers} onChange={e => setApprovePermissions({...approvePermissions, notifTabs: {...approvePermissions.notifTabs, workers: e.target.checked}})} className="rounded text-blue-600 w-4 h-4" />
                  <span>👥 Effectifs</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer font-medium">
                  <input type="checkbox" checked={approvePermissions.notifTabs.tools} onChange={e => setApprovePermissions({...approvePermissions, notifTabs: {...approvePermissions.notifTabs, tools: e.target.checked}})} className="rounded text-blue-600 w-4 h-4" />
                  <span>🔧 Outillage</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer font-medium">
                  <input type="checkbox" checked={approvePermissions.notifTabs.pointage} onChange={e => setApprovePermissions({...approvePermissions, notifTabs: {...approvePermissions.notifTabs, pointage: e.target.checked}})} className="rounded text-blue-600 w-4 h-4" />
                  <span>⏱️ Pointage</span>
                </label>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 space-y-2">
              <span className="text-xs font-bold text-slate-800 block">Autorisations d'accès aux onglets :</span>
              <div className="grid grid-cols-2 gap-2 bg-slate-50 p-3 rounded-2xl border border-slate-200/70 text-xs">
                <label className="flex items-center gap-2 cursor-pointer font-medium">
                  <input type="checkbox" checked={approvePermissions.canViewPlanning} onChange={e => setApprovePermissions({...approvePermissions, canViewPlanning: e.target.checked})} className="rounded text-blue-600 w-4 h-4" />
                  <span>📅 Planning</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer font-medium">
                  <input type="checkbox" checked={approvePermissions.canViewRequests} onChange={e => setApprovePermissions({...approvePermissions, canViewRequests: e.target.checked})} className="rounded text-blue-600 w-4 h-4" />
                  <span>📦 Matériel</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer font-medium">
                  <input type="checkbox" checked={approvePermissions.canViewReclamations} onChange={e => setApprovePermissions({...approvePermissions, canViewReclamations: e.target.checked})} className="rounded text-blue-600 w-4 h-4" />
                  <span>⚠️ Réclamations (Voir)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer font-medium">
                  <input type="checkbox" checked={approvePermissions.canViewWorkers} onChange={e => setApprovePermissions({...approvePermissions, canViewWorkers: e.target.checked})} className="rounded text-blue-600 w-4 h-4" />
                  <span>👥 Effectifs</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer font-medium">
                  <input type="checkbox" checked={approvePermissions.canViewTools} onChange={e => setApprovePermissions({...approvePermissions, canViewTools: e.target.checked})} className="rounded text-blue-600 w-4 h-4" />
                  <span>🔧 Outillage</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer font-medium">
                  <input type="checkbox" checked={approvePermissions.canViewPointage} onChange={e => setApprovePermissions({...approvePermissions, canViewPointage: e.target.checked})} className="rounded text-blue-600 w-4 h-4" />
                  <span>⏱️ Pointage</span>
                </label>
              </div>

              <div className="bg-red-50/60 p-3 rounded-2xl border border-red-200/60 mt-2">
                <label className="flex items-center gap-2 cursor-pointer font-bold text-xs text-red-900">
                  <input type="checkbox" checked={approvePermissions.canAddReclamation} onChange={e => setApprovePermissions({...approvePermissions, canAddReclamation: e.target.checked})} className="rounded text-red-600 w-4 h-4" />
                  <span>➕ Autoriser à créer des réclamations</span>
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button type="button" onClick={() => { setShowApproveModal(false); setUserToApprove(null); setMembershipToApprove(null); }} className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-xs text-slate-700 font-bold rounded-xl transition-colors">Annuler</button>
              <button type="submit" className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-xs text-white font-bold rounded-xl shadow-md transition-all">Valider l'accès</button>
            </div>
          </form>
        </div>
      )}

      {showAddRequestModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl border border-slate-100 overflow-hidden dark:bg-white">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-100 flex justify-between items-center">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center font-bold text-sm">
                  📦
                </div>
                <h3 className="text-base font-bold text-slate-900">Demande de Matériel & Fournitures</h3>
              </div>
              <button 
                type="button" 
                onClick={() => setShowAddRequestModal(false)}
                className="w-8 h-8 rounded-full bg-slate-200/60 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition-colors text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateRequest} className="p-6 space-y-4">
              <ProjectField
                t={t}
                activeCode={myProjectCode}
                projects={creationProjects}
                onChange={code => {
                  setShowAddRequestModal(false);
                  switchChantierAndReopen(code, 'requests', () => setShowAddRequestModal(true));
                }}
              />
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Désignation du matériel *</label>
                  <input
                    type="text"
                    required
                    placeholder="ex: Coudes Ø20, Multicouche..."
                    value={newRequestData.items}
                    onChange={e => setNewRequestData({ ...newRequestData, items: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:bg-white focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 outline-none transition-all"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Quantité *</label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    required
                    value={newRequestData.quantity}
                    onChange={e => setNewRequestData({ ...newRequestData, quantity: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:bg-white focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 outline-none transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Niveau d'urgence</label>
                <select
                  value={newRequestData.urgency}
                  onChange={e => setNewRequestData({ ...newRequestData, urgency: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:bg-white focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 outline-none transition-all"
                >
                  <option value="Normal">Normal (Standard chantier)</option>
                  <option value="Urgent">Urgent (Besoin rapide)</option>
                  <option value="Critique">Critique (Bloquant)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Pièce jointe / Photo (optionnel, 600 Ko maximum)</label>
                <div className="space-y-2 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl">
                  <input
                    type="file"
                    accept=".pdf,image/*"
                    onChange={e => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const isSupported = file.type === 'application/pdf' || file.type.startsWith('image/');
                      if (!isSupported) {
                        showFeedbackToast(t('common.attachmentType'), 'error');
                        e.target.value = '';
                        return;
                      }
                      if (file.size > 600 * 1024) {
                        showFeedbackToast(t('common.attachmentTooLarge'), 'error');
                        e.target.value = '';
                        return;
                      }

                      const reader = new FileReader();
                      reader.onload = () => {
                        if (typeof reader.result === 'string') {
                          setNewRequestData(prev => ({ ...prev, attachmentName: file.name, attachmentData: reader.result }));
                        }
                      };
                      reader.onerror = () => {
                        console.error("Erreur lecture pièce jointe :", reader.error);
                        showFeedbackToast(t('common.fileReadError', { name: file.name }), 'error');
                      };
                      reader.readAsDataURL(file);
                    }}
                    className="text-xs text-slate-500 file:mr-4 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-orange-50 file:text-orange-700 hover:file:bg-orange-100 cursor-pointer"
                  />
                  {newRequestData.attachmentName && (
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-700 font-semibold truncate">📎 {newRequestData.attachmentName}</span>
                      <button
                        type="button"
                        onClick={() => setNewRequestData(prev => ({ ...prev, attachmentName: '', attachmentData: '' }))}
                        className="text-red-600 hover:text-red-700 font-bold shrink-0"
                      >
                        Retirer
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Précisions / Références</label>
                <textarea
                  placeholder="Ex: Prévoir raccord pour cuivre, livraison pour le bâtiment B..."
                  value={newRequestData.description}
                  onChange={e => setNewRequestData({ ...newRequestData, description: e.target.value })}
                  className="w-full p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 h-24 focus:bg-white focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 outline-none transition-all resize-none"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddRequestModal(false)}
                  className="px-5 py-2.5 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 text-xs font-bold text-white bg-orange-600 hover:bg-orange-500 rounded-xl shadow-lg shadow-orange-600/20 transition-all"
                >
                  Envoyer la demande
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {selectedReclamationHistory && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-4 max-h-[80vh] overflow-y-auto shadow-2xl dark:bg-white">
            <div className="flex justify-between items-center pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-base">
                Historique des interventions et statuts
              </h3>
              <button 
                onClick={() => setSelectedReclamationHistory(null)}
                className="text-slate-400 hover:text-slate-600 font-bold text-lg p-1"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3">
              {(Array.isArray(selectedReclamationHistory) 
                ? selectedReclamationHistory 
                : [selectedReclamationHistory]
              ).map((sig, idx) => (
                <div key={idx} className="p-4 bg-slate-50 rounded-2xl border border-slate-200 text-xs space-y-3">
                  <div className="flex justify-between items-center font-semibold pb-2 border-b border-slate-200/60">
                    <span className="text-slate-900 font-bold text-sm">Signalement : "{sig.observation}"</span>
                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                      sig.status === 'Fait' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                    }`}>
                      {sig.status || 'En cours'}
                    </span>
                  </div>

                  <div className="space-y-2 pt-1">
                    <p className="font-bold text-[11px] text-slate-500 uppercase tracking-wider">
                      Journal des interventions :
                    </p>
                    
                    {(sig.passages || []).map((pass, pIdx) => (
                      <div key={pIdx} className="pl-3 border-l-2 border-blue-600 text-xs space-y-1 bg-white p-3 rounded-xl border border-slate-200/80 shadow-xs">
                        <div className="flex justify-between items-center font-bold text-slate-800">
                          <span className="text-blue-700">{pass.status}</span>
                          <span className="text-[10px] text-slate-400">
                            {pass.date ? new Date(pass.date).toLocaleString(dateLocale, { dateStyle: 'short', timeStyle: 'short' }) : ''}
                          </span>
                        </div>
                        <p className="text-slate-700 font-medium">{pass.details}</p>
                        {pass.author && (
                          <p className="text-[10px] text-slate-400 italic">Par : {pass.author}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <button
              onClick={() => setSelectedReclamationHistory(null)}
              className="w-full py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition-colors"
            >
              Fermer
            </button>
          </div>
        </div>
      )}

      {showAddPlanModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <form onSubmit={async (e) => {
            e.preventDefault();
            if (!myProjectCode || (!isAdmin && (!isTeamLead || !activeTeamId))) return;

            const selectedIds = Array.isArray(newPlanData.targetUserIds)
              ? newPlanData.targetUserIds
              : ['all'];
            const selectedTeamId = isTeamLead ? activeTeamId : String(newPlanData.teamId || '').trim();
            const creatorUid = String(authUserUid).trim();
            if (!creatorUid) return;
            const selectedTeam = selectedTeamId
              ? activeProjectTeams.find(team => team.firestoreId === selectedTeamId)
              : null;
            if (selectedTeamId && !selectedTeam) {
              showFeedbackToast(t('planning.teamUnavailable'), 'error');
              return;
            }

            const isAllRecipients = selectedIds.includes('all');
            if (selectedIds.length === 0) {
              showFeedbackToast(t('planning.selectRecipient'), 'error');
              return;
            }
            const recipientMembers = isAllRecipients
              ? []
              : selectedIds.map(id => approvedProjectMembers.find(member =>
                String(member.userIdNum || member.id || '') === String(id)
                && member.membershipStatus === 'approved'
                && member.membershipId === canonicalMembershipId(
                  member.uid || member.firestoreId,
                  myProjectCode
                )
              ));
            if (!isAllRecipients && recipientMembers.some(member => !member)) {
              showFeedbackToast(t('planning.assigneeUnavailable'), 'error');
              return;
            }
            if (selectedTeamId && recipientMembers.some(member => member.teamId !== selectedTeamId)) {
              showFeedbackToast(t('planning.assigneeOutsideTeam'), 'error');
              return;
            }

            const numericRecipientIds = recipientMembers.map(member =>
              Number(member.userIdNum || member.id)
            );
            if (numericRecipientIds.some(userId => !Number.isSafeInteger(userId) || userId <= 0)) {
              showFeedbackToast(t('planning.assigneeUnavailable'), 'error');
              return;
            }
            if (!isAllRecipients) {
              let membershipSnapshots;
              try {
                membershipSnapshots = await Promise.all(recipientMembers.map(member =>
                  getDoc(doc(db, 'chantier_members', member.membershipId))
                ));
              } catch (error) {
                console.error('Erreur de vérification des adhésions avant assignation :', error);
                showFeedbackToast(t('planning.assigneeVerificationFailed'), 'error');
                return;
              }

              const normalizedProjectCode = String(myProjectCode).trim().toUpperCase();
              const currentMemberships = membershipSnapshots.map((snapshot, index) => {
                if (!snapshot.exists()) return null;
                const membership = snapshot.data();
                const uid = String(recipientMembers[index].uid || recipientMembers[index].firestoreId || '').trim();
                const projectCode = String(membership.projectCode || '').trim().toUpperCase();
                const isCanonicalApproved = membership.userUid === uid
                  && projectCode === normalizedProjectCode
                  && String(membership.status || '').trim().toLowerCase() === 'approved'
                  && snapshot.id === canonicalMembershipId(uid, normalizedProjectCode);
                return isCanonicalApproved ? membership : null;
              });
              if (currentMemberships.some(membership => !membership)) {
                showFeedbackToast(t('planning.assigneeUnavailable'), 'error');
                return;
              }
              const recipientTeamIds = currentMemberships.map(membership => getProjectTeamId(membership) || '');
              if (selectedTeamId && recipientTeamIds.some(teamId => teamId !== selectedTeamId)) {
                showFeedbackToast(t('planning.assigneeOutsideTeam'), 'error');
                return;
              }
            }

            const targetNameStr = isAllRecipients
              ? t(selectedTeamId ? 'planning.allTeam' : 'planning.allProject')
              : recipientMembers
                .map(member => `${member.firstName || ''} ${member.name || ''}`.trim())
                .filter(Boolean)
                .join(', ');
            const teamId = selectedTeamId;
            if (teamId && !projectTeams.some(team =>
              team.firestoreId === teamId
              && String(team.projectCode || '').trim().toUpperCase() === String(myProjectCode).trim().toUpperCase()
            )) {
              showFeedbackToast(t('planning.teamUnavailable'), 'error');
              return;
            }

            // Une feuille par destinataire : les règles Firestore ne peuvent prouver une requête
            // `array-contains`, seul `targetUserId` est lisible côté ouvrier.
            const planBase = {
              tasksList: newPlanData.tasksList.map(task => ({
                ...task,
                reminderTaskId: task.reminderTaskId || doc(collection(db, 'plans')).id,
              })),
              date: newPlanData.date,
              formattedDate: formatDateFr(newPlanData.date),
              files: newPlanData.files,
              projectCode: myProjectCode,
              teamId: teamId || null,
              scopeType: teamId ? 'team' : isAllRecipients ? 'project' : 'user',
              isGlobalAdminBroadcast: Boolean(isAdmin && isAllRecipients && !teamId),
              createdByUid: creatorUid,
            };
            const recipientNames = recipientMembers.map(member =>
              `${member.firstName || ''} ${member.name || ''}`.trim() || String(member.userIdNum || member.id)
            );
            let planWrites = buildPlanAssignments(
              planBase, doc(collection(db, 'plans')).id,
              isAllRecipients ? ['all'] : numericRecipientIds, recipientNames, targetNameStr
            );
            if (isTeamLead && !isAllRecipients) {
              planWrites = planWrites.map((plan, index) => teamLeadAssignment(plan, {
                uid: recipientMembers[index].uid || recipientMembers[index].firestoreId,
                legacyId: numericRecipientIds[index],
                name: recipientNames[index],
              }));
            }
            if (planWrites.length > 500) {
              showFeedbackToast('Trop de compagnons pour une assignation atomique.', 'error');
              return;
            }
            const planBatch = writeBatch(db);
            planWrites.forEach(planWrite => planBatch.set(doc(collection(db, "plans")), planWrite));
            try {
              await planBatch.commit();
            } catch (error) {
              console.error('Erreur création du planning :', error);
              showFeedbackToast(t('planning.saveError'), 'error');
              return;
            }

            // Les destinataires sont notifiés côté serveur (Cloud Function notifyPlanCreated).
            const targetWeek = isoWeekOf(newPlanData.date);
            setSelectedWeek(targetWeek.week);
            setSelectedYear(targetWeek.year);
            setSelectedDayOfWeek(null);

            setShowAddPlanModal(false);
            setNewPlanData({
              targetUserId: 'all',
              targetUserIds: ['all'],
              teamId: '',
              date: getTodayDateString(),
              tasksList: [{ ...defaultPlanTask(getTodayDateString(), PLAN_SLOT_TYPES.FULL_DAY), title: '', description: '' }],
              files: []
            });
          }} className="bg-white p-6 rounded-3xl w-full max-w-xl space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto dark:bg-white">
            <div className="flex justify-between items-center pb-2 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900">Assigner une Feuille de Route / Tâches</h3>
              <button type="button" onClick={() => setShowAddPlanModal(false)}>✕</button>
            </div>
            {newPlanData.duplicatedFrom && (
              <p className="flex items-start gap-2 rounded-xl border border-cyan-200 bg-cyan-50 px-3 py-2 text-xs text-cyan-900">
                <Copy className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {t('planning.duplicate.banner', { date: formatDateFr(newPlanData.duplicatedFrom) })}
              </p>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Date d'intervention *</label>
              <input 
                type="date" 
                value={newPlanData.date} 
                onChange={e => setNewPlanData({ ...newPlanData, date: e.target.value, tasksList: retimePlanTasks(newPlanData.tasksList, workSchedule, newPlanData.date, e.target.value) })} 
                required 
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold" 
              />
            </div>

            {isAdmin && (
              <label className="block text-xs font-semibold text-slate-700">
                {t('planning.broadcastLabel')}
                <select
                  value={newPlanData.teamId || ''}
                  onChange={e => setNewPlanData({ ...newPlanData, teamId: e.target.value, targetUserIds: ['all'] })}
                  className="mt-1 w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                >
                  <option value="">{t('planning.allProject')}</option>
                  {activeProjectTeams.map(team => (
                    <option key={team.firestoreId} value={team.firestoreId}>{team.name}</option>
                  ))}
                </select>
              </label>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Assigner à (1 ou plusieurs compagnons) :</label>
              <div className="mb-2 flex flex-wrap items-center gap-1.5" aria-label="Compagnons sélectionnés">
                <span className="text-xs font-semibold text-slate-600">
                  {newPlanData.targetUserIds.includes('all') ? 'Toute la sélection' : `${newPlanData.targetUserIds.length} sélectionné(s)`}
                </span>
                {!newPlanData.targetUserIds.includes('all') && newPlanData.targetUserIds.map(id => {
                  const member = planningAssigneeCandidates.find(u => String(u.userIdNum || u.id) === String(id));
                  return (
                    <span key={id} className="inline-flex items-center gap-1 rounded-full bg-cyan-100 px-2 py-1 text-xs font-semibold text-cyan-900">
                      {member ? `${member.firstName || ''} ${member.name || ''}`.trim() : id}
                      <button type="button" aria-label={`Retirer ${member ? `${member.firstName || ''} ${member.name || ''}`.trim() : id}`} onClick={() => setNewPlanData(prev => ({ ...prev, targetUserIds: prev.targetUserIds.filter(value => String(value) !== String(id)) }))}>×</button>
                    </span>
                  );
                })}
              </div>
              <div className="relative mb-2">
                <input type="search" value={planningAssigneeSearch} onChange={e => setPlanningAssigneeSearch(e.target.value)} placeholder="Rechercher un compagnon" aria-label="Rechercher un compagnon" className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 pr-16 text-xs" />
                {planningAssigneeSearch && <button type="button" onClick={() => setPlanningAssigneeSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-600">Effacer</button>}
              </div>
              <div className="space-y-1.5 max-h-36 overflow-y-auto p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs">
                <label className="flex items-center gap-2 font-bold text-slate-800 cursor-pointer pb-2 border-b border-slate-200">
                  <input 
                    type="checkbox" 
                    checked={!newPlanData.targetUserIds || newPlanData.targetUserIds.includes('all')}
                    onChange={e => {
                      if (e.target.checked) {
                        setNewPlanData({...newPlanData, targetUserIds: ['all']});
                      } else {
                        setNewPlanData({...newPlanData, targetUserIds: []});
                      }
                    }}
                    className="rounded text-cyan-600 w-4 h-4"
                  />
                  <span>🌐 {t(newPlanData.teamId ? 'planning.allTeam' : 'planning.allProject')}</span>
                </label>
                
                {searchPlanningMembers(planningAssigneeCandidates, planningAssigneeSearch).map(u => {
                  const uid = Number(u.userIdNum || u.id);
                  const isChecked = newPlanData.targetUserIds?.some(id => String(id) === String(uid));
                  return (
                    <label key={u.firestoreId} className="flex items-center gap-2 cursor-pointer text-slate-700 py-1">
                      <input 
                        type="checkbox"
                        checked={isChecked}
                        onChange={e => {
                          let current = [...(newPlanData.targetUserIds || [])];
                          if (current.includes('all')) current = [];
                          if (e.target.checked) {
                            current.push(uid);
                          } else {
                            current = current.filter(id => id !== uid);
                          }
                          setNewPlanData({...newPlanData, targetUserIds: current});
                        }}
                        className="rounded text-cyan-600 w-4 h-4"
                      />
                      <span>👷‍♂️ {u.firstName} {u.name} ({u.role})</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="space-y-3 pt-2">
              <div className="flex justify-between items-center">
                <label className="text-xs font-bold text-slate-800 uppercase tracking-wider">Activités / Tâches de la journée</label>
                <button
                  type="button"
                  onClick={() => {
                    const updated = [...newPlanData.tasksList, { ...defaultPlanTask(newPlanData.date), title: '', description: '' }];
                    setNewPlanData({...newPlanData, tasksList: updated});
                  }}
                  className="px-3 py-1.5 bg-cyan-50 hover:bg-cyan-100 text-cyan-700 font-bold text-xs rounded-xl transition-colors flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Ajouter une autre tâche
                </button>
              </div>

              {newPlanData.tasksList.map((tItem, idx) => (
                <div key={idx} className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-3 relative">
                  {newPlanData.tasksList.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        const updated = newPlanData.tasksList.filter((_, i) => i !== idx);
                        setNewPlanData({...newPlanData, tasksList: updated});
                      }}
                      className="absolute right-3 top-3 w-6 h-6 bg-red-100 hover:bg-red-200 text-red-700 rounded-full flex items-center justify-center text-xs font-bold"
                      title="Supprimer cette ligne"
                    >
                      ✕
                    </button>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <PlanSlotSelect
                      t={t}
                      label="Créneau / Période"
                      workSchedule={workSchedule}
                      date={newPlanData.date}
                      task={tItem}
                      onChange={patch => {
                        const updated = [...newPlanData.tasksList];
                        updated[idx] = { ...updated[idx], ...patch };
                        setNewPlanData({ ...newPlanData, tasksList: updated });
                      }}
                    />

                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Horaires affichés</label>
                      <input
                        type="text"
                        value={tItem.timeLabel}
                        onChange={e => {
                          const updated = [...newPlanData.tasksList];
                          updated[idx].timeLabel = e.target.value;
                          setNewPlanData({...newPlanData, tasksList: updated});
                        }}
                        placeholder="ex: 08h00 - 12h00"
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold outline-none"
                      />
                      <p className="mt-1 text-[10px] text-slate-500">Pour le rappel, commencez par une heure : 08h00 ou 08:00.</p>
                    </div>
                  </div>

                  <div>
                    <input 
                      type="text" 
                      placeholder="Titre de la tâche (ex: Bat. 15 LGT 361 - Pose des nourrices)" 
                      value={tItem.title} 
                      onChange={e => {
                        const updated = [...newPlanData.tasksList];
                        updated[idx].title = e.target.value;
                        setNewPlanData({...newPlanData, tasksList: updated});
                      }} 
                      required 
                      className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold outline-none" 
                    />
                  </div>

                  <div>
                    <textarea 
                      placeholder="Consignes particulières pour cette tâche..." 
                      value={tItem.description} 
                      onChange={e => {
                        const updated = [...newPlanData.tasksList];
                        updated[idx].description = e.target.value;
                        setNewPlanData({...newPlanData, tasksList: updated});
                      }} 
                      className="w-full p-2.5 bg-white border border-slate-200 rounded-xl text-xs h-16 outline-none resize-none" 
                    />
                  </div>

                  <PlanCategoryField
                    t={t}
                    task={tItem}
                    categories={planCategories.categories}
                    onCreate={planCategories.create}
                    onArchive={planCategories.setArchived}
                    onSelect={category => {
                      const updated = [...newPlanData.tasksList];
                      updated[idx] = applyCategoryToTask(updated[idx], category);
                      setNewPlanData({ ...newPlanData, tasksList: updated });
                    }}
                  />
                </div>
              ))}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Documents PDF joints (plans, fiches techniques)</label>
              <input 
                type="file" 
                accept=".pdf" 
                multiple 
                onChange={handleMultipleFilesChange} 
                className="w-full text-xs file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-cyan-50 file:text-cyan-700 hover:file:bg-cyan-100" 
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAddPlanModal(false)} className="px-4 py-2 bg-slate-100 text-xs rounded-xl font-semibold">Annuler</button>
              <button type="submit" className="px-4 py-2 bg-cyan-600 text-white text-xs rounded-xl font-bold shadow-md shadow-cyan-600/20">Publier la feuille de route</button>
            </div>
          </form>
        </div>
      )}

      {editingPlan && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <form onSubmit={async (e) => {
            e.preventDefault();
            if (!editingPlan.firestoreId || !canManagePlan(editingPlan, planManagementContext)) return;
            try {
              const selectedIds = editingPlan.targetUserIds || ['all'];
              const isAll = selectedIds.includes('all');
              const targetUserIds = isAll ? ['all'] : [...new Set(selectedIds.map(Number))];
              if (!targetUserIds.length || (!isAll && targetUserIds.some(id => !Number.isSafeInteger(id) || id <= 0))) {
                showFeedbackToast(t('planning.selectRecipient'), 'error');
                return;
              }
              const members = isAll ? [] : targetUserIds.map(id => approvedProjectMembers.find(member =>
                String(member.userIdNum || member.id) === String(id)
                && (!editingPlan.teamId || member.teamId === editingPlan.teamId)
              ));
              if (members.some(member => !member)) {
                showFeedbackToast(t('planning.assigneeUnavailable'), 'error');
                return;
              }
              const memberships = await Promise.all(members.map(member => getDoc(doc(db, 'chantier_members', member.membershipId))));
              if (memberships.some((snapshot, index) => {
                if (!snapshot.exists()) return true;
                const membership = snapshot.data();
                return membership.userUid !== (members[index].uid || members[index].firestoreId)
                  || String(membership.projectCode || '').trim().toUpperCase() !== String(myProjectCode).trim().toUpperCase()
                  || String(membership.status || '').trim().toLowerCase() !== 'approved'
                  || (editingPlan.teamId && getProjectTeamId(membership) !== editingPlan.teamId);
              })) {
                showFeedbackToast(t('planning.assigneeUnavailable'), 'error');
                return;
              }
              const names = members.map(member => `${member.firstName || ''} ${member.name || ''}`.trim() || String(member.userIdNum || member.id));
              const planBase = {
                date: editingPlan.date,
                formattedDate: formatDateFr(editingPlan.date),
                tasksList: editingPlan.tasksList,
                files: editingPlan.files || [],
                projectCode: editingPlan.projectCode,
                teamId: editingPlan.teamId || null,
                scopeType: editingPlan.teamId ? 'team' : isAll ? 'project' : 'user',
                isGlobalAdminBroadcast: Boolean(isAll && !editingPlan.teamId),
                createdByUid: String(authUserUid).trim(),
              };
              const assignments = buildPlanAssignments(planBase, editingPlan.assignmentGroupId || editingPlan.firestoreId, targetUserIds, names, editingPlan.teamId ? t('planning.allTeam') : t('planning.allProject'));
              // Feuilles personnelles d'un chef d'équipe : une par destinataire, visée par son UID (comme à la création).
              const replacements = isTeamLead && !isAll
                ? assignments.map((plan, index) => teamLeadAssignment(plan, {
                  uid: members[index].uid || members[index].firestoreId,
                  legacyId: targetUserIds[index],
                  name: names[index],
                }))
                : assignments;
              const oldIds = editingPlan.sourcePlanIds || [editingPlan.firestoreId];
              if (oldIds.length + replacements.length > 500) {
                showFeedbackToast('Trop de feuilles pour une modification atomique.', 'error');
                return;
              }
              const batch = writeBatch(db);
              // Les règles autorisent ces métadonnées à la création, mais pas leur ajout par update.
              oldIds.filter(Boolean).forEach(id => batch.delete(doc(db, 'plans', id)));
              replacements.forEach(plan => batch.set(doc(collection(db, 'plans')), plan));
              await batch.commit();
              const targetWeek = isoWeekOf(editingPlan.date);
              setSelectedWeek(targetWeek.week);
              setSelectedYear(targetWeek.year);
              setSelectedDayOfWeek(null);
              setEditingPlan(null);
            } catch (err) {
              console.error("Erreur modification plan :", err);
              showFeedbackToast(t('planning.saveError'), 'error');
            }
          }} className="bg-white p-6 rounded-3xl w-full max-w-xl space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto dark:bg-white">
            <div className="flex justify-between items-center pb-2 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900">Modifier la feuille de route</h3>
              <button type="button" onClick={() => setEditingPlan(null)}>✕</button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Date d'intervention *</label>
              <input 
                type="date" 
                value={editingPlan.date} 
                onChange={e => setEditingPlan({ ...editingPlan, date: e.target.value, tasksList: retimePlanTasks(editingPlan.tasksList, workSchedule, editingPlan.date, e.target.value) })} 
                required 
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold" 
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Assigner à (1 ou plusieurs compagnons) :</label>
              <div className="space-y-1.5 max-h-36 overflow-y-auto p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs">
                <label className="flex items-center gap-2 font-bold text-slate-800 cursor-pointer pb-2 border-b border-slate-200">
                  <input
                    type="checkbox"
                    checked={editingPlan.targetUserIds?.includes('all')}
                    onChange={e => setEditingPlan({
                      ...editingPlan,
                      targetUserIds: e.target.checked ? ['all'] : []
                    })}
                    className="rounded text-cyan-600 w-4 h-4"
                  />
                  <span>🌐 Toute l'équipe</span>
                </label>

                {approvedProjectMembers.filter(u => !editingPlan.teamId || u.teamId === editingPlan.teamId).map(u => {
                  const uid = u.userIdNum || u.id;
                  const isChecked = editingPlan.targetUserIds?.some(id => String(id) === String(uid));
                  return (
                    <label key={u.firestoreId} className="flex items-center gap-2 cursor-pointer text-slate-700 py-1">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={e => {
                          const current = (editingPlan.targetUserIds || []).filter(id => id !== 'all');
                          const updated = e.target.checked
                            ? (current.some(id => String(id) === String(uid)) ? current : [...current, uid])
                            : current.filter(id => String(id) !== String(uid));
                          setEditingPlan({ ...editingPlan, targetUserIds: updated });
                        }}
                        className="rounded text-cyan-600 w-4 h-4"
                      />
                      <span>👷‍♂️ {u.firstName} {u.name} ({u.role})</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="space-y-3 pt-2">
              <div className="flex justify-between items-center">
                <label className="text-xs font-bold text-slate-800 uppercase tracking-wider">Activités / Tâches</label>
                <button
                  type="button"
                  onClick={() => {
                    const updated = [...(editingPlan.tasksList || []), { reminderTaskId: doc(collection(db, 'plans')).id, ...defaultPlanTask(editingPlan.date), title: '', description: '' }];
                    setEditingPlan({...editingPlan, tasksList: updated});
                  }}
                  className="px-3 py-1.5 bg-cyan-50 hover:bg-cyan-100 text-cyan-700 font-bold text-xs rounded-xl transition-colors flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Ajouter une tâche
                </button>
              </div>

              {(editingPlan.tasksList || []).map((tItem, idx) => (
                <div key={idx} className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-3 relative">
                  {editingPlan.tasksList.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        const updated = editingPlan.tasksList.filter((_, i) => i !== idx);
                        setEditingPlan({...editingPlan, tasksList: updated});
                      }}
                      className="absolute right-3 top-3 w-6 h-6 bg-red-100 hover:bg-red-200 text-red-700 rounded-full flex items-center justify-center text-xs font-bold"
                    >
                      ✕
                    </button>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <PlanSlotSelect
                      t={t}
                      label="Créneau"
                      workSchedule={workSchedule}
                      date={editingPlan.date}
                      task={tItem}
                      onChange={patch => {
                        const updated = [...editingPlan.tasksList];
                        updated[idx] = { ...updated[idx], ...patch };
                        setEditingPlan({ ...editingPlan, tasksList: updated });
                      }}
                    />

                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Horaires</label>
                      <input
                        type="text"
                        value={tItem.timeLabel}
                        onChange={e => {
                          const updated = [...editingPlan.tasksList];
                          updated[idx].timeLabel = e.target.value;
                          setEditingPlan({...editingPlan, tasksList: updated});
                        }}
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold outline-none"
                      />
                      <p className="mt-1 text-[10px] text-slate-500">Pour le rappel, commencez par une heure : 08h00 ou 08:00.</p>
                    </div>
                  </div>

                  <div>
                    <input 
                      type="text" 
                      placeholder="Titre de la tâche" 
                      value={tItem.title} 
                      onChange={e => {
                        const updated = [...editingPlan.tasksList];
                        updated[idx].title = e.target.value;
                        setEditingPlan({...editingPlan, tasksList: updated});
                      }} 
                      required 
                      className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold outline-none" 
                    />
                  </div>

                  <div>
                    <textarea 
                      placeholder="Consignes..." 
                      value={tItem.description || ''} 
                      onChange={e => {
                        const updated = [...editingPlan.tasksList];
                        updated[idx].description = e.target.value;
                        setEditingPlan({...editingPlan, tasksList: updated});
                      }} 
                      className="w-full p-2.5 bg-white border border-slate-200 rounded-xl text-xs h-16 outline-none resize-none" 
                    />
                  </div>

                  <PlanCategoryField
                    t={t}
                    task={tItem}
                    categories={planCategories.categories}
                    onCreate={planCategories.create}
                    onArchive={planCategories.setArchived}
                    onSelect={category => {
                      const updated = [...editingPlan.tasksList];
                      updated[idx] = applyCategoryToTask(updated[idx], category);
                      setEditingPlan({ ...editingPlan, tasksList: updated });
                    }}
                  />
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700">Documents PDF joints (plans, fiches techniques)</label>
              <input
                type="file"
                accept=".pdf"
                multiple
                onChange={e => handleMultipleFilesChange(e, setEditingPlan)}
                className="w-full text-xs file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-cyan-50 file:text-cyan-700 hover:file:bg-cyan-100"
              />
              {(editingPlan.files || []).length > 0 && (
                <div className="space-y-1.5">
                  {editingPlan.files.map((file, idx) => (
                    <div key={`${file.name}-${idx}`} className="flex items-center justify-between gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl">
                      <span className="text-xs text-slate-700 font-semibold truncate">{file.name || 'Document.pdf'}</span>
                      <button
                        type="button"
                        onClick={() => setEditingPlan({
                          ...editingPlan,
                          files: editingPlan.files.filter((_, fileIdx) => fileIdx !== idx)
                        })}
                        className="text-[10px] text-red-600 hover:text-red-700 font-bold shrink-0"
                        title="Retirer ce document"
                      >
                        Retirer
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingPlan(null)} className="px-4 py-2 bg-slate-100 text-xs rounded-xl font-semibold">Annuler</button>
              <button type="submit" className="px-4 py-2 bg-cyan-600 text-white text-xs rounded-xl font-bold shadow-md">Enregistrer les modifications</button>
            </div>
          </form>
        </div>
      )}

      {showSmsModal && (() => {
  const smsText = buildPendingSmsText(projectRequests);
  const smsHref = `sms:?body=${encodeURIComponent(smsText)}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-slate-900">
            SMS demandes en attente
          </h3>
          <button
            type="button"
            onClick={() => setShowSmsModal(false)}
            className="text-slate-500 hover:text-slate-800"
          >
            ✕
          </button>
        </div>

        {smsText ? (
          <>
            <textarea
              readOnly
              rows={7}
              value={smsText}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3 text-sm text-slate-800"
            />

            <div className="flex flex-wrap gap-3 justify-end">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(smsText);
                  setCopiedSms(true);
                }}
                className="px-4 py-2 rounded-xl border border-slate-300 text-slate-800 font-medium hover:bg-slate-100"
              >
                {copiedSms ? 'Copié !' : 'Copier le texte'}
              </button>

              <a
                href={smsHref}
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white font-medium hover:bg-emerald-700"
              >
                Ouvrir dans SMS
              </a>
            </div>
          </>
        ) : (
          <p className="text-sm text-slate-600">
            Aucune demande avec le statut « En attente » pour le moment.
          </p>
        )}
      </div>
    </div>
  );
})()}

{showCreateChantierModal && (
  <CreateChantierSheet
    t={t}
    locale={dateLocale}
    onCreate={createChantierFromSheet}
    onOpenProject={() => {
      setShowCreateChantierModal(false);
      setActiveTab('dashboard');
    }}
    onClose={() => setShowCreateChantierModal(false)}
  />
)}

{/* --- REJOINDRE UN AUTRE CHANTIER --- */}
{showJoinChantierModal && (
  <Sheet
    placement="center"
    title={t('joinForm.title')}
    subtitle={t('joinForm.subtitle')}
    closeLabel={t('common.close')}
    onClose={() => setShowJoinChantierModal(false)}
    footer={(
      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => setShowJoinChantierModal(false)}
          className="min-h-11 rounded-xl px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100"
        >
          {t('common.cancel')}
        </button>
        <button
          type="submit"
          form="join-chantier-form"
          className="min-h-11 rounded-xl bg-slate-900 px-5 py-2 text-sm font-bold text-white hover:bg-slate-800"
        >
          {t('joinForm.submit')}
        </button>
      </div>
    )}
  >
    <form id="join-chantier-form" onSubmit={handleJoinAdditionalChantier}>
      <label htmlFor="join-chantier-code" className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
        {t('joinForm.codeLabel')} <span aria-hidden="true">*</span>
      </label>
      <input
        id="join-chantier-code"
        type="text"
        required
        autoFocus
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        placeholder={t('joinForm.codePlaceholder')}
        value={joinChantierCodeInput}
        onChange={(e) => setJoinChantierCodeInput(e.target.value.toUpperCase())}
        className="block min-h-11 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 font-mono text-base uppercase tracking-wider focus:border-slate-900 focus:outline-none sm:text-sm"
      />
    </form>
  </Sheet>
)}

{/* --- PASSER EN COMPTE CRÉATEUR --- */}
{showCreatorUpgradeModal && (
  <Sheet
    placement="center"
    title={t('creatorAccess.title')}
    closeLabel={t('common.close')}
    onClose={() => setShowCreatorUpgradeModal(false)}
    footer={(
      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => setShowCreatorUpgradeModal(false)}
          className="min-h-11 rounded-xl px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100"
        >
          {t('common.close')}
        </button>
        <button
          type="button"
          onClick={handleActivateCreatorTestAccess}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-amber-500 px-5 py-2 text-sm font-bold text-white hover:bg-amber-600"
        >
          <Crown className="h-4 w-4" aria-hidden="true" /> {t('creatorAccess.request')}
        </button>
      </div>
    )}
  >
    <p className="text-sm leading-relaxed text-slate-700">{t('creatorAccess.body')}</p>
  </Sheet>
)}
      {pushPromptMode && (
        <div
          role="dialog"
          aria-label={t(pushPromptMode === 'enable' ? 'pushPrompt.title' : 'pushPrompt.iosTitle')}
          className={`fixed left-4 right-4 z-[55] rounded-2xl border border-slate-200 bg-white p-4 shadow-xl md:hidden ${feedbackToast ? 'bottom-36' : 'bottom-4'}`}
        >
          <p className="text-sm font-bold text-slate-900">
            {t(pushPromptMode === 'enable' ? 'pushPrompt.title' : 'pushPrompt.iosTitle')}
          </p>
          <p className="mt-1 text-xs text-slate-600">
            {t(pushPromptMode === 'enable' ? 'pushPrompt.body' : 'pushPrompt.iosBody')}
          </p>
          <div className="mt-3 flex gap-2">
            {pushPromptMode === 'enable' && (
              <button
                type="button"
                onClick={handleEnablePushPrompt}
                disabled={pushPromptBusy}
                className="flex-1 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white disabled:opacity-60"
              >
                {t('pushPrompt.enable')}
              </button>
            )}
            <button
              type="button"
              onClick={snoozePushPrompt}
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700"
            >
              {t('pushPrompt.later')}
            </button>
          </div>
        </div>
      )}
      {feedbackToast && (
        <div
          role={feedbackToast.tone === 'error' ? 'alert' : 'status'}
          aria-live={feedbackToast.tone === 'error' ? 'assertive' : 'polite'}
          className={`fixed bottom-20 left-4 right-4 z-[60] flex max-w-sm items-start gap-3 rounded-xl border p-4 shadow-xl sm:bottom-4 sm:left-auto sm:right-6 ${
            feedbackToast.tone === 'error'
              ? 'border-red-200 bg-red-50 text-red-900'
              : feedbackToast.tone === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-slate-200 bg-white text-slate-900'
          }`}
        >
          <p className="flex-1 text-sm">{feedbackToast.message}</p>
          <button
            type="button"
            onClick={dismissFeedbackToast}
            className="shrink-0 rounded px-1 text-sm opacity-70 hover:opacity-100"
            aria-label={t('footer.close')}
          >
            ×
          </button>
        </div>
      )}
      {activeToast && hasProjectAccess && (
        <div className={`fixed ${feedbackToast ? 'bottom-36 sm:bottom-28' : 'bottom-6'} right-6 z-50 bg-slate-900 text-white border border-blue-500/40 p-4 rounded-2xl shadow-2xl max-w-sm animate-bounce flex items-start gap-3`}>
          <div className="p-2 bg-blue-600 rounded-xl text-white shrink-0">
            🔔
          </div>
          <div className="space-y-1 flex-1">
            <h4 className="text-xs font-bold text-blue-400">{activeToast.title}</h4>
            <p className="text-xs text-slate-200">{activeToast.message}</p>
          </div>
          <button 
            onClick={() => setActiveToast(null)} 
            className="text-slate-400 hover:text-white text-xs font-bold"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <AppContent />
    </AppErrorBoundary>
  );
}

// Ville / adresse, type et dates prévues du chantier actif (visibles par tous les membres).
// Le client et la référence interne ne sont jamais affichés ici : ils restent dans la fenêtre administrateur.
function ChantierSummaryLine({ t, project, locale, onEdit }) {
  if (!project) return null;
  const formatDate = value => (value ? new Date(`${value}T12:00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' }) : '');
  const place = [project.address, project.city].filter(Boolean).join(', ');
  const start = formatDate(project.plannedStartDate);
  const end = formatDate(project.plannedEndDate);
  const dates = start && end ? `${start} → ${end}` : start || (end ? `→ ${end}` : '');
  if (!place && !dates && !project.projectType && !onEdit) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-[11px] text-slate-300">
      {place && (
        <span className="inline-flex min-w-0 items-center gap-1">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-blue-300" aria-hidden="true" />
          <span className="break-words">{place}</span>
        </span>
      )}
      {project.projectType && <span>{t(`projectForm.types.${project.projectType}`)}</span>}
      {dates && (
        <span className="inline-flex items-center gap-1">
          <CalendarRange className="h-3.5 w-3.5 shrink-0 text-blue-300" aria-hidden="true" /> {dates}
        </span>
      )}
      {onEdit && (
        <button
          type="button"
          onClick={onEdit}
          className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-white/20 bg-white/10 px-2 py-1 text-[11px] font-semibold text-white hover:bg-white/20"
        >
          <Pencil className="h-3 w-3" aria-hidden="true" /> {t('projectForm.infoButton')}
        </button>
      )}
    </div>
  );
}

// Squelette plein écran pendant le chargement d'une page (accueil, vue Entreprise).
function FullPageSkeleton() {
  return (
    <div className="min-h-screen bg-slate-100" aria-busy="true">
      <div className="h-28 bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900" />
      <div className="mx-auto max-w-5xl space-y-4 px-4 py-8 sm:px-6">
        <div className="h-8 w-2/3 animate-pulse rounded-lg bg-slate-200" />
        <div className="grid gap-4 md:grid-cols-2">
          <div className="h-56 animate-pulse rounded-2xl bg-slate-200" />
          <div className="h-56 animate-pulse rounded-2xl bg-slate-200" />
        </div>
      </div>
    </div>
  );
}
