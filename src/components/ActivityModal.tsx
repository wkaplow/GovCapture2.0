import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import {
  ActivityCategory,
  ActivityPriority,
  ActivityStatus,
  CaptureActivity,
  GovMilestone,
  LIFECYCLE_STAGES,
  LifecycleStage,
  Opportunity,
} from '../types/govcon';
import { SafeUser } from '../types/auth';
import { UserSelect } from './UserSelect';

interface ActivityModalProps {
  isOpen: boolean;
  activity: CaptureActivity | null;
  opportunities: Opportunity[];
  milestones: GovMilestone[];
  users: SafeUser[];
  onClose: () => void;
  onSave: (id: string, updates: Partial<Omit<CaptureActivity, 'id'>>) => void;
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

const STATUS_OPTIONS: { value: ActivityStatus; label: string }[] = [
  { value: 'not_started', label: 'Not Started' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'blocked', label: 'Blocked' },
  { value: 'completed', label: 'Completed' },
];

export const ActivityModal: React.FC<ActivityModalProps> = ({
  isOpen,
  activity,
  opportunities,
  milestones,
  users,
  onClose,
  onSave,
}) => {
  const [opportunityId, setOpportunityId] = useState('');
  const [title, setTitle] = useState('');
  const [stage, setStage] = useState<LifecycleStage>('initial_capture');
  const [category, setCategory] = useState<ActivityCategory>('Capture');
  const [owner, setOwner] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [priority, setPriority] = useState<ActivityPriority>('high');
  const [status, setStatus] = useState<ActivityStatus>('not_started');
  const [linkedMilestoneId, setLinkedMilestoneId] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen || !activity) return;
    setError('');
    setOpportunityId(activity.opportunityId);
    setTitle(activity.title);
    setStage(activity.stage);
    setCategory(activity.category);
    setOwner(activity.owner);
    setDueDate(activity.dueDate);
    setPriority(activity.priority);
    setStatus(activity.status);
    setLinkedMilestoneId(activity.linkedMilestoneId || '');
    setNotes(activity.notes || '');
  }, [isOpen, activity]);

  const oppMilestones = useMemo(
    () =>
      milestones
        .filter((m) => m.opportunityId === opportunityId)
        .sort((a, b) => a.date.localeCompare(b.date)),
    [milestones, opportunityId]
  );

  if (!isOpen || !activity) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !dueDate) {
      setError('Activity title and due date are required.');
      return;
    }

    onSave(activity.id, {
      opportunityId,
      title: title.trim(),
      stage,
      category,
      owner: owner.trim() || 'Unassigned',
      dueDate,
      priority,
      status,
      linkedMilestoneId: linkedMilestoneId || undefined,
      notes: notes.trim() || undefined,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-activity-title"
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white border border-slate-200 rounded-lg shadow-xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 sticky top-0 bg-white z-10">
          <h2 id="edit-activity-title" className="text-lg font-semibold text-slate-900">
            Edit Capture Activity
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-100 transition-colors"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {error && (
            <div className="px-4 py-2.5 text-sm text-red-700 bg-red-50 border border-red-200 rounded-md">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Activity / Deliverable *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Opportunity
              </label>
              <select
                value={opportunityId}
                onChange={(e) => {
                  setOpportunityId(e.target.value);
                  setLinkedMilestoneId('');
                }}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
              >
                {opportunities.map((opp) => (
                  <option key={opp.id} value={opp.id}>
                    {opp.solicitationNumber} · {opp.agency} — {opp.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Lifecycle Stage
              </label>
              <select
                value={stage}
                onChange={(e) => setStage(e.target.value as LifecycleStage)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
              >
                {LIFECYCLE_STAGES.map((s) => (
                  <option key={s.id} value={s.id}>
                    0{s.order}. {s.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Workstream Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ActivityCategory)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Owner
              </label>
              <UserSelect
                users={users}
                value={owner}
                onChange={setOwner}
                ariaLabel="Activity Owner"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Due Date *
              </label>
              <input
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Priority
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as ActivityPriority)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p.charAt(0).toUpperCase() + p.slice(1)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ActivityStatus)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Anchor to Government Milestone
              </label>
              <select
                value={linkedMilestoneId}
                onChange={(e) => setLinkedMilestoneId(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
              >
                <option value="">None (Standalone)</option>
                {oppMilestones.map((ms) => (
                  <option key={ms.id} value={ms.id}>
                    {ms.title} ({ms.date})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Notes & Deliverable Details
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Dependencies, reviewers, page allocations, or action items..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
            >
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
