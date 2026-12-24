import React, { useState, useEffect } from 'react';
import { ArrowRight, Target, X } from 'lucide-react';
import {
  ContractorRole,
  LIFECYCLE_STAGES,
  LifecycleStage,
  Opportunity,
  SetAsideType,
} from '../types/govcon';
import { SafeUser } from '../types/auth';
import { UserSelect } from './UserSelect';
import { formatCurrency } from '../utils/dateUtils';

export interface InitialGovTimeline {
  rfiDue?: string;
  industryDay?: string;
  finalRfpRelease?: string;
  proposalDue?: string;
  anticipatedAward?: string;
}

interface OpportunityModalProps {
  isOpen: boolean;
  editingOpportunity?: Opportunity | null;
  users: SafeUser[];
  currentUserName?: string;
  onClose: () => void;
  onSave: (
    data: Omit<Opportunity, 'id' | 'updatedAt'>,
    initialTimeline?: InitialGovTimeline,
    redirectToWinThemeMatrix?: boolean
  ) => void;
  onOpenWinThemeMatrix: (opportunityId?: string) => void;
}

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

const LEGACY_CONTRACT_TYPE_MAP: Record<string, string> = {
  FFP: 'Firm-Fixed-Price (FFP)',
  FPEPA: 'Fixed-Price with Economic Price Adjustment (FPEPA)',
  FPI: 'Fixed-Price Incentive (FPI)',
  'FFP AF': 'Fixed-Price Contracts with Award Fees (FFP AF)',
  'FFP LOE': 'Firm-Fixed-Price, Level-of-Effort Term (FFP LOE)',
  CPFF: 'Cost-Plus-Fixed-Fee (CPFF)',
  CPIF: 'Cost-Plus-Incentive-Fee (CPIF)',
  CPAF: 'Cost-Plus-Award-Fee (CPAF)',
  'T&M': 'Time-and-Materials (T&M)',
  LH: 'Labor-Hour (LH)',
  IDIQ: 'Indefinite-Delivery, Indefinite-Quantity (IDIQ)',
  BPA: 'Blanket Purchase Agreement (BPA)',
  BOA: 'Basic Ordering Agreement (BOA)',
  GWAC: 'Governmentwide Acquisition Contract (GWAC)',
  MAS: 'Multiple-Award Schedule (MAS / GSA Schedule)',
  'GSA Schedule': 'Multiple-Award Schedule (MAS / GSA Schedule)',
  OTA: 'Other Transaction Agreement (OTA)',
};

function normalizeContractType(value: string | undefined): string {
  const trimmed = (value || '').trim();
  if (!trimmed) return CONTRACT_TYPE_OPTIONS[0];
  if (CONTRACT_TYPE_OPTIONS.includes(trimmed)) return trimmed;
  return LEGACY_CONTRACT_TYPE_MAP[trimmed] || trimmed;
}

export const OpportunityModal: React.FC<OpportunityModalProps> = ({
  isOpen,
  editingOpportunity,
  users,
  currentUserName,
  onClose,
  onSave,
  onOpenWinThemeMatrix,
}) => {
  const [solicitationNumber, setSolicitationNumber] = useState('TBR');
  const [title, setTitle] = useState('');
  const [agency, setAgency] = useState('');
  const [subAgency, setSubAgency] = useState('');
  const [stage, setStage] = useState<LifecycleStage>('initial_capture');
  const [estimatedValuePerYear, setEstimatedValuePerYear] = useState('');
  const [baseYears, setBaseYears] = useState('');
  const [optionYears, setOptionYears] = useState('');
  const [pWin, setPWin] = useState('');
  const [contractVehicle, setContractVehicle] = useState('');
  const [naicsCode, setNaicsCode] = useState('');
  const [setAside, setSetAside] = useState<SetAsideType>('Full & Open');
  const [contractorRole, setContractorRole] = useState<ContractorRole>('Prime Contractor');
  const [primeContractorName, setPrimeContractorName] = useState('');
  const [contractType, setContractType] = useState(CONTRACT_TYPE_OPTIONS[0]);
  const [captureManager, setCaptureManager] = useState('');
  const [contractingOfficer, setContractingOfficer] = useState('');
  const [incumbent, setIncumbent] = useState('');
  const [summary, setSummary] = useState('');

  // Optional initial government timeline dates (creation only)
  const [rfiDue, setRfiDue] = useState('');
  const [industryDay, setIndustryDay] = useState('');
  const [finalRfpRelease, setFinalRfpRelease] = useState('');
  const [proposalDue, setProposalDue] = useState('');
  const [anticipatedAward, setAnticipatedAward] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    if (editingOpportunity) {
      setSolicitationNumber(editingOpportunity.solicitationNumber);
      setTitle(editingOpportunity.title);
      setAgency(editingOpportunity.agency);
      setSubAgency(editingOpportunity.subAgency);
      setStage(editingOpportunity.stage);
      const existingBase = editingOpportunity.baseYears ?? 1;
      const existingOption = editingOpportunity.optionYears ?? 0;
      const existingTotalYears = existingBase + existingOption;
      const existingPerYear =
        editingOpportunity.estimatedValuePerYear !== undefined
          ? editingOpportunity.estimatedValuePerYear
          : existingTotalYears > 0
            ? editingOpportunity.estimatedValue / existingTotalYears
            : editingOpportunity.estimatedValue;
      setEstimatedValuePerYear(String(existingPerYear));
      setBaseYears(String(existingBase));
      setOptionYears(String(existingOption));
      setPWin(String(editingOpportunity.pWin));
      setContractVehicle(editingOpportunity.contractVehicle);
      setNaicsCode(editingOpportunity.naicsCode);
      setSetAside(editingOpportunity.setAside);
      setContractorRole(editingOpportunity.contractorRole || 'Prime Contractor');
      setPrimeContractorName(editingOpportunity.primeContractorName || '');
      setContractType(normalizeContractType(editingOpportunity.contractType));
      setCaptureManager(editingOpportunity.captureManager);
      setContractingOfficer(editingOpportunity.contractingOfficer);
      setIncumbent(editingOpportunity.incumbent);
      setSummary(editingOpportunity.summary);
    } else {
      setSolicitationNumber('TBR');
      setTitle('');
      setAgency('');
      setSubAgency('');
      setStage('initial_capture');
      setEstimatedValuePerYear('');
      setBaseYears('');
      setOptionYears('');
      setPWin('');
      setContractVehicle('');
      setNaicsCode('');
      setSetAside('Full & Open');
      setContractorRole('Prime Contractor');
      setPrimeContractorName('');
      setContractType(CONTRACT_TYPE_OPTIONS[0]);
      const defaultManager =
        currentUserName ||
        users.find((u) => u.active)?.name ||
        'Unassigned';
      setCaptureManager(defaultManager);
      setContractingOfficer('');
      setIncumbent('');
      setSummary('');
      setRfiDue('');
      setIndustryDay('');
      setFinalRfpRelease('');
      setProposalDue('');
      setAnticipatedAward('');
    }
  }, [isOpen, editingOpportunity, currentUserName, users]);

  if (!isOpen) return null;

  const parsedValuePerYear = Math.max(
    0,
    Number(estimatedValuePerYear.replace(/[^0-9.]/g, '')) || 0
  );
  const parsedBaseYears = Math.max(0, Number(baseYears) || 0);
  const parsedOptionYears = Math.max(0, Number(optionYears) || 0);
  const totalContractYears = parsedBaseYears + parsedOptionYears;
  const calculatedTotalValue = parsedValuePerYear * totalContractYears;

  const buildPayload = (): Omit<Opportunity, 'id' | 'updatedAt'> => {
    const numericPWin = Math.min(100, Math.max(0, Math.round(Number(pWin) || 0)));
    return {
      solicitationNumber: solicitationNumber.trim() || 'TBR',
      title: title.trim(),
      agency: agency.trim(),
      subAgency: subAgency.trim() || agency.trim(),
      stage,
      estimatedValue: calculatedTotalValue,
      estimatedValuePerYear: parsedValuePerYear,
      baseYears: parsedBaseYears,
      optionYears: parsedOptionYears,
      pWin: numericPWin,
      contractVehicle: contractVehicle.trim(),
      naicsCode: naicsCode.trim(),
      setAside,
      contractorRole,
      ...(contractorRole === 'Sub-Contractor' && primeContractorName.trim()
        ? { primeContractorName: primeContractorName.trim() }
        : {}),
      contractType: contractType.trim() || CONTRACT_TYPE_OPTIONS[0],
      captureManager: captureManager.trim() || 'Unassigned',
      contractingOfficer: contractingOfficer.trim() || 'TBD',
      incumbent: incumbent.trim() || 'New Requirement',
      summary: summary.trim(),
      winThemes: editingOpportunity ? editingOpportunity.winThemes : [],
    };
  };

  const buildInitialTimeline = (): InitialGovTimeline | undefined =>
    editingOpportunity
      ? undefined
      : {
          rfiDue: rfiDue || undefined,
          industryDay: industryDay || undefined,
          finalRfpRelease: finalRfpRelease || undefined,
          proposalDue: proposalDue || undefined,
          anticipatedAward: anticipatedAward || undefined,
        };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !agency.trim()) {
      setError('Opportunity title and agency are required.');
      return;
    }

    if (contractorRole === 'Sub-Contractor' && !primeContractorName.trim()) {
      setError('Please enter the Prime Contractor name when pursuing as a Sub-Contractor.');
      return;
    }

    onSave(buildPayload(), buildInitialTimeline(), false);
    onClose();
  };

  const canSaveAndOpenMatrix =
    !editingOpportunity &&
    Boolean(title.trim() && agency.trim()) &&
    (contractorRole !== 'Sub-Contractor' || Boolean(primeContractorName.trim()));

  const handleWinThemeMatrixLinkClick = () => {
    if (editingOpportunity) {
      onClose();
      onOpenWinThemeMatrix(editingOpportunity.id);
      return;
    }
    if (!canSaveAndOpenMatrix) return;
    onSave(buildPayload(), buildInitialTimeline(), true);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="opp-modal-title"
    >
      <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-white border border-slate-200 rounded-lg shadow-xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 sticky top-0 bg-white z-10">
          <h2 id="opp-modal-title" className="text-lg font-semibold text-slate-900">
            {editingOpportunity ? 'Edit Opportunity' : 'New Government Opportunity'}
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

        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          {error && (
            <div className="px-4 py-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-md">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Opportunity Title *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Enterprise Cloud Security Operations Support"
                className="w-full px-3 py-2 text-sm placeholder:text-slate-400 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Solicitation / Notice #
              </label>
              <input
                type="text"
                value={solicitationNumber}
                onChange={(e) => setSolicitationNumber(e.target.value)}
                placeholder="e.g., W52P1J-27-R-0042"
                className="w-full px-3 py-2 text-sm placeholder:text-slate-400 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Agency / Department *
              </label>
              <input
                type="text"
                required
                value={agency}
                onChange={(e) => setAgency(e.target.value)}
                placeholder="e.g., DoD, DHS, VA, HHS"
                className="w-full px-3 py-2 text-sm placeholder:text-slate-400 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Bureau / Sub-Agency
              </label>
              <input
                type="text"
                value={subAgency}
                onChange={(e) => setSubAgency(e.target.value)}
                placeholder="e.g., DISA, CISA, CMS"
                className="w-full px-3 py-2 text-sm placeholder:text-slate-400 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Lifecycle Stage
              </label>
              <select
                value={stage}
                onChange={(e) => setStage(e.target.value as LifecycleStage)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              >
                {LIFECYCLE_STAGES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.order}. {s.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Estimated Value Per Year (USD)
              </label>
              <input
                type="number"
                min={0}
                step={100000}
                value={estimatedValuePerYear}
                onChange={(e) => setEstimatedValuePerYear(e.target.value)}
                placeholder="e.g., 5000000"
                className="w-full px-3 py-2 text-sm tabular-nums placeholder:text-slate-400 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Base Years
              </label>
              <input
                type="number"
                min={0}
                max={50}
                step={0.5}
                value={baseYears}
                onChange={(e) => setBaseYears(e.target.value)}
                placeholder="e.g., 1"
                className="w-full px-3 py-2 text-sm tabular-nums placeholder:text-slate-400 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Option Years
              </label>
              <input
                type="number"
                min={0}
                max={50}
                step={0.5}
                value={optionYears}
                onChange={(e) => setOptionYears(e.target.value)}
                placeholder="e.g., 4"
                className="w-full px-3 py-2 text-sm tabular-nums placeholder:text-slate-400 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              />
            </div>

            <div className="md:col-span-3 flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-slate-50 border border-slate-200 rounded-md">
              <div>
                <div className="text-xs font-semibold text-slate-700">
                  Calculated Total Value
                </div>
                <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                  {formatCurrency(parsedValuePerYear)} / yr × ({parsedBaseYears} Base + {parsedOptionYears} Option = {totalContractYears} {totalContractYears === 1 ? 'yr' : 'yrs'})
                </div>
              </div>
              <div className="text-lg font-mono tabular-nums font-bold text-blue-700">
                {formatCurrency(calculatedTotalValue)}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Pursuit Role
              </label>
              <select
                value={contractorRole}
                onChange={(e) => setContractorRole(e.target.value as ContractorRole)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              >
                {CONTRACTOR_ROLE_OPTIONS.map((role) => (
                  <option key={role} value={role}>
                    {role}
                  </option>
                ))}
              </select>
            </div>

            {contractorRole === 'Sub-Contractor' && (
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Prime Contractor Name *
                </label>
                <input
                  type="text"
                  required
                  value={primeContractorName}
                  onChange={(e) => setPrimeContractorName(e.target.value)}
                  placeholder="e.g., Lockheed Martin, Leidos"
                  className="w-full px-3 py-2 text-sm placeholder:text-slate-400 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Probability of Win (pWin %)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={pWin}
                onChange={(e) => setPWin(e.target.value)}
                placeholder="e.g., 40"
                className="w-full px-3 py-2 text-sm tabular-nums placeholder:text-slate-400 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Set-Aside
              </label>
              <select
                value={setAside}
                onChange={(e) => setSetAside(e.target.value as SetAsideType)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              >
                {SET_ASIDE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Contract Vehicle
              </label>
              <input
                type="text"
                value={contractVehicle}
                onChange={(e) => setContractVehicle(e.target.value)}
                placeholder="e.g., Alliant 3, OASIS+, GSA MAS"
                className="w-full px-3 py-2 text-sm placeholder:text-slate-400 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                NAICS Code
              </label>
              <input
                type="text"
                value={naicsCode}
                onChange={(e) => setNaicsCode(e.target.value)}
                placeholder="e.g., 541512"
                className="w-full px-3 py-2 text-sm placeholder:text-slate-400 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Contract Type
              </label>
              <select
                value={contractType}
                onChange={(e) => setContractType(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              >
                {!CONTRACT_TYPE_OPTIONS.includes(contractType) && contractType && (
                  <option value={contractType}>{contractType}</option>
                )}
                {CONTRACT_TYPE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Capture Manager
              </label>
              <UserSelect
                users={users}
                value={captureManager}
                onChange={setCaptureManager}
                ariaLabel="Capture Manager"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Contracting Officer
              </label>
              <input
                type="text"
                value={contractingOfficer}
                onChange={(e) => setContractingOfficer(e.target.value)}
                placeholder="e.g., Jane Smith / ACC-APG"
                className="w-full px-3 py-2 text-sm placeholder:text-slate-400 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Incumbent Contractor
              </label>
              <input
                type="text"
                value={incumbent}
                onChange={(e) => setIncumbent(e.target.value)}
                placeholder="e.g., Booz Allen Hamilton or New Requirement"
                className="w-full px-3 py-2 text-sm placeholder:text-slate-400 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              />
            </div>
          </div>

          {!editingOpportunity && (
            <div className="pt-4 border-t border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900 mb-1">
                Government-Provided Timeline Dates (Optional)
              </h3>
              <p className="text-xs text-slate-500 mb-3">
                Enter known SAM.gov or forecast dates to automatically populate milestones and calendar events.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 md:grid-cols-5 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">RFI Due</label>
                  <input
                    type="date"
                    value={rfiDue}
                    onChange={(e) => setRfiDue(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Industry Day</label>
                  <input
                    type="date"
                    value={industryDay}
                    onChange={(e) => setIndustryDay(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Final RFP</label>
                  <input
                    type="date"
                    value={finalRfpRelease}
                    onChange={(e) => setFinalRfpRelease(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Proposal Due</label>
                  <input
                    type="date"
                    value={proposalDue}
                    onChange={(e) => setProposalDue(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Est. Award</label>
                  <input
                    type="date"
                    value={anticipatedAward}
                    onChange={(e) => setAnticipatedAward(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                  />
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-slate-200">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Requirement Summary
              </label>
              <textarea
                rows={3}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="e.g., Scope, technical environment, and acquisition posture"
                className="w-full px-3 py-2 text-sm placeholder:text-slate-400 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              />
            </div>
            <div className="flex flex-col">
              <div className="text-xs font-medium text-slate-700 mb-1.5">
                Win Theme Capture
              </div>
              <div className="flex-1 flex flex-col justify-between gap-3 px-4 py-3 bg-slate-50 border border-slate-200 rounded-md">
                <p className="text-xs text-slate-600 leading-relaxed">
                  Develop structured win themes with Hot Buttons, Discriminators, Quantified Benefits, Verifiable Proof, and Ghosting Angles in the Win Theme Matrix.
                </p>
                <div>
                  <button
                    type="button"
                    disabled={!editingOpportunity && !canSaveAndOpenMatrix}
                    onClick={handleWinThemeMatrixLinkClick}
                    title={
                      !editingOpportunity && !canSaveAndOpenMatrix
                        ? 'Fill in required fields (*) to enable'
                        : undefined
                    }
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8E2439] hover:text-[#751C2E] hover:underline disabled:text-slate-400 disabled:hover:text-slate-400 disabled:no-underline disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    <Target className="w-3.5 h-3.5" />
                    {editingOpportunity
                      ? 'Open Win Theme Matrix for this Opportunity'
                      : 'Create Opportunity & Open Win Themes Capture'}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  {!editingOpportunity && !canSaveAndOpenMatrix && (
                    <div className="mt-1 text-[11px] text-slate-500">
                      Complete the required fields (*) above to enable.
                    </div>
                  )}
                </div>
              </div>
            </div>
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
              {editingOpportunity ? 'Save Changes' : 'Create Opportunity'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
