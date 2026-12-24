import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Briefcase,
  CalendarDays,
  CheckSquare,
  ChevronDown,
  Download,
  Flag,
  GanttChart,
  History,
  Loader2,
  Lock,
  LogOut,
  Menu,
  Plus,
  Presentation,
  Redo2,
  RotateCcw,
  Target,
  TrendingUp,
  Undo2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { HistoryStackEntry, useGovConStore } from './hooks/useGovConStore';
import { CaptureActivity, GovMilestone, Opportunity } from './types/govcon';
import { ROLE_LABEL_MAP, SafeUser } from './types/auth';
import { AuthScreen } from './components/AuthScreen';
import { UserManagementView } from './components/UserManagementView';
import { PipelineView } from './components/PipelineView';
import { PipelineForecastView } from './components/PipelineForecastView';
import { WinThemeMatrixView } from './components/WinThemeMatrixView';
import { OpportunityDetailView } from './components/OpportunityDetailView';
import { CalendarView } from './components/CalendarView';
import { ActivitiesMilestonesView } from './components/ActivitiesMilestonesView';
import { TimelineWaterfallView } from './components/TimelineWaterfallView';
import { InitialGovTimeline, OpportunityModal } from './components/OpportunityModal';
import { ActivityModal } from './components/ActivityModal';
import { ExportPptxModal, PptxExportOptions } from './components/ExportPptxModal';
import { TenicaLogo } from './components/TenicaLogo';
import { exportGovConPresentation } from './utils/exportPptx';
import { diffDaysFromToday } from './utils/dateUtils';

type NavSection =
  | 'pipeline'
  | 'forecast'
  | 'win_themes'
  | 'waterfall'
  | 'calendar'
  | 'activities'
  | 'milestones'
  | 'users';

export default function App() {
  // Authentication session held strictly in React memory (never localStorage/sessionStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<SafeUser | null>(null);
  const [systemUsers, setSystemUsers] = useState<SafeUser[]>([]);
  const [authChecking, setAuthChecking] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);

  const [activeNav, setActiveNav] = useState<NavSection>('pipeline');
  const [selectedOppId, setSelectedOppId] = useState<string | null>(null);
  const [winThemeOppId, setWinThemeOppId] = useState<string | null>(null);
  const [editWinThemeId, setEditWinThemeId] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Opportunity, Activity & Export modal state
  const [oppModalOpen, setOppModalOpen] = useState(false);
  const [editingOpp, setEditingOpp] = useState<Opportunity | null>(null);
  const [editingActivity, setEditingActivity] = useState<CaptureActivity | null>(null);
  const [pptxModalOpen, setPptxModalOpen] = useState(false);
  const [isExportingPptx, setIsExportingPptx] = useState(false);

  // Reset confirmation, undo stack dropdown & banner feedback
  const [confirmReset, setConfirmReset] = useState(false);
  const [undoMenuOpen, setUndoMenuOpen] = useState(false);
  const [hoveredUndoIndex, setHoveredUndoIndex] = useState<number | null>(null);
  const [dataBanner, setDataBanner] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const undoMenuRef = useRef<HTMLDivElement>(null);

  const showNotice = useCallback((message: string) => {
    setDataBanner(message);
    window.setTimeout(() => {
      setDataBanner((current) => (current === message ? null : current));
    }, 3500);
  }, []);

  const canEdit =
    currentUser?.role === 'administrator' || currentUser?.role === 'member';

  const store = useGovConStore({
    authToken,
    canEdit,
    onSyncError: showNotice,
  });

  // Check whether first-run Administrator setup is required
  const checkAuthStatus = useCallback(async () => {
    setAuthChecking(true);
    try {
      const res = await fetch('/api/auth/status');
      if (res.ok) {
        const data = (await res.json()) as { needsSetup?: boolean };
        setNeedsSetup(Boolean(data.needsSetup));
      }
    } catch {
      // Server temporarily unavailable; AuthScreen handles retry error on submit
    } finally {
      setAuthChecking(false);
    }
  }, []);

  useEffect(() => {
    checkAuthStatus();
  }, [checkAuthStatus]);

  // Load system users for Capture Manager & Activity Owner dropdowns whenever signed in
  useEffect(() => {
    if (!authToken) {
      setSystemUsers([]);
      return;
    }
    let cancelled = false;
    fetch('/api/users', {
      headers: { Authorization: `Bearer ${authToken}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { users?: SafeUser[] } | null) => {
        if (!cancelled && data && Array.isArray(data.users)) {
          setSystemUsers(data.users);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [authToken]);

  const handleAuthenticated = useCallback((token: string, user: SafeUser) => {
    setAuthToken(token);
    setCurrentUser(user);
    setSystemUsers((prev) => (prev.length > 0 ? prev : [user]));
    setNeedsSetup(false);
    setActiveNav('pipeline');
    setSelectedOppId(null);
  }, []);

  const handleSessionExpired = useCallback(() => {
    setAuthToken(null);
    setCurrentUser(null);
    setSystemUsers([]);
    setSelectedOppId(null);
    setOppModalOpen(false);
    setEditingOpp(null);
    setEditingActivity(null);
    setMobileMenuOpen(false);
    checkAuthStatus();
  }, [checkAuthStatus]);

  const handleSignOut = useCallback(async () => {
    const token = authToken;
    setAuthToken(null);
    setCurrentUser(null);
    setSystemUsers([]);
    setSelectedOppId(null);
    setOppModalOpen(false);
    setEditingOpp(null);
    setEditingActivity(null);
    setMobileMenuOpen(false);
    setConfirmReset(false);
    if (token) {
      fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    checkAuthStatus();
  }, [authToken, checkAuthStatus]);

  const selectedOpportunity = useMemo(
    () => store.opportunities.find((o) => o.id === selectedOppId) || null,
    [store.opportunities, selectedOppId]
  );

  const navCounts = useMemo(() => {
    const openActivities = store.activities.filter((a) => a.status !== 'completed').length;
    const upcomingMilestones = store.milestones.filter(
      (m) => !m.completed && diffDaysFromToday(m.date) >= 0
    ).length;
    return {
      pipeline: store.opportunities.length,
      winThemes: store.winThemeMatrix.length,
      activities: openActivities,
      milestones: upcomingMilestones,
    };
  }, [store.opportunities, store.winThemeMatrix, store.activities, store.milestones]);

  const handleOpenNewOpportunity = () => {
    if (!canEdit) return;
    setEditingOpp(null);
    setOppModalOpen(true);
  };

  const handleOpenEditOpportunity = (opp: Opportunity) => {
    if (!canEdit) return;
    setEditingOpp(opp);
    setOppModalOpen(true);
  };

  const handleUndo = useCallback(async () => {
    if (!canEdit) return;
    const label = await store.undo();
    if (label) {
      showNotice(`Undid: ${label}`);
    }
  }, [canEdit, store, showNotice]);

  const handleUndoTo = useCallback(
    async (entry: HistoryStackEntry) => {
      if (!canEdit) return;
      setUndoMenuOpen(false);
      setHoveredUndoIndex(null);
      const result = await store.undoTo(entry.id);
      if (result) {
        showNotice(
          result.count > 1
            ? `Undid ${result.count} actions through: ${result.label}`
            : `Undid: ${result.label}`
        );
      }
    },
    [canEdit, store, showNotice]
  );

  const handleRedo = useCallback(async () => {
    if (!canEdit) return;
    const label = await store.redo();
    if (label) {
      showNotice(`Redid: ${label}`);
    }
  }, [canEdit, store, showNotice]);

  useEffect(() => {
    if (!undoMenuOpen) {
      setHoveredUndoIndex(null);
      return;
    }
    const handleClickOutside = (e: MouseEvent) => {
      if (undoMenuRef.current && !undoMenuRef.current.contains(e.target as Node)) {
        setUndoMenuOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setUndoMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [undoMenuOpen]);

  useEffect(() => {
    if (!authToken || !canEdit) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isEditable) return;

      const isMod = e.metaKey || e.ctrlKey;
      if (!isMod) return;

      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) {
        if (store.canUndo) {
          e.preventDefault();
          handleUndo();
        }
      } else if ((key === 'z' && e.shiftKey) || key === 'y') {
        if (store.canRedo) {
          e.preventDefault();
          handleRedo();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [authToken, canEdit, store.canUndo, store.canRedo, handleUndo, handleRedo]);

  const handleSaveOpportunity = (
    data: Omit<Opportunity, 'id' | 'updatedAt'>,
    initialTimeline?: InitialGovTimeline,
    redirectToWinThemeMatrix = false
  ) => {
    if (!canEdit) return;
    if (editingOpp) {
      store.updateOpportunity(editingOpp.id, data);
      if (redirectToWinThemeMatrix) {
        setWinThemeOppId(editingOpp.id);
        setSelectedOppId(null);
        setActiveNav('win_themes');
      }
      return;
    }

    const initialMilestones: Omit<GovMilestone, 'id' | 'opportunityId'>[] = [];
    if (initialTimeline) {
      if (initialTimeline.rfiDue) {
        initialMilestones.push({
          title: 'RFI / Capability Statement Due',
          type: 'rfi_due',
          stage: 'rfi_response',
          date: initialTimeline.rfiDue,
          sourceReference: 'Initial Gov Timeline',
          isConfirmed: true,
          completed: false,
        });
      }
      if (initialTimeline.industryDay) {
        initialMilestones.push({
          title: 'Pre-Solicitation Industry Day',
          type: 'industry_day',
          stage: 'industry_day',
          date: initialTimeline.industryDay,
          sourceReference: 'Initial Gov Timeline',
          isConfirmed: true,
          completed: false,
        });
      }
      if (initialTimeline.finalRfpRelease) {
        initialMilestones.push({
          title: 'Final RFP Release',
          type: 'final_rfp_release',
          stage: 'final_rfp',
          date: initialTimeline.finalRfpRelease,
          sourceReference: 'Initial Gov Timeline',
          isConfirmed: false,
          completed: false,
        });
      }
      if (initialTimeline.proposalDue) {
        initialMilestones.push({
          title: 'Final Proposal Submission Due',
          type: 'proposal_due',
          stage: 'final_rfp',
          date: initialTimeline.proposalDue,
          time: '14:00 EST',
          sourceReference: 'Initial Gov Timeline',
          isConfirmed: true,
          completed: false,
        });
      }
      if (initialTimeline.anticipatedAward) {
        initialMilestones.push({
          title: 'Anticipated Contract Award',
          type: 'anticipated_award',
          stage: 'source_selection',
          date: initialTimeline.anticipatedAward,
          sourceReference: 'Acquisition Forecast',
          isConfirmed: false,
          completed: false,
        });
      }
    }

    const created = store.addOpportunity(data, initialMilestones);
    if (redirectToWinThemeMatrix) {
      setWinThemeOppId(created.id);
      setSelectedOppId(null);
      setActiveNav('win_themes');
    } else {
      setSelectedOppId(created.id);
      setActiveNav('pipeline');
    }
  };

  const handleSelectOpportunity = (id: string) => {
    setSelectedOppId(id);
    setActiveNav('pipeline');
  };

  const handleNavClick = (section: NavSection) => {
    setActiveNav(section);
    setSelectedOppId(null);
    setMobileMenuOpen(false);
  };

  const handleExport = () => {
    const json = store.exportJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tenica-govcapture-pipeline-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showNotice('Exported pipeline backup JSON.');
  };

  const handleOpenWinThemeMatrixForOpp = (opportunityId: string, themeIdToEdit?: string) => {
    setWinThemeOppId(opportunityId);
    setEditWinThemeId(themeIdToEdit ?? null);
    setSelectedOppId(null);
    setActiveNav('win_themes');
  };

  const handleExportPptx = async (options: PptxExportOptions) => {
    setIsExportingPptx(true);
    try {
      const fileName = await exportGovConPresentation(
        store.opportunities,
        store.milestones,
        store.activities,
        store.winThemeMatrix,
        options
      );
      setPptxModalOpen(false);
      showNotice(`Downloaded PowerPoint briefing: ${fileName}`);
    } catch {
      showNotice('Could not generate PowerPoint file. Please try again.');
    } finally {
      setIsExportingPptx(false);
    }
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!canEdit) return;
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = store.importJson(String(reader.result || ''));
      if (result.ok) {
        setSelectedOppId(null);
        setDataBanner('Imported pipeline dataset successfully.');
      } else {
        setDataBanner(result.error || 'Import failed.');
      }
      setTimeout(() => setDataBanner(null), 5000);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const breadcrumbTrail = useMemo(() => {
    if (selectedOpportunity) {
      return `Pipeline / ${selectedOpportunity.solicitationNumber}`;
    }
    switch (activeNav) {
      case 'pipeline':
        return 'Business Development Pipeline';
      case 'forecast':
        return 'Pipeline Value Forecast';
      case 'win_themes':
        return 'Win Theme Matrix';
      case 'waterfall':
        return 'Opportunity Timeline Waterfall';
      case 'calendar':
        return 'Events & Deadlines Calendar';
      case 'activities':
        return 'Internal Capture Activities';
      case 'milestones':
        return 'Government Timeline Milestones';
      case 'users':
        return 'Users & Access Control';
    }
  }, [activeNav, selectedOpportunity]);

  // Show minimal loader while checking first-run setup status
  if (authChecking) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-slate-600 text-sm gap-2">
        <Loader2 className="w-4 h-4 animate-spin text-[#8E2439]" />
        Loading TENICA GovCapture...
      </div>
    );
  }

  // Require authentication before entering the workspace
  if (!authToken || !currentUser) {
    return <AuthScreen needsSetup={needsSetup} onAuthenticated={handleAuthenticated} />;
  }

  const navItems: {
    id: NavSection;
    label: string;
    icon: React.ReactNode;
    count?: number;
  }[] = [
    {
      id: 'pipeline',
      label: 'Pipeline',
      icon: <Briefcase className="w-4 h-4" />,
      count: navCounts.pipeline,
    },
    {
      id: 'forecast',
      label: 'Pipeline Forecast',
      icon: <TrendingUp className="w-4 h-4" />,
    },
    {
      id: 'waterfall',
      label: 'Timeline Waterfall',
      icon: <GanttChart className="w-4 h-4" />,
    },
    {
      id: 'calendar',
      label: 'Events Calendar',
      icon: <CalendarDays className="w-4 h-4" />,
    },
    {
      id: 'win_themes',
      label: 'Win Theme Matrix',
      icon: <Target className="w-4 h-4" />,
      count: navCounts.winThemes > 0 ? navCounts.winThemes : undefined,
    },
    {
      id: 'activities',
      label: 'Capture Activities',
      icon: <CheckSquare className="w-4 h-4" />,
      count: navCounts.activities,
    },
    {
      id: 'milestones',
      label: 'Gov Milestones',
      icon: <Flag className="w-4 h-4" />,
      count: navCounts.milestones,
    },
    {
      id: 'users',
      label: 'Users & Roles',
      icon: <Users className="w-4 h-4" />,
    },
  ];

  const handleOpenEditActivity = (act: CaptureActivity) => {
    if (!canEdit) return;
    setEditingActivity(act);
  };

  const handleGuardedToggleMilestone = (id: string) => {
    if (!canEdit) return;
    store.toggleMilestoneComplete(id);
  };

  const handleGuardedToggleActivity = (id: string) => {
    if (!canEdit) return;
    store.toggleActivityComplete(id);
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#14161A] text-slate-100">
      {/* Brand Lockup on Crisp White Surface for Full Logo Contrast */}
      <div className="h-16 px-4 bg-white border-b border-slate-200 flex items-center justify-between shrink-0">
        <button
          type="button"
          onClick={() => handleNavClick('pipeline')}
          className="flex items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8E2439] rounded"
          aria-label="TENICA Global Solutions Home"
        >
          <TenicaLogo className="h-9 w-auto max-w-[184px]" />
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Primary Workspace Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Workspace Navigation">
        {navItems.map((item) => {
          const isActive = activeNav === item.id && !selectedOpportunity;
          const isPipelineDetail = item.id === 'pipeline' && Boolean(selectedOpportunity);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                isActive || isPipelineDetail
                  ? 'bg-[#8E2439] text-white'
                  : 'text-slate-300 hover:text-white hover:bg-white/10'
              }`}
            >
              <span className="flex items-center gap-2.5">
                {item.icon}
                <span>{item.label}</span>
              </span>
              {typeof item.count === 'number' && (
                <span
                  className={`text-xs font-mono tabular-nums ${
                    isActive || isPipelineDetail ? 'text-rose-100' : 'text-slate-400'
                  }`}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}

        {/* Quick-Jump Active Pursuits List */}
        <div className="pt-6 px-3">
          <div className="text-xs font-medium text-slate-400 mb-2">Active Solicitations</div>
          <div className="space-y-1">
            {store.opportunities.slice(0, 6).map((opp) => {
              const isSelected = selectedOppId === opp.id;
              return (
                <button
                  key={opp.id}
                  type="button"
                  onClick={() => {
                    handleSelectOpportunity(opp.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full text-left px-2 py-1.5 rounded text-xs transition-colors truncate block ${
                    isSelected
                      ? 'bg-white/15 text-white font-medium'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                  }`}
                  title={`${opp.agency} — ${opp.title}`}
                >
                  <span className="font-mono text-[11px] text-slate-500 mr-1.5">
                    {opp.agency}
                  </span>
                  {opp.title}
                </button>
              );
            })}
          </div>
        </div>
      </nav>

      {/* Exports & Data Controls */}
      <div className="p-4 border-t border-white/10 space-y-2 text-xs shrink-0">
        <button
          type="button"
          onClick={() => {
            setPptxModalOpen(true);
            setMobileMenuOpen(false);
          }}
          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 font-medium text-white bg-[#8E2439] hover:bg-[#751C2E] rounded transition-colors whitespace-nowrap"
        >
          <Presentation className="w-3.5 h-3.5" />
          Export PowerPoint (.pptx)
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-slate-300 bg-white/10 hover:bg-white/15 rounded transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export
          </button>
          {canEdit && (
            <>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-slate-300 bg-white/10 hover:bg-white/15 rounded transition-colors whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                Import
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json"
                onChange={handleImportFile}
                className="hidden"
              />
            </>
          )}
        </div>

        {canEdit &&
          store.opportunities.length > 0 &&
          (confirmReset ? (
            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-amber-300">Clear all data?</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    store.resetToSampleData();
                    setSelectedOppId(null);
                    setConfirmReset(false);
                    setDataBanner('Cleared pipeline data.');
                    setTimeout(() => setDataBanner(null), 4000);
                  }}
                  className="px-2 py-1 bg-amber-600 text-white rounded hover:bg-amber-700"
                >
                  Yes
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-2 py-1 bg-slate-800 text-slate-300 rounded hover:bg-slate-700"
                >
                  No
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-slate-400 hover:text-slate-200 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Clear All Data
            </button>
          ))}
      </div>

      {/* Signed-In User Account Footer */}
      <div className="px-4 py-3 border-t border-white/10 flex items-center justify-between gap-2 shrink-0 bg-black/25">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-white truncate">{currentUser.name}</div>
          <div className="text-[11px] font-mono text-slate-400 truncate">{currentUser.email}</div>
          <div
            className={`text-[11px] font-medium mt-0.5 ${
              currentUser.role === 'administrator'
                ? 'text-[#E88396]'
                : currentUser.role === 'member'
                  ? 'text-slate-300'
                  : 'text-slate-400'
            }`}
          >
            {ROLE_LABEL_MAP[currentUser.role]}
          </div>
        </div>
        <button
          type="button"
          onClick={handleSignOut}
          className="p-2 text-slate-400 hover:text-white hover:bg-white/10 rounded transition-colors shrink-0"
          title="Sign out"
          aria-label="Sign out"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-200 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 max-w-[80vw] h-full shadow-2xl">{sidebarContent}</div>
          <div
            className="flex-1 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Contextual Top Bar */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-md hover:bg-slate-100"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm font-medium text-slate-600 truncate">
              <span className="text-slate-500">TENICA GovCapture</span>
              <span className="mx-2 text-slate-300" aria-hidden="true">
                /
              </span>
              <span className="text-slate-900 font-semibold">{breadcrumbTrail}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {canEdit ? (
              <>
                <div
                  ref={undoMenuRef}
                  className="relative flex items-center border border-slate-200 rounded-md bg-white"
                >
                  <button
                    type="button"
                    onClick={handleUndo}
                    disabled={!store.canUndo}
                    title={
                      store.undoLabel ? `Undo: ${store.undoLabel} (Ctrl+Z)` : 'Nothing to undo'
                    }
                    aria-label="Undo"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 rounded-l-md disabled:text-slate-300 disabled:hover:bg-white disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Undo</span>
                  </button>
                  <div className="w-px h-5 bg-slate-200" aria-hidden="true" />
                  <button
                    type="button"
                    onClick={handleRedo}
                    disabled={!store.canRedo}
                    title={
                      store.redoLabel
                        ? `Redo: ${store.redoLabel} (Ctrl+Shift+Z)`
                        : 'Nothing to redo'
                    }
                    aria-label="Redo"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:text-slate-300 disabled:hover:bg-white disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                  >
                    <Redo2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Redo</span>
                  </button>
                  <div className="w-px h-5 bg-slate-200" aria-hidden="true" />
                  <button
                    type="button"
                    onClick={() => setUndoMenuOpen((open) => !open)}
                    aria-haspopup="menu"
                    aria-expanded={undoMenuOpen}
                    aria-label="Undo stack"
                    title={
                      store.undoStack.length > 0
                        ? `Undo stack (${store.undoStack.length})`
                        : 'Undo stack (empty)'
                    }
                    className={`inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium rounded-r-md transition-colors whitespace-nowrap ${
                      undoMenuOpen
                        ? 'bg-slate-100 text-slate-900'
                        : store.undoStack.length > 0
                          ? 'text-slate-700 hover:bg-slate-50'
                          : 'text-slate-400 hover:bg-slate-50'
                    }`}
                  >
                    <History className="w-3.5 h-3.5" />
                    {store.undoStack.length > 0 && (
                      <span className="font-mono tabular-nums text-[11px] text-slate-500">
                        {store.undoStack.length}
                      </span>
                    )}
                    <ChevronDown
                      className={`w-3 h-3 transition-transform ${
                        undoMenuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {undoMenuOpen && (
                    <div
                      role="menu"
                      aria-label="Undo stack"
                      className="absolute right-0 top-full mt-1.5 w-80 max-w-[calc(100vw-2rem)] bg-white border border-slate-200 rounded-lg shadow-lg z-40 overflow-hidden"
                    >
                      <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-800">Undo Stack</span>
                        <span className="text-[11px] font-mono tabular-nums text-slate-500">
                          {store.undoStack.length}{' '}
                          {store.undoStack.length === 1 ? 'action' : 'actions'}
                        </span>
                      </div>

                      {store.undoStack.length === 0 ? (
                        <div className="px-4 py-6 text-center text-xs text-slate-500">
                          No actions in the undo stack yet.
                        </div>
                      ) : (
                        <>
                          <div
                            className="max-h-72 overflow-y-auto divide-y divide-slate-100"
                            onMouseLeave={() => setHoveredUndoIndex(null)}
                          >
                            {store.undoStack.map((entry, idx) => {
                              const isPending = entry.id <= 0 && idx > 0;
                              const isHighlighted =
                                hoveredUndoIndex !== null && idx <= hoveredUndoIndex;
                              const ts = new Date(entry.createdAt);
                              const timeText = Number.isNaN(ts.getTime())
                                ? ''
                                : ts.toLocaleString('en-US', {
                                    month: 'short',
                                    day: 'numeric',
                                    hour: 'numeric',
                                    minute: '2-digit',
                                  });

                              return (
                                <button
                                  key={entry.id}
                                  type="button"
                                  role="menuitem"
                                  disabled={isPending}
                                  onMouseEnter={() => setHoveredUndoIndex(idx)}
                                  onClick={() => handleUndoTo(entry)}
                                  className={`w-full text-left px-3.5 py-2.5 transition-colors flex items-start justify-between gap-2.5 disabled:opacity-60 disabled:cursor-wait ${
                                    isHighlighted
                                      ? 'bg-[#FDF2F4] text-slate-900'
                                      : 'bg-white hover:bg-slate-50 text-slate-800'
                                  }`}
                                >
                                  <div className="min-w-0 flex-1">
                                    <div className="text-xs font-medium leading-snug truncate">
                                      {entry.label}
                                    </div>
                                    <div className="mt-0.5 text-[11px] text-slate-500 flex items-center gap-1.5 truncate">
                                      {idx === 0 && (
                                        <span className="font-semibold text-[#8E2439]">
                                          Latest
                                        </span>
                                      )}
                                      {idx === 0 && (timeText || entry.actorName) && (
                                        <span aria-hidden="true">·</span>
                                      )}
                                      {timeText && (
                                        <span className="font-mono tabular-nums">{timeText}</span>
                                      )}
                                      {entry.actorName && (
                                        <>
                                          <span aria-hidden="true">·</span>
                                          <span className="truncate">{entry.actorName}</span>
                                        </>
                                      )}
                                    </div>
                                  </div>
                                  {hoveredUndoIndex === idx && (
                                    <span className="text-[11px] font-mono tabular-nums font-semibold text-[#8E2439] whitespace-nowrap shrink-0 mt-0.5">
                                      Undo {idx + 1}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                          <div className="px-3.5 py-2 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-500">
                            Click an action to undo back through that step.
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleOpenNewOpportunity}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#8E2439] rounded-md hover:bg-[#751C2E] transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  New Opportunity
                </button>
              </>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 whitespace-nowrap">
                <Lock className="w-3.5 h-3.5" />
                Read-Only Access
              </span>
            )}
          </div>
        </header>

        {/* Main Workspace Canvas */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {dataBanner && (
            <div className="mb-5 px-4 py-2.5 text-sm text-slate-800 bg-white border border-slate-200 rounded-md flex items-center justify-between">
              <span>{dataBanner}</span>
              <button
                type="button"
                onClick={() => setDataBanner(null)}
                className="text-slate-400 hover:text-slate-700"
                aria-label="Dismiss message"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {selectedOpportunity ? (
            <OpportunityDetailView
              opportunity={selectedOpportunity}
              milestones={store.milestones.filter(
                (m) => m.opportunityId === selectedOpportunity.id
              )}
              activities={store.activities.filter(
                (a) => a.opportunityId === selectedOpportunity.id
              )}
              amendments={store.amendments.filter(
                (am) => am.opportunityId === selectedOpportunity.id
              )}
              users={systemUsers}
              canEdit={canEdit}
              onBack={() => setSelectedOppId(null)}
              onEditOpportunity={() => handleOpenEditOpportunity(selectedOpportunity)}
              onDeleteOpportunity={() => {
                if (!canEdit) return;
                store.deleteOpportunity(selectedOpportunity.id);
                setSelectedOppId(null);
              }}
              onUpdateStage={(stage) => {
                if (!canEdit) return;
                store.updateOpportunityStage(selectedOpportunity.id, stage);
              }}
              onAddMilestone={store.addMilestone}
              onUpdateMilestone={store.updateMilestone}
              onToggleMilestone={handleGuardedToggleMilestone}
              onDeleteMilestone={store.deleteMilestone}
              onAddActivity={store.addActivity}
              onEditActivity={handleOpenEditActivity}
              onToggleActivity={handleGuardedToggleActivity}
              onSetActivityStatus={store.setActivityStatus}
              onDeleteActivity={store.deleteActivity}
              onGenerateCapturePlan={() =>
                store.generateCapturePlan(selectedOpportunity.id)
              }
              onAddAmendment={store.addAmendment}
              onToggleAmendmentAck={store.toggleAmendmentAcknowledged}
              onDeleteAmendment={store.deleteAmendment}
              winThemeEntries={store.winThemeMatrix.filter(
                (wt) => wt.opportunityId === selectedOpportunity.id
              )}
              onOpenWinThemeMatrix={() =>
                handleOpenWinThemeMatrixForOpp(selectedOpportunity.id)
              }
              onEditWinThemeEntry={(winThemeId) =>
                handleOpenWinThemeMatrixForOpp(selectedOpportunity.id, winThemeId)
              }
            />
          ) : activeNav === 'users' ? (
            <UserManagementView
              authToken={authToken}
              currentUser={currentUser}
              onCurrentUserUpdated={setCurrentUser}
              onUsersChanged={setSystemUsers}
              onSessionExpired={handleSessionExpired}
            />
          ) : activeNav === 'pipeline' ? (
            <PipelineView
              opportunities={store.opportunities}
              milestones={store.milestones}
              activities={store.activities}
              canEdit={canEdit}
              onSelectOpportunity={handleSelectOpportunity}
              onUpdateStage={store.updateOpportunityStage}
              onOpenNewOpportunity={handleOpenNewOpportunity}
            />
          ) : activeNav === 'forecast' ? (
            <PipelineForecastView
              opportunities={store.opportunities}
              milestones={store.milestones}
              activities={store.activities}
              onSelectOpportunity={handleSelectOpportunity}
            />
          ) : activeNav === 'win_themes' ? (
            <WinThemeMatrixView
              opportunities={store.opportunities}
              winThemeMatrix={store.winThemeMatrix}
              initialOpportunityId={winThemeOppId}
              initialEditWinThemeId={editWinThemeId}
              onClearInitialEdit={() => setEditWinThemeId(null)}
              canEdit={canEdit}
              onSelectOpportunityDetail={handleSelectOpportunity}
              onOpenNewOpportunity={handleOpenNewOpportunity}
              onAddWinTheme={store.addWinThemeRow}
              onUpdateWinTheme={store.updateWinThemeRow}
              onDeleteWinTheme={store.deleteWinThemeRow}
              onMoveWinTheme={store.moveWinThemeRow}
              onSeedLegacyThemes={store.seedWinThemesFromLegacy}
            />
          ) : activeNav === 'waterfall' ? (
            <TimelineWaterfallView
              opportunities={store.opportunities}
              milestones={store.milestones}
              activities={store.activities}
              canEdit={canEdit}
              onSelectOpportunity={handleSelectOpportunity}
              onToggleMilestone={handleGuardedToggleMilestone}
              onToggleActivity={handleGuardedToggleActivity}
              onEditActivity={handleOpenEditActivity}
            />
          ) : activeNav === 'calendar' ? (
            <CalendarView
              opportunities={store.opportunities}
              milestones={store.milestones}
              activities={store.activities}
              users={systemUsers}
              canEdit={canEdit}
              onSelectOpportunity={handleSelectOpportunity}
              onToggleMilestone={handleGuardedToggleMilestone}
              onToggleActivity={handleGuardedToggleActivity}
              onAddMilestone={store.addMilestone}
              onAddActivity={store.addActivity}
              onEditActivity={handleOpenEditActivity}
            />
          ) : (
            <ActivitiesMilestonesView
              key={activeNav}
              initialMode={activeNav === 'milestones' ? 'milestones' : 'activities'}
              opportunities={store.opportunities}
              milestones={store.milestones}
              activities={store.activities}
              users={systemUsers}
              canEdit={canEdit}
              onSelectOpportunity={handleSelectOpportunity}
              onAddActivity={store.addActivity}
              onEditActivity={handleOpenEditActivity}
              onToggleActivity={handleGuardedToggleActivity}
              onSetActivityStatus={store.setActivityStatus}
              onDeleteActivity={store.deleteActivity}
              onAddMilestone={store.addMilestone}
              onToggleMilestone={handleGuardedToggleMilestone}
              onDeleteMilestone={store.deleteMilestone}
            />
          )}
        </main>
      </div>

      {/* Create / Edit Opportunity Modal */}
      {canEdit && (
        <OpportunityModal
          isOpen={oppModalOpen}
          editingOpportunity={editingOpp}
          users={systemUsers}
          currentUserName={currentUser.name}
          onClose={() => {
            setOppModalOpen(false);
            setEditingOpp(null);
          }}
          onSave={handleSaveOpportunity}
          onOpenWinThemeMatrix={(opportunityId) => {
            if (opportunityId) {
              setWinThemeOppId(opportunityId);
            }
            setSelectedOppId(null);
            setActiveNav('win_themes');
          }}
        />
      )}

      {/* Edit Capture Activity Modal */}
      {canEdit && (
        <ActivityModal
          isOpen={Boolean(editingActivity)}
          activity={editingActivity}
          opportunities={store.opportunities}
          milestones={store.milestones}
          users={systemUsers}
          onClose={() => setEditingActivity(null)}
          onSave={store.updateActivity}
        />
      )}

      {/* Export PowerPoint Modal */}
      <ExportPptxModal
        isOpen={pptxModalOpen}
        isExporting={isExportingPptx}
        opportunityCount={store.opportunities.length}
        milestoneCount={store.milestones.length}
        activityCount={store.activities.length}
        winThemeCount={store.winThemeMatrix.length}
        onClose={() => setPptxModalOpen(false)}
        onExport={handleExportPptx}
      />
    </div>
  );
}
