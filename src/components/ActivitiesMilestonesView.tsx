import React, { useMemo, useState } from 'react';
import {
  CheckSquare,
  ExternalLink,
  Pencil,
  Plus,
  Search,
  Square,
  Trash2,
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
  STAGE_MAP,
} from '../types/govcon';
import {
  diffDaysFromToday,
  formatCountdownLabel,
  formatShortDate,
  getTodayISO,
} from '../utils/dateUtils';

import { SafeUser } from '../types/auth';
import { UserSelect } from './UserSelect';

interface ActivitiesMilestonesViewProps {
  initialMode?: 'activities' | 'milestones';
  opportunities: Opportunity[];
  milestones: GovMilestone[];
  activities: CaptureActivity[];
  users: SafeUser[];
  onSelectOpportunity: (id: string) => void;
  onAddActivity: (act: Omit<CaptureActivity, 'id'>) => void;
  onEditActivity: (act: CaptureActivity) => void;
  onToggleActivity: (id: string) => void;
  onSetActivityStatus: (id: string, status: ActivityStatus) => void;
  onDeleteActivity: (id: string) => void;
  onAddMilestone: (ms: Omit<GovMilestone, 'id'>) => void;
  onToggleMilestone: (id: string) => void;
  onDeleteMilestone: (id: string) => void;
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

export const ActivitiesMilestonesView: React.FC<ActivitiesMilestonesViewProps> = ({
  initialMode = 'activities',
  opportunities,
  milestones,
  activities,
  users,
  onSelectOpportunity,
  onAddActivity,
  onEditActivity,
  onToggleActivity,
  onSetActivityStatus,
  onDeleteActivity,
  onAddMilestone,
  onToggleMilestone,
  onDeleteMilestone,
  canEdit = true,
}) => {
  const [mode, setMode] = useState<'activities' | 'milestones'>(initialMode);
  const [search, setSearch] = useState('');
  const [oppFilter, setOppFilter] = useState('all');
  const [stageFilter, setStageFilter] = useState<LifecycleStage | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<'open' | 'all' | 'blocked' | 'completed'>('open');
  const [showAddForm, setShowAddForm] = useState(false);

  // New Activity Form
  const [newOppId, setNewOppId] = useState(opportunities[0]?.id || '');
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<ActivityCategory>('Capture');
  const [newPriority, setNewPriority] = useState<ActivityPriority>('high');
  const [newOwner, setNewOwner] = useState('');
  const [newDueDate, setNewDueDate] = useState(getTodayISO());
  const [newLinkedMsId, setNewLinkedMsId] = useState('');

  // New Milestone Form
  const [newMsType, setNewMsType] = useState<MilestoneType>('proposal_due');
  const [newMsTime, setNewMsTime] = useState('14:00 EST');
  const [newMsSource, setNewMsSource] = useState('SAM.gov Notice');
  const [newMsConfirmed, setNewMsConfirmed] = useState(true);

  const oppMap = useMemo(() => {
    const m = new Map<string, Opportunity>();
    opportunities.forEach((o) => m.set(o.id, o));
    return m;
  }, [opportunities]);

  const msMap = useMemo(() => {
    const m = new Map<string, GovMilestone>();
    milestones.forEach((ms) => m.set(ms.id, ms));
    return m;
  }, [milestones]);

  const summary = useMemo(() => {
    const openActs = activities.filter((a) => a.status !== 'completed');
    const overdueActs = openActs.filter((a) => diffDaysFromToday(a.dueDate) < 0).length;
    const due7Acts = openActs.filter((a) => {
      const d = diffDaysFromToday(a.dueDate);
      return d >= 0 && d <= 7;
    }).length;
    const blockedActs = activities.filter((a) => a.status === 'blocked').length;

    const openMs = milestones.filter((m) => !m.completed);
    const due14Ms = openMs.filter((m) => {
      const d = diffDaysFromToday(m.date);
      return d >= 0 && d <= 14;
    }).length;

    return {
      openActs: openActs.length,
      overdueActs,
      due7Acts,
      blockedActs,
      openMs: openMs.length,
      due14Ms,
    };
  }, [activities, milestones]);

  const filteredActivities = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activities
      .filter((act) => {
        if (oppFilter !== 'all' && act.opportunityId !== oppFilter) return false;
        if (stageFilter !== 'all' && act.stage !== stageFilter) return false;
        if (statusFilter === 'open' && act.status === 'completed') return false;
        if (statusFilter === 'blocked' && act.status !== 'blocked') return false;
        if (statusFilter === 'completed' && act.status !== 'completed') return false;
        if (!q) return true;
        const opp = oppMap.get(act.opportunityId);
        return (
          act.title.toLowerCase().includes(q) ||
          act.owner.toLowerCase().includes(q) ||
          act.category.toLowerCase().includes(q) ||
          (opp?.title.toLowerCase().includes(q) ?? false) ||
          (opp?.solicitationNumber.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) => {
        if (a.status === 'completed' && b.status !== 'completed') return 1;
        if (a.status !== 'completed' && b.status === 'completed') return -1;
        return a.dueDate.localeCompare(b.dueDate);
      });
  }, [activities, oppFilter, stageFilter, statusFilter, search, oppMap]);

  const filteredMilestones = useMemo(() => {
    const q = search.trim().toLowerCase();
    return milestones
      .filter((ms) => {
        if (oppFilter !== 'all' && ms.opportunityId !== oppFilter) return false;
        if (stageFilter !== 'all' && ms.stage !== stageFilter) return false;
        if (statusFilter === 'open' && ms.completed) return false;
        if (statusFilter === 'completed' && !ms.completed) return false;
        if (!q) return true;
        const opp = oppMap.get(ms.opportunityId);
        return (
          ms.title.toLowerCase().includes(q) ||
          ms.sourceReference.toLowerCase().includes(q) ||
          MILESTONE_TYPE_LABELS[ms.type].toLowerCase().includes(q) ||
          (opp?.title.toLowerCase().includes(q) ?? false) ||
          (opp?.agency.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) => {
        if (a.completed && !b.completed) return 1;
        if (!a.completed && b.completed) return -1;
        return a.date.localeCompare(b.date);
      });
  }, [milestones, oppFilter, stageFilter, statusFilter, search, oppMap]);

  const activeFormOppId = newOppId || opportunities[0]?.id || '';
  const formOppMilestones = useMemo(
    () =>
      milestones
        .filter((m) => m.opportunityId === activeFormOppId)
        .sort((a, b) => a.date.localeCompare(b.date)),
    [milestones, activeFormOppId]
  );

  const handleSubmitNew = (e: React.FormEvent) => {
    e.preventDefault();
    const opp = oppMap.get(activeFormOppId);
    if (!opp || !newTitle.trim() || !newDueDate) return;

    if (mode === 'activities') {
      onAddActivity({
        opportunityId: opp.id,
        linkedMilestoneId: newLinkedMsId || undefined,
        title: newTitle.trim(),
        stage: opp.stage,
        category: newCategory,
        owner: newOwner.trim() || opp.captureManager,
        dueDate: newDueDate,
        priority: newPriority,
        status: 'not_started',
      });
    } else {
      onAddMilestone({
        opportunityId: opp.id,
        title: newTitle.trim(),
        type: newMsType,
        stage: opp.stage,
        date: newDueDate,
        time: newMsTime.trim() || undefined,
        sourceReference: newMsSource.trim() || 'Government Timeline',
        isConfirmed: newMsConfirmed,
        completed: false,
      });
    }

    setNewTitle('');
    setNewOwner('');
    setNewLinkedMsId('');
    setShowAddForm(false);
  };

  return (
    <div className="space-y-5">
      {/* Compact Operations KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y md:divide-y-0 md:divide-x divide-slate-200">
        <div className="px-5 py-3.5">
          <div className="text-xs font-medium text-slate-500">Open Capture Activities</div>
          <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
            {summary.openActs}
          </div>
          <div className="text-xs text-slate-500 tabular-nums">
            {summary.due7Acts} due within 7 days
          </div>
        </div>
        <div className="px-5 py-3.5">
          <div className="text-xs font-medium text-slate-500">Overdue / Blocked Tasks</div>
          <div
            className={`mt-1 text-xl font-semibold font-mono tabular-nums ${
              summary.overdueActs + summary.blockedActs > 0 ? 'text-red-700' : 'text-slate-900'
            }`}
          >
            {summary.overdueActs} overdue · {summary.blockedActs} blocked
          </div>
          <div className="text-xs text-slate-500">Immediate capture action</div>
        </div>
        <div className="px-5 py-3.5">
          <div className="text-xs font-medium text-slate-500">Upcoming Gov Milestones</div>
          <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-blue-700">
            {summary.openMs}
          </div>
          <div className="text-xs text-slate-500 tabular-nums">
            {summary.due14Ms} within 14 days
          </div>
        </div>
        <div className="px-5 py-3.5 flex items-center justify-between gap-2">
          <div>
            <div className="text-xs font-medium text-slate-500">
              {canEdit ? 'Quick Entry' : 'Access Mode'}
            </div>
            <div className="text-xs text-slate-600 mt-1">
              {canEdit
                ? `Log new ${mode === 'activities' ? 'capture task' : 'Gov date'}`
                : 'Read-Only view'}
            </div>
          </div>
          {canEdit && opportunities.length > 0 && (
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              {mode === 'activities' ? 'Add Activity' : 'Add Milestone'}
            </button>
          )}
        </div>
      </div>

      {/* Mode Switcher & Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-md self-start shrink-0">
          <button
            type="button"
            onClick={() => {
              setMode('activities');
              setShowAddForm(false);
            }}
            className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
              mode === 'activities'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Internal Activities ({summary.openActs} open)
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('milestones');
              setShowAddForm(false);
            }}
            className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
              mode === 'milestones'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Government Milestones ({summary.openMs} upcoming)
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 flex-1 lg:justify-end">
          <div className="relative min-w-[200px] flex-1 max-w-xs">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                mode === 'activities'
                  ? 'Search tasks, owners, solicitations...'
                  : 'Search Gov milestones, sources...'
              }
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-blue-700"
            />
          </div>

          <select
            value={oppFilter}
            onChange={(e) => setOppFilter(e.target.value)}
            aria-label="Filter by opportunity"
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-700 max-w-[190px] truncate"
          >
            <option value="all">All Opportunities</option>
            {opportunities.map((o) => (
              <option key={o.id} value={o.id}>
                {o.agency} — {o.title}
              </option>
            ))}
          </select>

          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value as LifecycleStage | 'all')}
            aria-label="Filter by stage"
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-700"
          >
            <option value="all">All Stages</option>
            {LIFECYCLE_STAGES.map((s) => (
              <option key={s.id} value={s.id}>
                0{s.order}. {s.label}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'open' | 'all' | 'blocked' | 'completed')
            }
            aria-label="Filter by status"
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-700"
          >
            <option value="open">Open / Upcoming</option>
            {mode === 'activities' && <option value="blocked">Blocked Only</option>}
            <option value="completed">Completed</option>
            <option value="all">All Items</option>
          </select>
        </div>
      </div>

      {/* Inline Add Form */}
      {showAddForm && opportunities.length > 0 && (
        <form
          onSubmit={handleSubmitNew}
          className="bg-white border border-slate-300 rounded-lg p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              {mode === 'activities'
                ? 'New Internal Capture Activity'
                : 'New Government Timeline Milestone'}
            </h3>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-xs text-slate-500 hover:text-slate-900"
            >
              Close
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Opportunity *
              </label>
              <select
                value={activeFormOppId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setNewOppId(nextId);
                  setNewOwner(oppMap.get(nextId)?.captureManager || '');
                  setNewLinkedMsId('');
                }}
                className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md"
              >
                {opportunities.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.solicitationNumber} · {o.agency} — {o.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {mode === 'activities' ? 'Activity Title *' : 'Milestone Title *'}
              </label>
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder={
                  mode === 'activities'
                    ? 'e.g., Price-to-Win Sensitivity Analysis'
                    : 'e.g., Amendment 0003 Issued'
                }
                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {mode === 'activities' ? 'Due Date *' : 'Government Date *'}
              </label>
              <input
                type="date"
                required
                value={newDueDate}
                onChange={(e) => setNewDueDate(e.target.value)}
                className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
              />
            </div>

            {mode === 'activities' ? (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Category
                  </label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as ActivityCategory)}
                    className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md"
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
                    Owner
                  </label>
                  <UserSelect
                    users={users}
                    value={newOwner || oppMap.get(activeFormOppId)?.captureManager || 'Unassigned'}
                    onChange={setNewOwner}
                    ariaLabel="Activity Owner"
                    className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Priority
                  </label>
                  <select
                    value={newPriority}
                    onChange={(e) => setNewPriority(e.target.value as ActivityPriority)}
                    className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md"
                  >
                    <option value="critical">Critical</option>
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>
                <div className="sm:col-span-2 lg:col-span-4">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Anchor to Government Milestone (optional)
                  </label>
                  <select
                    value={newLinkedMsId}
                    onChange={(e) => setNewLinkedMsId(e.target.value)}
                    className="w-full max-w-lg px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md"
                  >
                    <option value="">None</option>
                    {formOppMilestones.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title} ({m.date})
                      </option>
                    ))}
                  </select>
                </div>
              </>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Milestone Type
                  </label>
                  <select
                    value={newMsType}
                    onChange={(e) => setNewMsType(e.target.value as MilestoneType)}
                    className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md"
                  >
                    {Object.entries(MILESTONE_TYPE_LABELS).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Time / Zone
                  </label>
                  <input
                    type="text"
                    value={newMsTime}
                    onChange={(e) => setNewMsTime(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Source Reference
                  </label>
                  <input
                    type="text"
                    value={newMsSource}
                    onChange={(e) => setNewMsSource(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div className="sm:col-span-2 flex items-center">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newMsConfirmed}
                      onChange={(e) => setNewMsConfirmed(e.target.checked)}
                      className="rounded border-slate-300 text-blue-700"
                    />
                    Confirmed Government Date
                  </label>
                </div>
              </>
            )}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800"
            >
              Save
            </button>
          </div>
        </form>
      )}

      {/* Table Content */}
      {mode === 'activities' ? (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          {filteredActivities.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No internal activities match your current filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                    <th className="py-3 pl-5 pr-2 w-10">Done</th>
                    <th className="py-3 px-3">Activity & Linked Gov Milestone</th>
                    <th className="py-3 px-3">Opportunity</th>
                    <th className="py-3 px-3 whitespace-nowrap">Owner / Category</th>
                    <th className="py-3 px-3 whitespace-nowrap">Status</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Due Date</th>
                    <th className="py-3 pl-2 pr-5 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {filteredActivities.map((act) => {
                    const opp = oppMap.get(act.opportunityId);
                    const linkedMs = act.linkedMilestoneId
                      ? msMap.get(act.linkedMilestoneId)
                      : undefined;
                    const isDone = act.status === 'completed';
                    const days = diffDaysFromToday(act.dueDate);
                    const countdown = formatCountdownLabel(days, isDone);

                    return (
                      <tr key={act.id} className={isDone ? 'bg-slate-50/50' : 'hover:bg-slate-50/70'}>
                        <td className="py-3.5 pl-5 pr-2 align-top">
                          <button
                            type="button"
                            onClick={() => onToggleActivity(act.id)}
                            className="mt-0.5 text-slate-400 hover:text-blue-700"
                            aria-label="Toggle activity complete"
                          >
                            {isDone ? (
                              <CheckSquare className="w-4 h-4 text-emerald-600" />
                            ) : (
                              <Square className="w-4 h-4" />
                            )}
                          </button>
                        </td>

                        <td className="py-3.5 px-3 max-w-md align-top">
                          <div
                            className={`font-medium leading-snug ${
                              isDone ? 'line-through text-slate-400' : 'text-slate-900'
                            }`}
                          >
                            {act.title}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                            <span
                              className={
                                act.priority === 'critical'
                                  ? 'text-red-700 font-semibold'
                                  : act.priority === 'high'
                                    ? 'text-amber-700 font-medium'
                                    : 'text-slate-600'
                              }
                            >
                              {act.priority.charAt(0).toUpperCase() + act.priority.slice(1)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{STAGE_MAP[act.stage].label}</span>
                            {linkedMs && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="truncate max-w-[220px]">
                                  Gov target: {linkedMs.title}
                                </span>
                              </>
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 px-3 align-top">
                          {opp && (
                            <button
                              type="button"
                              onClick={() => onSelectOpportunity(opp.id)}
                              className="text-left group"
                            >
                              <div className="text-xs font-semibold text-slate-800 group-hover:text-blue-700 inline-flex items-center gap-1">
                                <span className="truncate max-w-[210px]">{opp.title}</span>
                                <ExternalLink className="w-3 h-3 opacity-0 group-hover:opacity-100 shrink-0" />
                              </div>
                              <div className="text-[11px] font-mono text-slate-500">
                                {opp.agency} · {opp.solicitationNumber}
                              </div>
                            </button>
                          )}
                        </td>

                        <td className="py-3.5 px-3 whitespace-nowrap align-top">
                          <div className="text-xs font-medium text-slate-800">{act.owner}</div>
                          <div className="text-xs text-slate-500">{act.category}</div>
                        </td>

                        <td className="py-3.5 px-3 whitespace-nowrap align-top">
                          <select
                            value={act.status}
                            disabled={!canEdit}
                            onChange={(e) =>
                              canEdit && onSetActivityStatus(act.id, e.target.value as ActivityStatus)
                            }
                            aria-label={`Status for ${act.title}`}
                            className={`text-xs font-medium border border-slate-200 rounded px-2 py-1 bg-white disabled:opacity-75 ${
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
                        </td>

                        <td className="py-3.5 px-3 text-right whitespace-nowrap align-top">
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
                        </td>

                        <td className="py-3.5 pl-2 pr-5 text-right align-top whitespace-nowrap">
                          {canEdit ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onEditActivity(act)}
                                className="p-1 text-slate-400 hover:text-blue-700 rounded hover:bg-blue-50"
                                title="Edit activity"
                                aria-label="Edit activity"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteActivity(act.id)}
                                className="p-1 text-slate-400 hover:text-red-700 rounded hover:bg-red-50"
                                title="Delete activity"
                                aria-label="Delete activity"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        /* Government Milestones Ledger */
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          {filteredMilestones.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No government timeline milestones match your current filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                    <th className="py-3 pl-5 pr-2 w-10">Done</th>
                    <th className="py-3 px-3">Government Milestone & Source</th>
                    <th className="py-3 px-3">Opportunity</th>
                    <th className="py-3 px-3 whitespace-nowrap">Stage / Certainty</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Target Date</th>
                    <th className="py-3 pl-2 pr-5 text-right w-10">Del</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {filteredMilestones.map((ms) => {
                    const opp = oppMap.get(ms.opportunityId);
                    const days = diffDaysFromToday(ms.date);
                    const countdown = formatCountdownLabel(days, ms.completed);

                    return (
                      <tr
                        key={ms.id}
                        className={ms.completed ? 'bg-slate-50/50' : 'hover:bg-slate-50/70'}
                      >
                        <td className="py-3.5 pl-5 pr-2 align-top">
                          <button
                            type="button"
                            onClick={() => onToggleMilestone(ms.id)}
                            className="mt-0.5 text-slate-400 hover:text-blue-700"
                            aria-label="Toggle milestone complete"
                          >
                            {ms.completed ? (
                              <CheckSquare className="w-4 h-4 text-emerald-600" />
                            ) : (
                              <Square className="w-4 h-4" />
                            )}
                          </button>
                        </td>

                        <td className="py-3.5 px-3 max-w-md align-top">
                          <div
                            className={`font-semibold leading-snug ${
                              ms.completed ? 'line-through text-slate-400' : 'text-slate-900'
                            }`}
                          >
                            {ms.title}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                            <span>{MILESTONE_TYPE_LABELS[ms.type]}</span>
                            <span aria-hidden="true">·</span>
                            <span>{ms.sourceReference}</span>
                          </div>
                        </td>

                        <td className="py-3.5 px-3 align-top">
                          {opp && (
                            <button
                              type="button"
                              onClick={() => onSelectOpportunity(opp.id)}
                              className="text-left group"
                            >
                              <div className="text-xs font-semibold text-slate-800 group-hover:text-blue-700 inline-flex items-center gap-1">
                                <span className="truncate max-w-[210px]">{opp.title}</span>
                                <ExternalLink className="w-3 h-3 opacity-0 group-hover:opacity-100 shrink-0" />
                              </div>
                              <div className="text-[11px] font-mono text-slate-500">
                                {opp.agency} · {opp.solicitationNumber}
                              </div>
                            </button>
                          )}
                        </td>

                        <td className="py-3.5 px-3 whitespace-nowrap align-top">
                          <div className={`text-xs font-medium ${STAGE_MAP[ms.stage].accentText}`}>
                            {STAGE_MAP[ms.stage].label}
                          </div>
                          <div className="text-xs text-slate-500">
                            {ms.isConfirmed ? 'Confirmed Gov Date' : 'Forecast Estimate'}
                          </div>
                        </td>

                        <td className="py-3.5 px-3 text-right whitespace-nowrap align-top">
                          <div className="text-xs font-mono tabular-nums font-semibold text-slate-900">
                            {formatShortDate(ms.date)}
                            {ms.time ? ` · ${ms.time}` : ''}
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
                        </td>

                        <td className="py-3.5 pl-2 pr-5 text-right align-top">
                          {canEdit ? (
                            <button
                              type="button"
                              onClick={() => onDeleteMilestone(ms.id)}
                              className="p-1 text-slate-400 hover:text-red-700 rounded hover:bg-red-50"
                              aria-label="Delete milestone"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
