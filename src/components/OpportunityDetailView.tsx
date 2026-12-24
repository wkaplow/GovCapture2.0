import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CalendarClock,
  Check,
  CheckSquare,
  FileWarning,
  Pencil,
  Plus,
  Square,
  Target,
  Trash2,
  Wand2,
} from 'lucide-react';
import {
  ActivityCategory,
  ActivityPriority,
  ActivityStatus,
  CaptureActivity,
  GovMilestone,
  LIFECYCLE_STAGES,
  LifecycleStage,
  MILESTONE_TYPE_LABELS,
  MilestoneType,
  Opportunity,
  RfpAmendment,
  STAGE_MAP,
  WinThemeEntry,
} from '../types/govcon';
import {
  diffDaysFromToday,
  formatCountdownLabel,
  formatCurrency,
  formatShortDate,
  getTodayISO,
} from '../utils/dateUtils';

import { SafeUser } from '../types/auth';
import { UserSelect } from './UserSelect';

interface OpportunityDetailViewProps {
  opportunity: Opportunity;
  milestones: GovMilestone[];
  activities: CaptureActivity[];
  amendments: RfpAmendment[];
  users: SafeUser[];
  onBack: () => void;
  onEditOpportunity: () => void;
  onDeleteOpportunity: () => void;
  onUpdateStage: (stage: LifecycleStage) => void;
  onAddMilestone: (ms: Omit<GovMilestone, 'id'>) => void;
  onUpdateMilestone: (id: string, updates: Partial<Omit<GovMilestone, 'id'>>) => void;
  onToggleMilestone: (id: string) => void;
  onDeleteMilestone: (id: string) => void;
  onAddActivity: (act: Omit<CaptureActivity, 'id'>) => void;
  onEditActivity: (act: CaptureActivity) => void;
  onToggleActivity: (id: string) => void;
  onSetActivityStatus: (id: string, status: ActivityStatus) => void;
  onDeleteActivity: (id: string) => void;
  onGenerateCapturePlan: () => number;
  onAddAmendment: (am: Omit<RfpAmendment, 'id'>) => void;
  onToggleAmendmentAck: (id: string) => void;
  onDeleteAmendment: (id: string) => void;
  winThemeEntries: WinThemeEntry[];
  onOpenWinThemeMatrix: () => void;
  onEditWinThemeEntry: (winThemeId: string) => void;
  canEdit?: boolean;
}

const CATEGORIES: ActivityCategory[] = [
  'Capture',
  'Technical',
  'Pricing',
  'Compliance',
  'Teaming',
  'Contracts / Legal',
];

const PRIORITIES: ActivityPriority[] = ['critical', 'high', 'medium', 'low'];

export const OpportunityDetailView: React.FC<OpportunityDetailViewProps> = ({
  opportunity,
  milestones,
  activities,
  amendments,
  users,
  onBack,
  onEditOpportunity,
  onDeleteOpportunity,
  onUpdateStage,
  onAddMilestone,
  onUpdateMilestone,
  onToggleMilestone,
  onDeleteMilestone,
  onAddActivity,
  onEditActivity,
  onToggleActivity,
  onSetActivityStatus,
  onDeleteActivity,
  onGenerateCapturePlan,
  onAddAmendment,
  onToggleAmendmentAck,
  onDeleteAmendment,
  winThemeEntries,
  onOpenWinThemeMatrix,
  onEditWinThemeEntry,
  canEdit = true,
}) => {
  const [activeTab, setActiveTab] = useState<'timeline' | 'activities' | 'amendments'>('timeline');
  const [confirmDeleteOpp, setConfirmDeleteOpp] = useState(false);
  const [planNotice, setPlanNotice] = useState<string | null>(null);

  // Add Milestone inline form state
  const [showMsForm, setShowMsForm] = useState(false);
  const [msTitle, setMsTitle] = useState('');
  const [msType, setMsType] = useState<MilestoneType>('proposal_due');
  const [msStage, setMsStage] = useState<LifecycleStage>(opportunity.stage);
  const [msDate, setMsDate] = useState(getTodayISO());
  const [msTime, setMsTime] = useState('14:00 EST');
  const [msSource, setMsSource] = useState('SAM.gov Notice');
  const [msConfirmed, setMsConfirmed] = useState(true);
  const [msNotes, setMsNotes] = useState('');

  // Edit milestone date inline state
  const [editingMsId, setEditingMsId] = useState<string | null>(null);
  const [editingMsDate, setEditingMsDate] = useState('');
  const [editingMsSource, setEditingMsSource] = useState('');

  // Add Activity inline form state
  const [showActForm, setShowActForm] = useState(false);
  const [actTitle, setActTitle] = useState('');
  const [actCategory, setActCategory] = useState<ActivityCategory>('Capture');
  const [actStage, setActStage] = useState<LifecycleStage>(opportunity.stage);
  const [actOwner, setActOwner] = useState(opportunity.captureManager);
  const [actDueDate, setActDueDate] = useState(getTodayISO());
  const [actPriority, setActPriority] = useState<ActivityPriority>('high');
  const [actLinkedMsId, setActLinkedMsId] = useState('');
  const [actNotes, setActNotes] = useState('');

  // Add Amendment inline form state
  const [showAmForm, setShowAmForm] = useState(false);
  const [amNumber, setAmNumber] = useState('');
  const [amDate, setAmDate] = useState(getTodayISO());
  const [amSummary, setAmSummary] = useState('');
  const [amExtended, setAmExtended] = useState(false);
  const [amNewDue, setAmNewDue] = useState('');

  const sortedMilestones = useMemo(
    () => [...milestones].sort((a, b) => a.date.localeCompare(b.date)),
    [milestones]
  );

  const sortedActivities = useMemo(
    () =>
      [...activities].sort((a, b) => {
        if (a.status === 'completed' && b.status !== 'completed') return 1;
        if (a.status !== 'completed' && b.status === 'completed') return -1;
        return a.dueDate.localeCompare(b.dueDate);
      }),
    [activities]
  );

  const milestoneById = useMemo(() => {
    const m = new Map<string, GovMilestone>();
    milestones.forEach((ms) => m.set(ms.id, ms));
    return m;
  }, [milestones]);

  const currentStageOrder = STAGE_MAP[opportunity.stage].order;

  const handleGeneratePlan = () => {
    const added = onGenerateCapturePlan();
    if (added > 0) {
      setPlanNotice(
        `Generated ${added} backward-planned capture ${added === 1 ? 'activity' : 'activities'} anchored to your government milestones.`
      );
    } else {
      setPlanNotice(
        'All standard backward-planned activities for your upcoming government milestones are already scheduled.'
      );
    }
    setTimeout(() => setPlanNotice(null), 6000);
  };

  const handleCreateMilestone = (e: React.FormEvent) => {
    e.preventDefault();
    if (!msTitle.trim() || !msDate) return;
    onAddMilestone({
      opportunityId: opportunity.id,
      title: msTitle.trim(),
      type: msType,
      stage: msStage,
      date: msDate,
      time: msTime.trim() || undefined,
      sourceReference: msSource.trim() || 'Government Timeline',
      isConfirmed: msConfirmed,
      completed: false,
      notes: msNotes.trim() || undefined,
    });
    setMsTitle('');
    setMsNotes('');
    setShowMsForm(false);
  };

  const handleCreateActivity = (e: React.FormEvent) => {
    e.preventDefault();
    if (!actTitle.trim() || !actDueDate) return;
    onAddActivity({
      opportunityId: opportunity.id,
      linkedMilestoneId: actLinkedMsId || undefined,
      title: actTitle.trim(),
      stage: actStage,
      category: actCategory,
      owner: actOwner.trim() || opportunity.captureManager,
      dueDate: actDueDate,
      priority: actPriority,
      status: 'not_started',
      notes: actNotes.trim() || undefined,
    });
    setActTitle('');
    setActNotes('');
    setActLinkedMsId('');
    setShowActForm(false);
  };

  const handleCreateAmendment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!amNumber.trim() || !amSummary.trim()) return;
    onAddAmendment({
      opportunityId: opportunity.id,
      amendmentNumber: amNumber.trim(),
      issuedDate: amDate,
      summary: amSummary.trim(),
      extendedDeadline: amExtended,
      newDueDate: amExtended && amNewDue ? amNewDue : undefined,
      acknowledged: false,
    });
    setAmNumber('');
    setAmSummary('');
    setAmExtended(false);
    setAmNewDue('');
    setShowAmForm(false);
  };

  const openActCount = activities.filter((a) => a.status !== 'completed').length;
  const openMsCount = milestones.filter((m) => !m.completed).length;

  return (
    <div className="space-y-6">
      {/* Back bar & Opportunity Header */}
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Pipeline
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenWinThemeMatrix}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#8E2439] bg-white border border-slate-300 rounded-md hover:bg-[#FDF2F4] hover:border-[#8E2439]/40 transition-colors whitespace-nowrap"
            >
              <Target className="w-3.5 h-3.5" />
              Win Theme Matrix
              <span className="font-mono tabular-nums text-slate-500">
                ({winThemeEntries.length})
              </span>
            </button>

            {canEdit && (
              <>
                <button
                  type="button"
                  onClick={onEditOpportunity}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Edit Details
                </button>

              {confirmDeleteOpp ? (
                <div className="flex items-center gap-2 pl-2">
                  <span className="text-xs text-red-700 font-medium">Delete pursuit?</span>
                  <button
                    type="button"
                    onClick={onDeleteOpportunity}
                    className="px-2.5 py-1.5 text-xs font-medium text-white bg-red-600 rounded-md hover:bg-red-700 whitespace-nowrap"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteOpp(false)}
                    className="px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 rounded-md hover:bg-slate-200 whitespace-nowrap"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteOpp(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 bg-white border border-slate-300 rounded-md hover:bg-red-50 hover:border-red-200 whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
              )}
              </>
            )}
          </div>
        </div>

        {/* Title & Key Metadata */}
        <div className="mt-5 grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-mono font-medium text-slate-700">
                {opportunity.solicitationNumber}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {opportunity.agency} / {opportunity.subAgency}
              </span>
              {opportunity.contractVehicle && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{opportunity.contractVehicle}</span>
                </>
              )}
              {opportunity.naicsCode && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>NAICS {opportunity.naicsCode}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>{opportunity.setAside}</span>
            </div>
            <h1 className="mt-2 text-2xl font-bold text-slate-900 tracking-tight text-balance">
              {opportunity.title}
            </h1>
            {opportunity.summary && (
              <p className="mt-2 text-sm text-slate-600 leading-relaxed max-w-3xl">
                {opportunity.summary}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-x-4 gap-y-3 lg:border-l lg:border-slate-200 lg:pl-6 text-sm content-start">
            <div>
              <div className="text-xs text-slate-500">Total Value (Ceiling)</div>
              <div className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                {formatCurrency(opportunity.estimatedValue)}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                {formatCurrency(opportunity.estimatedValuePerYear ?? opportunity.estimatedValue)}/yr · {opportunity.baseYears ?? 1} Base + {opportunity.optionYears ?? 0} Opt
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">pWin / Weighted</div>
              <div className="font-mono tabular-nums font-semibold text-blue-700 mt-0.5">
                {opportunity.pWin}% ({formatCurrency((opportunity.estimatedValue * opportunity.pWin) / 100)})
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Capture Manager</div>
              <div className="font-medium text-slate-900 mt-0.5">{opportunity.captureManager}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Contract Type</div>
              <div className="font-medium text-slate-900 mt-0.5">{opportunity.contractType}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Contracting Officer</div>
              <div className="font-medium text-slate-800 mt-0.5 truncate">
                {opportunity.contractingOfficer}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Incumbent</div>
              <div className="font-medium text-slate-800 mt-0.5 truncate">
                {opportunity.incumbent}
              </div>
            </div>
            <div className={opportunity.contractorRole === 'Sub-Contractor' ? '' : 'col-span-2'}>
              <div className="text-xs text-slate-500">Pursuit Role</div>
              <div className="font-medium text-slate-900 mt-0.5">
                {opportunity.contractorRole || 'Prime Contractor'}
              </div>
            </div>
            {opportunity.contractorRole === 'Sub-Contractor' && (
              <div>
                <div className="text-xs text-slate-500">Prime Contractor</div>
                <div className="font-medium text-slate-900 mt-0.5 truncate">
                  {opportunity.primeContractorName || 'TBD'}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Interactive 8-Stage Lifecycle Stepper */}
        <div className="mt-6 pt-5 border-t border-slate-200">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-xs font-semibold text-slate-700">
              GovCon Acquisition Lifecycle — Current Stage: {STAGE_MAP[opportunity.stage].label}
            </span>
            <span className="text-xs text-slate-500">
              {canEdit ? 'Click any stage to transition pursuit' : 'Read-only lifecycle view'}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-1.5">
            {LIFECYCLE_STAGES.map((stage) => {
              const isCurrent = stage.id === opportunity.stage;
              const isPassed = stage.order < currentStageOrder;
              return (
                <button
                  key={stage.id}
                  type="button"
                  disabled={!canEdit}
                  onClick={() => canEdit && onUpdateStage(stage.id)}
                  className={`px-2.5 py-2 text-left rounded-md border transition-colors disabled:cursor-default ${
                    isCurrent
                      ? 'bg-blue-700 text-white border-blue-700'
                      : isPassed
                        ? 'bg-slate-100 text-slate-800 border-slate-200 hover:bg-slate-200/70'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                    <span className={isCurrent ? 'text-blue-100' : 'text-slate-400'}>
                      0{stage.order}
                    </span>
                    {isPassed && <Check className="w-3 h-3 text-emerald-600" />}
                  </div>
                  <div className="mt-0.5 text-xs font-semibold truncate">{stage.label}</div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200">
        <div className="flex items-center gap-6">
          <button
            type="button"
            onClick={() => setActiveTab('timeline')}
            className={`pb-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
              activeTab === 'timeline'
                ? 'border-blue-700 text-blue-700'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            Government Timeline & Milestones ({openMsCount} upcoming)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('activities')}
            className={`pb-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
              activeTab === 'activities'
                ? 'border-blue-700 text-blue-700'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            Internal Capture Activities ({openActCount} open)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('amendments')}
            className={`pb-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
              activeTab === 'amendments'
                ? 'border-blue-700 text-blue-700'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            RFP Amendments & Strategy ({amendments.length})
          </button>
        </div>
      </div>

      {planNotice && (
        <div className="px-4 py-3 text-sm text-blue-900 bg-blue-50 border border-blue-200 rounded-md flex items-center justify-between">
          <span>{planNotice}</span>
          <button
            type="button"
            onClick={() => setActiveTab('activities')}
            className="text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap ml-4"
          >
            View Activities
          </button>
        </div>
      )}

      {/* TAB 1: GOVERNMENT TIMELINE & MILESTONES */}
      {activeTab === 'timeline' && (
        <div className="bg-white border border-slate-200 rounded-lg">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Government-Provided Timeline & Key Milestones
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Track SAM.gov releases, Q&A cutoffs, Industry Days, Amendments, Submission deadlines, Orals, and Protest clocks
              </p>
            </div>
            {canEdit && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleGeneratePlan}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <Wand2 className="w-3.5 h-3.5 text-blue-700" />
                  Auto-Generate Capture Plan
                </button>
                <button
                  type="button"
                  onClick={() => setShowMsForm((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Gov Milestone
                </button>
              </div>
            )}
          </div>

          {showMsForm && (
            <form
              onSubmit={handleCreateMilestone}
              className="p-6 bg-slate-50 border-b border-slate-200 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Milestone Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={msTitle}
                    onChange={(e) => setMsTitle(e.target.value)}
                    placeholder="e.g., Final RFP Questions Due"
                    className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Milestone Type
                  </label>
                  <select
                    value={msType}
                    onChange={(e) => setMsType(e.target.value as MilestoneType)}
                    className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                  >
                    {Object.entries(MILESTONE_TYPE_LABELS).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Lifecycle Stage
                  </label>
                  <select
                    value={msStage}
                    onChange={(e) => setMsStage(e.target.value as LifecycleStage)}
                    className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                  >
                    {LIFECYCLE_STAGES.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={msDate}
                    onChange={(e) => setMsDate(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Time / Timezone
                  </label>
                  <input
                    type="text"
                    value={msTime}
                    onChange={(e) => setMsTime(e.target.value)}
                    placeholder="14:00 EST"
                    className="w-full px-3 py-1.5 text-sm font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Government Source Ref
                  </label>
                  <input
                    type="text"
                    value={msSource}
                    onChange={(e) => setMsSource(e.target.value)}
                    placeholder="e.g., SAM.gov / Amend 0002"
                    className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                  />
                </div>
                <div className="flex items-end pb-1.5">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={msConfirmed}
                      onChange={(e) => setMsConfirmed(e.target.checked)}
                      className="rounded border-slate-300 text-blue-700 focus:ring-blue-700"
                    />
                    Confirmed Gov Date (uncheck if estimated)
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Submission / Timeline Notes
                </label>
                <input
                  type="text"
                  value={msNotes}
                  onChange={(e) => setMsNotes(e.target.value)}
                  placeholder="Portal instructions, page limits, or attendance constraints..."
                  className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowMsForm(false)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800"
                >
                  Save Milestone
                </button>
              </div>
            </form>
          )}

          {sortedMilestones.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No government timeline milestones logged yet. Add key dates from SAM.gov or agency forecasts to drive your calendar and backward capture plan.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {sortedMilestones.map((ms) => {
                const days = diffDaysFromToday(ms.date);
                const countdown = formatCountdownLabel(days, ms.completed);
                const linkedCount = activities.filter((a) => a.linkedMilestoneId === ms.id).length;
                const isEditing = editingMsId === ms.id;

                return (
                  <div
                    key={ms.id}
                    className={`px-6 py-4 flex flex-col md:flex-row md:items-start justify-between gap-4 ${
                      ms.completed ? 'bg-slate-50/50' : 'bg-white'
                    }`}
                  >
                    <div className="flex items-start gap-3.5 flex-1">
                      <button
                        type="button"
                        onClick={() => onToggleMilestone(ms.id)}
                        className="mt-0.5 text-slate-400 hover:text-blue-700 transition-colors shrink-0"
                        aria-label={ms.completed ? 'Mark milestone incomplete' : 'Mark milestone complete'}
                      >
                        {ms.completed ? (
                          <CheckSquare className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </button>

                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-sm font-semibold ${
                              ms.completed ? 'line-through text-slate-500' : 'text-slate-900'
                            }`}
                          >
                            {ms.title}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                          <span>{MILESTONE_TYPE_LABELS[ms.type]}</span>
                          <span aria-hidden="true">·</span>
                          <span>{STAGE_MAP[ms.stage].label}</span>
                          <span aria-hidden="true">·</span>
                          <span>{ms.sourceReference}</span>
                          <span aria-hidden="true">·</span>
                          <span className={ms.isConfirmed ? 'text-slate-700 font-medium' : 'text-slate-500 italic'}>
                            {ms.isConfirmed ? 'Confirmed' : 'Estimated'}
                          </span>
                          {linkedCount > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-blue-700 font-medium tabular-nums">
                                {linkedCount} linked {linkedCount === 1 ? 'activity' : 'activities'}
                              </span>
                            </>
                          )}
                        </div>
                        {ms.notes && (
                          <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                            {ms.notes}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-4 md:text-right shrink-0 pl-7 md:pl-0">
                      {isEditing ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="date"
                            value={editingMsDate}
                            onChange={(e) => setEditingMsDate(e.target.value)}
                            className="px-2 py-1 text-xs font-mono border border-slate-300 rounded"
                          />
                          <input
                            type="text"
                            value={editingMsSource}
                            onChange={(e) => setEditingMsSource(e.target.value)}
                            placeholder="Source ref"
                            className="px-2 py-1 text-xs border border-slate-300 rounded w-36"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (editingMsDate) {
                                onUpdateMilestone(ms.id, {
                                  date: editingMsDate,
                                  sourceReference: editingMsSource.trim() || ms.sourceReference,
                                });
                              }
                              setEditingMsId(null);
                            }}
                            className="px-2.5 py-1 text-xs font-medium text-white bg-blue-700 rounded hover:bg-blue-800"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingMsId(null)}
                            className="px-2 py-1 text-xs text-slate-600 hover:text-slate-900"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <>
                          <div>
                            <div className="text-sm font-mono tabular-nums font-semibold text-slate-900">
                              {formatShortDate(ms.date)}
                              {ms.time ? ` · ${ms.time}` : ''}
                            </div>
                            <div
                              className={`text-xs font-mono tabular-nums mt-0.5 ${
                                countdown.tone === 'completed'
                                  ? 'text-emerald-700'
                                  : countdown.tone === 'overdue'
                                    ? 'text-red-700 font-semibold'
                                    : countdown.tone === 'urgent'
                                      ? 'text-amber-700 font-semibold'
                                      : 'text-slate-500'
                              }`}
                            >
                              {countdown.label}
                            </div>
                          </div>

                          {canEdit && (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMsId(ms.id);
                                  setEditingMsDate(ms.date);
                                  setEditingMsSource(ms.sourceReference);
                                }}
                                className="p-1.5 text-slate-400 hover:text-slate-800 rounded hover:bg-slate-100"
                                title="Reschedule milestone date"
                                aria-label="Reschedule milestone"
                              >
                                <CalendarClock className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteMilestone(ms.id)}
                                className="p-1.5 text-slate-400 hover:text-red-700 rounded hover:bg-red-50"
                                title="Delete milestone"
                                aria-label="Delete milestone"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: INTERNAL CAPTURE ACTIVITIES */}
      {activeTab === 'activities' && (
        <div className="bg-white border border-slate-200 rounded-lg">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Internal Capture & Proposal Activities
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Deliverables, color team reviews, teaming agreements, compliance checks, and pricing tasks needed to win
              </p>
            </div>
            {canEdit && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleGeneratePlan}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <Wand2 className="w-3.5 h-3.5 text-blue-700" />
                  Auto-Generate from Gov Dates
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowActForm((v) => {
                      if (!v) setActOwner(opportunity.captureManager || 'Unassigned');
                      return !v;
                    });
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Activity
                </button>
              </div>
            )}
          </div>

          {showActForm && (
            <form
              onSubmit={handleCreateActivity}
              className="p-6 bg-slate-50 border-b border-slate-200 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Activity / Deliverable *
                  </label>
                  <input
                    type="text"
                    required
                    value={actTitle}
                    onChange={(e) => setActTitle(e.target.value)}
                    placeholder="e.g., Complete Red Team Volume I Scoring"
                    className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Workstream Category
                  </label>
                  <select
                    value={actCategory}
                    onChange={(e) => setActCategory(e.target.value as ActivityCategory)}
                    className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Priority
                  </label>
                  <select
                    value={actPriority}
                    onChange={(e) => setActPriority(e.target.value as ActivityPriority)}
                    className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                  >
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {p.charAt(0).toUpperCase() + p.slice(1)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Owner
                  </label>
                  <UserSelect
                    users={users}
                    value={actOwner}
                    onChange={setActOwner}
                    ariaLabel="Activity Owner"
                    className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Due Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={actDueDate}
                    onChange={(e) => setActDueDate(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Lifecycle Stage
                  </label>
                  <select
                    value={actStage}
                    onChange={(e) => setActStage(e.target.value as LifecycleStage)}
                    className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                  >
                    {LIFECYCLE_STAGES.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Anchor to Gov Milestone
                  </label>
                  <select
                    value={actLinkedMsId}
                    onChange={(e) => setActLinkedMsId(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                  >
                    <option value="">None (Standalone)</option>
                    {sortedMilestones.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title} ({m.date})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
                <input
                  type="text"
                  value={actNotes}
                  onChange={(e) => setActNotes(e.target.value)}
                  placeholder="Dependencies, reviewers, or deliverable checklist..."
                  className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowActForm(false)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800"
                >
                  Save Activity
                </button>
              </div>
            </form>
          )}

          {sortedActivities.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No internal activities tracked for this pursuit yet. Click "Auto-Generate from Gov Dates" or "Add Activity" to build your execution plan.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {sortedActivities.map((act) => {
                const isDone = act.status === 'completed';
                const days = diffDaysFromToday(act.dueDate);
                const countdown = formatCountdownLabel(days, isDone);
                const linkedMs = act.linkedMilestoneId
                  ? milestoneById.get(act.linkedMilestoneId)
                  : undefined;

                return (
                  <div
                    key={act.id}
                    className={`px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                      isDone ? 'bg-slate-50/50' : 'bg-white'
                    }`}
                  >
                    <div className="flex items-start gap-3.5 flex-1 min-w-0">
                      <button
                        type="button"
                        onClick={() => onToggleActivity(act.id)}
                        className="mt-0.5 text-slate-400 hover:text-blue-700 transition-colors shrink-0"
                        aria-label={isDone ? 'Mark incomplete' : 'Mark complete'}
                      >
                        {isDone ? (
                          <CheckSquare className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </button>

                      <div className="min-w-0 flex-1">
                        <div
                          className={`text-sm font-medium ${
                            isDone ? 'line-through text-slate-500' : 'text-slate-900'
                          }`}
                        >
                          {act.title}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                          <span>{act.category}</span>
                          <span aria-hidden="true">·</span>
                          <span>{act.owner}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              act.priority === 'critical'
                                ? 'text-red-700 font-semibold'
                                : act.priority === 'high'
                                  ? 'text-amber-700 font-medium'
                                  : 'text-slate-600'
                            }
                          >
                            {act.priority.charAt(0).toUpperCase() + act.priority.slice(1)} priority
                          </span>
                          {linkedMs && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-slate-600">
                                Supports: {linkedMs.title}
                              </span>
                            </>
                          )}
                        </div>
                        {act.notes && (
                          <p className="mt-1 text-xs text-slate-500">{act.notes}</p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-4 shrink-0 pl-7 md:pl-0">
                      <select
                        value={act.status}
                        disabled={!canEdit}
                        onChange={(e) =>
                          canEdit && onSetActivityStatus(act.id, e.target.value as ActivityStatus)
                        }
                        aria-label={`Status for ${act.title}`}
                        className={`text-xs font-medium border border-slate-200 rounded px-2 py-1 bg-white focus:outline-none focus:border-blue-700 disabled:opacity-75 ${
                          act.status === 'blocked'
                            ? 'text-red-700'
                            : act.status === 'completed'
                              ? 'text-emerald-700'
                              : act.status === 'in_progress'
                                ? 'text-blue-700'
                                : 'text-slate-600'
                        }`}
                      >
                        <option value="not_started">Not Started</option>
                        <option value="in_progress">In Progress</option>
                        <option value="blocked">Blocked</option>
                        <option value="completed">Completed</option>
                      </select>

                      <div className="text-right min-w-[96px]">
                        <div className="text-xs font-mono tabular-nums font-medium text-slate-900">
                          {formatShortDate(act.dueDate)}
                        </div>
                        <div
                          className={`text-[11px] font-mono tabular-nums ${
                            countdown.tone === 'completed'
                              ? 'text-emerald-700'
                              : countdown.tone === 'overdue'
                                ? 'text-red-700 font-semibold'
                                : countdown.tone === 'urgent'
                                  ? 'text-amber-700 font-semibold'
                                  : 'text-slate-500'
                          }`}
                        >
                          {countdown.label}
                        </div>
                      </div>

                      {canEdit && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onEditActivity(act)}
                            className="p-1.5 text-slate-400 hover:text-blue-700 rounded hover:bg-blue-50"
                            title="Edit activity"
                            aria-label="Edit activity"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteActivity(act.id)}
                            className="p-1.5 text-slate-400 hover:text-red-700 rounded hover:bg-red-50"
                            title="Delete activity"
                            aria-label="Delete activity"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: RFP AMENDMENTS & CAPTURE STRATEGY */}
      {activeTab === 'amendments' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  SF-30 RFP Amendments Log
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Track solicitation modifications, SF-30 signature acknowledgments, and deadline extensions
                </p>
              </div>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => setShowAmForm((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Log Amendment
                </button>
              )}
            </div>

            {showAmForm && (
              <form
                onSubmit={handleCreateAmendment}
                className="p-6 bg-slate-50 border-b border-slate-200 space-y-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Amendment # *
                    </label>
                    <input
                      type="text"
                      required
                      value={amNumber}
                      onChange={(e) => setAmNumber(e.target.value)}
                      placeholder="e.g., 0003"
                      className="w-full px-3 py-1.5 text-sm font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Issued Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={amDate}
                      onChange={(e) => setAmDate(e.target.value)}
                      className="w-full px-3 py-1.5 text-sm font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                    />
                  </div>
                  <div className="flex items-end pb-1.5">
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={amExtended}
                        onChange={(e) => setAmExtended(e.target.checked)}
                        className="rounded border-slate-300 text-blue-700"
                      />
                      Extends Proposal Due Date
                    </label>
                  </div>
                </div>

                {amExtended && (
                  <div className="max-w-xs">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      New Proposal Due Date (auto-updates timeline)
                    </label>
                    <input
                      type="date"
                      value={amNewDue}
                      onChange={(e) => setAmNewDue(e.target.value)}
                      className="w-full px-3 py-1.5 text-sm font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Impact Summary *
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={amSummary}
                    onChange={(e) => setAmSummary(e.target.value)}
                    placeholder="Summarize PWS, Section L/M, or Attachment J changes..."
                    className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                  />
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAmForm(false)}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-3 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800"
                  >
                    Record Amendment
                  </button>
                </div>
              </form>
            )}

            {amendments.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                No RFP amendments issued for this solicitation yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {amendments.map((am) => (
                  <div key={am.id} className="px-6 py-4 flex items-start justify-between gap-4">
                    <div className="space-y-1 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="font-mono font-semibold text-slate-900">
                          Amendment {am.amendmentNumber}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="text-xs font-mono tabular-nums text-slate-500">
                          Issued {formatShortDate(am.issuedDate)}
                        </span>
                        {am.extendedDeadline && (
                          <>
                            <span aria-hidden="true" className="text-slate-300">
                              ·
                            </span>
                            <span className="text-xs font-medium text-amber-700">
                              Deadline Extended
                              {am.newDueDate ? ` to ${formatShortDate(am.newDueDate)}` : ''}
                            </span>
                          </>
                        )}
                      </div>
                      <p className="text-sm text-slate-600 leading-relaxed">{am.summary}</p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <button
                        type="button"
                        disabled={!canEdit}
                        onClick={() => canEdit && onToggleAmendmentAck(am.id)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium border rounded transition-colors whitespace-nowrap disabled:cursor-default ${
                          am.acknowledged
                            ? 'text-emerald-700 border-emerald-200 bg-emerald-50/50'
                            : 'text-amber-800 border-amber-300 bg-amber-50/60 hover:bg-amber-50'
                        }`}
                      >
                        {am.acknowledged ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            SF-30 Signed
                          </>
                        ) : (
                          <>
                            <FileWarning className="w-3.5 h-3.5" />
                            Pending SF-30
                          </>
                        )}
                      </button>

                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => onDeleteAmendment(am.id)}
                          className="p-1.5 text-slate-400 hover:text-red-700 rounded hover:bg-red-50"
                          aria-label="Delete amendment"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Win Themes & Capture Strategy Column */}
          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5 self-start">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Win Themes & Discriminators
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Core messaging aligned to Section M evaluation criteria
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenWinThemeMatrix}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#8E2439] hover:underline whitespace-nowrap shrink-0 mt-0.5"
              >
                Open Matrix ({winThemeEntries.length})
              </button>
            </div>

            {winThemeEntries.length > 0 ? (
              <ol className="space-y-3.5 text-sm text-slate-700">
                {winThemeEntries.map((entry, idx) => (
                  <li
                    key={entry.id}
                    className="flex items-start justify-between gap-2.5 pb-3 border-b border-slate-100 last:border-b-0 last:pb-0"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span className="font-mono text-xs text-slate-400 mt-0.5 shrink-0">
                        {String(idx + 1).padStart(2, '0')}.
                      </span>
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 leading-snug">
                          {entry.hotButton || entry.discriminator || 'Untitled Win Theme'}
                        </div>
                        {entry.quantifiedBenefit && (
                          <div className="text-xs text-[#8E2439] mt-0.5 leading-relaxed">
                            {entry.quantifiedBenefit}
                          </div>
                        )}
                      </div>
                    </div>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => onEditWinThemeEntry(entry.id)}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-600 bg-white border border-slate-200 rounded hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0"
                      >
                        <Pencil className="w-3 h-3" />
                        Edit
                      </button>
                    )}
                  </li>
                ))}
              </ol>
            ) : opportunity.winThemes.length > 0 ? (
              <ol className="space-y-3 text-sm text-slate-700">
                {opportunity.winThemes.map((theme, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <span className="font-mono text-xs text-slate-400 mt-0.5 shrink-0">
                      0{idx + 1}.
                    </span>
                    <span className="leading-relaxed">{theme}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-sm text-slate-500">
                No win themes documented yet. Open the Win Theme Matrix to map Hot Buttons, Discriminators, Benefits, Proof, and Ghosting Angles.
              </p>
            )}

            <div className="pt-4 border-t border-slate-200">
              <div className="text-xs font-semibold text-slate-700 mb-1">
                Stage Guidance — {STAGE_MAP[opportunity.stage].label}
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                {STAGE_MAP[opportunity.stage].description}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
