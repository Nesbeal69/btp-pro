import React, { useState, useMemo, useEffect, useRef, useCallback, Suspense } from 'react';
import { collection, addDoc, deleteDoc, doc, updateDoc, onSnapshot, setDoc, getDoc, getDocs, writeBatch, query, where } from 'firebase/firestore';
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
const BoutonNotifications = React.lazy(() => import("./components/BoutonNotifications"));
import Vitrine from './vitrine/Vitrine';
import { useTranslation } from './i18n/useTranslation';
import LanguageSelector from './i18n/LanguageSelector';
import {
  buildProjectMembershipFields,
  canManageProjectScope,
  getCompanyRole,
  getProjectSpecialty,
  getTerrainRole,
  hasProjectTabPermission,
  normalizeProjectMembership,
  normalizeProjectScope,
} from './utils/projectScope';

import { 
  Users, 
  ChevronDown,
  Wrench, 
  ClipboardList, 
  UserCheck, 
  Plus, 
  X, 
  Clock, 
  LogOut,
  Calendar as CalendarIcon,
  FileText,
  Download,
  Eye,
  EyeOff,
  Phone,
  Search,
  Settings,
  ArrowUpRight,
  Key,
  FolderOpen,
  Archive,
  AlertTriangle,
  CheckCircle2,
  CheckCircle,
  History,
  Home,
  Edit3,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  Shield,
  Trash2,
  Bell,
  BellOff,
  Check,
  Crown,
  Layers,
  Menu
} from 'lucide-react';

const ONE_DAY_IN_MS = 24 * 60 * 60 * 1000;
// Passe à true quand tu voudras réactiver la page vitrine
const SHOW_LANDING_PAGE = true;
const CALENDAR_WEEKDAY_DATES = Array.from({ length: 7 }, (_, index) => new Date(2024, 0, index + 1));

function getWeekNumber(date) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
}

function getTodayPlanningSelection() {
  const now = new Date();
  const day = now.getDay();
  return {
    year: now.getFullYear(),
    week: getWeekNumber(now),
    day: day === 0 ? 7 : day
  };
}

function getToolStatusStyles(status) {
  switch (status || 'Disponible') {
    case 'Attribué':
      return 'border-blue-200 bg-blue-50 text-blue-800';
    case 'En service':
      return 'border-amber-200 bg-amber-50 text-amber-800';
    case 'En révision':
      return 'border-red-200 bg-red-50 text-red-700';
    default:
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
  }
}

function getTodayDateString() {
  return new Date().toISOString().split('T')[0];
}

function getMonthOffset(baseDateString, targetDateString) {
  const [baseYear, baseMonth] = baseDateString.split('-').map(Number);
  const [targetYear, targetMonth] = targetDateString.split('-').map(Number);
  return (targetYear - baseYear) * 12 + targetMonth - baseMonth;
}

function buildRdvMonthCalendar(todayString, monthOffset, locale) {
  const [year, month] = todayString.split('-').map(Number);
  const firstDay = new Date(year, month - 1 + monthOffset, 1);
  const daysInMonth = new Date(firstDay.getFullYear(), firstDay.getMonth() + 1, 0).getDate();
  const leadingDays = (firstDay.getDay() + 6) % 7;
  const cellCount = Math.ceil((leadingDays + daysInMonth) / 7) * 7;
  const cells = Array.from({ length: cellCount }, (_, index) => {
    const day = index - leadingDays + 1;
    if (day < 1 || day > daysInMonth) return null;

    const date = new Date(firstDay.getFullYear(), firstDay.getMonth(), day);
    const dateString = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    return { day, dateString };
  });

  return {
    label: firstDay.toLocaleDateString(locale, { month: 'long', year: 'numeric' }),
    cells
  };
}

function isWithinWorkingHours() {
  const now = new Date();
  const day = now.getDay(); 
  const hours = now.getHours();
  const minutes = now.getMinutes();
  const currentTimeInMinutes = hours * 60 + minutes;

  if (day === 0 || day === 6) return false;
  if (day === 5) {
    return currentTimeInMinutes >= 480 && currentTimeInMinutes <= 780;
  }
  if (day >= 1 && day <= 4) {
    return currentTimeInMinutes >= 480 && currentTimeInMinutes <= 1020;
  }
  return false;
}

const normalizeProjectCode = value => String(value || '').trim().toUpperCase();
const canonicalMembershipId = (userUid, projectCode) =>
  `${String(userUid || '').trim()}_${normalizeProjectCode(projectCode)}`;

let db;
let auth;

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

const getMembershipEventTime = membership => {
  const status = String(membership.status || '').trim().toLowerCase();
  const timestampFields = status === 'approved'
    ? ['approvedAt', 'joinedAt', 'updatedAt', 'createdAt']
    : status === 'pending'
      ? ['requestedAt', 'updatedAt', 'createdAt']
      : status === 'rejected'
        ? ['rejectedAt', 'updatedAt', 'createdAt']
        : status === 'revoked'
          ? ['removedAt', 'revokedAt', 'updatedAt', 'createdAt']
          : ['updatedAt', 'createdAt'];

  for (const field of timestampFields) {
    const value = membership[field];
    if (value == null) continue;
    const timestamp = typeof value.toDate === 'function'
      ? value.toDate().getTime()
      : typeof value === 'number'
        ? value
        : Date.parse(value);
    if (Number.isFinite(timestamp)) return timestamp;
  }
  return 0;
};

const getEffectiveMembership = memberships => {
  if (!memberships?.length) return null;
  const latestForStatuses = statuses => memberships
    .filter(membership => statuses.includes(String(membership.status || '').trim().toLowerCase()))
    .sort((a, b) => getMembershipEventTime(b) - getMembershipEventTime(a))[0] || null;

  const approved = latestForStatuses(['approved']);
  const pending = latestForStatuses(['pending']);
  const terminal = latestForStatuses(['rejected', 'revoked']);
  const terminalTime = terminal ? getMembershipEventTime(terminal) : Number.NEGATIVE_INFINITY;
  const approvedTime = approved ? getMembershipEventTime(approved) : Number.NEGATIVE_INFINITY;
  const pendingTime = pending ? getMembershipEventTime(pending) : Number.NEGATIVE_INFINITY;

  if (terminal && terminalTime >= Math.max(approvedTime, pendingTime)) return terminal;
  if (approved && approvedTime >= terminalTime) return approved;
  if (pending && pendingTime > terminalTime) return pending;
  return terminal || approved || pending;
};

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
  const { t, dateLocale } = useTranslation();
  const [currentUser, setCurrentUser] = useState(null);
  const authenticatedUserId = currentUser?.uid || currentUser?.firestoreId;
  const [showVitrine, setShowVitrine] = useState(SHOW_LANDING_PAGE);
  const [authMode, setAuthMode] = useState('login'); 
  const [activeTab, setActiveTab] = useState('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [loadingUser, setLoadingUser] = useState(true);
  const [firebaseReady, setFirebaseReady] = useState(false);
  const [firebaseError, setFirebaseError] = useState('');
  const [membershipVerificationFailed, setMembershipVerificationFailed] = useState(false);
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

  const handleMobileNavigation = (tab) => {
    if (tab === 'planning') goToTodayPlanning();
    if (tab === 'reclamations') {
      setReclamationView('cards');
      setReclamationStatusFilter('À faire');
      setReclamationSearch('');
    }
    setActiveTab(tab);
    setMobileNavOpen(false);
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
  const [showRegPassword, setShowRegPassword] = useState(false);
  
  const [registrationType, setRegistrationType] = useState('join');
  const [newSpaceType, setNewSpaceType] = useState('individual');
  const [regCompanyName, setRegCompanyName] = useState('');
  const [regProjectCode, setRegProjectCode] = useState('');
  const [authError, setAuthError] = useState('');

  const [showSmsModal, setShowSmsModal] = useState(false);
  const [copiedSms, setCopiedSms] = useState(false);

  const [showUserModal, setShowUserModal] = useState(false);
  const [userModalData, setUserModalData] = useState({ 
    firestoreId: '', 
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

  const [chantierDropdownOpen, setChantierDropdownOpen] = useState(false);
  const chantierDropdownRef = useRef(null);

  useEffect(() => {
  if (!chantierDropdownOpen) return;

  const handleClickOutside = (e) => {
    if (chantierDropdownRef.current && !chantierDropdownRef.current.contains(e.target)) {
      setChantierDropdownOpen(false);
    }
  };

  document.addEventListener('mousedown', handleClickOutside);
  return () => document.removeEventListener('mousedown', handleClickOutside);
}, [chantierDropdownOpen]);

  const [phoneRequests, setPhoneRequests] = useState([]); 
  const [showPhoneRequestModal, setShowPhoneRequestModal] = useState(false);

  const [showApproveModal, setShowApproveModal] = useState(false);
  const [userToApprove, setUserToApprove] = useState(null);
  const [membershipToApprove, setMembershipToApprove] = useState(null);
  const [selectedRoleToAssign, setSelectedRoleToAssign] = useState('Employé');
  const [customRoleInput, setCustomRoleInput] = useState('');
  const [approvePermissions, setApprovePermissions] = useState({
    canViewPlanning: true,
    canViewRequests: true,
    canViewReclamations: true,
    canViewWorkers: true,
    canViewTools: true,
    canViewPointage: true,
    canAddReclamation: false,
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
  const [archivedUsers, setArchivedUsers] = useState([]);
  const [equipment, setEquipment] = useState([]);
  const [requests, setRequests] = useState([]);
  const [plans, setPlans] = useState([]);
  const [reclamations, setReclamations] = useState([]);
  const [pointages, setPointages] = useState([]);

  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [selectedWeek, setSelectedWeek] = useState(getWeekNumber(new Date()));
  const [selectedDayOfWeek, setSelectedDayOfWeek] = useState(() => {
    const d = new Date();
    let dayNum = d.getDay();
    if (dayNum === 0) dayNum = 7;
    return dayNum <= 5 ? dayNum : 1;
  });

const [activeToolDetail, setActiveToolDetail] = useState(null);
const [toolModalForm, setToolModalForm] = useState({
  serialNumber: '',
  assignedTo: 'Dépôt Central',
  status: 'Disponible',
  brand: '',
  name: '',
  imageURL: '',
  newNote: ''
});
  const [pointageUserFilter, setPointageUserFilter] = useState('all');
  const [showPointageEditModal, setShowPointageEditModal] = useState(false);
  const [editingPointageData, setEditingPointageData] = useState(null);

  const [toolSearch, setToolSearch] = useState('');
  const [toolStatusFilter, setToolStatusFilter] = useState('all');
  const [toolWorkerFilter, setToolWorkerFilter] = useState('all');
  const [toolUnassignedFilter, setToolUnassignedFilter] = useState(false);
  const [toolFiltersOpen, setToolFiltersOpen] = useState(false);


  const [editingTool, setEditingTool] = useState(null);
  const [editToolForm, setEditToolForm] = useState({ assignedTo: '', status: '', imageURL: '' });
  const [selectedTool, setSelectedTool] = useState(null);
  const [newNoteText, setNewNoteText] = useState('');
  const [selectedToolImage, setSelectedToolImage] = useState(null);

  const [showAddToolModal, setShowAddToolModal] = useState(false);
  const [newToolData, setNewToolData] = useState({ 
    id: '', 
    name: '', 
    brand: 'REMS', 
    status: 'Disponible',
    assignedTo: 'Dépôt Central',
    imageURL: ''
  });

  const [showAddPlanModal, setShowAddPlanModal] = useState(false);
  const [selectedWorkerFilter, setSelectedWorkerFilter] = useState('all');
  
  const [editingPlan, setEditingPlan] = useState(null);
  const [newPlanData, setNewPlanData] = useState({
    targetUserId: 'all',
    targetUserIds: ['all'],
    date: new Date().toISOString().split('T')[0],
    tasksList: [
      { slotType: 'Journée complète', timeLabel: '08h00 - 17h00', title: '', description: '' }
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
  const [reclamationStatusFilter, setReclamationStatusFilter] = useState('all');
  const [reclamationSearch, setReclamationSearch] = useState('');
  const [reclamationView, setReclamationView] = useState('cards');
  const [rdvCalendarOffset, setRdvCalendarOffset] = useState(0);
  const [selectedRdvDate, setSelectedRdvDate] = useState('');
  
  const [selectedReclamationHistory, setSelectedReclamationHistory] = useState(null);
  const [resolvingReclamation, setResolvingReclamation] = useState(null);
  const [resolutionText, setResolutionText] = useState('');
  
  const [editingSignalement, setEditingSignalement] = useState(null);
  const [editSignalementText, setEditSignalementText] = useState('');

  const [workerSearch, setWorkerSearch] = useState('');
  const [workerRoleFilter, setWorkerRoleFilter] = useState('all');
  const [projectSpecialtyFilter, setProjectSpecialtyFilter] = useState('all');

  // --- BLOC 1 : MULTI-CHANTIERS & BADGE CRÉATEUR / MEMBRE ---
  const [chantiers, setChantiers] = useState([]);
  const [myMembershipRecords, setMyMembershipRecords] = useState([]);
  const [projectMembershipRecords, setProjectMembershipRecords] = useState([]);
  const [membershipsLoaded, setMembershipsLoaded] = useState(false);
  const [projectMembershipsLoaded, setProjectMembershipsLoaded] = useState(false);
  const [showCreateChantierModal, setShowCreateChantierModal] = useState(false);
  const [newChantierName, setNewChantierName] = useState('');
  const [newChantierDetail, setNewChantierDetail] = useState('');
  const [showJoinChantierModal, setShowJoinChantierModal] = useState(false);
  const [joinChantierCodeInput, setJoinChantierCodeInput] = useState('');
  const [showCreatorUpgradeModal, setShowCreatorUpgradeModal] = useState(false);

  const canCreateChantiers = Boolean(
    currentUser?.canCreateChantiers ||
    currentUser?.accountTier === 'creator' ||
    currentUser?.role === 'admin'
  );

  const companyRole = getCompanyRole(currentUser);
  const isCompanyAdmin = companyRole === 'company_admin';
  const myProjectCode = currentUser
    ? (currentUser.activeChantierCode || currentUser.projectCode || currentUser.adminProjectCode)
    : null;

  const users = useMemo(() => {
    const profilesById = new Map();
    [currentUser, ...projectUserProfiles, ...membershipUserProfiles].forEach(profile => {
      if (!profile) return;
      const profileId = String(profile.firestoreId || profile.uid || '').trim();
      if (profileId) profilesById.set(profileId, { ...profile, firestoreId: profileId });
    });
    return [...profilesById.values()];
  }, [currentUser, projectUserProfiles, membershipUserProfiles]);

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
    if (!currentUser || !myProjectCode || !membershipsLoaded) return false;
    if (String(currentUser.status || '').trim().toLowerCase() !== 'approved') return false;
    const activeMembership = getEffectiveMembership(activeProjectMemberships);
    const membershipApproved = String(activeMembership?.status || '').trim().toLowerCase() === 'approved'
      && activeMembership.firestoreId === canonicalMembershipId(currentUser.uid || currentUser.firestoreId, myProjectCode);
    if (!membershipApproved) return false;

    const projectCompanyId = normalizeProjectScope(activeChantierObj || {}).companyId;
    if (companyRole === 'conducteur_travaux' || (companyRole === 'company_admin' && projectCompanyId)) {
      return canManageProjectScope(activeChantierObj, currentUser, activeMembership);
    }
    return true;
  }, [currentUser, myProjectCode, membershipsLoaded, activeProjectMemberships, activeChantierObj, companyRole]);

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

    if (companyRole === 'company_admin') {
      return list.filter(chantier => {
        const projectScope = normalizeProjectScope(chantier);
        if (!projectScope.companyId) return true;
        if (!currentUser?.companyId || projectScope.companyId !== currentUser.companyId) return false;
        const code = String(chantier.code || chantier.firestoreId || '').trim().toUpperCase();
        const membership = getEffectiveMembership(myMemberships.filter(record =>
          String(record.projectCode || '').trim().toUpperCase() === code
        ));
        return canManageProjectScope(projectScope, currentUser, membership);
      });
    }

    return list;
  }, [myMemberships, chantiers, myProjectCode, activeChantierObj, currentUser, companyRole]);

  const activeMembership = getEffectiveMembership(activeProjectMemberships);
  const activeTerrainRole = getTerrainRole(activeMembership, currentUser);
  const canManageActiveProject = canManageProjectScope(activeChantierObj, currentUser, activeMembership);
  const activeRoleKey = companyRole || activeTerrainRole;
  const activeRoleLabel = {
    company_admin: t('scope.roles.companyAdmin'),
    conducteur_travaux: t('scope.roles.conductor'),
    chef_equipe: t('scope.roles.teamLead'),
    compagnon: t('scope.roles.companion'),
    intervenant: t('scope.roles.intervenant'),
  }[activeRoleKey] || currentUser?.role || t('common.worker');
  const companyVisibleChantiers = useMemo(() => {
    const companyId = String(currentUser?.companyId || '').trim();
    if (!isCompanyAdmin || !companyId) return [];

    return myApprovedChantiers.filter(chantier => {
      const projectScope = normalizeProjectScope(chantier);
      if (projectScope.companyId !== companyId) return false;
      const membership = myMemberships.find(record =>
        String(record.projectCode || '').trim().toUpperCase()
          === String(chantier.code || chantier.firestoreId || '').trim().toUpperCase()
      );
      return canManageProjectScope(projectScope, currentUser, membership);
    });
  }, [currentUser, isCompanyAdmin, myApprovedChantiers, myMemberships]);

const isAdmin = useMemo(() => {
    if (!currentUser || !myProjectCode || !hasProjectAccess) return false;
    return String(activeMembership?.status || '').trim().toLowerCase() === 'approved'
      && String(activeMembership?.chantierRole || '').trim().toLowerCase() === 'admin';
  }, [currentUser, myProjectCode, hasProjectAccess, activeMembership]);
    const restModeEnabled = currentUser?.restModeEnabled ?? true;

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
    const targetCompanyId = normalizeProjectScope(targetProject || {}).companyId;
    if (
      (companyRole === 'conducteur_travaux' || (companyRole === 'company_admin' && targetCompanyId))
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
      setActiveTab('dashboard');
    } catch (e) {
      console.error("Erreur changement chantier :", e);
    }
  };

  const handleCreateNewChantier = async (e) => {
    e.preventDefault();
    if (!currentUser || !membershipsLoaded) return;

    if (!canCreateChantiers) {
      setShowCreateChantierModal(false);
      setShowCreatorUpgradeModal(true);
      return;
    }

    setShowCreateChantierModal(false);
    alert("La création d'un chantier et l'attribution du rôle administrateur doivent être effectuées par le service sécurisé. Contactez un administrateur pour activer cette fonction.");
  };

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
          alert("Cette adhésion utilise un ancien identifiant. Un administrateur doit la migrer avant de pouvoir changer de chantier.");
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
        alert("Vous avez déjà accès à ce chantier.");
        return;
      }

      if (effectiveStatus === 'pending') {
        if (effectiveMembership?.firestoreId !== membershipId) {
          alert("Votre demande existe sous un ancien identifiant. Un administrateur doit la migrer avant sa validation.");
          return;
        }
        alert("Votre demande d'accès à ce chantier est déjà en attente de validation.");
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
        ...buildProjectMembershipFields({
          terrainRole: getTerrainRole({}, currentUser) || 'compagnon',
          specialty: currentUser.specialty || 'intervenant',
        }),
        status: 'pending',
        requestedAt: new Date().toISOString(),
        requestedBy: uid
      }, { merge: true });

      setJoinChantierCodeInput('');
      setShowJoinChantierModal(false);
      alert(`✅ Demande envoyée pour le chantier ${code}. L'administrateur du chantier doit valider votre accès.`);
    } catch (err) {
      console.error("Erreur demande accès chantier :", err);
      alert("Code de chantier invalide ou demande refusée par les règles de sécurité. Vérifiez le code et réessayez.");
    }
  };

  const handleActivateCreatorTestAccess = async () => {
    setShowCreatorUpgradeModal(false);
    alert("L'activation du compte créateur doit être accordée côté serveur. Contactez un administrateur.");
  };

  // Fonction centrale pour déclencher et stocker une notification avec ciblage strict
  const triggerNotification = async (tabName, title, message, targetUserId = 'all') => {
    if (!currentUser || !myProjectCode || !hasProjectAccess) return false;

    if (!hasAccess(tabName) || (!isAdmin && currentUser.notifTabs?.[tabName] === false)) {
      return false;
    }

    try {
      await addDoc(collection(db, "notifications"), {
        projectCode: myProjectCode,
        targetUserId: targetUserId, // 'all', un ID précis, ou tableau/chaîne selon le besoin
        tabName,
        title,
        message,
        createdAt: new Date().toISOString(),
        read: false
      });
      return true;
    } catch (e) {
      console.error("Erreur enregistrement notification :", e);
      return false;
    }
  };

  const hasAccess = (tabName) => {
    if (!hasProjectAccess) return false;
    if (isAdmin) return true;
    if (!currentUser) return false;
    if (tabName === 'dashboard') return true;
    return hasProjectTabPermission(currentUser, tabName);
  };
  const canViewWorkers = hasAccess('workers');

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
      pointage: 'canViewPointage'
    };
    const permissionField = tabPermissionFields[requestedTab];
    if (!requestedProjectCode || !permissionField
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
    const permissionValue = currentUser[permissionField];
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

  const translateToolStatus = (status) => {
    switch (status || 'Disponible') {
      case 'Attribué': return t('tools.statusAssigned');
      case 'En service': return t('tools.statusService');
      case 'En révision': return t('tools.statusRevision');
      default: return t('tools.statusAvailable');
    }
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

  const translateAttendanceStatus = (status) => {
    if (status === 'Présent') return t('attendance.present');
    if (status === 'Absent') return t('attendance.absent');
    return status;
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
      setFirebaseError("Les services de connexion ne sont pas disponibles. Vérifiez votre connexion puis réessayez.");
      setAuthError("Impossible d'initialiser les services de connexion. Vous pouvez réessayer en rechargeant la page.");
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
      setAuthError("La session n'a pas pu être vérifiée. Vérifiez votre connexion puis réessayez.");
      setFirebaseError("La vérification de session ou du profil a échoué. Les données privées restent masquées.");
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
              removeLocalStorage('loginTimestamp');
              await signOut(auth);
              return;
            }

            const userSnap = await getDoc(doc(db, "users", user.uid));
            if (!active || callbackGeneration !== authGeneration) return;
            if (!userSnap.exists()) {
              setAuthError("Compte authentifié, mais profil introuvable dans la base.");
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

  useEffect(() => {
    setProjectUserProfiles([]);
    setMembershipUserProfiles([]);
    setArchivedUsers([]);
    setChantiers([]);
    setMyMembershipRecords([]);
    setProjectMembershipRecords([]);
    setMembershipsLoaded(false);
    setProjectMembershipsLoaded(false);
    setMembershipVerificationFailed(false);
  }, [authenticatedUserId]);

  useEffect(() => {
    setMyMembershipRecords([]);
    setMembershipsLoaded(false);
    setMembershipVerificationFailed(false);
    if (!authenticatedUserId) return undefined;

    const membershipsQuery = query(
      collection(db, "chantier_members"),
      where("userUid", "==", authenticatedUserId)
    );
    return subscribeToSnapshot(membershipsQuery, (snapshot) => {
      setMyMembershipRecords(snapshot.docs.map(d => normalizeProjectMembership({ ...d.data(), firestoreId: d.id })));
      setMembershipsLoaded(true);
      setMembershipVerificationFailed(false);
    }, (error) => {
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
  }, [authenticatedUserId, myProjectCode, membershipsLoaded, hasProjectAccess, isAdmin, reportFirebaseError]);

  const projectMembershipProfileUids = useMemo(() => [...new Set(
    projectMembershipRecords
      .filter(membership => String(membership.status || '').trim().toLowerCase() === 'approved')
      .filter(membership => membership.firestoreId === canonicalMembershipId(membership.userUid, membership.projectCode))
      .map(membership => String(membership.userUid || '').trim())
      .filter(uid => uid && uid !== String(authenticatedUserId || '').trim())
  )].sort(), [projectMembershipRecords, authenticatedUserId]);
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
          profilesByUid.set(uid, { ...profileSnapshot.data(), firestoreId: profileSnapshot.id });
        } else {
          profilesByUid.delete(uid);
        }
        publishProfiles();
      }, (error) => {
        reportFirebaseError("Impossible de charger un profil membre", error);
      })
    );

    return () => unsubscribers.forEach(unsubscribe => unsubscribe());
  }, [authenticatedUserId, hasProjectAccess, canViewWorkers, projectMembershipsLoaded, projectMembershipProfileUidKey, reportFirebaseError]);

  useEffect(() => {
    setProjectUserProfiles([]);
    setArchivedUsers([]);
    if (!authenticatedUserId || !myProjectCode || !hasProjectAccess || !canViewWorkers) return undefined;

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
      const projectUsersQuery = isAdmin
        ? query(collection(db, "users"), where(field, "==", myProjectCode))
        : query(
          collection(db, "users"),
          where(field, "==", myProjectCode),
          where("status", "==", "approved")
        );
      return subscribeToSnapshot(projectUsersQuery, (snapshot) => {
        profilesByField.set(field, snapshot.docs.map(d => ({ ...d.data(), firestoreId: d.id })));
        publishProfiles();
      }, (error) => {
        reportFirebaseError("Impossible de charger les profils du chantier", error);
      });
    });

    if (isAdmin) {
      const archivedUsersQuery = query(
        collection(db, "archivedUsers"),
        where("projectCode", "==", myProjectCode)
      );
      unsubscribers.push(subscribeToSnapshot(archivedUsersQuery, (snapshot) => {
        setArchivedUsers(snapshot.docs.map(d => ({ ...d.data(), firestoreId: d.id })));
      }, (error) => {
        reportFirebaseError("Impossible de charger les archives du chantier", error);
      }));
    }

    return () => unsubscribers.forEach(unsubscribe => unsubscribe());
  }, [authenticatedUserId, myProjectCode, hasProjectAccess, canViewWorkers, isAdmin, reportFirebaseError]);

  const chantierCodeKey = chantierCodesToListen.join('\n');
  useEffect(() => {
    setChantiers([]);
    if (!authenticatedUserId || !membershipsLoaded || !chantierCodeKey) return undefined;

    const chantiersByCode = new Map();
    const publishChantiers = () => setChantiers([...chantiersByCode.values()]);
    const unsubscribers = chantierCodeKey.split('\n').map(code =>
      subscribeToSnapshot(doc(db, "chantiers", code), (chantierSnapshot) => {
        if (chantierSnapshot.exists()) {
          chantiersByCode.set(
            code,
            normalizeProjectScope({ ...chantierSnapshot.data(), firestoreId: chantierSnapshot.id })
          );
        } else {
          chantiersByCode.delete(code);
        }
        publishChantiers();
      }, (error) => {
        reportFirebaseError("Impossible de charger un chantier", error);
      })
    );

    return () => unsubscribers.forEach(unsubscribe => unsubscribe());
  }, [authenticatedUserId, membershipsLoaded, chantierCodeKey, reportFirebaseError]);

  useEffect(() => {
    if (!authenticatedUserId) {
      setEquipment([]);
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

    const myId = currentUser.userIdNum || currentUser.id;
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
      unsubscribers.push(subscribeToSnapshot(projectQuery("equipment"), (snapshot) => {
        setEquipment(snapshot.docs.map(document => ({ ...document.data(), firestoreId: document.id })));
      }, (error) => reportFirebaseError("Impossible de charger le matériel", error)));
    }

    if (hasAccess('requests')) {
      const requestQueries = isAdmin
        ? [projectQuery("requests")]
        : myId == null ? [] : [projectQuery("requests", where("requesterId", "==", myId))];
      subscribeMergedQueries(requestQueries, setRequests, "requests");
    }

    if (hasAccess('planning')) {
      const planQueries = isAdmin
        ? [projectQuery("plans")]
        : [
          projectQuery("plans", where("targetUserId", "==", "all")),
          projectQuery("plans", where("targetUserIds", "array-contains", "all")),
          ...(myId == null ? [] : [
            projectQuery("plans", where("targetUserId", "==", myId)),
            projectQuery("plans", where("targetUserIds", "array-contains", myId))
          ])
        ];
      subscribeMergedQueries(planQueries, setPlans, "plans");
    }

    if (hasAccess('reclamations')) {
      unsubscribers.push(subscribeToSnapshot(projectQuery("reclamations"), (snapshot) => {
        setReclamations(snapshot.docs.map(document => ({ ...document.data(), firestoreId: document.id })));
      }, (error) => reportFirebaseError("Impossible de charger les réclamations", error)));
    }

    if (hasAccess('pointage')) {
      const pointageQueries = isAdmin
        ? [projectQuery("pointages")]
        : myId == null ? [] : [projectQuery("pointages", where("userId", "==", myId))];
      subscribeMergedQueries(pointageQueries, setPointages, "pointages");
    }

    if (hasAccess('workers')) {
      const phoneRequestQueries = isAdmin
        ? [projectQuery("phoneRequests")]
        : myId == null ? [] : [
          projectQuery("phoneRequests", where("requesterId", "==", myId)),
          projectQuery("phoneRequests", where("targetUserId", "==", myId))
        ];
      subscribeMergedQueries(phoneRequestQueries, setPhoneRequests, "phoneRequests");
    }

    const notificationTabs = [
      ['planning', 'planning'],
      ['requests', 'requests'],
      ['reclamations', 'reclamations'],
      ['workers', 'workers'],
      ['tools', 'tools'],
      ['pointage', 'pointage']
    ].filter(([, tabName]) => hasAccess(tabName));
    const notificationUserId = currentUser.userIdNum || currentUser.id;
    const listRecipientUserId = currentUser.userIdNum;
    const hasValidListRecipientUserId = Number.isSafeInteger(listRecipientUserId)
      && listRecipientUserId > 0;
    const listNotificationRecipients = hasValidListRecipientUserId
      ? [listRecipientUserId, "all"]
      : [];
    const scalarNotificationRecipients = notificationUserId == null
      ? ["all"]
      : [notificationUserId, "all"];
    const notificationQueries = notificationTabs.flatMap(([, tabName]) => [
      ...(hasValidListRecipientUserId ? [{
        label: `${tabName}, destinataire en liste`,
        firestoreQuery: projectQuery(
          "notifications",
          where("tabName", "==", tabName),
          where("targetUserId", "array-contains-any", listNotificationRecipients)
        )
      }] : []),
      {
        label: `${tabName}, destinataire scalaire`,
        firestoreQuery: projectQuery(
          "notifications",
          where("tabName", "==", tabName),
          where("targetUserId", "in", scalarNotificationRecipients)
        )
      }
    ]);

    subscribeMergedQueries(
      notificationQueries.map(({ firestoreQuery }) => firestoreQuery),
      setNotifications,
      "notifications",
      (projectNotifications) => {
        const latest = projectNotifications
          .filter(notification => !notification.read)
          .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))[0];

        if (latest?.firestoreId && latest.firestoreId !== lastToastNotificationId
          && latest.createdAt && Date.now() - new Date(latest.createdAt).getTime() < 5000) {
          lastToastNotificationId = latest.firestoreId;
          if (!restModeEnabled || isWithinWorkingHours()) {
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
  }, [authenticatedUserId, currentUser, myProjectCode, membershipsLoaded, hasProjectAccess, isAdmin, restModeEnabled, reportFirebaseError]);

  // Filtrage ultra-strict des notifications dans la cloche pour chaque utilisateur
  const projectNotifications = useMemo(() => {
    if (!myProjectCode || !currentUser || !hasProjectAccess) return [];
    const myId = currentUser.userIdNum || currentUser.id;
    
    return notifications.filter(n => {
      if (n.projectCode !== myProjectCode) return false;
      if (isAdmin) return true;

      const target = n.targetUserId;
      if (target === 'all') return true;
      if (target === myId || target?.toString() === myId?.toString()) return true;
      if (Array.isArray(target) && (target.includes('all') || target.includes(myId) || target.map(String).includes(myId?.toString()))) return true;

      return false;
    }).sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  }, [notifications, myProjectCode, currentUser, isAdmin, hasProjectAccess]);

  const unreadNotifCount = useMemo(() => {
    return projectNotifications.filter(n => !n.read).length;
  }, [projectNotifications]);

  const markAllNotificationsAsRead = async () => {
    if (!hasProjectAccess) return;
    try {
      for (const notif of projectNotifications) {
        if (!notif.read && notif.firestoreId) {
          await updateDoc(doc(db, "notifications", notif.firestoreId), { read: true });
        }
      }
    } catch (e) {
      console.error("Erreur lecture notifications :", e);
    }
  };

  const projectEquipment = useMemo(() => {
    if (!myProjectCode) return [];
    return equipment.filter(t => t.projectCode === myProjectCode);
  }, [equipment, myProjectCode]);

  const projectRequests = useMemo(() => {
    if (!myProjectCode) return [];
    return requests.filter(r => r.projectCode === myProjectCode);
  }, [requests, myProjectCode]);

  const projectPlans = useMemo(() => {
    if (!myProjectCode) return [];
    return plans.filter(p => p.projectCode === myProjectCode);
  }, [plans, myProjectCode]);

  const projectUsers = useMemo(() => {
    if (!myProjectCode) return [];
    const projectCode = String(myProjectCode).trim().toUpperCase();
    return users.filter(user => {
      const uid = String(user.uid || user.firestoreId || '').trim();
      const userMemberships = memberships.filter(m =>
        String(m.userUid || '').trim() === uid &&
        String(m.projectCode || '').trim().toUpperCase() === projectCode
      );
      if (userMemberships.length > 0) {
        return ['approved', 'pending'].includes(
          String(getEffectiveMembership(userMemberships)?.status || '').trim().toLowerCase()
        );
      }
      return [user.projectCode, user.activeChantierCode, user.adminProjectCode]
        .some(code => String(code || '').trim().toUpperCase() === projectCode);
    });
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
    if (!myProjectCode) return [];
    return reclamations.filter(r => r.projectCode === myProjectCode);
  }, [reclamations, myProjectCode]);

  const projectArchivedReclamations = useMemo(
    () => projectReclamations.filter(r => Boolean(r.archivedAt || r.isArchived)),
    [projectReclamations]
  );
  const projectActiveReclamations = useMemo(
    () => projectReclamations.filter(r => !r.archivedAt && !r.isArchived),
    [projectReclamations]
  );

  const projectPointages = useMemo(() => {
    if (!myProjectCode) return [];
    let list = pointages.filter(p => p.projectCode === myProjectCode);
    
    if (!isAdmin && currentUser) {
      const myId = currentUser.userIdNum || currentUser.id;
      list = list.filter(p => p.userId === myId || p.userId?.toString() === myId?.toString());
    } else if (isAdmin && pointageUserFilter !== 'all') {
      list = list.filter(p => p.userId === Number(pointageUserFilter) || p.userId?.toString() === pointageUserFilter.toString());
    }
    return list;
  }, [pointages, myProjectCode, currentUser, isAdmin, pointageUserFilter]);

  const approvedUsers = useMemo(() => projectUsers.filter(user => {
    if (user.status !== 'approved') return false;
    const uid = String(user.uid || user.firestoreId || '').trim();
    const projectCode = String(myProjectCode || '').trim().toUpperCase();
    const userMemberships = memberships.filter(m =>
      String(m.userUid || '').trim() === uid &&
      String(m.projectCode || '').trim().toUpperCase() === projectCode
    );
    if (userMemberships.length > 0) {
      return String(getEffectiveMembership(userMemberships)?.status || '').trim().toLowerCase() === 'approved';
    }
    return true;
  }), [projectUsers, memberships, myProjectCode]);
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
        terrainRole: getTerrainRole(membership, user),
        specialty: getProjectSpecialty(membership, user),
      };
    });
  }, [approvedUsers, currentUser, memberships, myProjectCode]);
  const projectSpecialties = useMemo(() => [...new Set(
    projectRoster.map(user => user.specialty).filter(Boolean)
  )].sort((a, b) => a.localeCompare(b, 'fr')), [projectRoster]);
  const getProjectRoleLabel = user => {
    const role = getCompanyRole(user) || getTerrainRole({}, user);
    const roleLabels = {
      company_admin: 'scope.roles.companyAdmin',
      conducteur_travaux: 'scope.roles.conductor',
      chef_equipe: 'scope.roles.teamLead',
      compagnon: 'scope.roles.companion',
      intervenant: 'scope.roles.intervenant',
    };
    return roleLabels[role] ? t(roleLabels[role]) : user.role || t('common.worker');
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

  const currentWeekDays = useMemo(() => {
    const simple = new Date(selectedYear, 0, 1 + (selectedWeek - 1) * 7);
    const dow = simple.getDay();
    const ISOweekStart = new Date(simple);
    if (dow <= 4) {
      ISOweekStart.setDate(simple.getDate() - simple.getDay() + 1);
    } else {
      ISOweekStart.setDate(simple.getDate() + 8 - simple.getDay());
    }

    const days = [];
    for (let i = 0; i < 7; i++) {
      const nextDate = new Date(ISOweekStart);
      nextDate.setDate(ISOweekStart.getDate() + i);
      const dateStr = nextDate.toISOString().split('T')[0];
      const isWeekend = i >= 5;
      const isFriday = i === 4;
      days.push({
        dayIndex: i + 1,
        name: nextDate.toLocaleDateString(dateLocale, { weekday: 'long' }),
        dateStr,
        isWeekend,
        isFriday,
        formattedShort: nextDate.toLocaleDateString(dateLocale, { day: 'numeric', month: 'short' })
      });
    }
    return days;
  }, [selectedWeek, selectedYear, dateLocale]);

  const handleQuickPointDay = async (day, status, hours, reason = '', startTime = '08:00', endTime = day.isFriday ? '13:00' : '17:00') => {
    if (!currentUser || !myProjectCode) return;
    const myId = currentUser.userIdNum || currentUser.id;
    const docId = `${myProjectCode}_${myId}_${day.dateStr}`;

    try {
      await setDoc(doc(db, "pointages", docId), {
        userId: myId,
        userName: currentUser.name,
        projectCode: myProjectCode,
        date: day.dateStr,
        status,
        hours,
        absenceReason: reason,
        startTime,
        endTime,
        isValidated: false,
        updatedAt: new Date().toISOString()
      }, { merge: true });

      if (status === 'DemandeModification') {
        await triggerNotification('pointage', '⚠️ Demande de modification d\'heure', `${currentUser.firstName} ${currentUser.name} demande une correction pour le ${day.dateStr}.`, 'all');
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleAdminSavePointage = async (e) => {
    e.preventDefault();
    if (!isAdmin || !editingPointageData || !myProjectCode) return;

    const docId = `${myProjectCode}_${editingPointageData.userId}_${editingPointageData.date}`;
    try {
      await setDoc(doc(db, "pointages", docId), {
        userId: editingPointageData.userId,
        userName: editingPointageData.userName,
        projectCode: myProjectCode,
        date: editingPointageData.date,
        status: editingPointageData.status,
        hours: Number(editingPointageData.hours),
        absenceReason: editingPointageData.reason || '',
        startTime: editingPointageData.startTime || '08:00',
        endTime: editingPointageData.endTime || '17:00',
        isValidated: true,
        updatedAt: new Date().toISOString()
      }, { merge: true });
      setShowPointageEditModal(false);
      setEditingPointageData(null);
    } catch (e) {
      console.error(e);
    }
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

    return projectPlans
      .filter(plan => {
        if (plan.date !== today) return false;
        if (isAdmin || plan.targetUserId === 'all' || String(plan.targetUserId) === userId) return true;
        return Array.isArray(plan.targetUserIds)
          && plan.targetUserIds.some(targetId => targetId === 'all' || String(targetId) === userId);
      })
      .flatMap(plan => {
        const tasks = Array.isArray(plan.tasksList) && plan.tasksList.length > 0
          ? plan.tasksList
          : [{
            slotType: plan.slotType || 'Journée complète',
            timeLabel: plan.timeLabel || '08h00 - 17h00',
            title: plan.title,
            description: plan.description
          }];
        return tasks.map(task => ({ ...task, plan }));
      });
  }, [projectPlans, currentUser, isAdmin, today]);

  const pendingRequestCount = useMemo(() => {
    const userId = String(currentUser?.userIdNum || currentUser?.id || '');
    return projectRequests.filter(request =>
      request.status === 'En attente'
      && (isAdmin || String(request.requesterId || '') === userId)
    ).length;
  }, [projectRequests, currentUser, isAdmin]);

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
  const reclamationCalendarMonth = useMemo(
    () => buildRdvMonthCalendar(today, rdvCalendarOffset, dateLocale),
    [today, rdvCalendarOffset, dateLocale]
  );
  const agendaSelectedDate = selectedRdvDate || today;
  const appointmentsForSelectedDay = reclamationAppointments.filter(appointment => appointment.rdvDate === agendaSelectedDate);

  const handleCreateReclamation = async (e) => {
  e.preventDefault();
  if (!newReclamation.apartment || !newReclamation.observation || !myProjectCode || !currentUser) return;
  try {
    const creatorFullName = `${currentUser.firstName || ''} ${currentUser.name}`.trim();
    await addDoc(collection(db, "reclamations"), {
      ...newReclamation,
      hasRdv: !!newReclamation.hasRdv,
      rdvDate: newReclamation.hasRdv ? newReclamation.rdvDate : '',
      rdvTime: newReclamation.hasRdv ? newReclamation.rdvTime : '',
      projectCode: myProjectCode,
      createdBy: creatorFullName,
      status: 'À faire',
      createdAt: new Date().toISOString(),
      passages: []
    });

    const rdvInfo = newReclamation.hasRdv && newReclamation.rdvDate
      ? ` — RDV ${newReclamation.rdvDate}${newReclamation.rdvTime ? ` à ${newReclamation.rdvTime}` : ''}`
      : '';

    await triggerNotification('reclamations', '⚠️ Nouvelle Réclamation', `Logement ${newReclamation.apartment} : ${newReclamation.observation}${rdvInfo}`, 'all');

    setShowAddReclamationModal(false);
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
  } catch (e) { console.error(e); }
};

  const handleConfirmResolveReclamation = async (e) => {
    e.preventDefault();
    if (!resolvingReclamation || !currentUser) return;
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
    } catch (e) { console.error(e); }
  };

  const handleSaveEditSignalement = async (e) => {
    e.preventDefault();
    if (!editingSignalement || !currentUser) return;
    if (editingSignalement.hasRdv && (!editingSignalement.rdvDate || !editingSignalement.rdvTime)) {
      alert("Renseignez la date et l'heure du rendez-vous.");
      return;
    }
    try {
      await updateDoc(doc(db, "reclamations", editingSignalement.firestoreId), {
        observation: editSignalementText.trim(),
        hasRdv: Boolean(editingSignalement.hasRdv),
        rdvDate: editingSignalement.hasRdv ? editingSignalement.rdvDate : '',
        rdvTime: editingSignalement.hasRdv ? editingSignalement.rdvTime : ''
      });
      setEditingSignalement(null);
      setEditSignalementText('');
    } catch (e) { console.error(e); }
  };

  const handleArchiveReclamation = async (item) => {
    if (!isAdmin || !item?.firestoreId || !window.confirm("Archiver cette réclamation ? Elle restera disponible dans les archives et pourra être restaurée.")) return;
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

  const groupedEquipmentCards = useMemo(() => {
  const query = toolSearch.toLowerCase().trim();

  const matchingUnits = projectEquipment.filter(tool => {
    const matchesSearch = !query || (
      tool.name?.toLowerCase().includes(query) ||
      tool.id?.toLowerCase().includes(query) ||
      tool.brand?.toLowerCase().includes(query) ||
      tool.status?.toLowerCase().includes(query) ||
      (tool.assignedTo && tool.assignedTo.toLowerCase().includes(query))
    );

    const matchesStatus = toolStatusFilter === 'all'
      || (toolStatusFilter === 'Disponible' && !tool.status)
      || tool.status === toolStatusFilter;
    const matchesWorker = toolWorkerFilter === 'all' || tool.assignedTo === toolWorkerFilter;

    let matchesUnassigned = true;
    if (toolUnassignedFilter) {
      const isFree = !tool.assignedTo || ['Dépôt Central', 'Dépôt', 'Libre'].includes(tool.assignedTo);
      matchesUnassigned = isFree;
    }

    return matchesSearch && matchesStatus && matchesWorker && matchesUnassigned;
  });

  const groupsMap = {};
  matchingUnits.forEach(unit => {
    const groupKey = `${(unit.brand || '').trim().toLowerCase()}__${(unit.name || 'Matériel').trim().toLowerCase()}`;
    if (!groupsMap[groupKey]) {
      groupsMap[groupKey] = {
        key: groupKey,
        name: unit.name || 'Matériel',
        brand: unit.brand || 'Sans marque',
        imageURL: unit.imageURL || '',
        units: []
      };
    }
    if (!groupsMap[groupKey].imageURL && unit.imageURL) {
      groupsMap[groupKey].imageURL = unit.imageURL;
    }
    groupsMap[groupKey].units.push(unit);
  });

  return Object.values(groupsMap).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}, [projectEquipment, toolSearch, toolStatusFilter, toolWorkerFilter, toolUnassignedFilter]);

const equipmentStatusCounts = useMemo(() => projectEquipment.reduce((counts, unit) => {
  const status = unit.status || 'Disponible';
  counts.total += 1;
  if (status === 'Disponible') counts.available += 1;
  else if (status === 'Attribué') counts.assigned += 1;
  else if (status === 'En service') counts.inService += 1;
  else if (status === 'En révision') counts.maintenance += 1;
  return counts;
}, { total: 0, available: 0, assigned: 0, inService: 0, maintenance: 0 }), [projectEquipment]);
const filteredEquipmentUnitCount = groupedEquipmentCards.reduce(
  (count, group) => count + group.units.length,
  0
);

const handleOpenSerialModal = (tool) => {
  setActiveToolDetail(tool);
  setToolModalForm({
    serialNumber: tool.id || '',
    assignedTo: tool.assignedTo || 'Dépôt Central',
    status: tool.status || 'Disponible',
    brand: tool.brand || '',
    name: tool.name || '',
    imageURL: tool.imageURL || '',
    newNote: ''
  });
};

const handleSaveSerialModal = async (e) => {
  e.preventDefault();
  if (!activeToolDetail?.firestoreId || !currentUser) return;

  try {
    const toolRef = doc(db, "equipment", activeToolDetail.firestoreId);
    const authorFullName = `${currentUser.firstName || ''} ${currentUser.name}`.trim();
    const todayStr = new Date().toISOString().split('T')[0];

    const oldSerial = activeToolDetail.id || '';
    const newSerial = isAdmin ? (toolModalForm.serialNumber.trim() || oldSerial) : oldSerial;
    const oldBrand = activeToolDetail.brand || '';
    const newBrand = isAdmin ? toolModalForm.brand.trim() : oldBrand;
    const oldName = activeToolDetail.name || '';
    const newName = isAdmin ? toolModalForm.name.trim() : oldName;

    const oldAssign = activeToolDetail.assignedTo || 'Dépôt Central';
    const newAssign = toolModalForm.assignedTo || 'Dépôt Central';
    const oldStatus = activeToolDetail.status || 'Disponible';
    const newStatus = toolModalForm.status || 'Disponible';

    const historyEntries = [];

    if (isAdmin && oldSerial !== newSerial) {
      historyEntries.push({
        id: Date.now() + Math.random(),
        author: authorFullName,
        date: todayStr,
        text: `🔢 N° de série modifié : [${oldSerial || 'Vide'}] ➔ [${newSerial}]`
      });
    }

    if (isAdmin && (oldBrand !== newBrand || oldName !== newName)) {
      historyEntries.push({
        id: Date.now() + Math.random() + 0.5,
        author: authorFullName,
        date: todayStr,
        text: `🏷️ Désignation modifiée : [${oldBrand} ${oldName}] ➔ [${newBrand} ${newName}]`
      });
    }

    if (oldAssign !== newAssign) {
      historyEntries.push({
        id: Date.now() + Math.random() + 1,
        author: authorFullName,
        date: todayStr,
        text: `🔄 Affectation changée : [${oldAssign}] ➔ [${newAssign}]`
      });
      await triggerNotification(
        'tools',
        '🔄 Transfert d\'outillage',
        `${newName || oldName} (${newSerial}) transféré de ${oldAssign} à ${newAssign}.`,
        'all'
      );
    }

    if (oldStatus !== newStatus) {
      historyEntries.push({
        id: Date.now() + Math.random() + 2,
        author: authorFullName,
        date: todayStr,
        text: `⚙️ État modifié : [${oldStatus}] ➔ [${newStatus}]`
      });
    }

    if (toolModalForm.newNote.trim()) {
      historyEntries.push({
        id: Date.now() + Math.random() + 3,
        author: authorFullName,
        date: todayStr,
        text: toolModalForm.newNote.trim()
      });
    }

    const updatedNotes = [...historyEntries, ...(activeToolDetail.notes || [])];

    await updateDoc(toolRef, {
      id: newSerial,
      brand: newBrand,
      name: newName,
      assignedTo: newAssign,
      status: newStatus,
      imageURL: toolModalForm.imageURL,
      notes: updatedNotes
    });

    setActiveToolDetail(null);
  } catch (err) {
    console.error("Erreur mise à jour machine :", err);
  }
};

  const handleCreateTool = async (e) => {
    e.preventDefault();
    if (!newToolData.name || !newToolData.id || !myProjectCode || !currentUser) return;
    try {
      const creatorFullName = `${currentUser.firstName || ''} ${currentUser.name}`.trim();
      const initialNote = {
        id: Date.now(),
        author: creatorFullName,
        date: new Date().toISOString().split('T')[0],
        text: `Création de la machine et affectation initiale à : ${newToolData.assignedTo || 'Dépôt Central'}`
      };
      await addDoc(collection(db, "equipment"), {
        ...newToolData,
        assignedTo: newToolData.assignedTo || 'Dépôt Central',
        projectCode: myProjectCode,
        notes: [initialNote]
      });

      await triggerNotification('tools', '🔧 Nouveau Matériel / Machine', `${newToolData.name} (${newToolData.brand}) ajouté au parc.`, 'all');

      setShowAddToolModal(false);
      setNewToolData({ id: '', name: '', brand: 'REMS', status: 'Disponible', assignedTo: 'Dépôt Central', imageURL: '' });
    } catch (error) {
      console.error(error);
    }
  };

  const handleDeleteTool = async (firestoreId) => {
    try { if (firestoreId) await deleteDoc(doc(db, "equipment", firestoreId)); } catch (e) { console.error(e); }
  };

  const handleOpenEditModal = (tool) => {
    setEditingTool(tool);
    setEditToolForm({ 
      assignedTo: tool.assignedTo || 'Dépôt Central', 
      status: tool.status || 'Disponible',
      imageURL: tool.imageURL || '' 
    });
  };

  const handleSaveToolEdit = async (e) => {
    e.preventDefault();
    if (!editingTool || !editingTool.firestoreId || !currentUser) return;
    try {
      const toolRef = doc(db, "equipment", editingTool.firestoreId);
      
      const oldAssign = editingTool.assignedTo || 'Dépôt Central';
      const newAssign = editToolForm.assignedTo;
      
      const authorFullName = `${currentUser.firstName || ''} ${currentUser.name}`.trim();
      let transferNoteText = `Mise à jour statut / affectation`;
      if (oldAssign !== newAssign) {
        transferNoteText = `🔄 Transfert d'affectation : Passé de [${oldAssign}] à [${newAssign}] (par ${authorFullName})`;
        await triggerNotification('tools', '🔄 Transfert d\'outillage', `${editingTool.name} transféré de ${oldAssign} à ${newAssign}.`, 'all');
      }

      const newHistoryNote = {
        id: Date.now(),
        author: authorFullName,
        date: new Date().toISOString().split('T')[0],
        text: transferNoteText
      };

      await updateDoc(toolRef, {
        assignedTo: newAssign,
        status: editToolForm.status,
        imageURL: editToolForm.imageURL,
        notes: [newHistoryNote, ...(editingTool.notes || [])]
      });
      setEditingTool(null);
    } catch (e) { console.error(e); }
  };

  const handleAddNote = async (tool) => {
    if (!newNoteText.trim() || !tool.firestoreId || !currentUser) return;
    const authorFullName = `${currentUser.firstName || ''} ${currentUser.name}`.trim();
    const noteObj = { id: Date.now(), author: authorFullName, date: new Date().toISOString().split('T')[0], text: newNoteText };
    try {
      const toolRef = doc(db, "equipment", tool.firestoreId);
      const updatedNotes = [noteObj, ...(tool.notes || [])];
      await updateDoc(toolRef, { notes: updatedNotes });
      setNewNoteText('');
      setSelectedTool(prev => ({ ...prev, notes: updatedNotes }));
    } catch (e) { console.error(e); }
  };

  const handleCreateRequest = async (e) => {
    e.preventDefault();
    const items = newRequestData.items.trim();
    const quantity = Number(newRequestData.quantity);
    if (!items || !myProjectCode || !currentUser) return;
    if (!Number.isInteger(quantity) || quantity < 1) {
      alert("La quantité doit être un nombre entier supérieur à zéro.");
      return;
    }

    try {
      const requesterFullName = `${currentUser.firstName || ''} ${currentUser.name}`.trim();
      await addDoc(collection(db, "requests"), {
        ...newRequestData,
        items,
        quantity,
        projectCode: myProjectCode,
        requester: requesterFullName,
        requesterId: currentUser.userIdNum || currentUser.id,
        status: 'En attente',
        createdAt: new Date().toISOString().split('T')[0],
        receivedDate: null
      });

      await triggerNotification('requests', '📦 Nouvelle Demande Matériel', `${requesterFullName} a demandé : ${newRequestData.items} (x${newRequestData.quantity})`, 'all');

      setShowAddRequestModal(false);
      setNewRequestData({ items: '', quantity: 1, urgency: 'Normal', description: '', attachmentName: '', attachmentData: '' });
    } catch (e) {
      console.error("Erreur création demande matériel :", e);
      alert("Impossible d'envoyer la demande de matériel. Veuillez réessayer.");
    }
  };

  const handleUpdateRequestStatus = async (firestoreId, newStatus) => {
    try {
      await updateDoc(doc(db, "requests", firestoreId), { status: newStatus });
    } catch (e) {
      console.error("Erreur modification statut demande :", e);
      alert("Impossible de modifier le statut de la demande. Veuillez réessayer.");
    }
  };

  const isRequestReceived = (request) => Boolean(request.receivedDate) || request.status === 'Reçu au dépôt';

  const handleMarkRequestReceived = async (request) => {
    if (!isAdmin || markingRequestReceivedId || !request.firestoreId || request.status !== 'Validé / Commandé' || isRequestReceived(request)) return;
    if (request.requesterId === undefined || request.requesterId === null) {
      alert("Impossible de notifier le demandeur : son compte n'est pas associé à cette demande.");
      return;
    }

    const receivedDate = new Date().toISOString().split('T')[0];
    setMarkingRequestReceivedId(request.firestoreId);
    try {
      await updateDoc(doc(db, "requests", request.firestoreId), { receivedDate });
      const notificationSent = await triggerNotification(
        'requests',
        '📦 Matériel disponible au dépôt',
        `Votre demande de ${request.items} (quantité : ${request.quantity}) est arrivée au dépôt le ${formatDateFr(receivedDate)}.`,
        request.requesterId
      );
      if (!notificationSent) {
        alert("La réception est enregistrée, mais la notification n'a pas pu être envoyée.");
      }
    } catch (e) {
      console.error("Erreur enregistrement réception matériel :", e);
      alert("Impossible d'enregistrer la réception. Veuillez réessayer.");
    } finally {
      setMarkingRequestReceivedId(null);
    }
  };

  const handleDeleteRequest = async (firestoreId) => {
    if (!firestoreId || !window.confirm("Supprimer définitivement cette demande de matériel ?")) return;
    try {
      await deleteDoc(doc(db, "requests", firestoreId));
    } catch (e) {
      console.error("Erreur suppression demande matériel :", e);
      alert("Impossible de supprimer la demande. Veuillez réessayer.");
    }
  };

  const filteredRequests = useMemo(() => {
    if (!currentUser) return [];
    const myId = String(currentUser.userIdNum || currentUser.id || '');
    let list = isAdmin
      ? projectRequests
      : projectRequests.filter(request => String(request.requesterId || '') === myId);

    if (requestStatusFilter === 'received') {
      list = list.filter(r => Boolean(r.receivedDate) || r.status === 'Reçu au dépôt');
    } else if (requestStatusFilter !== 'all') {
      list = list.filter(r => r.status === requestStatusFilter);
    }

    if (isAdmin && requestWorkerFilter !== 'all') {
      list = list.filter(r => String(r.requesterId) === requestWorkerFilter);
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
  }, [projectRequests, currentUser, isAdmin, requestStatusFilter, requestWorkerFilter, requestSearch]);

  const filteredWorkers = useMemo(() => {
    return projectRoster.filter(user => {
      const fullName = `${user.firstName || ''} ${user.name || ''}`.trim().toLocaleLowerCase('fr-FR');
      const matchesSearch = fullName.includes(workerSearch.trim().toLocaleLowerCase('fr-FR'));
      const matchesRole = workerRoleFilter === 'all' || user.role === workerRoleFilter;
      const matchesSpecialty = projectSpecialtyFilter === 'all' || user.specialty === projectSpecialtyFilter;
      return matchesSearch && matchesRole && matchesSpecialty;
    });
  }, [projectRoster, workerSearch, workerRoleFilter, projectSpecialtyFilter]);

  const workerRoles = useMemo(() => (
    [...new Set(approvedUsers.map(user => user.role).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, 'fr'))
  ), [approvedUsers]);

  const handleOpenUserModal = (userToEdit) => {
    const standardRoles = ['Employé', 'Intérimaire', 'Chef d’équipe', 'Apprenti'];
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

    const finalRole = userModalData.role === 'Autre' ? (userModalData.customRole.trim() || 'Employé') : userModalData.role;

    try {
      const updatePayload = {
        name: userModalData.name,
        firstName: userModalData.firstName,
        phone: userModalData.phone,
        sharePhone: userModalData.sharePhone,
        photoURL: userModalData.photoURL || '',
        restModeEnabled: userModalData.restModeEnabled,
        notifTabs: userModalData.notifTabs
      };

      if (currentUser.role === 'admin') {
        updatePayload.role = finalRole;
        updatePayload.canViewPlanning = userModalData.canViewPlanning;
        updatePayload.canViewRequests = userModalData.canViewRequests;
        updatePayload.canViewReclamations = userModalData.canViewReclamations;
        updatePayload.canViewWorkers = userModalData.canViewWorkers;
        updatePayload.canViewTools = userModalData.canViewTools;
        updatePayload.canViewPointage = userModalData.canViewPointage;
        updatePayload.canAddReclamation = userModalData.canAddReclamation;
      }

      await updateDoc(doc(db, "users", userModalData.firestoreId), updatePayload);
      const newPwd = (userModalData.password || '').trim();
      if (newPwd && userModalData.firestoreId === currentUser.firestoreId && auth.currentUser) {
        try {
          await updatePassword(auth.currentUser, newPwd);
        } catch (pwdErr) {
          if (pwdErr.code === 'auth/requires-recent-login') {
            alert("Pour des raisons de sécurité, veuillez vous reconnecter avant de changer votre mot de passe.");
          } else {
            alert("Erreur lors du changement de mot de passe : " + pwdErr.message);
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

    const projectCode = String(myProjectCode).trim().toUpperCase();
    const memberDoc = memberships.find(m =>
      String(m.userUid || '').trim() === targetUid &&
      String(m.projectCode || '').trim().toUpperCase() === projectCode
    );
    if (!memberDoc?.firestoreId) {
      alert("Aucune adhésion existante n'a été trouvée pour ce membre sur le chantier.");
      return;
    }
    if (!window.confirm(`Retirer ${`${userObj.firstName || ''} ${userObj.name || ''}`.trim()} de ce chantier ? Son compte restera actif et ses accès aux autres chantiers ne changeront pas. Il pourra redemander l'accès à ce chantier.`)) return;

    const removedAt = new Date().toISOString();
    const removedBy = String(currentUser?.uid || currentUser?.firestoreId || '').trim();
    const removalEvent = {
      removedAt,
      removedBy,
      removedByName: `${currentUser?.firstName || ''} ${currentUser?.name || ''}`.trim()
    };
    const membershipRef = doc(db, "chantier_members", memberDoc.firestoreId);
    try {
      await setDoc(membershipRef, {
        userUid: targetUid,
        userIdNum: userObj.userIdNum || userObj.id || null,
        userName: `${userObj.firstName || ''} ${userObj.name || ''}`.trim(),
        firstName: userObj.firstName || '',
        name: userObj.name || '',
        role: userObj.role || '',
        projectCode: myProjectCode,
        chantierRole: memberDoc?.chantierRole || 'member',
        status: 'revoked',
        removedAt,
        removedBy,
        removedByName: removalEvent.removedByName,
        removedHistory: [...(Array.isArray(memberDoc?.removedHistory) ? memberDoc.removedHistory : []), removalEvent]
      }, { merge: true });
    } catch (e) {
      console.error("Erreur révocation de l'accès au chantier :", e);
      alert("Impossible de retirer ce membre du chantier. Veuillez réessayer.");
    }
  };

  const handleApproveMembership = async (membership) => {
    if (!isAdmin || !membership?.firestoreId ||
      String(membership.projectCode || '').trim().toUpperCase() !== String(myProjectCode || '').trim().toUpperCase() ||
      String(membership.status || '').trim().toLowerCase() !== 'pending') return;
    if (membership.firestoreId !== canonicalMembershipId(membership.userUid, membership.projectCode)) {
      alert("Cette adhésion utilise un ancien identifiant. Elle doit être migrée avant validation.");
      return;
    }
    try {
      await updateDoc(doc(db, "chantier_members", membership.firestoreId), {
        status: 'approved',
        chantierRole: 'member',
        approvedAt: new Date().toISOString(),
        approvedBy: String(currentUser?.uid || currentUser?.firestoreId || '').trim()
      });
    } catch (e) {
      console.error("Erreur approbation de la demande d'accès :", e);
      alert("Impossible d'approuver cette demande. Veuillez réessayer.");
    }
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
      alert("Impossible de refuser cette demande. Veuillez réessayer.");
    }
  };

  const handleOpenApproveModal = (user, membership = null) => {
    setUserToApprove(user);
    setMembershipToApprove(membership);
    setSelectedRoleToAssign('Employé');
    setCustomRoleInput('');
    setApprovePermissions({
      canViewPlanning: true,
      canViewRequests: true,
      canViewReclamations: true,
      canViewWorkers: true,
      canViewTools: true,
      canViewPointage: true,
      canAddReclamation: false,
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
      alert("Ce compte n'a pas d'adhésion chantier canonique associée. Une migration serveur est nécessaire avant validation.");
      return;
    }

    const finalRole = selectedRoleToAssign === 'Autre' ? (customRoleInput.trim() || 'Employé') : selectedRoleToAssign;
    if (finalRole.trim().toLowerCase() === 'admin') {
      alert("Le rôle global admin ne peut pas être accordé depuis cette validation.");
      return;
    }

    try {
      const approvalBatch = writeBatch(db);
      const activeProjectCode = String(myProjectCode || '').trim().toUpperCase();

      const userUpdates = {
        status: 'approved',
        role: finalRole,
        canViewPlanning: approvePermissions.canViewPlanning,
        canViewRequests: approvePermissions.canViewRequests,
        canViewReclamations: approvePermissions.canViewReclamations,
        canViewWorkers: approvePermissions.canViewWorkers,
        canViewTools: approvePermissions.canViewTools,
        canViewPointage: approvePermissions.canViewPointage,
        canAddReclamation: approvePermissions.canAddReclamation,
        notifTabs: approvePermissions.notifTabs
      };

      if (membershipToApprove) {
        const userUid = String(userToApprove.uid || userToApprove.firestoreId).trim();
        const membershipUid = String(membershipToApprove.userUid || '').trim();
        if (
          !membershipToApprove.firestoreId ||
          userUid !== membershipUid ||
          String(membershipToApprove.projectCode || '').trim().toUpperCase() !== activeProjectCode ||
          String(membershipToApprove.status || '').trim().toLowerCase() !== 'pending'
        ) {
          alert("Cette demande ne correspond plus à une adhésion en attente de votre chantier.");
          return;
        }
        if (membershipToApprove.firestoreId !== canonicalMembershipId(userUid, activeProjectCode)) {
          alert("Cette adhésion utilise un ancien identifiant. Elle doit être migrée avant validation.");
          return;
        }

        userUpdates.projectCode = myProjectCode;
        userUpdates.activeChantierCode = myProjectCode;
        approvalBatch.update(doc(db, "chantier_members", membershipToApprove.firestoreId), {
          status: 'approved',
          chantierRole: 'member',
          approvedAt: new Date().toISOString(),
          approvedBy: String(currentUser?.uid || currentUser?.firestoreId || '').trim()
        });
      }

      approvalBatch.update(doc(db, "users", userToApprove.firestoreId), userUpdates);
      await approvalBatch.commit();
      setShowApproveModal(false);
      setUserToApprove(null);
      setMembershipToApprove(null);
    } catch (e) { 
      console.error("Erreur approbation :", e);
      alert("Impossible d'approuver cette demande. Veuillez réessayer.");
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
          alert("Ce compte n'est pas en attente pour votre chantier.");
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
        alert("Cette demande ne correspond plus à une adhésion en attente de votre chantier.");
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
      alert("Impossible de refuser cette demande. Veuillez réessayer.");
    }
  };

  const handleRequestPhoneNumber = async (worker) => {
    if (!currentUser) return;
    const myId = currentUser.userIdNum || currentUser.id;
    const workerId = worker.userIdNum || worker.id;

    if (myId === workerId) return;

    try {
      const requesterFullName = `${currentUser.firstName || ''} ${currentUser.name}`.trim();
      await addDoc(collection(db, "phoneRequests"), {
        projectCode: myProjectCode,
        requesterId: myId,
        requesterName: requesterFullName,
        targetUserId: workerId,
        targetUserName: worker.name,
        status: 'pending',
        createdAt: new Date().toISOString()
      });
      alert(`✅ Demande d'accès au numéro envoyée à ${worker.name}. Il sera notifié pour accepter ou refuser.`);
    } catch (err) {
      console.error(err);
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
    if (isAdmin || worker.email === currentUser.email) return true;
    if (worker.sharePhone !== false) return true;

    const myId = currentUser.userIdNum || currentUser.id;
    const workerId = worker.userIdNum || worker.id;

    const acceptedReq = phoneRequests.find(req => 
      (req.targetUserId === workerId || req.targetUserId?.toString() === workerId?.toString()) &&
      (req.requesterId === myId || req.requesterId?.toString() === myId?.toString()) &&
      req.status === 'accepted'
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
      alert(`❌ Le fichier "${file.name}" est trop lourd (${Math.round(file.size / 1024)} Ko).\n\nLa taille max est de 600 Ko. Compresse ton PDF sur ILovePDF avant de le joindre !`);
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
        alert(`Impossible de lire le fichier "${file.name}".`);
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
    const targetUserIds = Array.isArray(plan.targetUserIds)
      ? plan.targetUserIds
      : [plan.targetUserId ?? 'all'];
    setEditingPlan({
      ...JSON.parse(JSON.stringify(plan)),
      targetUserIds,
      files: Array.isArray(plan.files) ? plan.files : [],
      tasksList: Array.isArray(plan.tasksList) && plan.tasksList.length > 0
        ? plan.tasksList
        : [{ slotType: plan.slotType || 'Journée complète', timeLabel: plan.timeLabel || '08h00 - 17h00', title: plan.title || '', description: plan.description || '' }]
    });
  };

  const handleDeletePlan = async (firestoreId) => {
    try { if (firestoreId) await deleteDoc(doc(db, "plans", firestoreId)); } catch (e) { console.error(e); }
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
    if (!isAdmin) {
      list = projectPlans.filter(plan => isAssignedTo(plan, myId));
    } else if (selectedWorkerFilter !== 'all') {
      list = projectPlans.filter(plan => isAssignedTo(plan, selectedWorkerFilter));
    }

    if (projectSpecialtyFilter !== 'all') {
      const specialtyUserIds = new Set(projectRoster
        .filter(user => user.specialty === projectSpecialtyFilter)
        .map(user => String(user.userIdNum || user.id || ''))
        .filter(Boolean));
      list = list.filter(plan => {
        return planTargets(plan).some(target => target === 'all' || specialtyUserIds.has(String(target)));
      });
    }

    list = list.filter(p => {
      if (!p.date) return false;
      const d = new Date(p.date);
      const w = getWeekNumber(d);
      const y = d.getFullYear();
      return w === selectedWeek && y === selectedYear;
    });

    if (selectedDayOfWeek !== null) {
      list = list.filter(p => {
        const d = new Date(p.date);
        let dayNum = d.getDay();
        if (dayNum === 0) dayNum = 7;
        return dayNum.toString() === selectedDayOfWeek.toString();
      });
    }

    return list;
  }, [projectPlans, currentUser, isAdmin, selectedWorkerFilter, projectSpecialtyFilter, projectRoster, selectedWeek, selectedYear, selectedDayOfWeek]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setAuthError('');
    if (!firebaseReady || !auth || !db) {
      setAuthError(firebaseError || "Les services de connexion ne sont pas prêts. Réessayez dans quelques instants.");
      return;
    }
    try {
      const userCredential = await signInWithEmailAndPassword(auth, loginEmail.trim(), loginPassword);
      const authUser = userCredential.user;

      const userDocRef = doc(db, "users", authUser.uid);
      const userSnap = await getDoc(userDocRef);

      if (!userSnap.exists()) {
        setAuthError("Compte authentifié, mais profil introuvable dans la base.");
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
        firestoreId: userSnap.id,
        activeChantierCode: userData.activeChantierCode || userData.projectCode || userData.adminProjectCode
      });
      setActiveTab('dashboard');
    } catch (error) {
      console.error(error);
      if (error.code === 'auth/user-not-found' || error.code === 'auth/wrong-password' || error.code === 'auth/invalid-credential') {
        setAuthError("Email ou mot de passe incorrect.");
      } else {
        setAuthError("Erreur de connexion : " + error.message);
      }
    }
  };

  const handleForgotPassword = async () => {
    if (!firebaseReady || !auth) {
      setAuthError(firebaseError || "Les services de connexion ne sont pas prêts. Réessayez dans quelques instants.");
      return;
    }
    if (!loginEmail.trim()) {
      setAuthError("Veuillez d'abord saisir votre adresse email dans le champ ci-dessus.");
      return;
    }
    setAuthError('');
    try {
      await sendPasswordResetEmail(auth, loginEmail.trim());
      setResetSent(true);
    } catch (error) {
      console.error(error);
      if (error.code === 'auth/user-not-found') {
        setAuthError("Cet e-mail n'est associé à aucun compte Firebase Auth.");
      } else if (error.code === 'auth/invalid-email') {
        setAuthError("L'adresse e-mail saisie n'est pas valide.");
      } else {
        setAuthError("Erreur lors de l'envoi du mail de réinitialisation.");
      }
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setAuthError('');

    if (!firebaseReady || !auth || !db) {
      setAuthError(firebaseError || "Les services d'inscription ne sont pas prêts. Réessayez dans quelques instants.");
      return;
    }

    if (registrationType === 'create') {
      setAuthError('La création de votre espace sera bientôt disponible.');
      return;
    }

    if (!regName || !regFirstName || !regEmail || !regPhone || !regPassword) {
      setAuthError('Veuillez remplir tous les champs (Nom, Prénom, Email, Tél, Mot de passe).');
      return;
    }

    const assignedProjectCode = normalizeProjectCode(regProjectCode);
    if (!assignedProjectCode) {
      setAuthError("Saisissez un code chantier valide.");
      return;
    }

    let authUser = null;
    let registrationCommitted = false;
    try {
      const userCredential = await createUserWithEmailAndPassword(auth, regEmail.trim(), regPassword);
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
        email: regEmail.toLowerCase().trim(),
        phone: regPhone.trim(),
        sharePhone: regSharePhone,
        role: 'Employé',
        team: 'Ouvriers',
        status: 'pending',
        projectCode: assignedProjectCode,
        activeChantierCode: assignedProjectCode,
        canCreateChantiers: false,
        accountTier: 'member',
        createdChantiersCount: 0,
        joinedAt: registeredAt.split('T')[0],
        restModeEnabled: true,
        canViewPlanning: true,
        canViewRequests: true,
        canViewReclamations: true,
        canViewWorkers: true,
        canViewTools: true,
        canViewPointage: true,
        canAddReclamation: false,
        canAddRequest: true,
        notifTabs: {
          planning: true,
          requests: true,
          reclamations: true,
          workers: true,
          tools: true,
          pointage: true
        }
      };

      const registrationBatch = writeBatch(db);
      registrationBatch.set(doc(db, "users", authUser.uid), newUser);
      registrationBatch.set(doc(db, "chantier_members", membershipId), {
        userUid: authUser.uid,
        userIdNum,
        userName: fullName,
        firstName: cleanFirstName,
        name: cleanLastName,
        projectCode: assignedProjectCode,
        chantierRole: 'member',
        ...buildProjectMembershipFields(),
        status: 'pending',
        requestedAt: registeredAt,
        requestedBy: authUser.uid
      });
      await registrationBatch.commit();
      registrationCommitted = true;
      writeLocalStorage('batirplus_has_account', 'true');
      setShowVitrine(false);
      await signOut(auth);
      setCurrentUser(null);
      setAuthMode('pending');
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
          setAuthError("L'inscription Firestore a échoué et le compte Auth n'a pas pu être supprimé. Contactez un administrateur avant de réessayer.");
          return;
        }
      }

      if (error.code === 'auth/email-already-in-use') {
        setAuthError('Cette adresse email est déjà utilisée.');
      } else if (error.code === 'auth/weak-password') {
        setAuthError('Le mot de passe doit contenir au moins 6 caractères.');
      } else if (error.code === 'permission-denied') {
        setAuthError("Code chantier invalide ou accès refusé. Vérifiez le code puis réessayez.");
      } else {
        setAuthError("Erreur lors de l'inscription : " + error.message);
      }
    }
};

  const handleLogout = async () => {
    removeLocalStorage('loginTimestamp');
    setCurrentUser(null);
    setAuthMode('login');
    setLoginEmail('');
    setLoginPassword('');
    setResetSent(false);
    try {
      if (auth) await signOut(auth);
    } catch (error) {
      reportFirebaseError("Impossible de fermer complètement la session", error);
      setAuthError("La déconnexion n'a pas pu être confirmée par Firebase. Rechargez la page avant de réessayer.");
      setShowVitrine(false);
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
          onOpenAuth={(mode) => {
            setAuthMode(mode);
            setAuthError('');
            setShowVitrine(false);
          }}
        />
      );
    }

    return (
      <div className="min-h-screen text-slate-100 flex flex-col relative overflow-hidden bg-white dark:bg-black">
        <div className="absolute right-4 top-4 z-20">
          <LanguageSelector />
        </div>
        <div 
          className="absolute inset-0 bg-cover bg-center z-0 filter brightness-[0.35] scale-105"
          style={{ backgroundImage: `url('https://images.unsplash.com/photo-1581094288338-2314dddb7ece?q=80&w=2000&auto=format&fit=crop')` }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-900/40 to-slate-950/60 z-0" />

        <div className="flex-1 flex items-center justify-center p-4 relative z-10">
          <div className="w-full max-w-md bg-slate-900/60 backdrop-blur-md border border-white/10 rounded-3xl shadow-2xl p-8 overflow-hidden">
            <div className="text-center mb-6">
            <div className="w-24 h-24 mx-auto bg-white rounded-3xl p-3 shadow-xl shadow-black/30 flex items-center justify-center mb-4">
                <img src="/logo-off.png" alt="Logo Bâtir+ Pro" className="w-24 h-24 object-contain" />
              </div>
              <h1 className="text-2xl font-black text-white tracking-wider">BÂTIR+ <span className="text-blue-400 font-light">PRO</span></h1>
              <p className="text-xs text-slate-300 mt-1 font-medium tracking-wide">{t('auth.tagline')}</p>
            </div>

            {authMode === 'pending' ? (
              <div className="text-center py-6 space-y-4">
                <Clock className="w-12 h-12 text-amber-400 mx-auto animate-pulse" />
                <h2 className="text-lg font-semibold text-white">{t('auth.pendingTitle')}</h2>
                <p className="text-xs text-slate-300">{t('auth.pendingText')}</p>
                <button onClick={() => { setAuthMode('login'); setAuthError(''); }} className="w-full py-2.5 bg-white/10 hover:bg-white/20 text-white text-xs rounded-xl font-medium transition-colors border border-white/10">{t('auth.backToLogin')}</button>
              </div>
            ) : (
              <>
                <div className="flex rounded-xl bg-black/30 p-1 mb-6 border border-white/10">
                  <button type="button" onClick={() => { setAuthMode('login'); setAuthError(''); setResetSent(false); }} className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all ${authMode === 'login' ? 'bg-blue-600 text-white shadow-md' : 'text-slate-400 hover:text-white'}`}>{t('auth.login')}</button>
                  <button type="button" onClick={() => { setAuthMode('register'); setAuthError(''); }} className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all ${authMode === 'register' ? 'bg-blue-600 text-white shadow-md' : 'text-slate-400 hover:text-white'}`}>{t('auth.register')}</button>
                </div>

                {authError && <div className="mb-4 p-3 bg-red-500/20 border border-red-500/30 rounded-xl text-xs text-red-200 font-medium">{authError}</div>}
                {resetSent && <div className="mb-4 p-3 bg-emerald-500/20 border border-emerald-500/30 rounded-xl text-xs text-emerald-200 font-medium">✅ {t('auth.resetSent')}</div>}

                {authMode === 'login' ? (
                  <form onSubmit={handleLogin} className="space-y-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">{t('auth.email')}</label>
                      <input type="email" required value={loginEmail} onChange={e => setLoginEmail(e.target.value)} placeholder="votre@email.fr" className="w-full px-4 py-2.5 bg-black/40 border border-white/10 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50" />
                    </div>
                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <label className="block text-xs font-medium text-slate-300">{t('auth.password')}</label>
                        <button 
                          type="button" 
                          onClick={handleForgotPassword}
                          className="text-[11px] text-blue-400 hover:underline focus:outline-none font-medium"
                        >
                          {t('auth.forgotPassword')}
                        </button>
                      </div>
                      <div className="relative">
                        <input 
                          type={showLoginPassword ? "text" : "password"} 
                          required 
                          value={loginPassword} 
                          onChange={e => setLoginPassword(e.target.value)} 
                          placeholder="••••••••" 
                          className="w-full px-4 py-2.5 pr-10 bg-black/40 border border-white/10 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50" 
                        />
                        <button
                          type="button"
                          onClick={() => setShowLoginPassword(!showLoginPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white focus:outline-none"
                        >
                          {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                    <button type="submit" className="w-full py-3 bg-blue-600 hover:bg-blue-500 transition-colors font-bold rounded-xl text-xs text-white shadow-lg shadow-blue-600/30">{t('auth.signIn')}</button>
                  </form>
                ) : (
                  <form onSubmit={handleRegister} className="space-y-3">
                    <div className="space-y-3">
                      <label className="block text-xs font-medium text-slate-300">{t('auth.chooseAction')}</label>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          aria-pressed={registrationType === 'join'}
                          onClick={() => { setRegistrationType('join'); setAuthError(''); }}
                          className={`p-3 rounded-xl border text-left transition-all ${
                            registrationType === 'join'
                              ? 'bg-blue-600/30 border-blue-500 text-white shadow-md'
                              : 'bg-black/30 border-white/10 text-slate-400 hover:text-white'
                          }`}
                        >
                          <span className="text-xs font-bold block mb-1">Je rejoins un chantier</span>
                          <span className="text-[10px] opacity-80">{t('auth.enterProjectCode')}</span>
                        </button>

                        <button
                          type="button"
                          aria-pressed={registrationType === 'create'}
                          onClick={() => { setRegistrationType('create'); setAuthError(''); }}
                          className={`p-3 rounded-xl border text-left transition-all ${
                            registrationType === 'create'
                              ? 'bg-emerald-600/30 border-emerald-500 text-white shadow-md'
                              : 'bg-black/30 border-white/10 text-slate-400 hover:text-white'
                          }`}
                        >
                          <span className="text-xs font-bold block mb-1">Je crée mon espace</span>
                          <span className="text-[10px] font-semibold text-amber-300">Bientôt disponible</span>
                        </button>
                      </div>

                      {registrationType === 'join' ? (
                        <div>
                          <label className="block text-xs font-medium text-slate-300 mb-1">{t('auth.projectCode')}</label>
                          <input
                            type="text"
                            required
                            value={regProjectCode}
                            onChange={e => setRegProjectCode(e.target.value)}
                            placeholder="ex: CHANTIER-****"
                            className="w-full px-4 py-2.5 bg-black/40 border border-white/10 rounded-xl text-xs text-white placeholder-slate-500 uppercase font-mono tracking-wider focus:outline-none"
                          />
                        </div>
                      ) : (
                        <>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              aria-pressed={newSpaceType === 'individual'}
                              onClick={() => setNewSpaceType('individual')}
                              className={`p-3 rounded-xl border text-left transition-all ${
                                newSpaceType === 'individual'
                                  ? 'bg-blue-600/30 border-blue-500 text-white shadow-md'
                                  : 'bg-black/30 border-white/10 text-slate-400 hover:text-white'
                              }`}
                            >
                              <span className="text-xs font-bold block mb-1">Espace Conducteur</span>
                              <span className="text-[10px] opacity-80">Vos chantiers et équipes, sans espace entreprise.</span>
                            </button>

                            <button
                              type="button"
                              aria-pressed={newSpaceType === 'company'}
                              onClick={() => setNewSpaceType('company')}
                              className={`p-3 rounded-xl border text-left transition-all ${
                                newSpaceType === 'company'
                                  ? 'bg-emerald-600/30 border-emerald-500 text-white shadow-md'
                                  : 'bg-black/30 border-white/10 text-slate-400 hover:text-white'
                              }`}
                            >
                              <span className="text-xs font-bold block mb-1">Espace Entreprise</span>
                              <span className="text-[10px] opacity-80">Un espace partagé avec des chantiers cloisonnés par conducteur.</span>
                            </button>
                          </div>

                          {newSpaceType === 'company' && (
                            <div>
                              <label className="block text-xs font-medium text-slate-300 mb-1">Nom de l'entreprise</label>
                              <input
                                type="text"
                                value={regCompanyName}
                                onChange={e => setRegCompanyName(e.target.value)}
                                placeholder="Ex. Bâtir Plus"
                                className="w-full px-4 py-2.5 bg-black/40 border border-white/10 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none"
                              />
                            </div>
                          )}
                        </>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">{t('auth.lastName')}</label>
                      <input type="text" required value={regName} onChange={e => setRegName(e.target.value)} placeholder={t('auth.lastName')} className="w-full px-4 py-2 bg-black/40 border border-white/10 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">{t('auth.firstName')}</label>
                      <input type="text" required value={regFirstName} onChange={e => setRegFirstName(e.target.value)} placeholder={t('auth.firstName')} className="w-full px-4 py-2 bg-black/40 border border-white/10 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">{t('auth.email')}</label>
                      <input type="email" required value={regEmail} onChange={e => setRegEmail(e.target.value)} placeholder="email@batirpluspro.com" className="w-full px-4 py-2 bg-black/40 border border-white/10 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">{t('auth.phone')}</label>
                      <input type="tel" required value={regPhone} onChange={e => setRegPhone(e.target.value)} placeholder="06 12 34 56 78" className="w-full px-4 py-2 bg-black/40 border border-white/10 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none" />
                    </div>

                    <div className="bg-black/30 p-3 rounded-xl border border-white/10 flex items-center justify-between">
                      <div>
                        <span className="text-xs font-bold text-white block">{t('auth.sharePhone')}</span>
                        <span className="text-[10px] text-slate-400">{t('auth.sharePhoneHint')}</span>
                      </div>
                      <input 
                        type="checkbox" 
                        checked={regSharePhone} 
                        onChange={e => setRegSharePhone(e.target.checked)} 
                        className="w-4 h-4 rounded text-blue-600 bg-black/40 border-slate-700 focus:ring-blue-500 cursor-pointer" 
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">{t('auth.password')}</label>
                      <div className="relative">
                        <input 
                          type={showRegPassword ? "text" : "password"} 
                          required 
                          value={regPassword} 
                          onChange={e => setRegPassword(e.target.value)} 
                          placeholder="••••••••" 
                          className="w-full px-4 py-2 pr-10 bg-black/40 border border-white/10 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none" 
                        />
                        <button
                          type="button"
                          onClick={() => setShowRegPassword(!showRegPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white focus:outline-none"
                        >
                          {showRegPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {registrationType === 'join' && (
                      <button type="submit" className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 transition-colors font-bold rounded-xl text-xs text-white shadow-lg shadow-emerald-600/30 mt-2">{t('auth.registerButton')}</button>
                    )}
                  </form>
                )}
              </>
            )}
          </div>
        </div>

        <div className="relative z-10">
          <div className="pb-3 text-center">
            <button type="button" onClick={() => setShowVitrine(true)} className="text-xs font-medium text-slate-400 underline underline-offset-4 transition hover:text-white">
              {t('auth.landingPage')}
            </button>
          </div>
          <PrivacyFooter />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-800 flex flex-col font-sans dark:bg-white dark:text-slate-900">
      <header className={`relative bg-white border-b border-slate-200 py-3.5 flex items-center justify-between sticky top-0 z-30 shadow-xs dark:bg-white ${activeTab === 'dashboard' ? 'px-3 sm:px-4 md:px-6' : 'px-6'}`}>
        <div className={`flex min-w-0 items-center cursor-pointer ${activeTab === 'dashboard' ? 'gap-2 md:gap-3' : 'gap-3'}`} onClick={() => { setActiveTab('dashboard'); setMobileNavOpen(false); }}>
          <div className="flex items-center">
            <img src="/logo-off.png" alt="Bâtir+ Pro" className={`object-contain ${activeTab === 'dashboard' ? 'h-10 w-10 sm:h-12 sm:w-12' : 'h-12 w-12'}`} />
          </div>
          <span className={`font-black text-base text-slate-900 tracking-tight ${activeTab === 'dashboard' ? 'max-[379px]:hidden' : ''}`}>BÂTIR+ <span className="text-blue-600 font-light">PRO</span></span>
        </div>

        <div className="relative mr-auto lg:hidden">
          <button
            type="button"
            onClick={() => setMobileNavOpen(open => !open)}
            aria-label={t('nav.menu')}
            aria-expanded={mobileNavOpen}
            aria-controls="mobile-module-menu"
            className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-colors ${
              mobileNavOpen ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
          {mobileNavOpen && (
            <div
              id="mobile-module-menu"
              role="menu"
              className="absolute left-0 top-full z-50 mt-2 w-56 overflow-hidden rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl"
            >
              {[
                { tab: 'dashboard', label: t('nav.home'), Icon: Home },
                { tab: 'reclamations', label: t('nav.complaints'), access: 'reclamations', Icon: AlertTriangle },
                { tab: 'planning', label: t('nav.planning'), access: 'planning', Icon: CalendarIcon },
                { tab: 'requests', label: t('nav.material'), access: 'requests', Icon: ClipboardList },
                { tab: 'workers', label: t('nav.workers'), access: 'workers', Icon: Users },
                { tab: 'tools', label: t('nav.tools'), access: 'tools', Icon: Wrench },
                { tab: 'pointage', label: t('nav.attendance'), access: 'pointage', Icon: Clock },
                { tab: 'accounts', label: t('nav.accounts'), admin: true, Icon: Shield },
              ]
                .filter(item => item.tab === 'dashboard' || (item.admin ? isAdmin : hasAccess(item.access)))
                .map(({ tab, label, Icon }) => {
                  const isActive = activeTab === tab;
                  return (
                    <button
                      key={tab}
                      type="button"
                      role="menuitem"
                      aria-current={isActive ? 'page' : undefined}
                      onClick={() => handleMobileNavigation(tab)}
                      className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-xs font-bold transition-colors ${
                        isActive ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <Icon className={`h-4 w-4 ${isActive ? 'text-white' : 'text-slate-500'}`} aria-hidden="true" />
                      <span className="flex-1">{label}</span>
                      {isActive && <span className="text-[9px] font-black uppercase tracking-wide text-emerald-300">{t('common.active')}</span>}
                    </button>
                  );
                })}
              <div className="mt-1 border-t border-slate-100 px-2 py-2">
                <LanguageSelector className="w-full justify-between" />
              </div>
            </div>
          )}
        </div>

        <nav className="hidden lg:flex items-center gap-1 bg-slate-100 p-1 rounded-2xl border border-slate-200/60 dark:bg-slate-100">
          <button onClick={() => setActiveTab('dashboard')} className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all ${activeTab === 'dashboard' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}>{t('nav.home')}</button>
          

          {hasAccess('planning') && (
            <button onClick={() => { 
              const todayIndex = (() => {
                const d = new Date();
                let dayNum = d.getDay();
                if (dayNum === 0) dayNum = 7;
                return dayNum <= 5 ? dayNum : 1;
              })();
              setSelectedDayOfWeek(todayIndex); 
              setActiveTab('planning'); 
            }} className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all ${activeTab === 'planning' ? 'bg-white text-cyan-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}>{t('nav.planning')}</button>
          )}
          {hasAccess('requests') && (
            <button onClick={() => setActiveTab('requests')} className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all ${activeTab === 'requests' ? 'bg-white text-amber-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}>{t('nav.material')}</button>
          )}
          {hasAccess('reclamations') && (
            <button onClick={() => {setReclamationView('cards'); setActiveTab('reclamations'); }} className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all ${activeTab === 'reclamations' ? 'bg-white text-red-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}>{t('nav.complaints')}</button>
          )}
          {hasAccess('workers') && (
            <button onClick={() => setActiveTab('workers')} className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all ${activeTab === 'workers' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}>{t('nav.workers')}</button>
          )}
          {hasAccess('tools') && (
            <button onClick={() => setActiveTab('tools')} className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all ${activeTab === 'tools' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}>{t('nav.tools')}</button>
          )}
          {hasAccess('pointage') && (
            <button onClick={() => setActiveTab('pointage')} className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all ${activeTab === 'pointage' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}>{t('nav.attendance')}</button>
          )}

          {isAdmin && (
            <button onClick={() => setActiveTab('accounts')} className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all ${activeTab === 'accounts' ? 'bg-white text-purple-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}>{t('nav.accounts')}</button>
          )}
        </nav>

        <div className={`flex min-w-0 items-center ${activeTab === 'dashboard' ? 'gap-1.5 sm:gap-3' : 'gap-3'}`}>
          <LanguageSelector className="hidden lg:inline-flex" />
          {myIncomingPhoneRequests.length > 0 && (
            <button 
              onClick={() => setShowPhoneRequestModal(true)}
              title={`Demande tél (${myIncomingPhoneRequests.length})`}
              className={`relative py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-bold flex items-center gap-1.5 animate-pulse shadow-md ${activeTab === 'dashboard' ? 'px-2 sm:px-3' : 'px-3'}`}
            >
              <Phone className="w-4 h-4" />
              <span className={activeTab === 'dashboard' ? 'hidden sm:inline' : ''}>Demande tél ({myIncomingPhoneRequests.length})</span>
            </button>
          )}

          {/* CLOCHE DE NOTIFICATIONS (LU / NON LU) */}
          <div className="relative">
            <button 
              onClick={() => setShowNotifPanel(!showNotifPanel)}
              aria-expanded={showNotifPanel}
              aria-controls="notification-popover"
              className="relative p-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-colors flex items-center justify-center border border-slate-200 shadow-xs"
              title={t('nav.notifications')}
            >
              <Bell className="w-4 h-4 text-slate-600" />
              {unreadNotifCount > 0 && (
                <span className="absolute -top-1 -right-1 w-5 h-5 bg-red-600 text-white rounded-full text-[10px] font-black flex items-center justify-center shadow-md animate-bounce">
                  {unreadNotifCount}
                </span>
              )}
            </button>

            {/* Panneau déroulant de la cloche */}
            {showNotifPanel && (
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
                    {restModeEnabled
                      ? t('notifications.restModeEnabledDescription')
                      : t('notifications.restModeDisabledDescription')}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {firebaseReady && (
                      <Suspense fallback={null}>
                        <BoutonNotifications
                          userId={currentUser?.firestoreId || currentUser?.uid || null}
                          restModeEnabled={restModeEnabled}
                          isWithinWorkingHours={isWithinWorkingHours}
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
                          if (!n.read && n.firestoreId) {
                            await updateDoc(doc(db, "notifications", n.firestoreId), { read: true });
                          }
                        }}
                        className={`p-3 rounded-2xl transition-colors cursor-pointer text-xs space-y-1 ${
                          n.read ? 'bg-white hover:bg-slate-50 text-slate-600' : 'bg-blue-50/70 hover:bg-blue-50 text-slate-900 font-semibold border-l-4 border-blue-600'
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
            )}
          </div>

          <div className="flex items-center gap-3 pl-2 border-l border-slate-200">
            {currentUser?.photoURL ? (
              <img src={currentUser.photoURL} alt={currentUser?.name} className="w-9 h-9 rounded-full object-cover border-2 border-blue-600/30 shadow-xs" />
            ) : (
              <div className="w-9 h-9 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs shadow-md shadow-blue-600/20">
                {currentUser?.name ? currentUser.name.charAt(0).toUpperCase() : 'U'}
              </div>
            )}
            <div className="hidden sm:block text-right text-xs">
              <span className="font-bold text-slate-900 block">{currentUser?.firstName} {currentUser?.name}</span>
              <span className="text-[10px] text-blue-600 font-semibold">{isAdmin ? t('accounts.adminRole') : currentUser?.role?.toUpperCase()}</span>
            </div>
          </div>
          
          <button onClick={() => handleOpenUserModal(currentUser)} className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-medium border border-slate-200 flex items-center gap-1.5 transition-colors">
            <Settings className="w-4 h-4 text-slate-500" /> <span className="hidden md:inline">{t('nav.profile')}</span>
          </button>
          <button onClick={handleLogout} title={t('common.logout')} aria-label={t('common.logout')} className="p-2 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl transition-colors"><LogOut className="w-4 h-4" /></button>
        </div>
      </header>

      <main className={`flex-1 max-w-7xl w-full mx-auto md:p-6 ${activeTab === 'dashboard' ? 'p-3 sm:p-4 space-y-5 md:space-y-8' : 'p-4 space-y-8'}`}>
        {firebaseError && (
          <section role="alert" className="flex items-start justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <p>{firebaseError}</p>
            <button type="button" onClick={() => setFirebaseError('')} className="shrink-0 rounded-lg px-2 py-1 text-xs font-semibold hover:bg-amber-100">
              Fermer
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

        {activeTab === 'dashboard' && isCompanyAdmin && (
          <section className="rounded-2xl border border-violet-200 bg-white p-4 shadow-sm md:rounded-3xl md:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <h2 className="text-sm font-black text-slate-900">{t('scope.companyWorkspace')}</h2>
                <p className="mt-1 truncate text-xs text-slate-500">
                  {currentUser.companyName || t('scope.accessibleCompanyProjects')}
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-violet-50 px-2.5 py-1 text-[10px] font-bold text-violet-700">
                {t('scope.accessibleCompanyProjects')} · {companyVisibleChantiers.length}
              </span>
            </div>
            {companyVisibleChantiers.length > 0 ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {companyVisibleChantiers.map(chantier => (
                  <button
                    key={chantier.code || chantier.firestoreId}
                    type="button"
                    onClick={() => handleSwitchChantier(chantier.code || chantier.firestoreId)}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs font-semibold text-slate-700 transition hover:border-violet-300 hover:bg-violet-50"
                  >
                    {chantier.name || chantier.code}
                  </button>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-xs text-slate-500">{t('scope.noAccessibleCompanyProjects')}</p>
            )}
            <p className="mt-3 border-t border-slate-100 pt-3 text-[11px] leading-relaxed text-slate-500">
              {t('scope.conductorAssignmentsPending')}
            </p>
          </section>
        )}

        {activeTab === 'dashboard' && hasProjectAccess && (
          <div className="min-w-0 space-y-4 md:space-y-6">
            {/* --- BOUTON CHANTIER ACTIF & MENU DÉROULANT --- */}
            <div ref={chantierDropdownRef} className="relative w-full md:inline-block md:w-auto">
              <button
                type="button"
                onClick={() => setChantierDropdownOpen((prev) => !prev)}
                className="inline-flex w-full max-w-full items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-3 text-left text-xs font-semibold text-slate-900 shadow-sm transition hover:bg-slate-50 md:w-auto md:py-2"
              >
                {canCreateChantiers ? (
                  <Crown className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                ) : (
                  <Layers className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                )}
                <span className="min-w-0 flex-1 truncate md:flex-none">{activeChantierObj?.name || activeChantierObj?.code || myProjectCode || 'CHANTIER'}</span>
                <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                  {t('common.active')}
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-slate-400 transition-transform ${
                    chantierDropdownOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {chantierDropdownOpen && (
                <div className="absolute left-0 z-30 mt-2 w-full min-w-64 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-lg md:w-64">
                  {myApprovedChantiers.length > 0 && (
                    <div className="mb-1">
                      <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        {t('dashboard.myProjects')}
                      </p>
                      {myApprovedChantiers.map((c) => {
                        const isCurrent = c.code === (activeChantierObj?.code || myProjectCode);
                        return (
                          <button
                            key={c.code}
                            type="button"
                            onClick={() => {
                              setChantierDropdownOpen(false);
                              handleSwitchChantier(c.code);
                            }}
                            className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs transition ${
                              isCurrent
                                ? 'bg-slate-100 font-semibold text-slate-900'
                                : 'text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <span className="truncate">
                            {c.name || c.code}
                            </span>
                            {isCurrent && (
                              <span className="ml-2 shrink-0 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                                {t('common.active')}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="border-t border-slate-100 pt-1 space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        setChantierDropdownOpen(false);
                        if (canCreateChantiers) {
                          setShowCreateChantierModal(true);
                        } else {
                          setShowCreatorUpgradeModal(true);
                        }
                      }}
                      className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-slate-900 hover:bg-slate-50 transition"
                    >
                      <Plus className="h-3.5 w-3.5 text-slate-700" />
                      {t('dashboard.createProject')}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setChantierDropdownOpen(false);
                        setShowJoinChantierModal(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                    >
                      <Key className="h-3.5 w-3.5 text-slate-500" />
                      {t('dashboard.joinProject')}
                    </button>
                  </div>
                </div>
              )}
            </div>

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
              </div>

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
            </div>

            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:hidden">
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 className="text-sm font-black text-slate-900">{t('dashboard.summary')}</h2>
                <span className="shrink-0 text-[10px] font-semibold text-slate-500">
                  {new Date(`${today}T12:00:00`).toLocaleDateString(dateLocale, { weekday: 'short', day: 'numeric', month: 'short' })}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 md:gap-3">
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
                      <article className="col-span-2 rounded-2xl border border-cyan-500 bg-gradient-to-r from-cyan-50/50 to-white p-3.5 shadow-sm ring-2 ring-cyan-500/15 md:hidden">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-base font-black tracking-tight text-slate-950">{t('dashboard.todayPlanning')}</h3>
                          <span className="flex items-center gap-1.5 rounded-xl bg-cyan-600 px-2.5 py-1 font-mono text-[10px] font-black text-white shadow-sm">
                            <CalendarIcon className="h-3.5 w-3.5" /> AUJOURD&apos;HUI
                          </span>
                        </div>

                        {task ? (
                          <div className="mt-3 space-y-2.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded-lg border border-slate-200 bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-700">
                                👥 {t('planning.for')} <strong className="text-slate-900">{plan?.targetName || t('planning.team')}</strong>
                              </span>
                              <span className={`rounded-lg border px-2 py-1 text-[10px] font-black uppercase tracking-wide ${badgeColor}`}>
                                {translatePlanSlot(task.slotType || 'Journée complète')} · {task.timeLabel || '08h00 - 17h00'}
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
                {hasAccess('requests') && (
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
                {hasAccess('reclamations') && (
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

            <div className="md:hidden">
              <h2 className="text-xl font-black tracking-tight text-slate-950">{t('dashboard.allModules')}</h2>
              <p className="mt-1 text-xs leading-5 text-slate-500">{t('dashboard.tapCard')}</p>
            </div>
            <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2 md:gap-6 lg:grid-cols-3">
              {hasAccess('planning') && (
                <div onClick={() => { 
                  const todayIndex = (() => {
                    const d = new Date();
                    let dayNum = d.getDay();
                    if (dayNum === 0) dayNum = 7;
                    return dayNum <= 5 ? dayNum : 1;
                  })();
                  setSelectedDayOfWeek(todayIndex); 
                  setActiveTab('planning'); 
                }} className="group flex min-h-[150px] min-w-0 cursor-pointer flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition-all active:scale-[0.99] hover:border-cyan-500/60 hover:shadow-lg dark:bg-white dark:border-slate-200 md:min-h-0 md:rounded-3xl md:p-6 md:hover:shadow-xl">
                  <div>
                    <div className="flex justify-between items-start mb-4">
                      <div className="p-3.5 bg-cyan-50 text-cyan-600 rounded-2xl"><CalendarIcon className="w-6 h-6" /></div>
                      <span className="px-2.5 py-1 bg-cyan-50 text-cyan-700 text-xs font-bold rounded-full">{projectPlans.length} {t('dashboard.available')}</span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 group-hover:text-cyan-600">{t('nav.planning')}</h3>
                    <p className="text-xs text-slate-500 mt-1">{t('dashboard.scheduleDescription')}</p>
                  </div>
                  <div className="mt-6 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-cyan-600">
                    <span>{t('common.open')}</span> <ArrowUpRight className="w-4 h-4" />
                  </div>
                </div>
              )}

              {hasAccess('requests') && (
                <div onClick={() => setActiveTab('requests')} className="group flex min-h-[150px] min-w-0 cursor-pointer flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition-all active:scale-[0.99] hover:border-amber-500/60 hover:shadow-lg dark:bg-white dark:border-slate-200 md:min-h-0 md:rounded-3xl md:p-6 md:hover:shadow-xl">
                  <div>
                    <div className="flex justify-between items-start mb-4">
                      <div className="p-3.5 bg-amber-50 text-amber-600 rounded-2xl"><ClipboardList className="w-6 h-6" /></div>
                      <span className="px-2.5 py-1 bg-amber-50 text-amber-700 text-xs font-bold rounded-full">{t('common.request', { count: projectRequests.length })}</span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 group-hover:text-amber-600">{t('requests.title')}</h3>
                    <p className="text-xs text-slate-500 mt-1">{t('dashboard.materialDescription')}</p>
                  </div>
                  <div className="mt-6 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-amber-600">
                    <span>{t('common.open')}</span> <ArrowUpRight className="w-4 h-4" />
                  </div>
                </div>
              )}

              {hasAccess('reclamations') && (
                <div onClick={() => {setReclamationView('cards'); setActiveTab('reclamations');}} className="group flex min-h-[150px] min-w-0 cursor-pointer flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition-all active:scale-[0.99] hover:border-red-500/60 hover:shadow-lg dark:bg-white dark:border-slate-200 md:min-h-0 md:rounded-3xl md:p-6 md:hover:shadow-xl">
                  <div>
                    <div className="flex justify-between items-start mb-4">
                      <div className="p-3.5 bg-red-50 text-red-600 rounded-2xl"><AlertTriangle className="w-6 h-6" /></div>
                      <div className="flex flex-col items-end gap-1">
                        <span className="px-2.5 py-1 bg-red-50 text-red-700 text-xs font-bold rounded-full">
                          {projectActiveReclamations.filter(r => r.status !== 'Fait').length} {t('dashboard.inProgress')}
                        </span>
                        <span className="px-2.5 py-1 bg-blue-50 text-blue-700 text-[10px] font-bold rounded-full">
                          📅 {reclamationRdvSummary.upcomingCount} {t('dashboard.upcomingAppointments')}
                        </span>
                        {reclamationRdvSummary.overdueCount > 0 && (
                          <span className="px-2.5 py-1 bg-rose-100 text-rose-800 text-[10px] font-bold rounded-full">
                            ⚠️ {reclamationRdvSummary.overdueCount} {t('dashboard.overdue')}
                          </span>
                        )}
                      </div>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 group-hover:text-red-600">{t('nav.complaints')}</h3>
                    <p className="text-xs text-slate-500 mt-1">{t('dashboard.complaintsDescription')}</p>
                    <p className="mt-2 line-clamp-2 text-[11px] text-slate-600" title={upcomingAppointmentReminder}>
                      {upcomingAppointmentReminder}
                    </p>
                  </div>
                  <div className="mt-6 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-red-600">
                    <span>{t('common.open')}</span> <ArrowUpRight className="w-4 h-4" />
                  </div>
                </div>
              )}

              {hasAccess('workers') && (
                <div onClick={() => setActiveTab('workers')} className="group flex min-h-[150px] min-w-0 cursor-pointer flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition-all active:scale-[0.99] hover:border-emerald-500/60 hover:shadow-lg dark:bg-white dark:border-slate-200 md:min-h-0 md:rounded-3xl md:p-6 md:hover:shadow-xl">
                  <div>
                    <div className="flex justify-between items-start mb-4">
                      <div className="p-3.5 bg-emerald-50 text-emerald-600 rounded-2xl"><Users className="w-6 h-6" /></div>
                      <span className="px-2.5 py-1 bg-emerald-50 text-emerald-700 text-xs font-bold rounded-full">{t('dashboard.activeCount', { count: approvedUsers.length })}</span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 group-hover:text-emerald-600">{t('nav.workers')}</h3>
                    <p className="text-xs text-slate-500 mt-1">{t('dashboard.workersDescription')}</p>
                  </div>
                  <div className="mt-6 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-emerald-600">
                    <span>{t('common.open')}</span> <ArrowUpRight className="w-4 h-4" />
                  </div>
                </div>
              )}

              {hasAccess('tools') && (
                <div onClick={() => setActiveTab('tools')} className="group flex min-h-[150px] min-w-0 cursor-pointer flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition-all active:scale-[0.99] hover:border-indigo-500/60 hover:shadow-lg dark:bg-white dark:border-slate-200 md:min-h-0 md:rounded-3xl md:p-6 md:hover:shadow-xl">
                  <div>
                    <div className="flex justify-between items-start mb-4">
                      <div className="p-3.5 bg-indigo-50 text-indigo-600 rounded-2xl"><Wrench className="w-6 h-6" /></div>
                      <span className="px-2.5 py-1 bg-indigo-50 text-indigo-700 text-xs font-bold rounded-full">{t('dashboard.equipmentCount', { count: projectEquipment.length })}</span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 group-hover:text-indigo-600">{t('nav.tools')}</h3>
                    <p className="text-xs text-slate-500 mt-1">{t('dashboard.equipmentDescription')}</p>
                  </div>
                  <div className="mt-6 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-indigo-600">
                    <span>{t('common.open')}</span> <ArrowUpRight className="w-4 h-4" />
                  </div>
                </div>
              )}

              {hasAccess('pointage') && (
                <div onClick={() => setActiveTab('pointage')} className="group flex min-h-[150px] min-w-0 cursor-pointer flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition-all active:scale-[0.99] hover:border-blue-500/60 hover:shadow-lg dark:bg-white dark:border-slate-200 md:min-h-0 md:rounded-3xl md:p-6 md:hover:shadow-xl">
                  <div>
                    <div className="flex justify-between items-start mb-4">
                      <div className="p-3.5 bg-blue-50 text-blue-600 rounded-2xl"><Clock className="w-6 h-6" /></div>
                      <span className="px-2.5 py-1 bg-blue-50 text-blue-700 text-xs font-bold rounded-full">{t('nav.attendance')}</span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 group-hover:text-blue-600">{t('attendance.title')}</h3>
                    <p className="text-xs text-slate-500 mt-1">{t('dashboard.attendanceDescription')}</p>
                  </div>
                  <div className="mt-6 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-blue-600">
                    <span>{t('common.open')}</span> <ArrowUpRight className="w-4 h-4" />
                  </div>
                </div>
              )}

              {isAdmin && (
                <div onClick={() => setActiveTab('accounts')} className="group flex min-h-[150px] min-w-0 cursor-pointer flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition-all active:scale-[0.99] hover:border-purple-500/60 hover:shadow-lg dark:bg-white dark:border-slate-200 md:min-h-0 md:rounded-3xl md:p-6 md:hover:shadow-xl">
                  <div>
                    <div className="flex justify-between items-start mb-4">
                      <div className="p-3.5 bg-purple-50 text-purple-600 rounded-2xl"><UserCheck className="w-6 h-6" /></div>
                      <span className="px-2.5 py-1 bg-purple-50 text-purple-700 text-xs font-bold rounded-full">{t('dashboard.pendingCount', { count: pendingUsers.length })}</span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 group-hover:text-purple-600">{t('accounts.title')}</h3>
                    <p className="text-xs text-slate-500 mt-1">{t('dashboard.accountsDescription')}</p>
                  </div>
                  <div className="mt-6 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-purple-600">
                    <span>{t('common.open')}</span> <ArrowUpRight className="w-4 h-4" />
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'pointage' && hasAccess('pointage') && (
          <div className="space-y-6">
            <div className="bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 text-white p-6 md:p-8 rounded-3xl shadow-lg border border-blue-900/40 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div className="flex items-center gap-4">
                <div className="p-4 bg-blue-600/20 border border-blue-400/30 rounded-2xl">
                  <Clock className="w-7 h-7 text-blue-400" />
                </div>
                <div>
                  <h2 className="text-xl font-black tracking-wide">{t('attendance.title')}</h2>
                  <p className="text-xs text-slate-300 mt-0.5">{t('attendance.description')}</p>
                </div>
              </div>

              {isAdmin && (
                <div className="flex items-center gap-3 w-full sm:w-auto">
                  <select 
                    value={pointageUserFilter} 
                    onChange={e => setPointageUserFilter(e.target.value)}
                    className="px-3.5 py-2.5 bg-black/40 border border-white/20 text-xs text-white rounded-xl focus:outline-none font-semibold"
                  >
                    <option value="all" className="bg-slate-900">👥 {t('attendance.allWorkers')}</option>
                    {approvedUsers.map(u => (
                      <option key={u.firestoreId} value={u.userIdNum || u.id} className="bg-slate-900">
                        👷‍♂️ {u.firstName} {u.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200/80 p-4 rounded-3xl shadow-sm flex flex-col md:flex-row justify-between items-center gap-4 dark:bg-white dark:border-slate-200">
              <div className="flex items-center gap-3">
                <button
                  onClick={() => {
                    if (selectedWeek > 1) setSelectedWeek(selectedWeek - 1);
                    else { setSelectedWeek(52); setSelectedYear(selectedYear - 1); }
                  }}
                  className="p-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl transition-colors font-bold flex items-center gap-1 text-xs"
                >
                  <ChevronLeft className="w-4 h-4" /> {t('common.previousWeek')}
                </button>

                <div className="px-4 py-2 bg-blue-50 text-blue-800 border border-blue-200 rounded-2xl text-xs font-black uppercase tracking-wider">
                  📅 {t('common.week')} {selectedWeek} ({selectedYear})
                </div>

                <button
                  onClick={() => {
                    if (selectedWeek < 52) setSelectedWeek(selectedWeek + 1);
                    else { setSelectedWeek(1); setSelectedYear(selectedYear + 1); }
                  }}
                  className="p-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl transition-colors font-bold flex items-center gap-1 text-xs"
                >
                  {t('common.nextWeek')} <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="text-xs font-bold text-slate-500">
                {t('attendance.totalHours')} <span className="text-blue-600 font-black text-sm">
                  {(() => {
                    const targetId = isAdmin && pointageUserFilter !== 'all' ? Number(pointageUserFilter) : (currentUser?.userIdNum || currentUser?.id);
                    const weekDates = currentWeekDays.map(d => d.dateStr);
                    const records = projectPointages.filter(p => p.userId === targetId && weekDates.includes(p.date));
                    const total = records.reduce((acc, curr) => acc + (Number(curr.hours) || 0), 0);
                    return total;
                  })()}h / 37h
                </span>
              </div>
            </div>

            {!isAdmin ? (
              <div className="space-y-4 max-w-3xl mx-auto">
                {currentWeekDays.filter(d => !d.isWeekend).map(day => {
                  const myId = currentUser.userIdNum || currentUser.id;
                  const record = projectPointages.find(p => p.userId === myId && p.date === day.dateStr);
                  const isToday = day.dateStr === new Date().toISOString().split('T')[0];
                  const defaultHours = day.isFriday ? 5 : 8;

                  const isLocked = record && record.isValidated === true;
                  const isPendingChange = record && record.status === 'DemandeModification';

                  return (
                    <div key={day.dateStr} className={`bg-white border rounded-3xl p-5 shadow-sm transition-all flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 dark:bg-white ${isToday ? 'border-blue-500 ring-2 ring-blue-500/20 bg-blue-50/10' : 'border-slate-200/80'}`}>
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className={`px-2.5 py-0.5 rounded-lg text-xs font-bold ${isToday ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700'}`}>
                            {day.name}
                          </span>
                          <span className="text-xs text-slate-400 font-medium">{day.formattedShort}</span>
                        </div>
                        <div className="text-xs text-slate-600 font-semibold pt-1">
                          {record ? (
                            <span className={record.status === 'Présent' ? 'text-emerald-600 font-bold' : 'text-amber-600 font-bold'}>
                              {record.status === 'Présent' ? `✅ ${t('attendance.worked', { hours: record.hours })} (${record.startTime} - ${record.endTime})` : `⚠️ ${translateAttendanceStatus(record.status)} (${record.absenceReason || t('attendance.absence')})`}
                              {isLocked && <span className="ml-2 px-2 py-0.5 bg-green-100 text-green-800 rounded-full text-[10px]">🔒 {t('attendance.locked')}</span>}
                              {isPendingChange && <span className="ml-2 px-2 py-0.5 bg-amber-100 text-amber-800 rounded-full text-[10px]">⏳ {t('attendance.changeRequested')}</span>}
                            </span>
                          ) : (
                            <span className="text-slate-400 italic">{t('attendance.notEntered', { hours: defaultHours })}</span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                        {isLocked ? (
                          <button
                            onClick={() => {
                              const motif = prompt(t('attendance.correctionPrompt'));
                              if (motif) {
                                handleQuickPointDay(day, 'DemandeModification', record.hours, motif, record.startTime, record.endTime);
                              }
                            }}
                            className="px-4 py-2 bg-amber-100 hover:bg-amber-200 text-amber-800 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5"
                          >
                            ⚠️ {t('attendance.requestChange')}
                          </button>
                        ) : (
                          <>
                            <button
                              onClick={() => handleQuickPointDay(day, 'Présent', defaultHours, '', '08:00', day.isFriday ? '13:00' : '17:00')}
                              className="flex-1 sm:flex-none px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl shadow-sm transition-all flex items-center justify-center gap-1.5"
                            >
                              <CheckCircle className="w-3.5 h-3.5" /> {t('attendance.submit', { hours: defaultHours })}
                            </button>

                            <button
                              onClick={() => {
                                const customH = prompt(t('attendance.hoursPrompt'), defaultHours);
                                if (customH !== null) {
                                  handleQuickPointDay(day, 'Présent', Number(customH), '', '08:00', '17:00');
                                }
                              }}
                              className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors"
                              title={t('attendance.editHoursTitle')}
                            >
                              ⏱️ {t('attendance.extraHours')}
                            </button>

                            <button
                              onClick={() => {
                                const reason = prompt(t('attendance.absencePrompt'), t('attendance.leave'));
                                if (reason !== null) {
                                  handleQuickPointDay(day, 'Absent', 0, reason, '00:00', '00:00');
                                }
                              }}
                              className="px-3 py-2 bg-red-50 hover:bg-red-100 text-red-600 text-xs font-bold rounded-xl transition-colors"
                              title={t('attendance.reportAbsence')}
                            >
                              🚫 {t('attendance.absent')}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="bg-white border border-slate-200/80 rounded-3xl overflow-hidden shadow-sm dark:bg-white dark:border-slate-200">
                <div className="p-4 bg-slate-50 border-b border-slate-200/80 flex justify-between items-center text-xs font-bold text-slate-700">
                  <span>{t('attendance.teamTable')}</span>
                  <span>{t('common.week')} {selectedWeek}</span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100/80 text-slate-600 border-b border-slate-200">
                        <th className="p-3.5 font-bold">{t('common.worker')}</th>
                        {currentWeekDays.filter(d => !d.isWeekend).map(d => (
                          <th key={d.dateStr} className="p-3.5 font-bold text-center">
                            {d.name.substring(0, 3)}<br/><span className="text-[9px] text-slate-400 font-normal">{d.formattedShort}</span>
                          </th>
                        ))}
                        <th className="p-3.5 font-bold text-center">{t('attendance.totalWeek')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {approvedUsers.filter(u => pointageUserFilter === 'all' || (u.userIdNum || u.id) === Number(pointageUserFilter)).map(worker => {
                        const wId = worker.userIdNum || worker.id;
                        const weekDates = currentWeekDays.filter(d => !d.isWeekend).map(d => d.dateStr);
                        const workerRecords = projectPointages.filter(p => p.userId === wId && weekDates.includes(p.date));
                        const totalW = workerRecords.reduce((acc, curr) => acc + (Number(curr.hours) || 0), 0);

                        return (
                          <tr key={worker.firestoreId} className="hover:bg-slate-50/80 transition-colors">
                            <td className="p-3.5 font-bold text-slate-900 flex items-center gap-2">
                              👷‍♂️ {worker.firstName} {worker.name}
                            </td>
                            {currentWeekDays.filter(d => !d.isWeekend).map(day => {
                              const rec = workerRecords.find(r => r.date === day.dateStr);
                              const isPresent = rec && rec.status === 'Présent';
                              const isAbsent = rec && rec.status !== 'Présent';

                              return (
                                <td key={day.dateStr} className="p-3 text-center">
                                  <button
                                    onClick={() => {
                                      setEditingPointageData({
                                        userId: wId,
                                        userName: `${worker.firstName || ''} ${worker.name}`,
                                        date: day.dateStr,
                                        status: rec ? rec.status : 'Présent',
                                        hours: rec ? rec.hours : (day.isFriday ? 5 : 8),
                                        reason: rec ? rec.absenceReason : '',
                                        startTime: rec ? rec.startTime : '08:00',
                                        endTime: rec ? rec.endTime : (day.isFriday ? '13:00' : '17:00'),
                                        isValidated: true
                                      });
                                      setShowPointageEditModal(true);
                                    }}
                                    className={`px-2.5 py-1.5 rounded-xl font-bold text-[11px] transition-all ${
                                      isPresent ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200' :
                                      isAbsent ? 'bg-red-100 text-red-800 hover:bg-red-200' :
                                      'bg-slate-100 text-slate-400 hover:bg-slate-200'
                                    }`}
                                    title="Cliquer pour modifier"
                                  >
                                    {rec ? `${rec.hours}h` : '-'}
                                  </button>
                                </td>
                              );
                            })}
                            <td className="p-3.5 text-center font-black text-blue-600 text-sm">
                              {totalW}h
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'requests' && hasAccess('requests') && (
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
                    <option key={u.firestoreId} value={String(u.userIdNum || u.id)}>👷‍♂️ {u.firstName} {u.name}</option>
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

        {activeTab === 'reclamations' && hasAccess('reclamations') && (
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

                 {(isAdmin || currentUser?.canAddReclamation) && (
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
                              <button
                                type="button"
                                onClick={() => { setResolvingReclamation(appointment); setResolutionText(''); }}
                                className="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-[10px] font-bold"
                              >
                                Mettre à jour
                              </button>
                              {(isAdmin || currentUser?.canAddReclamation) && (
                                <button
                                  type="button"
                                  onClick={() => { setEditingSignalement(appointment); setEditSignalementText(appointment.observation); }}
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
                                        <button
                                          onClick={() => { setResolvingReclamation(sig); setResolutionText(''); }}
                                          className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl transition-all flex items-center gap-1.5 shadow-xs"
                                          title="Mettre à jour le statut ou noter le passage"
                                        >
                                          <CheckCircle2 className="w-3.5 h-3.5" /> Mettre à jour
                                        </button>

                                        {(isAdmin || currentUser?.canAddReclamation) && (
                                          <button
                                            onClick={() => { setEditingSignalement(sig); setEditSignalementText(sig.observation); }}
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
                  {approvedUsers.map(u => (
                    <option key={u.firestoreId} value={u.userIdNum || u.id} className="bg-slate-900">
                      👷‍♂️ {u.firstName} {u.name}
                    </option>
                  ))}
                </select>

                {projectSpecialties.length > 0 && (
                  <select
                    value={projectSpecialtyFilter}
                    onChange={e => setProjectSpecialtyFilter(e.target.value)}
                    aria-label={t('scope.specialtyFilter')}
                    className="max-w-full px-3.5 py-2.5 bg-black/40 border border-white/20 text-xs text-white rounded-xl focus:outline-none font-semibold"
                  >
                    <option value="all" className="bg-slate-900">{t('scope.allSpecialties')}</option>
                    {projectSpecialties.map(specialty => (
                      <option key={specialty} value={specialty} className="bg-slate-900">
                        {specialty}
                      </option>
                    ))}
                  </select>
                )}

                {isAdmin && (
                  <button onClick={() => setShowAddPlanModal(true)} className="px-4 py-2.5 bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold rounded-xl flex items-center gap-2 shadow-lg shadow-cyan-500/20 transition-all">
                    <Plus className="w-4 h-4" /> {t('planning.assignDay')}
                  </button>
                )}
              </div>
            </div>

            <div className="bg-white border border-slate-200/80 p-4 rounded-3xl shadow-sm flex flex-col md:flex-row justify-between items-center gap-4 dark:bg-white dark:border-slate-200">
              <div className="flex items-center gap-3">
                <button
                  onClick={() => {
                    if (selectedWeek > 1) setSelectedWeek(selectedWeek - 1);
                    else { setSelectedWeek(52); setSelectedYear(selectedYear - 1); }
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
                    if (selectedWeek < 52) setSelectedWeek(selectedWeek + 1);
                    else { setSelectedWeek(1); setSelectedYear(selectedYear + 1); }
                    setSelectedDayOfWeek(null);
                  }}
                  className="p-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl transition-colors font-bold flex items-center gap-1 text-xs"
                >
                  {t('common.nextWeek')} <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  onClick={() => setSelectedDayOfWeek(null)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    selectedDayOfWeek === null ? 'bg-cyan-600 text-white shadow-md' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {t('planning.weekView')}
                </button>

                {currentWeekDays.map(day => {
                  const isToday = day.dateStr === new Date().toISOString().split('T')[0];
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
            </div>

            <div className="space-y-4 max-w-4xl mx-auto">
              {(() => {
                const groupedMap = {};
                
                (visiblePlans || []).forEach(plan => {
                  const targetKey = Array.isArray(plan.targetUserIds) ? [...plan.targetUserIds].sort().join('-') : (plan.targetUserId || 'all');
                  const key = `${plan.date || 'no-date'}_${targetKey}`;
                  
                  const planFiles = Array.isArray(plan.files) ? plan.files.filter(f => f && f.data) : [];

                  const planTasks = Array.isArray(plan.tasksList) && plan.tasksList.length > 0 
                    ? plan.tasksList 
                    : [{ slotType: plan.slotType || 'Journée complète', timeLabel: plan.timeLabel || '08h00 - 17h00', title: plan.title, description: plan.description }];

                  if (!groupedMap[key]) {
                    groupedMap[key] = {
                      ...plan,
                      tasksList: [...planTasks],
                      files: [...planFiles],
                      sourcePlanIds: plan.firestoreId ? [plan.firestoreId] : []
                    };
                  } else {
                    groupedMap[key].tasksList.push(...planTasks);
                    if (plan.firestoreId) groupedMap[key].sourcePlanIds.push(plan.firestoreId);
                    planFiles.forEach(f => {
                      if (!groupedMap[key].files.some(existing => existing.name === f.name)) {
                        groupedMap[key].files.push(f);
                      }
                    });
                  }
                });

                const mergedPlans = Object.values(groupedMap).sort((a, b) => new Date(a.date || 0) - new Date(b.date || 0));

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
                  const isToday = plan.date === new Date().toISOString().split('T')[0];
                  return (
                    <div 
                      key={plan.firestoreId || Math.random()} 
                      className={`bg-white border rounded-3xl p-6 shadow-sm hover:shadow-md transition-all relative overflow-hidden flex flex-col md:flex-row justify-between items-start md:items-center gap-6 dark:bg-white ${
                        isToday ? 'border-cyan-500 ring-2 ring-cyan-500/20 bg-gradient-to-r from-cyan-50/30 to-white' : 'border-slate-200/80'
                      }`}
                    >
                      <div className="space-y-3 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`px-3 py-1 rounded-xl font-mono font-bold text-xs flex items-center gap-1.5 ${
                            isToday ? 'bg-cyan-600 text-white shadow-sm' : 'bg-slate-100 text-slate-700 border border-slate-200'
                          }`}>
                            <CalendarIcon className="w-3.5 h-3.5" /> {isToday ? t('planning.today') : formatDateFr(plan.date)}
                          </span>

                          <span className="px-3 py-1 bg-slate-100 text-slate-700 text-xs font-bold rounded-xl border border-slate-200 flex items-center gap-1">
                            👥 {t('planning.for')} <strong className="text-slate-900">{plan.targetName || t('planning.team')}</strong>
                          </span>
                        </div>

                        <div className="space-y-3 pt-1">
                          {(plan.tasksList || []).map((t, tIdx) => {
                            const badgeColor = 
                              t.slotType === 'Matin' ? 'bg-amber-100 text-amber-800 border-amber-200' :
                              t.slotType === 'Après-midi' ? 'bg-indigo-100 text-indigo-800 border-indigo-200' :
                              t.slotType === 'Journée complète' ? 'bg-emerald-100 text-emerald-800 border-emerald-200' :
                              'bg-blue-100 text-blue-800 border-blue-200';

                            return (
                              <div key={tIdx} className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-1.5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className={`px-2.5 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider border ${badgeColor}`}>
                                    {translatePlanSlot(t.slotType)?.toUpperCase()} ({t.timeLabel})
                                  </span>
                                </div>
                                <h4 className="text-sm font-black text-slate-900 flex items-center gap-2">
                                  <Home className="w-4 h-4 text-cyan-600 shrink-0" /> {t.title}
                                </h4>
                                {t.description && (
                                  <p className="text-xs text-slate-600 leading-relaxed font-medium">
                                    {t.description}
                                  </p>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <div className="w-full md:w-72 shrink-0 space-y-2 bg-slate-50 p-4 rounded-2xl border border-slate-200/70">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">{t('planning.technicalRoute')}</span>
                        
                        {plan.files && plan.files.length > 0 ? (
                          plan.files.map((fileObj, fIdx) => (
                            <div key={fIdx} className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 truncate">
                                <div className="p-2 bg-red-100 text-red-600 rounded-xl shrink-0">
                                  <FileText className="w-4 h-4" />
                                </div>
                                <span className="text-xs text-slate-800 font-bold truncate">{fileObj.name || t('planning.pdfDocument')}</span>
                              </div>
                              <button 
                                onClick={() => handleDownloadSinglePdf(fileObj)} 
                                className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white text-xs rounded-xl font-bold flex items-center gap-1.5 shadow-sm transition-all active:scale-95 shrink-0"
                              >
                                <Download className="w-3.5 h-3.5" /> {t('planning.openPdf')}
                              </button>
                            </div>
                          ))
                        ) : (
                          <p className="text-xs text-slate-400 italic">{t('planning.noDocument')}</p>
                        )}

                        {isAdmin && (
                          <div className="pt-2 border-t border-slate-200/60 flex justify-end gap-2">
                            <button 
                              onClick={() => handleOpenEditPlan(plan)} 
                              className="text-[10px] bg-amber-50 hover:bg-amber-100 text-amber-700 px-3 py-1.5 rounded-lg font-bold transition-colors flex items-center gap-1"
                              title={t('planning.editRoute')}
                            >
                              ✏️ {t('common.edit')}
                            </button>

                            <button 
                              onClick={() => handleDeletePlan(plan.firestoreId)} 
                              className="text-[10px] bg-red-50 hover:bg-red-100 text-red-600 px-3 py-1.5 rounded-lg font-bold transition-colors flex items-center gap-1"
                              title={t('planning.deleteCard')}
                            >
                              <Trash2 className="w-3 h-3" /> {t('common.delete')}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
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

            <div className="bg-white border border-slate-200/80 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
              <p className="text-xs font-semibold text-slate-600" aria-live="polite">
                {t('workers.activeMembers', { count: projectRoster.length })}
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
                    {workerRoles.map(role => <option key={role} value={role}>{role}</option>)}
                  </select>
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredWorkers.map(user => {
                const canSeePhone = hasAccessToPhone(user);
                return (
                  <div key={user.firestoreId} className="bg-white border border-slate-200/80 hover:border-emerald-500/50 p-5 md:p-6 rounded-3xl space-y-4 shadow-sm hover:shadow-xl transition-all flex flex-col justify-between dark:bg-white dark:border-slate-200">
                    <div>
                      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-2">
                        <h3 className="text-lg font-extrabold leading-tight text-slate-900">{user.firstName} {user.name}</h3>
                        <span className="self-start px-2.5 py-1 bg-emerald-50 text-emerald-700 text-[11px] font-bold rounded-xl border border-emerald-200">{getProjectRoleLabel(user)}</span>
                      </div>
                      <p className="mt-1 text-[11px] font-semibold capitalize text-slate-500">{user.specialty}</p>

                      {canSeePhone ? (
                        <a 
                          href={`tel:${user.phone ? user.phone.replace(/\s+/g, '') : ''}`}
                          className="mt-4 flex items-center gap-3 text-xs text-slate-700 bg-emerald-50/50 hover:bg-emerald-100/80 p-3 rounded-2xl border border-emerald-200/60 transition-colors group cursor-pointer"
                          title={t('workers.phoneDirect')}
                        >
                          <div className="p-2 bg-emerald-600 text-white rounded-xl shadow-sm group-hover:scale-110 transition-transform">
                            <Phone className="w-4 h-4" />
                          </div>
                          <div>
                            <span className="block text-[10px] text-emerald-700 font-bold uppercase tracking-wider">{t('workers.phoneDirect')}</span>
                            <span className="font-mono font-bold text-slate-900 text-sm">{formatPhoneFr(user.phone)}</span>
                          </div>
                        </a>
                      ) : (
                        <div 
                          onClick={() => handleRequestPhoneNumber(user)}
                          className="mt-4 flex items-center justify-between text-xs text-slate-700 bg-amber-50/70 hover:bg-amber-100 p-3 rounded-2xl border border-amber-200 transition-colors cursor-pointer group"
                          title={t('workers.requestPhone')}
                        >
                          <div className="flex items-center gap-3">
                            <div className="p-2 bg-amber-500 text-white rounded-xl shadow-sm">
                              <EyeOff className="w-4 h-4" />
                            </div>
                            <div>
                              <span className="block text-[10px] text-amber-700 font-bold uppercase tracking-wider">{t('workers.hiddenNumber')}</span>
                              <span className="font-mono font-bold text-slate-500 filter blur-xs select-none">06 •• •• •• ••</span>
                            </div>
                          </div>
                          <span className="text-[10px] bg-amber-200 text-amber-900 font-bold px-2 py-1 rounded-lg group-hover:bg-amber-300">{t('workers.requestPhone')}</span>
                        </div>
                      )}

                      <div className="mt-3 text-[11px] text-slate-400 font-medium">{t('workers.registeredOn')} {user.joinedAt || t('common.unknownDate')}</div>
                    </div>

                    {(isAdmin || user.email === currentUser.email) && (
                      <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row gap-2">
                        <button onClick={() => handleOpenUserModal(user)} className="flex-1 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors">{t('common.edit')}</button>
                        {isAdmin && String(user.uid || user.firestoreId) !== String(currentUser.uid || currentUser.firestoreId) && (
                          <button onClick={() => handleDeleteUser(user)} className="px-3 py-2 bg-red-50 hover:bg-red-100 text-red-700 text-xs rounded-xl transition-colors font-bold" title={t('workers.removeFromProject')}>{t('workers.removeFromProject')}</button>
                        )}
                      </div>
                    )}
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

        {activeTab === 'tools' && hasAccess('tools') && (
  <div className="space-y-6">
    <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-indigo-900/40 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 p-4 text-white shadow-lg sm:flex-row sm:items-center md:rounded-3xl md:p-8">
      <div className="flex items-center gap-4">
        <div className="rounded-2xl border border-indigo-400/30 bg-indigo-600/20 p-3 md:p-4">
          <Wrench className="w-7 h-7 text-indigo-400" />
        </div>
        <div>
          <h2 className="text-lg font-black tracking-wide md:text-xl">{t('tools.title')}</h2>
          <p className="text-xs text-slate-300 mt-0.5">
            {t('tools.description')}
          </p>
        </div>
      </div>

      {isAdmin && (
        <button
          type="button"
          onClick={() => setShowAddToolModal(true)}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-500 px-4 py-2.5 text-xs font-bold text-slate-950 shadow-lg shadow-indigo-500/20 transition-all hover:bg-indigo-400 sm:w-auto"
        >
          <Plus className="w-4 h-4" /> {t('tools.addTool')}
        </button>
      )}
    </div>

    <section aria-label={t('tools.inventoryStatus')} className="flex gap-3 overflow-x-auto pb-1 sm:grid sm:grid-cols-3 lg:grid-cols-5 sm:overflow-visible">
      {[
        { label: t('tools.total'), value: equipmentStatusCounts.total, Icon: Wrench, color: 'bg-indigo-50 text-indigo-700' },
        { label: t('tools.available'), value: equipmentStatusCounts.available, Icon: CheckCircle2, color: 'bg-emerald-50 text-emerald-700' },
        { label: t('tools.assigned'), value: equipmentStatusCounts.assigned, Icon: UserCheck, color: 'bg-blue-50 text-blue-700' },
        { label: t('tools.service'), value: equipmentStatusCounts.inService, Icon: Clock, color: 'bg-amber-50 text-amber-700' },
        { label: t('tools.revision'), value: equipmentStatusCounts.maintenance, Icon: AlertTriangle, color: 'bg-red-50 text-red-700' },
      ].map(({ label, value, Icon, color }) => (
        <div key={label} className="flex min-w-[8.5rem] flex-1 items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:min-w-0 md:p-4">
          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${color}`}>
            <Icon className="h-4 w-4" />
          </span>
          <span>
            <span className="block text-lg font-black leading-5 text-slate-900">{value}</span>
            <span className="block text-[10px] font-semibold text-slate-500">{label}</span>
          </span>
        </div>
      ))}
    </section>

    <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm dark:bg-white dark:border-slate-200 md:rounded-3xl md:p-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={toolSearch}
            onChange={e => setToolSearch(e.target.value)}
            placeholder={t('tools.searchPlaceholder')}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-9 text-xs font-medium text-slate-800 outline-none transition focus:border-indigo-300 focus:bg-white"
          />
          {toolSearch && (
            <button
              type="button"
              onClick={() => setToolSearch('')}
              className="absolute right-3 top-2.5 text-xs font-bold text-slate-400 hover:text-slate-700"
              aria-label="Effacer la recherche"
            >
              ✕
            </button>
          )}
        </div>
        <span className="shrink-0 text-[11px] font-semibold text-slate-500">
          {t('common.result', { count: filteredEquipmentUnitCount })}
        </span>
      </div>

      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label={t('tools.allStatuses')}>
        {[
          { value: 'all', label: t('common.all') },
          { value: 'Disponible', label: t('tools.statusAvailable') },
          { value: 'Attribué', label: t('tools.statusAssigned') },
          { value: 'En service', label: t('tools.statusService') },
          { value: 'En révision', label: t('tools.statusRevision') },
        ].map(option => (
          <button
            key={option.value}
            type="button"
            aria-pressed={toolStatusFilter === option.value}
            onClick={() => setToolStatusFilter(option.value)}
            className={`shrink-0 rounded-full border px-3 py-1.5 text-[10px] font-bold transition-colors md:text-xs ${
              toolStatusFilter === option.value
                ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm'
                : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      <button
        type="button"
        onClick={() => setToolFiltersOpen(open => !open)}
        aria-expanded={toolFiltersOpen}
        className="flex items-center gap-2 text-xs font-bold text-indigo-700 md:hidden"
      >
        <ChevronDown className={`h-4 w-4 transition-transform ${toolFiltersOpen ? 'rotate-180' : ''}`} />
        {t('tools.assignmentFilters')}
      </button>

      <div className={`${toolFiltersOpen ? 'flex' : 'hidden'} flex-col gap-2 sm:flex-row sm:flex-wrap md:flex`}>
        <select
          value={toolWorkerFilter}
          onChange={e => {
            setToolWorkerFilter(e.target.value);
            if (e.target.value !== 'all') setToolUnassignedFilter(false);
          }}
          aria-label={t('tools.allAssignments')}
          className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-800 outline-none focus:bg-white sm:flex-1 md:flex-none"
        >
          <option value="all">{t('common.allWorkers')}</option>
          <option value="Dépôt Central">{t('tools.centralDepot')}</option>
          {approvedUsers.map(u => {
            const fullName = `${u.firstName || ''} ${u.name || ''}`.trim();
            return (
              <option key={u.firestoreId} value={fullName}>
                {fullName}
              </option>
            );
          })}
        </select>

        <label
          className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-bold transition-colors ${
            toolUnassignedFilter
              ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm'
              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
          }`}
        >
          <input
            type="checkbox"
            checked={toolUnassignedFilter}
            onChange={e => {
              setToolUnassignedFilter(e.target.checked);
              if (e.target.checked) setToolWorkerFilter('all');
            }}
            className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
          />
          {t('tools.unassigned')}
        </label>

        {(toolSearch || toolStatusFilter !== 'all' || toolWorkerFilter !== 'all' || toolUnassignedFilter) && (
          <button
            type="button"
            onClick={() => {
              setToolSearch('');
              setToolStatusFilter('all');
              setToolWorkerFilter('all');
              setToolUnassignedFilter(false);
            }}
            className="rounded-xl px-3 py-2 text-xs font-bold text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
          >
            {t('tools.clearFilters')}
          </button>
        )}
      </div>
    </div>

    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2 xl:gap-6">
      {groupedEquipmentCards.map(group => {
        const totalCount = group.units.length;
        const availableCount = group.units.filter(u => (u.status || 'Disponible') === 'Disponible').length;
        const assignedCount = group.units.filter(u => u.status === 'Attribué').length;
        const inServiceCount = group.units.filter(u => u.status === 'En service').length;
        const issueCount = group.units.filter(u => u.status === 'En révision').length;

        return (
          <article
            key={group.key}
            className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition-all hover:border-indigo-500/40 hover:shadow-lg dark:bg-white dark:border-slate-200 md:rounded-3xl md:p-5"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex min-w-0 items-center gap-3">
                {group.imageURL ? (
                  <img
                    src={group.imageURL}
                    alt={group.name}
                    onClick={() => setSelectedToolImage(group.imageURL)}
                    className="h-12 w-12 shrink-0 cursor-pointer rounded-2xl border border-slate-200 object-cover"
                    title={t('tools.enlargePhoto')}
                  />
                ) : (
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-indigo-100 bg-indigo-50 text-base font-black text-indigo-600">
                    🔧
                  </div>
                )}
                <div className="min-w-0">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-indigo-600">
                    {group.brand}
                  </span>
                  <h3 className="truncate text-base font-black text-slate-900">{group.name}</h3>
                </div>
              </div>

              <div className="shrink-0 text-right">
                <span className="inline-block rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-bold text-slate-800">
                  {t('tools.unitCount', { count: totalCount })}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <span className="rounded-full bg-emerald-50 px-2 py-1 text-[9px] font-bold text-emerald-800">{t('tools.statusCountAvailable', { count: availableCount })}</span>
              <span className="rounded-full bg-blue-50 px-2 py-1 text-[9px] font-bold text-blue-800">{t('tools.statusCountAssigned', { count: assignedCount })}</span>
              <span className="rounded-full bg-amber-50 px-2 py-1 text-[9px] font-bold text-amber-800">{t('tools.statusCountService', { count: inServiceCount })}</span>
              <span className="rounded-full bg-red-50 px-2 py-1 text-[9px] font-bold text-red-700">{t('tools.statusCountRevision', { count: issueCount })}</span>
            </div>

            <div className="space-y-2">
              <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{t('tools.individualEquipment')}</h4>
              {group.units.map(unit => (
                <div
                  key={unit.firestoreId}
                  className="rounded-xl border border-slate-200/80 bg-slate-50 p-3 transition-colors hover:border-indigo-200 hover:bg-indigo-50/40 md:rounded-2xl"
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-center justify-between gap-2 sm:justify-start">
                      <button
                        type="button"
                        onClick={() => handleOpenSerialModal(unit)}
                        className="rounded-lg bg-indigo-600 px-2.5 py-1.5 font-mono text-xs font-bold text-white shadow-sm transition-colors hover:bg-indigo-500"
                        title={t('tools.openEquipmentRecord')}
                        aria-label={t('tools.openEquipmentAria', { name: unit.name || t('tools.equipment'), id: unit.id || t('tools.noSerial') })}
                      >
                        {unit.id || 'Sans N°'}
                      </button>
                      <span className={`shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-bold ${getToolStatusStyles(unit.status)}`}>
                        {translateToolStatus(unit.status)}
                      </span>
                    </div>

                    <div className="flex min-w-0 items-center justify-between gap-2 sm:flex-1 sm:justify-end">
                      <span className="flex min-w-0 items-center gap-1.5 truncate text-xs font-semibold text-slate-700">
                        <Users className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span className="truncate">{unit.assignedTo || t('tools.centralDepot')}</span>
                      </span>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="flex items-center gap-1 text-[10px] font-semibold text-slate-500" title={t('tools.notesAndMovements')}>
                          <History className="h-3.5 w-3.5" /> {unit.notes?.length || 0}
                        </span>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => handleDeleteTool(unit.firestoreId)}
                            className="rounded-lg p-1.5 text-red-500 transition-colors hover:bg-red-50"
                            title={t('tools.deleteMachine')}
                            aria-label={t('tools.deleteEquipmentAria', { name: unit.name || t('tools.equipment'), id: unit.id || '' })}
                          >
                            🗑️
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </article>
        );
      })}

      {groupedEquipmentCards.length === 0 && (
        <div className="col-span-full py-16 text-center bg-white border border-slate-200/80 rounded-3xl shadow-sm space-y-3 dark:bg-white dark:border-slate-200">
          <div className="w-12 h-12 bg-indigo-50 text-indigo-600 rounded-2xl mx-auto flex items-center justify-center">
            <Wrench className="w-6 h-6" />
          </div>
          <h4 className="text-sm font-bold text-slate-800">{t('tools.noMatchTitle')}</h4>
          <p className="text-xs text-slate-400 max-w-xs mx-auto">
            {t('tools.noMatch')}
          </p>
        </div>
      )}
    </div>
  </div>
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
                    <p className="text-xs text-slate-500 mt-1">{t('accounts.requestedOn')} {(membership.requestedAt || '').slice(0, 10) || t('common.unknownDate')}</p>
                  </div>
                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    <button onClick={() => handleApproveMembership(membership)} className="flex-1 sm:flex-none px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl shadow-md shadow-emerald-600/20 transition-all">{t('accounts.approveAccess')}</button>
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

      <PrivacyFooter />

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

      {showPointageEditModal && editingPointageData && isAdmin && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <form onSubmit={handleAdminSavePointage} className="bg-white rounded-3xl w-full max-w-md shadow-2xl border border-slate-100 overflow-hidden dark:bg-white">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-100 flex justify-between items-center">
              <h3 className="text-base font-bold text-slate-900">Modifier le pointage de {editingPointageData.userName}</h3>
              <button type="button" onClick={() => setShowPointageEditModal(false)} className="w-8 h-8 rounded-full bg-slate-200/60 hover:bg-slate-200 text-slate-600 flex items-center justify-center text-xs font-bold">✕</button>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Date :</label>
                <input type="date" value={editingPointageData.date} disabled className="w-full px-3.5 py-2.5 bg-slate-100 border border-slate-200 rounded-xl text-xs text-slate-500 font-semibold" />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Statut :</label>
                <select 
                  value={editingPointageData.status} 
                  onChange={e => setEditingPointageData({...editingPointageData, status: e.target.value})}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 font-semibold outline-none"
                >
                  <option value="Présent">🟢 Présent</option>
                  <option value="Congés">🏖️ Congés</option>
                  <option value="Maladie">🤒 Maladie</option>
                  <option value="Férié">🎉 Férié</option>
                  <option value="Absence injustifiée">❌ Absence injustifiée</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nombre d'heures :</label>
                <input 
                  type="number" 
                  step="0.5"
                  min="0"
                  max="24"
                  value={editingPointageData.hours} 
                  onChange={e => setEditingPointageData({...editingPointageData, hours: e.target.value})}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 font-semibold outline-none"
                  required 
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Heure début :</label>
                  <input type="time" value={editingPointageData.startTime} onChange={e => setEditingPointageData({...editingPointageData, startTime: e.target.value})} className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Heure fin :</label>
                  <input type="time" value={editingPointageData.endTime} onChange={e => setEditingPointageData({...editingPointageData, endTime: e.target.value})} className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold outline-none" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Motif / Commentaire (optionnel) :</label>
                <input type="text" value={editingPointageData.reason} onChange={e => setEditingPointageData({...editingPointageData, reason: e.target.value})} placeholder="Précision..." className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold outline-none" />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setShowPointageEditModal(false)} className="px-5 py-2.5 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors">Annuler</button>
                <button type="submit" className="px-5 py-2.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-500 rounded-xl shadow-lg shadow-blue-600/20 transition-all">Enregistrer</button>
              </div>
            </div>
          </form>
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
          <form onSubmit={handleSaveEditSignalement} className="bg-white rounded-3xl w-full max-w-md shadow-2xl border border-slate-100 overflow-hidden dark:bg-white">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-100 flex justify-between items-center">
              <div>
                <h3 className="text-base font-bold text-slate-900">Modifier le signalement</h3>
                <p className="text-xs text-slate-500">Logement {editingSignalement.apartment}</p>
              </div>
              <button type="button" onClick={() => setEditingSignalement(null)} className="w-8 h-8 rounded-full bg-slate-200/60 hover:bg-slate-200 text-slate-600 flex items-center justify-center text-xs font-bold">✕</button>
            </div>

            <div className="p-6 space-y-4">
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

            <div className="p-3.5 bg-blue-50/60 border border-blue-200/70 rounded-2xl space-y-3">
  <label className="flex items-center justify-between cursor-pointer">
    <span className="text-xs font-bold text-slate-800">📅 Y a-t-il un RDV prévu pour cette réclamation ?</span>
    <input
      type="checkbox"
      checked={!!newReclamation.hasRdv}
      onChange={e => setNewReclamation({
        ...newReclamation,
        hasRdv: e.target.checked,
        rdvDate: e.target.checked ? (newReclamation.rdvDate || new Date().toISOString().split('T')[0]) : '',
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

              {isAdmin && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Rôle</label>
                  <select 
                    value={userModalData.role} 
                    onChange={e => setUserModalData({...userModalData, role: e.target.value})}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none font-semibold mb-2"
                  >
                    <option value="Employé">👷‍♂️ Employé</option>
                    <option value="Intérimaire">⚡ Intérimaire</option>
                    <option value="Chef d’équipe">👑 Chef d’équipe</option>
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

              {isAdmin && (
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
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <form onSubmit={handleConfirmApprove} className="bg-white p-6 rounded-3xl w-full max-w-md space-y-4 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto dark:bg-white">
            <div>
              <h3 className="text-lg font-bold text-slate-900">Approuver {userToApprove.firstName} {userToApprove.name}</h3>
              <p className="text-xs text-slate-500 mt-0.5">Définissez son rôle, ses accès et ses notifications par onglet.</p>
            </div>
            
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Rôle principal</label>
              <select 
                value={selectedRoleToAssign} 
                onChange={e => setSelectedRoleToAssign(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none font-semibold mb-2"
              >
                <option value="Employé">👷‍♂️ Employé</option>
                <option value="Intérimaire">⚡ Intérimaire</option>
                <option value="Chef d’équipe">👑 Chef d’équipe</option>
                <option value="Apprenti">📘 Apprenti</option>
                <option value="Autre">✍️ Autre (Saisir un rôle personnalisé)</option>
              </select>

              {selectedRoleToAssign === 'Autre' && (
                <input 
                  type="text" 
                  required
                  value={customRoleInput} 
                  onChange={e => setCustomRoleInput(e.target.value)}
                  placeholder="Tapez le rôle personnalisé..."
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none font-semibold animate-fadeIn"
                />
              )}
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

      {selectedTool && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white p-6 rounded-3xl w-full max-w-lg space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto dark:bg-white">
            <div className="flex justify-between items-center pb-2 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">{selectedTool.name}</h3>
                <p className="text-xs text-slate-500">Marque : {selectedTool.brand || 'REMS'} | ID : {selectedTool.id}</p>
              </div>
              <button onClick={() => setSelectedTool(null)} className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-xs font-bold">✕</button>
            </div>

            <div className="flex gap-2">
              <input type="text" value={newNoteText} onChange={e => setNewNoteText(e.target.value)} placeholder="Ajouter une note ou remarque..." className="flex-1 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none" />
              <button onClick={() => handleAddNote(selectedTool)} className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl shadow-sm">Ajouter</button>
            </div>

            <div className="space-y-2">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">Historique & Transferts</span>
              {selectedTool.notes?.map(note => (
                <div key={note.id} className="p-3 bg-slate-50 rounded-xl text-xs border border-slate-200/60 space-y-1">
                  <div className="flex justify-between items-center text-[10px] text-slate-400 font-bold">
                    <span>Par : {note.author || 'Admin'}</span>
                    <span>{note.date}</span>
                  </div>
                  <p className="text-slate-800 font-medium">{note.text}</p>
                </div>
              ))}
            </div>

            <button onClick={() => setSelectedTool(null)} className="w-full py-3 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs transition-colors">Fermer</button>
          </div>
        </div>
      )}

      {selectedToolImage && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white p-4 rounded-3xl max-w-lg w-full space-y-4 shadow-2xl relative dark:bg-white">
            <button onClick={() => setSelectedToolImage(null)} className="absolute right-4 top-4 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center font-bold text-xs z-10">✕</button>
            <h3 className="text-sm font-bold text-slate-900 px-2">Aperçu photo machine</h3>
            <div className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-900 flex items-center justify-center max-h-[70vh]">
              <img src={selectedToolImage} alt="Machine" className="w-full h-auto object-contain max-h-[70vh]" />
            </div>
            <button onClick={() => setSelectedToolImage(null)} className="w-full py-2.5 bg-slate-900 text-white font-bold text-xs rounded-xl">Fermer</button>
          </div>
        </div>
      )}

      {editingTool && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <form onSubmit={handleSaveToolEdit} className="bg-white p-6 rounded-3xl w-full max-w-md space-y-4 shadow-2xl dark:bg-white">
            <h3 className="text-lg font-bold text-slate-900">Modifier / Réaffecter l'outil</h3>
            
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Affecter à :</label>
              <select value={editToolForm.assignedTo} onChange={e => setEditToolForm({...editToolForm, assignedTo: e.target.value})} className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold">
                <option value="Dépôt Central">📦 Dépôt Central (Libre)</option>
                {approvedUsers.map(u => <option key={u.firestoreId} value={u.name}>👷‍♂️ {u.firstName} {u.name}</option>)}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Statut :</label>
              <select value={editToolForm.status} onChange={e => setEditToolForm({...editToolForm, status: e.target.value})} className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold">
                <option value="Disponible">🟢 {t('tools.statusAvailable')}</option>
                <option value="En service">⚡ {t('tools.statusService')}</option>
                <option value="En révision">🛠️ {t('tools.statusRevision')}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Photo (optionnel) :</label>
              <input 
                type="file" 
                accept="image/*" 
                onChange={(e) => {
                  const file = e.target.files[0];
                  if (file) {
                    const reader = new FileReader();
                    reader.onloadend = () => setEditToolForm({...editToolForm, imageURL: reader.result});
                    reader.readAsDataURL(file);
                  }
                }} 
                className="w-full text-xs file:mr-4 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-indigo-50 file:text-indigo-700" 
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingTool(null)} className="px-4 py-2 bg-slate-100 text-xs rounded-xl font-semibold">Annuler</button>
              <button type="submit" className="px-4 py-2 bg-indigo-600 text-white text-xs rounded-xl font-bold">Enregistrer le transfert</button>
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
                        alert("La pièce jointe doit être un PDF ou une image.");
                        e.target.value = '';
                        return;
                      }
                      if (file.size > 600 * 1024) {
                        alert("La pièce jointe ne peut pas dépasser 600 Ko.");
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
                        alert("Impossible de lire la pièce jointe.");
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
            if (!myProjectCode) return;

            const selectedIds = newPlanData.targetUserIds || ['all'];
            let targetNameStr = "Toute l'équipe";
            let targetNotificationId = 'all';
            
            if (!selectedIds.includes('all')) {
              const names = selectedIds.map(id => {
                const found = approvedUsers.find(u => (u.userIdNum || u.id) === Number(id));
                return found ? `${found.firstName || ''} ${found.name}` : '';
              }).filter(Boolean);
              targetNameStr = names.join(', ');
              // Si une seule personne est visée, on cible son ID exact pour sa cloche
              if (selectedIds.length === 1) {
                targetNotificationId = Number(selectedIds[0]);
              }
            }

            await addDoc(collection(db, "plans"), {
              tasksList: newPlanData.tasksList,
              date: newPlanData.date,
              formattedDate: formatDateFr(newPlanData.date),
              files: newPlanData.files,
              projectCode: myProjectCode,
              targetUserId: selectedIds.includes('all') ? 'all' : Number(selectedIds[0]),
              targetUserIds: selectedIds.includes('all') ? ['all'] : selectedIds.map(Number),
              targetName: targetNameStr
            });

            // Déclenchement de la notification avec le ciblage exact (toute l'équipe ou ID précis)
            if (selectedIds.includes('all')) {
              await triggerNotification('planning', '📅 Nouvelle Feuille de Route', `Planning mis à jour pour le ${formatDateFr(newPlanData.date)} (Toute l'équipe)`, 'all');
            } else {
              for (const uid of selectedIds) {
                await triggerNotification('planning', '📅 Nouvelle Feuille de Route', `Une tâche vous a été assignée pour le ${formatDateFr(newPlanData.date)}.`, Number(uid));
              }
            }

            const targetDateObj = new Date(newPlanData.date);
            setSelectedWeek(getWeekNumber(targetDateObj));
            setSelectedYear(targetDateObj.getFullYear());
            setSelectedDayOfWeek(null);

            setShowAddPlanModal(false);
            setNewPlanData({
              targetUserId: 'all',
              targetUserIds: ['all'],
              date: new Date().toISOString().split('T')[0],
              tasksList: [{ slotType: 'Journée complète', timeLabel: '08h00 - 17h00', title: '', description: '' }],
              files: []
            });
          }} className="bg-white p-6 rounded-3xl w-full max-w-xl space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto dark:bg-white">
            <div className="flex justify-between items-center pb-2 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900">Assigner une Feuille de Route / Tâches</h3>
              <button type="button" onClick={() => setShowAddPlanModal(false)}>✕</button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Date d'intervention *</label>
              <input 
                type="date" 
                value={newPlanData.date} 
                onChange={e => setNewPlanData({...newPlanData, date: e.target.value})} 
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
                  <span>🌐 Toute l'équipe</span>
                </label>
                
                {approvedUsers.map(u => {
                  const uid = u.userIdNum || u.id;
                  const isChecked = newPlanData.targetUserIds?.includes(uid);
                  return (
                    <label key={u.firestoreId} className="flex items-center gap-2 cursor-pointer text-slate-700 py-1">
                      <input 
                        type="checkbox"
                        checked={isChecked}
                        onChange={e => {
                          let current = newPlanData.targetUserIds || [];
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
                    const updated = [...newPlanData.tasksList, { slotType: 'Matin', timeLabel: '08h00 - 12h00', title: '', description: '' }];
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
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Créneau / Période</label>
                      <select
                        value={tItem.slotType}
                        onChange={e => {
                          const val = e.target.value;
                          let defaultTime = '08h00 - 17h00';
                          if (val === 'Matin') defaultTime = '08h00 - 12h00';
                          if (val === 'Après-midi') defaultTime = '13h00 - 17h00';
                          if (val === 'Journée complète') defaultTime = '08h00 - 17h00';

                          const updated = [...newPlanData.tasksList];
                          updated[idx].slotType = val;
                          updated[idx].timeLabel = defaultTime;
                          setNewPlanData({...newPlanData, tasksList: updated});
                        }}
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold outline-none"
                      >
                        <option value="Matin">🌅 Matin</option>
                        <option value="Après-midi">☀️ Après-midi</option>
                        <option value="Journée complète">📅 Journée complète</option>
                        <option value="Personnalisé">⏱️ Personnalisé</option>
                      </select>
                    </div>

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
            if (!editingPlan.firestoreId) return;
            try {
              const selectedIds = editingPlan.targetUserIds || ['all'];
              const isAll = selectedIds.includes('all');
              const targetUserIds = isAll ? ['all'] : selectedIds.map(Number);
              const targetName = isAll
                ? "Toute l'équipe"
                : selectedIds.map(id => {
                    const found = approvedUsers.find(u => String(u.userIdNum || u.id) === String(id));
                    return found ? `${found.firstName || ''} ${found.name}`.trim() : '';
                  }).filter(Boolean).join(', ') || 'Aucun compagnon';
              const planData = {
                date: editingPlan.date,
                formattedDate: formatDateFr(editingPlan.date),
                tasksList: editingPlan.tasksList,
                files: editingPlan.files || [],
                targetUserId: isAll ? 'all' : (targetUserIds[0] ?? null),
                targetUserIds,
                targetName
              };
              const batch = writeBatch(db);
              batch.update(doc(db, "plans", editingPlan.firestoreId), planData);
              (editingPlan.sourcePlanIds || [])
                .filter(id => id && id !== editingPlan.firestoreId)
                .forEach(id => batch.delete(doc(db, "plans", id)));
              await batch.commit();
              const targetDateObj = new Date(editingPlan.date);
              setSelectedWeek(getWeekNumber(targetDateObj));
              setSelectedYear(targetDateObj.getFullYear());
              setSelectedDayOfWeek(null);
              setEditingPlan(null);
            } catch (err) {
              console.error("Erreur modification plan :", err);
              alert("Impossible d'enregistrer les modifications du planning. Veuillez réessayer.");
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
                onChange={e => setEditingPlan({...editingPlan, date: e.target.value})} 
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

                {approvedUsers.map(u => {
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
                    const updated = [...(editingPlan.tasksList || []), { slotType: 'Matin', timeLabel: '08h00 - 12h00', title: '', description: '' }];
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
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Créneau</label>
                      <select
                        value={tItem.slotType}
                        onChange={e => {
                          const val = e.target.value;
                          let defaultTime = '08h00 - 17h00';
                          if (val === 'Matin') defaultTime = '08h00 - 12h00';
                          if (val === 'Après-midi') defaultTime = '13h00 - 17h00';
                          if (val === 'Journée complète') defaultTime = '08h00 - 17h00';

                          const updated = [...editingPlan.tasksList];
                          updated[idx].slotType = val;
                          updated[idx].timeLabel = defaultTime;
                          setEditingPlan({...editingPlan, tasksList: updated});
                        }}
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold outline-none"
                      >
                        <option value="Matin">🌅 Matin</option>
                        <option value="Après-midi">☀️ Après-midi</option>
                        <option value="Journée complète">📅 Journée complète</option>
                        <option value="Personnalisé">⏱️ Personnalisé</option>
                      </select>
                    </div>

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

      {activeToolDetail && (
  <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
    <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl border border-slate-200 overflow-hidden max-h-[90vh] overflow-y-auto dark:bg-white">
      <div className="px-6 py-4 bg-slate-900 text-white flex justify-between items-center">
        <div>
          <span className="text-[10px] font-mono uppercase tracking-wider text-indigo-300 block">
            N° de série : {activeToolDetail.id}
          </span>
          <h3 className="text-base font-black">
            {activeToolDetail.brand} — {activeToolDetail.name}
          </h3>
        </div>
        <button
          type="button"
          onClick={() => setActiveToolDetail(null)}
          className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-xs font-bold"
        >
          ✕
        </button>
      </div>

      <form onSubmit={handleSaveSerialModal} className="p-6 space-y-4">
        <div className="flex items-center justify-between text-[11px] text-slate-400">
          <span>Fiche machine & suivi</span>
          {isAdmin && (
            <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-bold">
              Mode Admin : modification complète
            </span>
          )}
        </div>

        {isAdmin ? (
          <>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Numéro de série / ID :
              </label>
              <input
                type="text"
                required
                value={toolModalForm.serialNumber}
                onChange={e => setToolModalForm({ ...toolModalForm, serialNumber: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Marque :
                </label>
                <input
                  type="text"
                  value={toolModalForm.brand}
                  onChange={e => setToolModalForm({ ...toolModalForm, brand: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nom de la machine :
                </label>
                <input
                  type="text"
                  required
                  value={toolModalForm.name}
                  onChange={e => setToolModalForm({ ...toolModalForm, name: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Affecter à :
              </label>
              <select
                value={toolModalForm.assignedTo}
                onChange={e => setToolModalForm({ ...toolModalForm, assignedTo: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold outline-none"
              >
                <option value="Dépôt Central">📦 Dépôt Central (Libre)</option>
                {approvedUsers.map(u => {
  const fullName = `${u.firstName || ''} ${u.name || ''}`.trim();
  return (
    <option key={u.firestoreId} value={fullName}>
      👷‍♂️ {fullName}
    </option>
  );
})}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                État de la machine :
              </label>
              <select
                value={toolModalForm.status}
                onChange={e => setToolModalForm({ ...toolModalForm, status: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold outline-none"
              >
                <option value="Disponible">🟢 {t('tools.statusAvailable')}</option>
                <option value="Attribué">📌 {t('tools.statusAssigned')}</option>
                <option value="En service">⚡ {t('tools.statusService')}</option>
                <option value="En révision">🛠️ {t('tools.statusRevision')}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Photo (optionnel) :
              </label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const file = e.target.files[0];
                  if (file) {
                    const reader = new FileReader();
                    reader.onloadend = () => setToolModalForm({ ...toolModalForm, imageURL: reader.result });
                    reader.readAsDataURL(file);
                  }
                }}
                className="w-full text-xs file:mr-4 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-indigo-50 file:text-indigo-700"
              />
            </div>
          </>
        ) : (
          <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 text-xs space-y-1">
            <p><strong>Affecté à :</strong> {activeToolDetail.assignedTo || 'Dépôt Central'}</p>
            <p><strong>État :</strong> {activeToolDetail.status || 'Disponible'}</p>
          </div>
        )}

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            Ajouter une remarque / note à l'historique :
          </label>
          <input
            type="text"
            value={toolModalForm.newNote}
            onChange={e => setToolModalForm({ ...toolModalForm, newNote: e.target.value })}
            placeholder="Ex : Batterie changée, mandrin vérifié, laissé sur le chantier..."
            className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none"
          />
        </div>

        <div className="space-y-2 pt-2 border-t border-slate-100">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
            Historique des mouvements & notes ({activeToolDetail.notes?.length || 0})
          </span>
          <div className="max-h-48 overflow-y-auto space-y-2">
            {(activeToolDetail.notes || []).length > 0 ? (
              activeToolDetail.notes.map(note => (
                <div
                  key={note.id}
                  className="p-3 bg-slate-50 rounded-xl text-xs border border-slate-200/70 space-y-1"
                >
                  <div className="flex justify-between items-center text-[10px] text-slate-400 font-bold">
                    <span>Par : {note.author || 'Admin'}</span>
                    <span>{note.date}</span>
                  </div>
                  <p className="text-slate-800 font-medium">{note.text}</p>
                </div>
              ))
            ) : (
              <p className="text-xs text-slate-400 italic">Aucun historique enregistré pour ce numéro de série.</p>
            )}
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={() => setActiveToolDetail(null)}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl"
          >
            Fermer
          </button>
          <button
            type="submit"
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl shadow-md"
          >
            Enregistrer
          </button>
        </div>
      </form>
    </div>
  </div>
)}
     
      {showAddToolModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <form onSubmit={handleCreateTool} className="bg-white p-6 rounded-3xl w-full max-w-md space-y-4 shadow-2xl dark:bg-white">
            <h3 className="text-lg font-bold text-slate-900">Ajouter une machine</h3>
            
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Marque *</label>
              <input type="text" placeholder="ex: REMS, Hilti, Makita..." value={newToolData.brand} onChange={e => setNewToolData({...newToolData, brand: e.target.value})} required className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold" />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Numéro de série / ID *</label>
              <input type="text" placeholder="ex: REM-04" value={newToolData.id} onChange={e => setNewToolData({...newToolData, id: e.target.value})} required className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold" />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Objet / Type d'outil (Nom) *</label>
              <input type="text" placeholder="ex: Serti-veille, Visseuse, Perforateur..." value={newToolData.name} onChange={e => setNewToolData({...newToolData, name: e.target.value})} required className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold" />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Affectation initiale :</label>
              <select value={newToolData.assignedTo} onChange={e => setNewToolData({...newToolData, assignedTo: e.target.value})} className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold">
                <option value="Dépôt Central">📦 Dépôt Central (Libre)</option>
                {approvedUsers.map(u => {
                  const fullName = `${u.firstName || ''} ${u.name || ''}`.trim();
                  return (
                    <option key={u.firestoreId} value={fullName}>
                      👷‍♂️ {fullName}
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Photo (optionnel) :</label>
              <input 
                type="file" 
                accept="image/*" 
                onChange={(e) => {
                  const file = e.target.files[0];
                  if (file) {
                    const reader = new FileReader();
                    reader.onloadend = () => setNewToolData({...newToolData, imageURL: reader.result});
                    reader.readAsDataURL(file);
                  }
                }} 
                className="w-full text-xs file:mr-4 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-indigo-50 file:text-indigo-700" 
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAddToolModal(false)} className="px-4 py-2 bg-slate-100 text-xs rounded-xl font-semibold">Annuler</button>
              <button type="submit" className="px-4 py-2 bg-indigo-600 text-white text-xs rounded-xl font-bold">Enregistrer la machine</button>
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

{/* --- MODALE 1 : CRÉER UN NOUVEAU CHANTIER --- */}
{showCreateChantierModal && (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
    <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-bold text-slate-900">Créer un nouveau projet / chantier</h3>
        <button onClick={() => setShowCreateChantierModal(false)} className="text-slate-400 hover:text-slate-600">
          <X className="h-5 w-5" />
        </button>
      </div>
      <form onSubmit={handleCreateNewChantier} className="space-y-4">
        <div>
           <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1">
            Nom du projet / chantier *
           </label>
           <input
            type="text"
            required
            placeholder="Ex : Résidence Les Oliviers"
            value={newChantierName}
            onChange={(e) => setNewChantierName(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
           />
        </div>
        <div>
  <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1">
    Précision (corps d'état / chef d'équipe)
  </label>
  <input
    type="text"
    value={newChantierDetail}
    onChange={(e) => setNewChantierDetail(e.target.value)}
    placeholder="Ex : Plomberie — Eric"
    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-slate-900"
  />
</div>
          <div>
          <p className="text-xs text-slate-500">
            Un code unique CHANTIER sera généré automatiquement.
          </p>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => setShowCreateChantierModal(false)}
            className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
          >
            Annuler
          </button>
          <button
            type="submit"
            className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Créer le chantier
          </button>
        </div>
      </form>
    </div>
  </div>
)}


{/* --- MODALE 2 : REJOINDRE UN AUTRE CHANTIER --- */}
{showJoinChantierModal && (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
    <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-bold text-slate-900">Rejoindre un projet / chantier</h3>
        <button onClick={() => setShowJoinChantierModal(false)} className="text-slate-400 hover:text-slate-600">
          <X className="h-5 w-5" />
        </button>
      </div>
      <form onSubmit={handleJoinAdditionalChantier} className="space-y-4">
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1">
            Code Projet / Chantier *
          </label>
          <input
            type="text"
            required
            placeholder="Ex : CHANTIER-XXXX"
            value={joinChantierCodeInput}
            onChange={(e) => setJoinChantierCodeInput(e.target.value.toUpperCase())}
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm uppercase focus:border-slate-900 focus:outline-none"
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => setShowJoinChantierModal(false)}
            className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
          >
            Annuler
          </button>
          <button
            type="submit"
            className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Envoyer la demande
          </button>
        </div>
      </form>
    </div>
  </div>
)}

{/* --- MODALE 3 : PASSER EN COMPTE CRÉATEUR --- */}
{showCreatorUpgradeModal && (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
    <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Crown className="h-5 w-5 text-amber-500" />
          <h3 className="text-lg font-bold text-slate-900">Devenir Créateur de chantier</h3>
        </div>
        <button onClick={() => setShowCreatorUpgradeModal(false)} className="text-slate-400 hover:text-slate-600">
          <X className="h-5 w-5" />
        </button>
      </div>
      <p className="text-sm text-slate-600 mb-5">
        La création d'un chantier et l'activation du compte créateur doivent être autorisées côté serveur. Contactez un administrateur pour demander cette activation.
      </p>
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={() => setShowCreatorUpgradeModal(false)}
          className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
        >
          Fermer
        </button>
        <button
          type="button"
          onClick={handleActivateCreatorTestAccess}
          className="rounded-xl bg-amber-500 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-600"
        >
          Demander l'activation à un administrateur
        </button>
      </div>
    </div>
  </div>
)}
      {activeToast && hasProjectAccess && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white border border-blue-500/40 p-4 rounded-2xl shadow-2xl max-w-sm animate-bounce flex items-start gap-3">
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