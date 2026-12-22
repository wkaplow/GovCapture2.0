import { CaptureActivity, GovMilestone, Opportunity } from '../types/govcon';

export function toISODate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTodayISO(): string {
  return toISODate(new Date());
}

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDays(iso: string, days: number): string {
  const d = parseISODate(iso);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

export function offsetFromToday(days: number): string {
  return addDays(getTodayISO(), days);
}

export function diffDaysFromToday(iso: string): number {
  const today = parseISODate(getTodayISO());
  const target = parseISODate(iso);
  const diffMs = target.getTime() - today.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

export function formatShortDate(iso: string): string {
  if (!iso) return 'TBD';
  const d = parseISODate(iso);
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatCompactDate(iso: string): string {
  if (!iso) return 'TBD';
  const d = parseISODate(iso);
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function formatMonthYear(year: number, monthIndex: number): string {
  const d = new Date(year, monthIndex, 1);
  return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatCompactCurrency(amount: number): string {
  if (amount >= 1_000_000_000) {
    return `$${(amount / 1_000_000_000).toFixed(2)}B`;
  }
  if (amount >= 1_000_000) {
    return `$${(amount / 1_000_000).toFixed(1)}M`;
  }
  if (amount >= 1_000) {
    return `$${(amount / 1_000).toFixed(0)}K`;
  }
  return `$${amount}`;
}

export function formatCountdownLabel(days: number, completed: boolean): {
  label: string;
  tone: 'completed' | 'overdue' | 'urgent' | 'upcoming';
} {
  if (completed) {
    return { label: 'Completed', tone: 'completed' };
  }
  if (days < 0) {
    return { label: `${Math.abs(days)}d overdue`, tone: 'overdue' };
  }
  if (days === 0) {
    return { label: 'Due today', tone: 'urgent' };
  }
  if (days <= 7) {
    return { label: `In ${days}d`, tone: 'urgent' };
  }
  return { label: `In ${days}d`, tone: 'upcoming' };
}

/**
 * Generates backward-planned internal GovCon capture & proposal activities
 * anchored directly to an opportunity's government-provided timeline milestones.
 * Deduplicates by title + linkedMilestoneId so repeated invocations only add missing workstreams.
 */
export function generateBackwardActivitiesFromMilestones(
  opportunity: Opportunity,
  milestones: GovMilestone[],
  existingActivities: CaptureActivity[]
): Omit<CaptureActivity, 'id'>[] {
  const generated: Omit<CaptureActivity, 'id'>[] = [];

  const exists = (title: string, milestoneId: string) =>
    existingActivities.some(
      (a) =>
        a.opportunityId === opportunity.id &&
        a.linkedMilestoneId === milestoneId &&
        a.title.toLowerCase() === title.toLowerCase()
    );

  const pushIfNew = (item: Omit<CaptureActivity, 'id'>) => {
    if (!item.linkedMilestoneId || !exists(item.title, item.linkedMilestoneId)) {
      generated.push(item);
    }
  };

  for (const ms of milestones) {
    if (ms.completed) continue;

    if (ms.type === 'rfi_due') {
      pushIfNew({
        opportunityId: opportunity.id,
        linkedMilestoneId: ms.id,
        title: 'Draft Capability Statement & Past Performance Matrix',
        stage: 'rfi_response',
        category: 'Capture',
        owner: opportunity.captureManager,
        dueDate: addDays(ms.date, -5),
        priority: 'high',
        status: 'not_started',
        notes: `Backward-planned 5 days ahead of ${ms.title} (${ms.date}).`,
      });
      pushIfNew({
        opportunityId: opportunity.id,
        linkedMilestoneId: ms.id,
        title: 'Executive Review & Final RFI Submission Package',
        stage: 'rfi_response',
        category: 'Compliance',
        owner: opportunity.captureManager,
        dueDate: addDays(ms.date, -1),
        priority: 'critical',
        status: 'not_started',
        notes: `Verify page limits and NAICS alignment prior to ${ms.date}.`,
      });
    }

    if (ms.type === 'draft_comments_due') {
      pushIfNew({
        opportunityId: opportunity.id,
        linkedMilestoneId: ms.id,
        title: 'Analyze Draft Section L/M & Compile Shaping Questions',
        stage: 'draft_rfp',
        category: 'Compliance',
        owner: opportunity.captureManager,
        dueDate: addDays(ms.date, -3),
        priority: 'high',
        status: 'not_started',
        notes: `Identify restrictive clauses or unclear PWS labor mappings before ${ms.date}.`,
      });
    }

    if (ms.type === 'industry_day') {
      pushIfNew({
        opportunityId: opportunity.id,
        linkedMilestoneId: ms.id,
        title: 'Register Attendees & Prepare 1-on-1 Briefing Deck',
        stage: 'industry_day',
        category: 'Capture',
        owner: opportunity.captureManager,
        dueDate: addDays(ms.date, -4),
        priority: 'high',
        status: 'not_started',
        notes: `Finalize attendee roster and talking points before ${ms.title}.`,
      });
      pushIfNew({
        opportunityId: opportunity.id,
        linkedMilestoneId: ms.id,
        title: 'Consolidate Industry Day Intel & Teaming Follow-ups',
        stage: 'industry_day',
        category: 'Teaming',
        owner: opportunity.captureManager,
        dueDate: addDays(ms.date, 2),
        priority: 'medium',
        status: 'not_started',
        notes: 'Capture competitor attendance list and follow up with niche small business partners.',
      });
    }

    if (ms.type === 'qa_deadline') {
      pushIfNew({
        opportunityId: opportunity.id,
        linkedMilestoneId: ms.id,
        title: 'Finalize & Submit Government RFP Questions Matrix',
        stage: 'final_rfp',
        category: 'Compliance',
        owner: opportunity.captureManager,
        dueDate: addDays(ms.date, -1),
        priority: 'critical',
        status: 'not_started',
        notes: `Consolidate technical, pricing, and contractual questions ahead of Q&A cutoff (${ms.date}).`,
      });
    }

    if (ms.type === 'proposal_due') {
      pushIfNew({
        opportunityId: opportunity.id,
        linkedMilestoneId: ms.id,
        title: 'RFP Shred & Compliance Matrix Baseline',
        stage: 'final_rfp',
        category: 'Compliance',
        owner: opportunity.captureManager,
        dueDate: addDays(ms.date, -28),
        priority: 'critical',
        status: 'not_started',
        notes: 'Map every "shall" statement across Sections C, L, and M.',
      });
      pushIfNew({
        opportunityId: opportunity.id,
        linkedMilestoneId: ms.id,
        title: 'Pink Team Review (Annotated Outlines & Win Themes)',
        stage: 'final_rfp',
        category: 'Technical',
        owner: opportunity.captureManager,
        dueDate: addDays(ms.date, -18),
        priority: 'high',
        status: 'not_started',
        notes: `Anchored 18 days prior to final submission (${ms.date}).`,
      });
      pushIfNew({
        opportunityId: opportunity.id,
        linkedMilestoneId: ms.id,
        title: 'Red Team Review (Full Draft Scoring vs. Section M)',
        stage: 'final_rfp',
        category: 'Technical',
        owner: opportunity.captureManager,
        dueDate: addDays(ms.date, -9),
        priority: 'critical',
        status: 'not_started',
        notes: 'Independent evaluators score draft volumes against evaluation criteria.',
      });
      pushIfNew({
        opportunityId: opportunity.id,
        linkedMilestoneId: ms.id,
        title: 'Price-to-Win & Cost Volume Freeze (Gold Team)',
        stage: 'final_rfp',
        category: 'Pricing',
        owner: opportunity.captureManager,
        dueDate: addDays(ms.date, -4),
        priority: 'critical',
        status: 'not_started',
        notes: 'Lock BOE labor hours, wrap rates, and subcontractor pricing.',
      });
      pushIfNew({
        opportunityId: opportunity.id,
        linkedMilestoneId: ms.id,
        title: 'Final Production, SF-33/SF-30 Signatures & Portal Upload',
        stage: 'final_rfp',
        category: 'Contracts / Legal',
        owner: opportunity.captureManager,
        dueDate: addDays(ms.date, -1),
        priority: 'critical',
        status: 'not_started',
        notes: `Upload all volumes 24 hours ahead of ${ms.date} ${ms.time || ''} deadline.`,
      });
    }

    if (ms.type === 'orals_evaluation') {
      pushIfNew({
        opportunityId: opportunity.id,
        linkedMilestoneId: ms.id,
        title: 'Conduct Mock Orals Coaching & Q&A Murder Board',
        stage: 'source_selection',
        category: 'Technical',
        owner: opportunity.captureManager,
        dueDate: addDays(ms.date, -4),
        priority: 'critical',
        status: 'not_started',
        notes: `Rehearse key personnel presentation and technical Q&A prior to ${ms.date}.`,
      });
    }

    if (ms.type === 'protest_deadline') {
      pushIfNew({
        opportunityId: opportunity.id,
        linkedMilestoneId: ms.id,
        title: 'Outside Counsel Debrief Transcript & Protest Grounds Review',
        stage: 'protest',
        category: 'Contracts / Legal',
        owner: opportunity.captureManager,
        dueDate: addDays(ms.date, -2),
        priority: 'critical',
        status: 'not_started',
        notes: `Verify 5-day CICA automatic stay timeliness before ${ms.date}.`,
      });
    }
  }

  return generated;
}
