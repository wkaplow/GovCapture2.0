export type LifecycleStage =
  | 'initial_capture'
  | 'rfi_response'
  | 'draft_rfp'
  | 'industry_day'
  | 'final_rfp'
  | 'rfp_amendments'
  | 'source_selection'
  | 'protest';

export interface StageDefinition {
  id: LifecycleStage;
  label: string;
  shortLabel: string;
  order: number;
  description: string;
  accentText: string;
  accentBar: string;
}

export const LIFECYCLE_STAGES: StageDefinition[] = [
  {
    id: 'initial_capture',
    label: 'Initial Capture',
    shortLabel: 'Capture',
    order: 1,
    description: 'Opportunity identification, customer shaping, Gate 1 review, and early teaming.',
    accentText: 'text-slate-700',
    accentBar: 'bg-slate-600',
  },
  {
    id: 'rfi_response',
    label: 'RFI Response',
    shortLabel: 'RFI',
    order: 2,
    description: 'Sources Sought / Request for Information response and capability statement submission.',
    accentText: 'text-sky-700',
    accentBar: 'bg-sky-600',
  },
  {
    id: 'draft_rfp',
    label: 'Draft RFP',
    shortLabel: 'Draft RFP',
    order: 3,
    description: 'Draft PWS/SOW and Section L/M analysis, government comment submission, and bid/no-bid prep.',
    accentText: 'text-indigo-700',
    accentBar: 'bg-indigo-600',
  },
  {
    id: 'industry_day',
    label: 'Industry Day',
    shortLabel: 'Industry Day',
    order: 4,
    description: 'Pre-solicitation conference, site visits, 1-on-1 agency sessions, and competitor intelligence.',
    accentText: 'text-violet-700',
    accentBar: 'bg-violet-600',
  },
  {
    id: 'final_rfp',
    label: 'Final RFP',
    shortLabel: 'Final RFP',
    order: 5,
    description: 'Formal solicitation release, Q&A submission, Pink/Red/Gold team reviews, and proposal production.',
    accentText: 'text-blue-700',
    accentBar: 'bg-blue-700',
  },
  {
    id: 'rfp_amendments',
    label: 'RFP Amendments',
    shortLabel: 'Amendments',
    order: 6,
    description: 'SF-30 amendment impact assessment, compliance matrix updates, and revised deadline synchronization.',
    accentText: 'text-amber-700',
    accentBar: 'bg-amber-600',
  },
  {
    id: 'source_selection',
    label: 'Source Selection',
    shortLabel: 'Source Sel.',
    order: 7,
    description: 'Proposal evaluation, Oral Presentations, Evaluation Notices (ENs), FPR/BAFO, and award watch.',
    accentText: 'text-emerald-700',
    accentBar: 'bg-emerald-600',
  },
  {
    id: 'protest',
    label: 'Protest',
    shortLabel: 'Protest',
    order: 8,
    description: 'Post-award debriefing, GAO/COFC protest filing or intervention, CICA stay, and corrective action.',
    accentText: 'text-red-700',
    accentBar: 'bg-red-600',
  },
];

export const STAGE_MAP: Record<LifecycleStage, StageDefinition> = LIFECYCLE_STAGES.reduce(
  (acc, stage) => {
    acc[stage.id] = stage;
    return acc;
  },
  {} as Record<LifecycleStage, StageDefinition>
);

export type SetAsideType =
  | 'Full & Open'
  | 'Small Business'
  | '8(a)'
  | 'SDVOSB'
  | 'WOSB'
  | 'HUBZone'
  | 'ECP';

export type ContractorRole = 'Prime Contractor' | 'Sub-Contractor';

export type MilestoneType =
  | 'rfi_release'
  | 'rfi_due'
  | 'draft_rfp_release'
  | 'draft_comments_due'
  | 'industry_day'
  | 'qa_deadline'
  | 'final_rfp_release'
  | 'amendment_issued'
  | 'proposal_due'
  | 'orals_evaluation'
  | 'anticipated_award'
  | 'debrief_deadline'
  | 'protest_deadline'
  | 'other';

export const MILESTONE_TYPE_LABELS: Record<MilestoneType, string> = {
  rfi_release: 'RFI / Sources Sought Release',
  rfi_due: 'RFI Response Due',
  draft_rfp_release: 'Draft RFP Release',
  draft_comments_due: 'Draft RFP Comments Due',
  industry_day: 'Industry Day / Site Visit',
  qa_deadline: 'Government Q&A Cutoff',
  final_rfp_release: 'Final RFP Release',
  amendment_issued: 'RFP Amendment (SF-30)',
  proposal_due: 'Final Proposal Submission',
  orals_evaluation: 'Orals / Source Selection',
  anticipated_award: 'Anticipated Contract Award',
  debrief_deadline: 'Post-Award Debriefing',
  protest_deadline: 'GAO / COFC Protest Window',
  other: 'Government Milestone',
};

export interface GovMilestone {
  id: string;
  opportunityId: string;
  title: string;
  type: MilestoneType;
  stage: LifecycleStage;
  date: string; // YYYY-MM-DD
  time?: string; // e.g. "14:00 EST"
  sourceReference: string; // e.g. "SAM.gov Notice", "Amendment 0002", "Draft RFP Sec. L"
  isConfirmed: boolean; // Confirmed by Gov vs Estimated
  completed: boolean;
  notes?: string;
}

export type ActivityStatus = 'not_started' | 'in_progress' | 'blocked' | 'completed';
export type ActivityPriority = 'critical' | 'high' | 'medium' | 'low';
export type ActivityCategory =
  | 'Capture'
  | 'Technical'
  | 'Pricing'
  | 'Compliance'
  | 'Teaming'
  | 'Contracts / Legal';

export interface CaptureActivity {
  id: string;
  opportunityId: string;
  linkedMilestoneId?: string;
  title: string;
  stage: LifecycleStage;
  category: ActivityCategory;
  owner: string;
  dueDate: string; // YYYY-MM-DD
  priority: ActivityPriority;
  status: ActivityStatus;
  notes?: string;
}

export interface RfpAmendment {
  id: string;
  opportunityId: string;
  amendmentNumber: string; // e.g. "0001", "0002"
  issuedDate: string; // YYYY-MM-DD
  summary: string;
  extendedDeadline: boolean;
  newDueDate?: string; // YYYY-MM-DD
  acknowledged: boolean;
}

export interface Opportunity {
  id: string;
  solicitationNumber: string;
  title: string;
  agency: string;
  subAgency: string;
  stage: LifecycleStage;
  estimatedValue: number; // Calculated USD total value = estimatedValuePerYear * (baseYears + optionYears)
  estimatedValuePerYear: number; // USD per year
  baseYears: number; // Base period years
  optionYears: number; // Option period years
  pWin: number; // 0-100
  contractVehicle: string;
  naicsCode: string;
  setAside: SetAsideType;
  contractorRole: ContractorRole;
  primeContractorName?: string;
  contractType: string; // FFP, T&M, CPFF, Hybrid
  captureManager: string;
  contractingOfficer: string;
  incumbent: string;
  summary: string;
  winThemes: string[];
  updatedAt: string; // YYYY-MM-DD
}

export type CalendarEventKind = 'gov_milestone' | 'internal_activity' | 'amendment';

export interface CalendarEventItem {
  id: string;
  sourceId: string;
  kind: CalendarEventKind;
  opportunityId: string;
  opportunityTitle: string;
  solicitationNumber: string;
  agency: string;
  title: string;
  date: string; // YYYY-MM-DD
  time?: string;
  stage: LifecycleStage;
  subtitle: string;
  completed: boolean;
  priority?: ActivityPriority;
  milestoneType?: MilestoneType;
  isConfirmed?: boolean;
}

export interface WinThemeEntry {
  id: string;
  opportunityId: string;
  hotButton: string;
  discriminator: string;
  quantifiedBenefit: string;
  verifiableProof: string;
  ghostingAngle: string;
}

export interface GovConDatabase {
  opportunities: Opportunity[];
  milestones: GovMilestone[];
  activities: CaptureActivity[];
  amendments: RfpAmendment[];
  winThemeMatrix: WinThemeEntry[];
}

