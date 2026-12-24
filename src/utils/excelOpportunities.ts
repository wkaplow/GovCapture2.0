import * as XLSX from 'xlsx';
import JSZip from 'jszip';
import {
  ContractorRole,
  GovMilestone,
  LIFECYCLE_STAGES,
  LifecycleStage,
  Opportunity,
  SetAsideType,
} from '../types/govcon';
import { SafeUser } from '../types/auth';
import { InitialGovTimeline } from '../components/OpportunityModal';

export interface ExcelColumnSpec {
  key:
    | 'title'
    | 'solicitationNumber'
    | 'agency'
    | 'subAgency'
    | 'stage'
    | 'estimatedValuePerYear'
    | 'baseYears'
    | 'optionYears'
    | 'contractorRole'
    | 'primeContractorName'
    | 'pWin'
    | 'setAside'
    | 'contractVehicle'
    | 'naicsCode'
    | 'contractType'
    | 'captureManager'
    | 'contractingOfficer'
    | 'incumbent'
    | 'rfiDue'
    | 'industryDay'
    | 'finalRfpRelease'
    | 'proposalDue'
    | 'anticipatedAward'
    | 'summary';
  header: string;
  required: string;
  format: string;
  example: string;
  width: number;
  aliases: string[];
}

export const EXCEL_TEMPLATE_COLUMNS: ExcelColumnSpec[] = [
  {
    key: 'title',
    header: 'Opportunity Title *',
    required: 'Required',
    format: 'Text',
    example: 'Enterprise Cloud Security Operations Support',
    width: 38,
    aliases: ['opportunity title', 'title', 'opportunity name', 'opportunity', 'name'],
  },
  {
    key: 'solicitationNumber',
    header: 'Solicitation / Notice #',
    required: 'Optional (defaults to TBR)',
    format: 'Text',
    example: 'W52P1J-27-R-0042',
    width: 24,
    aliases: [
      'solicitation / notice #',
      'solicitation / notice',
      'solicitation number',
      'solicitation #',
      'solicitation',
      'notice #',
      'notice number',
      'rfp #',
      'rfp number',
    ],
  },
  {
    key: 'agency',
    header: 'Agency / Department *',
    required: 'Required',
    format: 'Text',
    example: 'DoD',
    width: 22,
    aliases: ['agency / department', 'agency', 'department', 'customer'],
  },
  {
    key: 'subAgency',
    header: 'Bureau / Sub-Agency',
    required: 'Optional',
    format: 'Text',
    example: 'DISA',
    width: 22,
    aliases: ['bureau / sub-agency', 'sub-agency', 'sub agency', 'bureau', 'command'],
  },
  {
    key: 'stage',
    header: 'Lifecycle Stage',
    required: 'Optional (defaults to Initial Capture)',
    format:
      'Initial Capture | RFI Response | Draft RFP | Industry Day | Final RFP | RFP Amendments | Source Selection | Protest',
    example: 'Initial Capture',
    width: 20,
    aliases: ['lifecycle stage', 'stage', 'capture stage', 'phase'],
  },
  {
    key: 'estimatedValuePerYear',
    header: 'Estimated Value Per Year (USD)',
    required: 'Optional',
    format: 'Number (USD per year, e.g., 5000000)',
    example: '5000000',
    width: 28,
    aliases: [
      'estimated value per year (usd)',
      'estimated value per year',
      'annual value',
      'value per year',
      'est value per year',
      'annual value (usd)',
    ],
  },
  {
    key: 'baseYears',
    header: 'Base Years',
    required: 'Optional',
    format: 'Number (e.g., 1)',
    example: '1',
    width: 14,
    aliases: ['base years', 'base period', 'base'],
  },
  {
    key: 'optionYears',
    header: 'Option Years',
    required: 'Optional',
    format: 'Number (e.g., 4)',
    example: '4',
    width: 14,
    aliases: ['option years', 'option period', 'options'],
  },
  {
    key: 'contractorRole',
    header: 'Pursuit Role',
    required: 'Optional (defaults to Prime Contractor)',
    format: 'Prime Contractor | Sub-Contractor',
    example: 'Prime Contractor',
    width: 20,
    aliases: ['pursuit role', 'contractor role', 'role', 'prime / sub'],
  },
  {
    key: 'primeContractorName',
    header: 'Prime Contractor Name',
    required: 'Required if Sub-Contractor',
    format: 'Text',
    example: 'Lockheed Martin',
    width: 24,
    aliases: ['prime contractor name', 'prime contractor', 'prime name', 'prime'],
  },
  {
    key: 'pWin',
    header: 'Probability of Win (pWin %)',
    required: 'Optional',
    format: 'Whole number 0-100 (e.g., 40)',
    example: '40',
    width: 24,
    aliases: [
      'probability of win (pwin %)',
      'probability of win',
      'pwin %',
      'pwin',
      'pwin (%)',
      'win probability',
    ],
  },
  {
    key: 'setAside',
    header: 'Set-Aside',
    required: 'Optional (defaults to Full & Open)',
    format: 'Full & Open | Small Business | 8(a) | SDVOSB | WOSB | HUBZone | ECP',
    example: 'Full & Open',
    width: 18,
    aliases: ['set-aside', 'set aside', 'setaside', 'socioeconomic'],
  },
  {
    key: 'contractVehicle',
    header: 'Contract Vehicle',
    required: 'Optional',
    format: 'Text',
    example: 'Alliant 3',
    width: 22,
    aliases: ['contract vehicle', 'vehicle', 'acquisition vehicle'],
  },
  {
    key: 'naicsCode',
    header: 'NAICS Code',
    required: 'Optional',
    format: '6-digit code (e.g., 541512)',
    example: '541512',
    width: 14,
    aliases: ['naics code', 'naics'],
  },
  {
    key: 'contractType',
    header: 'Contract Type',
    required: 'Optional (defaults to Firm-Fixed-Price (FFP))',
    format: 'Full name or code (e.g., Firm-Fixed-Price (FFP), FFP, T&M, CPFF, IDIQ)',
    example: 'Firm-Fixed-Price (FFP)',
    width: 28,
    aliases: ['contract type', 'pricing type'],
  },
  {
    key: 'captureManager',
    header: 'Capture Manager',
    required: 'Optional',
    format: 'Full Name',
    example: 'Alex Morgan',
    width: 22,
    aliases: ['capture manager', 'capture lead', 'owner', 'bd lead'],
  },
  {
    key: 'contractingOfficer',
    header: 'Contracting Officer',
    required: 'Optional',
    format: 'Text',
    example: 'Jane Smith / ACC-APG',
    width: 24,
    aliases: ['contracting officer', 'co', 'ko', 'contract specialist'],
  },
  {
    key: 'incumbent',
    header: 'Incumbent Contractor',
    required: 'Optional',
    format: 'Text',
    example: 'Booz Allen Hamilton',
    width: 24,
    aliases: ['incumbent contractor', 'incumbent'],
  },
  {
    key: 'rfiDue',
    header: 'RFI Due Date',
    required: 'Optional',
    format: 'YYYY-MM-DD',
    example: '2026-06-15',
    width: 16,
    aliases: ['rfi due date', 'rfi due', 'sources sought due'],
  },
  {
    key: 'industryDay',
    header: 'Industry Day Date',
    required: 'Optional',
    format: 'YYYY-MM-DD',
    example: '2026-07-10',
    width: 18,
    aliases: ['industry day date', 'industry day'],
  },
  {
    key: 'finalRfpRelease',
    header: 'Final RFP Date',
    required: 'Optional',
    format: 'YYYY-MM-DD',
    example: '2026-08-20',
    width: 16,
    aliases: ['final rfp date', 'final rfp', 'final rfp release', 'rfp release date'],
  },
  {
    key: 'proposalDue',
    header: 'Proposal Due Date',
    required: 'Optional',
    format: 'YYYY-MM-DD',
    example: '2026-10-01',
    width: 18,
    aliases: ['proposal due date', 'proposal due', 'submission due date'],
  },
  {
    key: 'anticipatedAward',
    header: 'Estimated Award Date',
    required: 'Optional',
    format: 'YYYY-MM-DD',
    example: '2027-01-15',
    width: 20,
    aliases: [
      'estimated award date',
      'est. award',
      'est award',
      'anticipated award',
      'anticipated award date',
      'award date',
    ],
  },
  {
    key: 'summary',
    header: 'Requirement Summary',
    required: 'Optional',
    format: 'Text',
    example: 'Scope, technical environment, and acquisition posture',
    width: 44,
    aliases: ['requirement summary', 'summary', 'description', 'scope'],
  },
];

const SET_ASIDE_OPTIONS: SetAsideType[] = [
  'Full & Open',
  'Small Business',
  '8(a)',
  'SDVOSB',
  'WOSB',
  'HUBZone',
  'ECP',
];

const CONTRACTOR_ROLE_OPTIONS: ContractorRole[] = [
  'Prime Contractor',
  'Sub-Contractor',
];

const SET_ASIDE_LOOKUP: Record<string, SetAsideType> = {
  'full & open': 'Full & Open',
  'full and open': 'Full & Open',
  unrestricted: 'Full & Open',
  'small business': 'Small Business',
  sb: 'Small Business',
  '8(a)': '8(a)',
  '8a': '8(a)',
  sdvosb: 'SDVOSB',
  wosb: 'WOSB',
  hubzone: 'HUBZone',
  ecp: 'ECP',
};

const CONTRACT_TYPE_OPTIONS: string[] = [
  'Firm-Fixed-Price (FFP)',
  'Fixed-Price with Economic Price Adjustment (FPEPA)',
  'Fixed-Price Incentive (FPI)',
  'Fixed-Price Contracts with Award Fees (FFP AF)',
  'Firm-Fixed-Price, Level-of-Effort Term (FFP LOE)',
  'Cost-Plus-Fixed-Fee (CPFF)',
  'Cost-Plus-Incentive-Fee (CPIF)',
  'Cost-Plus-Award-Fee (CPAF)',
  'Time-and-Materials (T&M)',
  'Labor-Hour (LH)',
  'Letter Contract',
  'Indefinite-Delivery, Indefinite-Quantity (IDIQ)',
  'Blanket Purchase Agreement (BPA)',
  'Basic Ordering Agreement (BOA)',
  'Governmentwide Acquisition Contract (GWAC)',
  'Multiple-Award Schedule (MAS / GSA Schedule)',
  'Other Transaction Agreement (OTA)',
  'Other',
];

const CONTRACT_TYPE_LOOKUP: Record<string, string> = {
  ffp: 'Firm-Fixed-Price (FFP)',
  fpepa: 'Fixed-Price with Economic Price Adjustment (FPEPA)',
  fpi: 'Fixed-Price Incentive (FPI)',
  'ffp af': 'Fixed-Price Contracts with Award Fees (FFP AF)',
  'ffp loe': 'Firm-Fixed-Price, Level-of-Effort Term (FFP LOE)',
  cpff: 'Cost-Plus-Fixed-Fee (CPFF)',
  cpif: 'Cost-Plus-Incentive-Fee (CPIF)',
  cpaf: 'Cost-Plus-Award-Fee (CPAF)',
  't&m': 'Time-and-Materials (T&M)',
  tm: 'Time-and-Materials (T&M)',
  lh: 'Labor-Hour (LH)',
  idiq: 'Indefinite-Delivery, Indefinite-Quantity (IDIQ)',
  bpa: 'Blanket Purchase Agreement (BPA)',
  boa: 'Basic Ordering Agreement (BOA)',
  gwac: 'Governmentwide Acquisition Contract (GWAC)',
  mas: 'Multiple-Award Schedule (MAS / GSA Schedule)',
  'gsa schedule': 'Multiple-Award Schedule (MAS / GSA Schedule)',
  'gsa mas': 'Multiple-Award Schedule (MAS / GSA Schedule)',
  ota: 'Other Transaction Agreement (OTA)',
};

for (const opt of CONTRACT_TYPE_OPTIONS) {
  CONTRACT_TYPE_LOOKUP[opt.toLowerCase()] = opt;
}

const PLACEHOLDER_SOLICITATIONS = new Set([
  '',
  'tbr',
  'tbd',
  'n/a',
  'na',
  'none',
  'pending',
  'unknown',
  '-',
]);

export type DuplicateMatchReason =
  | 'Matched Solicitation # & Title'
  | 'Matched Solicitation #'
  | 'Matched Title & Agency'
  | 'Matched Opportunity Title';

export type RowIngestAction = 'add' | 'replace' | 'ignore';

export interface ParsedExcelOpportunityRow {
  rowNumber: number; // 1-based Excel row number
  status: 'new' | 'duplicate' | 'invalid';
  action: RowIngestAction;
  opportunity: Omit<Opportunity, 'id' | 'updatedAt'>;
  initialTimeline: InitialGovTimeline;
  matchedOpportunity?: Opportunity;
  matchReason?: DuplicateMatchReason;
  errors: string[];
  warnings: string[];
}

export interface ExcelIngestParseResult {
  ok: boolean;
  error?: string;
  sheetName?: string;
  rows: ParsedExcelOpportunityRow[];
}

function normalizeHeader(raw: string): string {
  return raw
    .replace(/\*/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function normalizeKey(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().toLowerCase();
}

function isPlaceholderSolicitation(raw: string): boolean {
  return PLACEHOLDER_SOLICITATIONS.has(normalizeKey(raw));
}

function pad2(num: number): string {
  return String(num).padStart(2, '0');
}

function parseExcelDateCell(cell: XLSX.CellObject | undefined): {
  iso?: string;
  invalidRaw?: string;
} {
  if (!cell || cell.v === undefined || cell.v === null || cell.v === '') {
    return {};
  }

  if (typeof cell.v === 'number' && Number.isFinite(cell.v)) {
    const parsed = XLSX.SSF.parse_date_code(cell.v);
    if (parsed && parsed.y >= 1900 && parsed.y <= 2200) {
      return { iso: `${parsed.y}-${pad2(parsed.m)}-${pad2(parsed.d)}` };
    }
    return { invalidRaw: String(cell.v) };
  }

  if (cell.v instanceof Date && !Number.isNaN(cell.v.getTime())) {
    const y = cell.v.getUTCFullYear();
    const m = cell.v.getUTCMonth() + 1;
    const d = cell.v.getUTCDate();
    return { iso: `${y}-${pad2(m)}-${pad2(d)}` };
  }

  const text = String(cell.w ?? cell.v).trim();
  if (!text) return {};

  // YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return { iso: `${y}-${pad2(m)}-${pad2(d)}` };
    }
  }

  // MM/DD/YYYY or MM-DD-YYYY or MM/DD/YY
  const usMatch = text.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/);
  if (usMatch) {
    const m = Number(usMatch[1]);
    const d = Number(usMatch[2]);
    let y = Number(usMatch[3]);
    if (y < 100) y += 2000;
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 1900 && y <= 2200) {
      return { iso: `${y}-${pad2(m)}-${pad2(d)}` };
    }
  }

  const parsedTs = Date.parse(text);
  if (!Number.isNaN(parsedTs)) {
    const dt = new Date(parsedTs);
    return {
      iso: `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`,
    };
  }

  return { invalidRaw: text };
}

function getCellText(cell: XLSX.CellObject | undefined): string {
  if (!cell || cell.v === undefined || cell.v === null) return '';
  if (typeof cell.v === 'string') return cell.v.trim();
  if (typeof cell.v === 'number') return String(cell.v).trim();
  if (typeof cell.v === 'boolean') return cell.v ? 'true' : 'false';
  return String(cell.w ?? cell.v).trim();
}

function parseNumericCell(cell: XLSX.CellObject | undefined): {
  value: number;
  isEmpty: boolean;
  invalidRaw?: string;
} {
  if (!cell || cell.v === undefined || cell.v === null || cell.v === '') {
    return { value: 0, isEmpty: true };
  }
  if (typeof cell.v === 'number' && Number.isFinite(cell.v)) {
    return { value: Math.max(0, cell.v), isEmpty: false };
  }
  const raw = String(cell.w ?? cell.v).trim();
  if (!raw) return { value: 0, isEmpty: true };
  const cleaned = raw.replace(/[$,\s%]/g, '');
  const num = Number(cleaned);
  if (!Number.isFinite(num)) {
    return { value: 0, isEmpty: false, invalidRaw: raw };
  }
  return { value: Math.max(0, num), isEmpty: false };
}

function parsePWinCell(cell: XLSX.CellObject | undefined): {
  value: number;
  invalidRaw?: string;
} {
  if (!cell || cell.v === undefined || cell.v === null || cell.v === '') {
    return { value: 0 };
  }
  const formatStr = typeof cell.z === 'string' ? cell.z : '';
  const formattedText = typeof cell.w === 'string' ? cell.w : '';
  if (typeof cell.v === 'number' && Number.isFinite(cell.v)) {
    const isPercentFormatted = formatStr.includes('%') || formattedText.includes('%');
    const scaled = isPercentFormatted && cell.v >= 0 && cell.v <= 1 ? cell.v * 100 : cell.v;
    return { value: Math.min(100, Math.max(0, Math.round(scaled))) };
  }
  const raw = String(cell.w ?? cell.v).trim();
  if (!raw) return { value: 0 };
  const cleaned = raw.replace(/[%\s]/g, '');
  const num = Number(cleaned);
  if (!Number.isFinite(num)) {
    return { value: 0, invalidRaw: raw };
  }
  return { value: Math.min(100, Math.max(0, Math.round(num))) };
}

function parseStage(raw: string): { stage: LifecycleStage; unrecognized?: boolean } {
  const cleaned = normalizeKey(raw).replace(/^\d+\.\s*/, '');
  if (!cleaned) return { stage: 'initial_capture' };

  for (const s of LIFECYCLE_STAGES) {
    if (
      cleaned === s.id.toLowerCase() ||
      cleaned === s.label.toLowerCase() ||
      cleaned === s.shortLabel.toLowerCase() ||
      cleaned.replace(/[\s-]+/g, '_') === s.id
    ) {
      return { stage: s.id };
    }
  }
  return { stage: 'initial_capture', unrecognized: true };
}

function parseSetAside(raw: string): { setAside: SetAsideType; unrecognized?: boolean } {
  const cleaned = normalizeKey(raw);
  if (!cleaned) return { setAside: 'Full & Open' };
  const found = SET_ASIDE_LOOKUP[cleaned];
  if (found) return { setAside: found };
  return { setAside: 'Full & Open', unrecognized: true };
}

function parseContractorRole(raw: string): {
  role: ContractorRole;
  unrecognized?: boolean;
} {
  const cleaned = normalizeKey(raw);
  if (!cleaned) return { role: 'Prime Contractor' };
  if (cleaned === 'prime contractor' || cleaned === 'prime') {
    return { role: 'Prime Contractor' };
  }
  if (
    cleaned === 'sub-contractor' ||
    cleaned === 'subcontractor' ||
    cleaned === 'sub contractor' ||
    cleaned === 'sub'
  ) {
    return { role: 'Sub-Contractor' };
  }
  return { role: 'Prime Contractor', unrecognized: true };
}

function parseContractType(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return CONTRACT_TYPE_OPTIONS[0];
  return CONTRACT_TYPE_LOOKUP[trimmed.toLowerCase()] || trimmed;
}

function matchExistingOpportunity(
  incoming: { title: string; agency: string; solicitationNumber: string },
  existing: Opportunity[]
): { matched?: Opportunity; reason?: DuplicateMatchReason } {
  const inSol = normalizeKey(incoming.solicitationNumber);
  const inTitle = normalizeKey(incoming.title);
  const inAgency = normalizeKey(incoming.agency);

  if (!isPlaceholderSolicitation(inSol)) {
    const solMatch = existing.find(
      (opp) => !isPlaceholderSolicitation(opp.solicitationNumber) && normalizeKey(opp.solicitationNumber) === inSol
    );
    if (solMatch) {
      const sameTitle = normalizeKey(solMatch.title) === inTitle;
      return {
        matched: solMatch,
        reason: sameTitle ? 'Matched Solicitation # & Title' : 'Matched Solicitation #',
      };
    }
  }

  if (inTitle && inAgency) {
    const titleAgencyMatch = existing.find(
      (opp) => normalizeKey(opp.title) === inTitle && normalizeKey(opp.agency) === inAgency
    );
    if (titleAgencyMatch) {
      return { matched: titleAgencyMatch, reason: 'Matched Title & Agency' };
    }
  }

  if (inTitle) {
    const titleMatch = existing.find((opp) => normalizeKey(opp.title) === inTitle);
    if (titleMatch) {
      return { matched: titleMatch, reason: 'Matched Opportunity Title' };
    }
  }

  return {};
}

export function buildInitialMilestonesFromTimeline(
  timeline?: InitialGovTimeline
): Omit<GovMilestone, 'id' | 'opportunityId'>[] {
  const milestones: Omit<GovMilestone, 'id' | 'opportunityId'>[] = [];
  if (!timeline) return milestones;

  if (timeline.rfiDue) {
    milestones.push({
      title: 'RFI / Capability Statement Due',
      type: 'rfi_due',
      stage: 'rfi_response',
      date: timeline.rfiDue,
      sourceReference: 'Initial Gov Timeline',
      isConfirmed: true,
      completed: false,
    });
  }
  if (timeline.industryDay) {
    milestones.push({
      title: 'Pre-Solicitation Industry Day',
      type: 'industry_day',
      stage: 'industry_day',
      date: timeline.industryDay,
      sourceReference: 'Initial Gov Timeline',
      isConfirmed: true,
      completed: false,
    });
  }
  if (timeline.finalRfpRelease) {
    milestones.push({
      title: 'Final RFP Release',
      type: 'final_rfp_release',
      stage: 'final_rfp',
      date: timeline.finalRfpRelease,
      sourceReference: 'Initial Gov Timeline',
      isConfirmed: false,
      completed: false,
    });
  }
  if (timeline.proposalDue) {
    milestones.push({
      title: 'Final Proposal Submission Due',
      type: 'proposal_due',
      stage: 'final_rfp',
      date: timeline.proposalDue,
      time: '14:00 EST',
      sourceReference: 'Initial Gov Timeline',
      isConfirmed: true,
      completed: false,
    });
  }
  if (timeline.anticipatedAward) {
    milestones.push({
      title: 'Anticipated Contract Award',
      type: 'anticipated_award',
      stage: 'source_selection',
      date: timeline.anticipatedAward,
      sourceReference: 'Acquisition Forecast',
      isConfirmed: false,
      completed: false,
    });
  }
  return milestones;
}

function escapeXmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

interface ExcelDropdownSpec {
  columnKey: ExcelColumnSpec['key'];
  listHeader: string;
  values: string[];
  errorStyle: 'stop' | 'warning';
  promptTitle: string;
  prompt: string;
  errorTitle: string;
  error: string;
}

const DROPDOWN_MAX_ROW = 500;

interface ExcelDateSpec {
  columnKey: ExcelColumnSpec['key'];
  promptTitle: string;
}

const DATE_COLUMN_SPECS: ExcelDateSpec[] = [
  { columnKey: 'rfiDue', promptTitle: 'RFI Due Date' },
  { columnKey: 'industryDay', promptTitle: 'Industry Day Date' },
  { columnKey: 'finalRfpRelease', promptTitle: 'Final RFP Date' },
  { columnKey: 'proposalDue', promptTitle: 'Proposal Due Date' },
  { columnKey: 'anticipatedAward', promptTitle: 'Estimated Award Date' },
];

const DATE_NUM_FMT_ID = 164;

function generateRollingDateOptions(): string[] {
  const dates: string[] = [];
  const start = new Date();
  start.setHours(12, 0, 0, 0);
  start.setDate(start.getDate() - 30);

  const end = new Date();
  end.setHours(12, 0, 0, 0);
  end.setFullYear(end.getFullYear() + 4);

  const cursor = new Date(start.getTime());
  while (cursor <= end) {
    const y = cursor.getFullYear();
    const m = pad2(cursor.getMonth() + 1);
    const d = pad2(cursor.getDate());
    dates.push(`${y}-${m}-${d}`);
    cursor.setDate(cursor.getDate() + 1);
  }
  return dates;
}

function addIsoDateStyleToStylesXml(stylesXml: string): {
  updatedXml: string;
  dateStyleIndex: number;
} {
  let updated = stylesXml;

  // Add custom ISO yyyy-mm-dd number format (id 164)
  if (!updated.includes(`numFmtId="${DATE_NUM_FMT_ID}"`)) {
    if (updated.includes('<numFmts ')) {
      updated = updated.replace(
        /<numFmts count="(\d+)">/,
        (_m, countStr) => `<numFmts count="${Number(countStr) + 1}">`
      );
      updated = updated.replace(
        '</numFmts>',
        `<numFmt numFmtId="${DATE_NUM_FMT_ID}" formatCode="yyyy-mm-dd"/></numFmts>`
      );
    } else {
      updated = updated.replace(
        '<fonts ',
        `<numFmts count="1"><numFmt numFmtId="${DATE_NUM_FMT_ID}" formatCode="yyyy-mm-dd"/></numFmts><fonts `
      );
    }
  }

  // Append a cellXf using numFmtId="164" and record its 0-based index
  let dateStyleIndex = 1;
  updated = updated.replace(/<cellXfs count="(\d+)">/, (_m, countStr) => {
    const existingCount = Number(countStr);
    dateStyleIndex = existingCount;
    return `<cellXfs count="${existingCount + 1}">`;
  });
  updated = updated.replace(
    '</cellXfs>',
    `<xf numFmtId="${DATE_NUM_FMT_ID}" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs>`
  );

  return { updatedXml: updated, dateStyleIndex };
}

function injectWorksheetDropdownsDatesAndFreeze(
  sheetXml: string,
  validationsXml: string,
  dateColNumbers1Based: number[],
  dateStyleIndex: number
): string {
  let updated = sheetXml;

  // Freeze top header row on the Opportunities worksheet
  if (updated.includes('<sheetViews><sheetView workbookViewId="0"/></sheetViews>')) {
    updated = updated.replace(
      '<sheetViews><sheetView workbookViewId="0"/></sheetViews>',
      '<sheetViews><sheetView tabSelected="1" workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
    );
  }

  // Apply ISO Date style to each date column so cells format cleanly as YYYY-MM-DD,
  // while keeping Row 1 header cells explicitly on default style s="0"
  for (const colNum of dateColNumbers1Based) {
    const colTagRegex = new RegExp(`<col min="${colNum}" max="${colNum}"([^/>]*)/>`);
    updated = updated.replace(colTagRegex, (match, attrs) => {
      if (/\bstyle="/.test(attrs)) return match;
      return `<col min="${colNum}" max="${colNum}"${attrs} style="${dateStyleIndex}"/>`;
    });

    const colLetter = XLSX.utils.encode_col(colNum - 1);
    const headerCellRegex = new RegExp(`<c r="${colLetter}1"(?![^>]*\\bs=")`);
    updated = updated.replace(headerCellRegex, `<c r="${colLetter}1" s="0"`);
  }

  // Insert <dataValidations> in ECMA-376 schema order:
  // after autoFilter/mergeCells/conditionalFormatting and before hyperlinks/printOptions/pageMargins/ignoredErrors/extLst
  const insertionPattern =
    /<(hyperlinks|printOptions|pageMargins|pageSetup|headerFooter|rowBreaks|colBreaks|ignoredErrors|drawing|extLst)\b|<\/worksheet>/;
  const match = insertionPattern.exec(updated);
  if (match && match.index !== undefined) {
    updated =
      updated.slice(0, match.index) +
      validationsXml +
      updated.slice(match.index);
  }

  return updated;
}

export async function downloadOpportunityExcelTemplate(
  users: SafeUser[] = []
): Promise<string> {
  const workbook = XLSX.utils.book_new();

  // Sheet 1: Opportunities (clean headers ready for row-by-row entry starting at Row 2)
  const headers = EXCEL_TEMPLATE_COLUMNS.map((col) => col.header);
  const opportunitySheet = XLSX.utils.aoa_to_sheet([headers]);
  opportunitySheet['!cols'] = EXCEL_TEMPLATE_COLUMNS.map((col) => ({ wch: col.width }));
  const lastColLetter = XLSX.utils.encode_col(EXCEL_TEMPLATE_COLUMNS.length - 1);
  opportunitySheet['!autofilter'] = { ref: `A1:${lastColLetter}1` };

  XLSX.utils.book_append_sheet(workbook, opportunitySheet, 'Opportunities');

  // Build dropdown definitions for every capture field that has defined dropdown options
  const activeUserNames = Array.from(
    new Set(
      users
        .filter((u) => u.active && u.name.trim())
        .map((u) => u.name.trim())
    )
  ).sort((a, b) => a.localeCompare(b));
  const captureManagerOptions = activeUserNames.includes('Unassigned')
    ? activeUserNames
    : [...activeUserNames, 'Unassigned'];

  const dropdownSpecs: ExcelDropdownSpec[] = [
    {
      columnKey: 'stage',
      listHeader: 'Lifecycle Stages',
      values: LIFECYCLE_STAGES.map((s) => s.label),
      errorStyle: 'stop',
      promptTitle: 'Lifecycle Stage',
      prompt: 'Select a capture lifecycle stage from the dropdown list.',
      errorTitle: 'Invalid Lifecycle Stage',
      error: 'Please select one of the defined lifecycle stages from the dropdown list.',
    },
    {
      columnKey: 'contractorRole',
      listHeader: 'Pursuit Roles',
      values: CONTRACTOR_ROLE_OPTIONS,
      errorStyle: 'stop',
      promptTitle: 'Pursuit Role',
      prompt: 'Select Prime Contractor or Sub-Contractor.',
      errorTitle: 'Invalid Pursuit Role',
      error: 'Please select Prime Contractor or Sub-Contractor from the dropdown list.',
    },
    {
      columnKey: 'setAside',
      listHeader: 'Set-Aside Types',
      values: SET_ASIDE_OPTIONS,
      errorStyle: 'stop',
      promptTitle: 'Set-Aside',
      prompt: 'Select a set-aside designation from the dropdown list.',
      errorTitle: 'Invalid Set-Aside',
      error: 'Please select one of the defined set-aside types from the dropdown list.',
    },
    {
      columnKey: 'contractType',
      listHeader: 'Contract Types',
      values: CONTRACT_TYPE_OPTIONS,
      errorStyle: 'warning',
      promptTitle: 'Contract Type',
      prompt: 'Select a contract type from the dropdown list.',
      errorTitle: 'Unlisted Contract Type',
      error: 'Choose a standard contract type from the dropdown, or confirm to keep a custom entry.',
    },
    {
      columnKey: 'captureManager',
      listHeader: 'Capture Managers',
      values: captureManagerOptions,
      errorStyle: 'warning',
      promptTitle: 'Capture Manager',
      prompt: 'Select a workspace Capture Manager from the dropdown or enter a name.',
      errorTitle: 'Unlisted Capture Manager',
      error: 'This name is not in the current user list. Confirm to keep it anyway.',
    },
  ];

  const dropdownKeySet = new Set(dropdownSpecs.map((d) => d.columnKey));
  const dateKeySet = new Set(DATE_COLUMN_SPECS.map((d) => d.columnKey));

  // Sheet 2: Field Guide (field definitions, allowed values, dropdown/date indicator, and sample entries)
  const guideRows: string[][] = [
    [
      'Column Header',
      'Requirement',
      'Input Type',
      'Accepted Format / Allowed Values',
      'Example Entry',
    ],
    ...EXCEL_TEMPLATE_COLUMNS.map((col) => [
      col.header,
      col.required,
      dropdownKeySet.has(col.key)
        ? 'Excel Dropdown'
        : dateKeySet.has(col.key)
          ? 'Date Dropdown (YYYY-MM-DD)'
          : 'Manual Entry',
      col.format,
      col.example,
    ]),
  ];
  const guideSheet = XLSX.utils.aoa_to_sheet(guideRows);
  guideSheet['!cols'] = [{ wch: 30 }, { wch: 30 }, { wch: 26 }, { wch: 62 }, { wch: 44 }];
  XLSX.utils.book_append_sheet(workbook, guideSheet, 'Field Guide');

  // Sheet 3: Lists (hidden reference sheet backing all dropdowns + rolling YYYY-MM-DD date list)
  const rollingDateOptions = generateRollingDateOptions();
  const listColumns: { header: string; values: string[] }[] = [
    ...dropdownSpecs.map((d) => ({ header: d.listHeader, values: d.values })),
    { header: 'Dates (YYYY-MM-DD)', values: rollingDateOptions },
  ];
  const dateListColIdx = listColumns.length - 1;

  const maxListLen = Math.max(...listColumns.map((col) => col.values.length), 1);
  const listsAoa: string[][] = [listColumns.map((col) => col.header)];
  for (let i = 0; i < maxListLen; i++) {
    listsAoa.push(listColumns.map((col) => col.values[i] ?? ''));
  }
  const listsSheet = XLSX.utils.aoa_to_sheet(listsAoa);
  listsSheet['!cols'] = listColumns.map((col) => ({
    wch: col.header.startsWith('Dates') ? 18 : 36,
  }));
  XLSX.utils.book_append_sheet(workbook, listsSheet, 'Lists');

  // Keep Opportunities & Field Guide visible, hide the Lists backing sheet
  workbook.Workbook = {
    Sheets: [{ Hidden: 0 }, { Hidden: 0 }, { Hidden: 1 }],
  };

  // Build OOXML <dataValidations> for dropdown lists and clickable date dropdown selectors
  const validationNodes: string[] = [];
  dropdownSpecs.forEach((spec, listColIdx) => {
    const oppColIdx = EXCEL_TEMPLATE_COLUMNS.findIndex((c) => c.key === spec.columnKey);
    if (oppColIdx < 0 || spec.values.length === 0) return;

    const targetCol = XLSX.utils.encode_col(oppColIdx);
    const listCol = XLSX.utils.encode_col(listColIdx);
    const endRow = spec.values.length + 1;
    const sqref = `${targetCol}2:${targetCol}${DROPDOWN_MAX_ROW}`;
    const formula = `Lists!$${listCol}$2:$${listCol}$${endRow}`;

    // Note: In ECMA-376, omitting showDropDown displays the dropdown arrow in Excel.
    validationNodes.push(
      `<dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" errorStyle="${spec.errorStyle}" promptTitle="${escapeXmlAttr(spec.promptTitle)}" prompt="${escapeXmlAttr(spec.prompt)}" errorTitle="${escapeXmlAttr(spec.errorTitle)}" error="${escapeXmlAttr(spec.error)}" sqref="${sqref}"><formula1>${formula}</formula1></dataValidation>`
    );
  });

  const dateColNumbers1Based: number[] = [];
  const dateListColLetter = XLSX.utils.encode_col(dateListColIdx);
  const dateListEndRow = rollingDateOptions.length + 1;
  const dateListFormula = `Lists!$${dateListColLetter}$2:$${dateListColLetter}$${dateListEndRow}`;

  DATE_COLUMN_SPECS.forEach((spec) => {
    const oppColIdx = EXCEL_TEMPLATE_COLUMNS.findIndex((c) => c.key === spec.columnKey);
    if (oppColIdx < 0) return;

    dateColNumbers1Based.push(oppColIdx + 1);
    const targetCol = XLSX.utils.encode_col(oppColIdx);
    const sqref = `${targetCol}2:${targetCol}${DROPDOWN_MAX_ROW}`;

    validationNodes.push(
      `<dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" errorStyle="warning" promptTitle="${escapeXmlAttr(spec.promptTitle)}" prompt="${escapeXmlAttr('Select a date from the dropdown or type YYYY-MM-DD (type YYYY-MM to filter in Excel 365).')}" errorTitle="${escapeXmlAttr('Custom Date')}" error="${escapeXmlAttr('This date is outside the dropdown range. Confirm to keep it if it is a valid YYYY-MM-DD date.')}" sqref="${sqref}"><formula1>${dateListFormula}</formula1></dataValidation>`
    );
  });

  const validationsXml = `<dataValidations count="${validationNodes.length}">${validationNodes.join('')}</dataValidations>`;

  // Generate base .xlsx in memory, patch styles.xml + sheet1.xml with date formats, date validation, dropdowns & frozen header
  const rawBuffer = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  const zip = await JSZip.loadAsync(rawBuffer);

  let dateStyleIndex = 1;
  const stylesFile = zip.file('xl/styles.xml');
  if (stylesFile) {
    const stylesXml = await stylesFile.async('string');
    const patchedStyles = addIsoDateStyleToStylesXml(stylesXml);
    dateStyleIndex = patchedStyles.dateStyleIndex;
    zip.file('xl/styles.xml', patchedStyles.updatedXml);
  }

  const sheet1File = zip.file('xl/worksheets/sheet1.xml');
  if (sheet1File) {
    const sheet1Xml = await sheet1File.async('string');
    zip.file(
      'xl/worksheets/sheet1.xml',
      injectWorksheetDropdownsDatesAndFreeze(
        sheet1Xml,
        validationsXml,
        dateColNumbers1Based,
        dateStyleIndex
      )
    );
  }

  const finalBlob = await zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });

  const fileName = `tenica-opportunity-capture-template-${new Date().toISOString().slice(0, 10)}.xlsx`;
  const url = URL.createObjectURL(finalBlob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
  return fileName;
}

function buildAliasMap(): Map<string, ExcelColumnSpec['key']> {
  const map = new Map<string, ExcelColumnSpec['key']>();
  for (const col of EXCEL_TEMPLATE_COLUMNS) {
    map.set(normalizeHeader(col.header), col.key);
    for (const alias of col.aliases) {
      map.set(normalizeHeader(alias), col.key);
    }
  }
  return map;
}

function detectColumnsInSheet(
  sheet: XLSX.WorkSheet,
  aliasMap: Map<string, ExcelColumnSpec['key']>
): {
  headerRowIndex: number;
  colMap: Partial<Record<ExcelColumnSpec['key'], number>>;
  range: XLSX.Range;
} | null {
  const ref = sheet['!ref'];
  if (!ref) return null;
  const range = XLSX.utils.decode_range(ref);
  const maxScanRow = Math.min(range.e.r, range.s.r + 5);

  for (let r = range.s.r; r <= maxScanRow; r++) {
    const colMap: Partial<Record<ExcelColumnSpec['key'], number>> = {};
    for (let c = range.s.c; c <= range.e.c; c++) {
      const addr = XLSX.utils.encode_cell({ r, c });
      const text = getCellText(sheet[addr]);
      if (!text) continue;
      const key = aliasMap.get(normalizeHeader(text));
      if (key && colMap[key] === undefined) {
        colMap[key] = c;
      }
    }
    if (colMap.title !== undefined && colMap.agency !== undefined) {
      return { headerRowIndex: r, colMap, range };
    }
  }

  return null;
}

export function parseOpportunityExcelFile(
  buffer: ArrayBuffer,
  existingOpportunities: Opportunity[],
  defaultCaptureManager = 'Unassigned'
): ExcelIngestParseResult {
  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(buffer, { type: 'array', cellNF: true });
  } catch {
    return {
      ok: false,
      error: 'Could not read the spreadsheet file. Please upload a valid .xlsx, .xls, or .csv file.',
      rows: [],
    };
  }

  if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
    return {
      ok: false,
      error: 'The uploaded workbook contains no worksheets.',
      rows: [],
    };
  }

  const aliasMap = buildAliasMap();

  // Prefer a worksheet named "Opportunities", otherwise scan all sheets for the capture headers
  const orderedSheetNames = [...workbook.SheetNames].sort((a, b) => {
    const aIsOpp = a.trim().toLowerCase() === 'opportunities' ? -1 : 0;
    const bIsOpp = b.trim().toLowerCase() === 'opportunities' ? -1 : 0;
    return aIsOpp - bIsOpp;
  });

  let selectedSheetName: string | null = null;
  let selectedSheet: XLSX.WorkSheet | null = null;
  let detected: ReturnType<typeof detectColumnsInSheet> = null;

  for (const name of orderedSheetNames) {
    const ws = workbook.Sheets[name];
    if (!ws) continue;
    const match = detectColumnsInSheet(ws, aliasMap);
    if (match) {
      selectedSheetName = name;
      selectedSheet = ws;
      detected = match;
      break;
    }
  }

  if (!selectedSheet || !selectedSheetName || !detected) {
    return {
      ok: false,
      error:
        'Could not find the required columns ("Opportunity Title *" and "Agency / Department *"). Download the Excel template to use the expected format.',
      rows: [],
    };
  }

  const { headerRowIndex, colMap, range } = detected;
  const rows: ParsedExcelOpportunityRow[] = [];

  // Track seen keys inside this uploaded file so duplicate rows within the same spreadsheet are surfaced
  const seenFileSolicitations = new Map<string, number>();
  const seenFileTitles = new Map<string, number>();

  for (let r = headerRowIndex + 1; r <= range.e.r; r++) {
    const getCell = (key: ExcelColumnSpec['key']): XLSX.CellObject | undefined => {
      const colIdx = colMap[key];
      if (colIdx === undefined) return undefined;
      return selectedSheet![XLSX.utils.encode_cell({ r, c: colIdx })];
    };

    // Skip completely empty rows
    let hasAnyValue = false;
    for (const col of EXCEL_TEMPLATE_COLUMNS) {
      if (getCellText(getCell(col.key))) {
        hasAnyValue = true;
        break;
      }
    }
    if (!hasAnyValue) continue;

    const rowNumber = r + 1;
    const errors: string[] = [];
    const warnings: string[] = [];

    const title = getCellText(getCell('title'));
    const rawSolicitation = getCellText(getCell('solicitationNumber'));
    const solicitationNumber = rawSolicitation || 'TBR';
    const agency = getCellText(getCell('agency'));
    const subAgency = getCellText(getCell('subAgency')) || agency;

    if (!title) errors.push('Missing Opportunity Title');
    if (!agency) errors.push('Missing Agency / Department');

    const stageRaw = getCellText(getCell('stage'));
    const stageParsed = parseStage(stageRaw);
    if (stageParsed.unrecognized) {
      warnings.push(`Unrecognized stage "${stageRaw}" — defaulted to Initial Capture`);
    }

    const valuePerYearParsed = parseNumericCell(getCell('estimatedValuePerYear'));
    if (valuePerYearParsed.invalidRaw) {
      warnings.push(`Invalid value/yr "${valuePerYearParsed.invalidRaw}" — defaulted to $0`);
    }

    const baseYearsParsed = parseNumericCell(getCell('baseYears'));
    if (baseYearsParsed.invalidRaw) {
      warnings.push(`Invalid base years "${baseYearsParsed.invalidRaw}" — defaulted to 0`);
    }

    const optionYearsParsed = parseNumericCell(getCell('optionYears'));
    if (optionYearsParsed.invalidRaw) {
      warnings.push(`Invalid option years "${optionYearsParsed.invalidRaw}" — defaulted to 0`);
    }

    const totalYears = baseYearsParsed.value + optionYearsParsed.value;
    const estimatedValue = valuePerYearParsed.value * totalYears;

    const roleRaw = getCellText(getCell('contractorRole'));
    const roleParsed = parseContractorRole(roleRaw);
    if (roleParsed.unrecognized) {
      warnings.push(`Unrecognized role "${roleRaw}" — defaulted to Prime Contractor`);
    }

    const primeContractorName = getCellText(getCell('primeContractorName'));
    if (roleParsed.role === 'Sub-Contractor' && !primeContractorName) {
      errors.push('Missing Prime Contractor Name (required for Sub-Contractor)');
    }

    const pWinParsed = parsePWinCell(getCell('pWin'));
    if (pWinParsed.invalidRaw) {
      warnings.push(`Invalid pWin "${pWinParsed.invalidRaw}" — defaulted to 0%`);
    }

    const setAsideRaw = getCellText(getCell('setAside'));
    const setAsideParsed = parseSetAside(setAsideRaw);
    if (setAsideParsed.unrecognized) {
      warnings.push(`Unrecognized set-aside "${setAsideRaw}" — defaulted to Full & Open`);
    }

    const contractVehicle = getCellText(getCell('contractVehicle'));
    const naicsCode = getCellText(getCell('naicsCode'));
    const contractType = parseContractType(getCellText(getCell('contractType')));
    const captureManager = getCellText(getCell('captureManager')) || defaultCaptureManager || 'Unassigned';
    const contractingOfficer = getCellText(getCell('contractingOfficer')) || 'TBD';
    const incumbent = getCellText(getCell('incumbent')) || 'New Requirement';
    const summary = getCellText(getCell('summary'));

    // Optional timeline dates
    const rfiDueParsed = parseExcelDateCell(getCell('rfiDue'));
    const industryDayParsed = parseExcelDateCell(getCell('industryDay'));
    const finalRfpParsed = parseExcelDateCell(getCell('finalRfpRelease'));
    const proposalDueParsed = parseExcelDateCell(getCell('proposalDue'));
    const awardParsed = parseExcelDateCell(getCell('anticipatedAward'));

    if (rfiDueParsed.invalidRaw) warnings.push(`Skipped invalid RFI Due Date "${rfiDueParsed.invalidRaw}"`);
    if (industryDayParsed.invalidRaw)
      warnings.push(`Skipped invalid Industry Day Date "${industryDayParsed.invalidRaw}"`);
    if (finalRfpParsed.invalidRaw)
      warnings.push(`Skipped invalid Final RFP Date "${finalRfpParsed.invalidRaw}"`);
    if (proposalDueParsed.invalidRaw)
      warnings.push(`Skipped invalid Proposal Due Date "${proposalDueParsed.invalidRaw}"`);
    if (awardParsed.invalidRaw)
      warnings.push(`Skipped invalid Estimated Award Date "${awardParsed.invalidRaw}"`);

    const initialTimeline: InitialGovTimeline = {
      rfiDue: rfiDueParsed.iso,
      industryDay: industryDayParsed.iso,
      finalRfpRelease: finalRfpParsed.iso,
      proposalDue: proposalDueParsed.iso,
      anticipatedAward: awardParsed.iso,
    };

    const opportunity: Omit<Opportunity, 'id' | 'updatedAt'> = {
      solicitationNumber,
      title,
      agency,
      subAgency,
      stage: stageParsed.stage,
      estimatedValue,
      estimatedValuePerYear: valuePerYearParsed.value,
      baseYears: baseYearsParsed.value,
      optionYears: optionYearsParsed.value,
      pWin: pWinParsed.value,
      contractVehicle,
      naicsCode,
      setAside: setAsideParsed.setAside,
      contractorRole: roleParsed.role,
      ...(roleParsed.role === 'Sub-Contractor' && primeContractorName
        ? { primeContractorName }
        : {}),
      contractType,
      captureManager,
      contractingOfficer,
      incumbent,
      summary,
      winThemes: [],
    };

    // Flag duplicates inside the same uploaded spreadsheet
    const normSol = normalizeKey(solicitationNumber);
    const normTitle = normalizeKey(title);
    if (!isPlaceholderSolicitation(normSol)) {
      const priorRow = seenFileSolicitations.get(normSol);
      if (priorRow !== undefined) {
        warnings.push(`Duplicate Solicitation # of Row ${priorRow} in this file`);
      } else {
        seenFileSolicitations.set(normSol, rowNumber);
      }
    } else if (normTitle) {
      const priorRow = seenFileTitles.get(normTitle);
      if (priorRow !== undefined) {
        warnings.push(`Duplicate Opportunity Title of Row ${priorRow} in this file`);
      } else {
        seenFileTitles.set(normTitle, rowNumber);
      }
    }

    if (errors.length > 0) {
      rows.push({
        rowNumber,
        status: 'invalid',
        action: 'ignore',
        opportunity,
        initialTimeline,
        errors,
        warnings,
      });
      continue;
    }

    const match = matchExistingOpportunity(
      { title, agency, solicitationNumber },
      existingOpportunities
    );

    if (match.matched) {
      rows.push({
        rowNumber,
        status: 'duplicate',
        action: 'ignore',
        opportunity,
        initialTimeline,
        matchedOpportunity: match.matched,
        matchReason: match.reason,
        errors,
        warnings,
      });
    } else {
      rows.push({
        rowNumber,
        status: 'new',
        action: 'add',
        opportunity,
        initialTimeline,
        errors,
        warnings,
      });
    }
  }

  if (rows.length === 0) {
    return {
      ok: false,
      error: `Worksheet "${selectedSheetName}" contains headers but no opportunity rows to ingest.`,
      rows: [],
    };
  }

  return {
    ok: true,
    sheetName: selectedSheetName,
    rows,
  };
}
