import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  ExternalLink,
  Import,
  Pencil,
  Plus,
  Search,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import { Opportunity, STAGE_MAP, WinThemeEntry } from '../types/govcon';
import { formatCompactCurrency } from '../utils/dateUtils';

interface WinThemeMatrixViewProps {
  opportunities: Opportunity[];
  winThemeMatrix: WinThemeEntry[];
  initialOpportunityId?: string | null;
  initialEditWinThemeId?: string | null;
  onClearInitialEdit?: () => void;
  canEdit: boolean;
  onSelectOpportunityDetail: (opportunityId: string) => void;
  onOpenNewOpportunity: () => void;
  onAddWinTheme: (input: Omit<WinThemeEntry, 'id'>) => WinThemeEntry;
  onUpdateWinTheme: (
    id: string,
    updates: Partial<Omit<WinThemeEntry, 'id' | 'opportunityId'>>
  ) => void;
  onDeleteWinTheme: (id: string) => void;
  onMoveWinTheme: (id: string, direction: 'up' | 'down') => void;
  onSeedLegacyThemes: (opportunityId: string) => number;
}

type ReadinessFilter = 'all' | 'complete' | 'gaps';

interface WinThemeDraft {
  hotButton: string;
  discriminator: string;
  quantifiedBenefit: string;
  verifiableProof: string;
  ghostingAngle: string;
}

const EMPTY_DRAFT: WinThemeDraft = {
  hotButton: '',
  discriminator: '',
  quantifiedBenefit: '',
  verifiableProof: '',
  ghostingAngle: '',
};

function isFilled(val: string | undefined): boolean {
  return Boolean(val && val.trim().length > 0);
}

function countFilledElements(entry: WinThemeDraft): number {
  let count = 0;
  if (isFilled(entry.hotButton)) count += 1;
  if (isFilled(entry.discriminator)) count += 1;
  if (isFilled(entry.quantifiedBenefit)) count += 1;
  if (isFilled(entry.verifiableProof)) count += 1;
  if (isFilled(entry.ghostingAngle)) count += 1;
  return count;
}

function cleanClause(text: string): string {
  return text.trim().replace(/[.]+$/, '');
}

export function synthesizeWinThemeStatement(entry: WinThemeDraft): string {
  const hot = cleanClause(entry.hotButton);
  const disc = cleanClause(entry.discriminator);
  const benefit = cleanClause(entry.quantifiedBenefit);
  const proof = cleanClause(entry.verifiableProof);
  const ghost = cleanClause(entry.ghostingAngle);

  const parts: string[] = [];

  if (hot && disc) {
    parts.push(`To address ${hot}, TENICA delivers ${disc}`);
  } else if (disc) {
    parts.push(`TENICA delivers ${disc}`);
  } else if (hot) {
    parts.push(`Addressing customer priority: ${hot}`);
  }

  if (benefit) {
    if (parts.length > 0) {
      parts[0] = `${parts[0]}, achieving ${benefit}`;
    } else {
      parts.push(`Delivers measurable customer value: ${benefit}`);
    }
  }

  if (proof) {
    parts.push(`Proven by ${proof}`);
  }

  if (ghost) {
    parts.push(`Differentiation focus: ${ghost}`);
  }

  if (parts.length === 0) {
    return 'Populate the matrix columns above to synthesize an executive proposal win theme statement.';
  }

  return `${parts.join('. ')}.`;
}

export const WinThemeMatrixView: React.FC<WinThemeMatrixViewProps> = ({
  opportunities,
  winThemeMatrix,
  initialOpportunityId,
  initialEditWinThemeId,
  onClearInitialEdit,
  canEdit,
  onSelectOpportunityDetail,
  onOpenNewOpportunity,
  onAddWinTheme,
  onUpdateWinTheme,
  onDeleteWinTheme,
  onMoveWinTheme,
  onSeedLegacyThemes,
}) => {
  const [selectedOppId, setSelectedOppId] = useState<string>(() => {
    if (
      initialOpportunityId &&
      opportunities.some((o) => o.id === initialOpportunityId)
    ) {
      return initialOpportunityId;
    }
    return opportunities[0]?.id || '';
  });

  useEffect(() => {
    if (
      initialOpportunityId &&
      opportunities.some((o) => o.id === initialOpportunityId)
    ) {
      setSelectedOppId(initialOpportunityId);
    }
  }, [initialOpportunityId, opportunities]);

  useEffect(() => {
    if (opportunities.length === 0) {
      setSelectedOppId('');
      return;
    }
    if (!opportunities.some((o) => o.id === selectedOppId)) {
      setSelectedOppId(opportunities[0].id);
    }
  }, [opportunities, selectedOppId]);

  const [searchQuery, setSearchQuery] = useState('');
  const [readinessFilter, setReadinessFilter] = useState<ReadinessFilter>('all');
  const [activeRowId, setActiveRowId] = useState<string | null>(null);

  // Add / Edit modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<WinThemeDraft>(EMPTY_DRAFT);
  const [formError, setFormError] = useState<string | null>(null);

  // Inline delete confirm & clipboard notices
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedStatement, setCopiedStatement] = useState(false);
  const [copiedMatrix, setCopiedMatrix] = useState(false);

  // If navigated here with a specific win theme ID to edit, open it immediately
  useEffect(() => {
    if (!initialEditWinThemeId || !canEdit) return;
    const target = winThemeMatrix.find((row) => row.id === initialEditWinThemeId);
    if (target) {
      setSelectedOppId(target.opportunityId);
      setActiveRowId(target.id);
      setEditingId(target.id);
      setDraft({
        hotButton: target.hotButton,
        discriminator: target.discriminator,
        quantifiedBenefit: target.quantifiedBenefit,
        verifiableProof: target.verifiableProof,
        ghostingAngle: target.ghostingAngle,
      });
      setFormError(null);
      setFormOpen(true);
    }
    onClearInitialEdit?.();
  }, [initialEditWinThemeId, canEdit, winThemeMatrix, onClearInitialEdit]);

  // Close editor modal on Escape
  useEffect(() => {
    if (!formOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFormOpen(false);
        setEditingId(null);
        setDraft(EMPTY_DRAFT);
        setFormError(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [formOpen]);

  const selectedOpportunity = useMemo(
    () => opportunities.find((o) => o.id === selectedOppId) || null,
    [opportunities, selectedOppId]
  );

  const countByOppId = useMemo(() => {
    const map = new Map<string, number>();
    winThemeMatrix.forEach((row) => {
      map.set(row.opportunityId, (map.get(row.opportunityId) || 0) + 1);
    });
    return map;
  }, [winThemeMatrix]);

  const oppRows = useMemo(
    () => winThemeMatrix.filter((row) => row.opportunityId === selectedOppId),
    [winThemeMatrix, selectedOppId]
  );

  const metrics = useMemo(() => {
    const total = oppRows.length;
    const hotButtons = oppRows.filter((r) => isFilled(r.hotButton)).length;
    const discriminators = oppRows.filter((r) => isFilled(r.discriminator)).length;
    const benefits = oppRows.filter((r) => isFilled(r.quantifiedBenefit)).length;
    const proofs = oppRows.filter((r) => isFilled(r.verifiableProof)).length;
    const ghosting = oppRows.filter((r) => isFilled(r.ghostingAngle)).length;
    const complete = oppRows.filter((r) => countFilledElements(r) === 5).length;
    const proofPct = total > 0 ? Math.round((proofs / total) * 100) : 0;
    return {
      total,
      hotButtons,
      discriminators,
      benefits,
      proofs,
      ghosting,
      complete,
      proofPct,
    };
  }, [oppRows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return oppRows.filter((row) => {
      const filled = countFilledElements(row);
      if (readinessFilter === 'complete' && filled < 5) return false;
      if (readinessFilter === 'gaps' && filled === 5) return false;
      if (!q) return true;
      return (
        row.hotButton.toLowerCase().includes(q) ||
        row.discriminator.toLowerCase().includes(q) ||
        row.quantifiedBenefit.toLowerCase().includes(q) ||
        row.verifiableProof.toLowerCase().includes(q) ||
        row.ghostingAngle.toLowerCase().includes(q)
      );
    });
  }, [oppRows, searchQuery, readinessFilter]);

  useEffect(() => {
    if (filteredRows.length === 0) {
      setActiveRowId(null);
      return;
    }
    if (!activeRowId || !filteredRows.some((r) => r.id === activeRowId)) {
      setActiveRowId(filteredRows[0].id);
    }
  }, [filteredRows, activeRowId]);

  const activeRow = useMemo(
    () => filteredRows.find((r) => r.id === activeRowId) || filteredRows[0] || null,
    [filteredRows, activeRowId]
  );

  const activeRowIndex = useMemo(
    () => (activeRow ? oppRows.findIndex((r) => r.id === activeRow.id) : -1),
    [oppRows, activeRow]
  );

  const handleOpportunityChange = (nextId: string) => {
    setSelectedOppId(nextId);
    setFormOpen(false);
    setEditingId(null);
    setDraft(EMPTY_DRAFT);
    setFormError(null);
    setConfirmDeleteId(null);
    setSearchQuery('');
    setReadinessFilter('all');
  };

  const handleOpenAdd = () => {
    if (!canEdit || !selectedOppId) return;
    setEditingId(null);
    setDraft(EMPTY_DRAFT);
    setFormError(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (row: WinThemeEntry) => {
    if (!canEdit) return;
    setEditingId(row.id);
    setDraft({
      hotButton: row.hotButton,
      discriminator: row.discriminator,
      quantifiedBenefit: row.quantifiedBenefit,
      verifiableProof: row.verifiableProof,
      ghostingAngle: row.ghostingAngle,
    });
    setFormError(null);
    setFormOpen(true);
    setActiveRowId(row.id);
  };

  const handleCloseForm = () => {
    setFormOpen(false);
    setEditingId(null);
    setDraft(EMPTY_DRAFT);
    setFormError(null);
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !selectedOppId) return;

    const cleaned: WinThemeDraft = {
      hotButton: draft.hotButton.trim(),
      discriminator: draft.discriminator.trim(),
      quantifiedBenefit: draft.quantifiedBenefit.trim(),
      verifiableProof: draft.verifiableProof.trim(),
      ghostingAngle: draft.ghostingAngle.trim(),
    };

    if (countFilledElements(cleaned) === 0) {
      setFormError('Enter at least one Win Theme Matrix element before saving.');
      return;
    }

    if (editingId) {
      onUpdateWinTheme(editingId, cleaned);
      setActiveRowId(editingId);
    } else {
      const created = onAddWinTheme({
        opportunityId: selectedOppId,
        ...cleaned,
      });
      setActiveRowId(created.id);
    }

    handleCloseForm();
  };

  const handleCopyStatement = async () => {
    if (!activeRow) return;
    const text = synthesizeWinThemeStatement(activeRow);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedStatement(true);
      window.setTimeout(() => setCopiedStatement(false), 2000);
    } catch {
      // Clipboard unavailable in restricted browser contexts
    }
  };

  const handleCopyMatrix = async () => {
    if (oppRows.length === 0) return;
    const headers = [
      'Hot Buttons',
      'Discriminator (Feature)',
      'Quantified Benefit to Customer',
      'Verifiable Proof',
      'Ghosting Angle',
    ];
    const cleanCell = (s: string) => s.replace(/[\t\r\n]+/g, ' ').trim();
    const lines = [
      headers.join('\t'),
      ...oppRows.map((row) =>
        [
          cleanCell(row.hotButton),
          cleanCell(row.discriminator),
          cleanCell(row.quantifiedBenefit),
          cleanCell(row.verifiableProof),
          cleanCell(row.ghostingAngle),
        ].join('\t')
      ),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedMatrix(true);
      window.setTimeout(() => setCopiedMatrix(false), 2000);
    } catch {
      // Clipboard unavailable in restricted browser contexts
    }
  };

  const isFiltered = searchQuery.trim().length > 0 || readinessFilter !== 'all';

  if (opportunities.length === 0) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Win Theme Matrix
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Develop opportunity-specific win themes linking customer hot buttons to discriminators, quantified benefits, verifiable proof, and ghosting angles.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-12 text-center max-w-2xl mx-auto">
          <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center mx-auto mb-4">
            <Target className="w-5 h-5" />
          </div>
          <h2 className="text-base font-semibold text-slate-900">
            Add a Pipeline Opportunity First
          </h2>
          <p className="text-sm text-slate-500 mt-1.5 max-w-md mx-auto">
            Each Win Theme Matrix is scoped to a federal pursuit so capture teams can trace hot buttons, proof points, and ghosting strategies directly to solicitation requirements.
          </p>
          {canEdit && (
            <button
              type="button"
              onClick={onOpenNewOpportunity}
              className="mt-5 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#8E2439] rounded-md hover:bg-[#751C2E] transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              New Opportunity
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Title & Opportunity Selector */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Win Theme Matrix
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Structure capture messaging from customer hot buttons through discriminators, quantified benefits, verifiable proof, and competitive ghosting.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {selectedOpportunity && (
            <button
              type="button"
              onClick={() => onSelectOpportunityDetail(selectedOpportunity.id)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
              Open Pursuit
            </button>
          )}
          {canEdit && (
            <button
              type="button"
              onClick={handleOpenAdd}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#8E2439] rounded-md hover:bg-[#751C2E] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Add Win Theme
            </button>
          )}
        </div>
      </div>

      {/* Opportunity Selector Bar + Context Metadata */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex-1 min-w-0">
            <label
              htmlFor="win-theme-opp-select"
              className="block text-xs font-medium text-slate-600 mb-1.5"
            >
              Active Pursuit
            </label>
            <select
              id="win-theme-opp-select"
              value={selectedOppId}
              onChange={(e) => handleOpportunityChange(e.target.value)}
              className="w-full px-3 py-2 text-sm font-medium text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#8E2439]/20 focus:border-[#8E2439]"
            >
              {opportunities.map((opp) => {
                const count = countByOppId.get(opp.id) || 0;
                const countSuffix =
                  count > 0
                    ? ` (${count} ${count === 1 ? 'theme' : 'themes'})`
                    : '';
                return (
                  <option key={opp.id} value={opp.id}>
                    {opp.agency} — {opp.title}
                    {opp.solicitationNumber ? ` [${opp.solicitationNumber}]` : ''}
                    {countSuffix}
                  </option>
                );
              })}
            </select>
          </div>

          {selectedOpportunity && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 md:pt-5 shrink-0">
              <span className="font-medium text-slate-800">
                {STAGE_MAP[selectedOpportunity.stage].label}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-slate-800 font-medium">
                {formatCompactCurrency(selectedOpportunity.estimatedValue)}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-slate-700">
                pWin {selectedOpportunity.pWin}%
              </span>
              {selectedOpportunity.incumbent && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Incumbent: {selectedOpportunity.incumbent}</span>
                </>
              )}
            </div>
          )}
        </div>

        {/* 4-Column Coverage & Readiness Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 border-t border-slate-200 pt-4 gap-y-4 lg:divide-x lg:divide-slate-200">
          <div className="pr-4">
            <div className="text-xs text-slate-500">Win Themes</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                {metrics.total}
              </span>
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                {metrics.complete} complete (5/5)
              </span>
            </div>
          </div>

          <div className="lg:px-5 pr-4">
            <div className="text-xs text-slate-500">Hot Buttons Covered</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                {metrics.hotButtons}
                <span className="text-base font-normal text-slate-400">
                  /{metrics.total}
                </span>
              </span>
              <span className="text-xs text-slate-500">
                {metrics.total === 0
                  ? 'None logged'
                  : metrics.hotButtons === metrics.total
                    ? 'All linked'
                    : `${metrics.total - metrics.hotButtons} missing`}
              </span>
            </div>
          </div>

          <div className="lg:px-5 pr-4">
            <div className="text-xs text-slate-500">Verifiable Proof</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span
                className={`text-2xl font-bold font-mono tabular-nums ${
                  metrics.total === 0
                    ? 'text-slate-900'
                    : metrics.proofs === metrics.total
                      ? 'text-emerald-700'
                      : 'text-amber-700'
                }`}
              >
                {metrics.proofPct}%
              </span>
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                {metrics.proofs}/{metrics.total}{' '}
                {metrics.total > 0 && metrics.proofs < metrics.total
                  ? '· needs evidence'
                  : metrics.total > 0
                    ? '· verified'
                    : ''}
              </span>
            </div>
          </div>

          <div className="lg:pl-5">
            <div className="text-xs text-slate-500">Ghosting Angles</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                {metrics.ghosting}
                <span className="text-base font-normal text-slate-400">
                  /{metrics.total}
                </span>
              </span>
              <span className="text-xs text-slate-500">
                {metrics.total === 0
                  ? 'None logged'
                  : metrics.ghosting === metrics.total
                    ? 'Competitive edge set'
                    : `${metrics.total - metrics.ghosting} remaining`}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Initial Win Theme Matrix Panel */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {/* Matrix Toolbar */}
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Initial Win Theme Matrix
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {canEdit
                ? 'Click a row to preview its statement below, or click Edit / double-click any row to refine it.'
                : 'Select any row to inspect or copy its synthesized proposal win theme statement below.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {oppRows.length > 0 && (
              <>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter matrix..."
                    aria-label="Filter win theme matrix"
                    className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md w-40 sm:w-48 focus:outline-none focus:ring-2 focus:ring-[#8E2439]/20 focus:border-[#8E2439]"
                  />
                </div>

                <div
                  className="inline-flex items-center p-0.5 bg-slate-100 rounded-md text-xs"
                  role="group"
                  aria-label="Filter by completeness"
                >
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'complete', label: 'Complete (5/5)' },
                      { id: 'gaps', label: 'Needs Input' },
                    ] as { id: ReadinessFilter; label: string }[]
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setReadinessFilter(tab.id)}
                      className={`px-2.5 py-1 rounded font-medium transition-colors whitespace-nowrap ${
                        readinessFilter === tab.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {canEdit && activeRow && (
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(activeRow)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#8E2439] bg-white border border-[#8E2439]/35 rounded-md hover:bg-[#FDF2F4] transition-colors whitespace-nowrap shrink-0"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Edit Selected
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleCopyMatrix}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                  title="Copy matrix as tab-separated table for Excel, Word, or PowerPoint"
                >
                  {copiedMatrix ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      Copied Table
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-slate-500" />
                      Copy Matrix
                    </>
                  )}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Empty State vs Matrix Table */}
        {oppRows.length === 0 ? (
          <div className="p-10 text-center">
            <h3 className="text-sm font-semibold text-slate-900">
              No win themes defined for this opportunity yet
            </h3>
            <p className="text-xs text-slate-500 mt-1.5 max-w-xl mx-auto leading-relaxed">
              Start building your capture strategy by mapping customer Hot Buttons to TENICA&apos;s Discriminator (Feature), Quantified Benefit to Customer, Verifiable Proof, and Ghosting Angle.
            </p>

            {canEdit && (
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={handleOpenAdd}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#8E2439] rounded-md hover:bg-[#751C2E] transition-colors whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  Add First Win Theme
                </button>

                {selectedOpportunity && selectedOpportunity.winThemes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onSeedLegacyThemes(selectedOpportunity.id)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
                  >
                    <Import className="w-3.5 h-3.5 text-slate-500" />
                    Import {selectedOpportunity.winThemes.length} Existing Summary{' '}
                    {selectedOpportunity.winThemes.length === 1 ? 'Theme' : 'Themes'}
                  </button>
                )}
              </div>
            )}
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No win theme rows match your current filter.{' '}
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setReadinessFilter('all');
              }}
              className="text-[#8E2439] font-medium hover:underline"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[820px]">
              <thead>
                <tr className="bg-[#14161A] text-white text-xs">
                  <th className="py-3 pl-4 pr-2 font-semibold w-14 font-mono">#</th>
                  <th className="py-3 px-3 font-semibold w-[17%]">Hot Buttons</th>
                  <th className="py-3 px-3 font-semibold w-[18%]">
                    Discriminator (Feature)
                  </th>
                  <th className="py-3 px-3 font-semibold w-[18%]">
                    Quantified Benefit to Customer
                  </th>
                  <th className="py-3 px-3 font-semibold w-[19%]">
                    Verifiable Proof
                  </th>
                  <th className="py-3 px-3 font-semibold w-[18%]">
                    Ghosting Angle
                  </th>
                  {canEdit && (
                    <th className="py-3 pl-2 pr-4 font-semibold text-right w-28">
                      Actions
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm align-top">
                {filteredRows.map((row) => {
                  const oppIndex = oppRows.findIndex((r) => r.id === row.id);
                  const isSelected = activeRow?.id === row.id;
                  const filledCount = countFilledElements(row);
                  const isDeleting = confirmDeleteId === row.id;

                  return (
                    <tr
                      key={row.id}
                      onClick={() => setActiveRowId(row.id)}
                      onDoubleClick={() => canEdit && handleOpenEdit(row)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-[#FDF2F4]/70'
                          : 'bg-white hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-3.5 pl-4 pr-2 align-top">
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className={`font-mono tabular-nums text-xs font-semibold ${
                              isSelected ? 'text-[#8E2439]' : 'text-slate-500'
                            }`}
                          >
                            {String(oppIndex + 1).padStart(2, '0')}
                          </span>
                          <span
                            className={`text-[11px] font-mono tabular-nums ${
                              filledCount === 5 ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                            title={`${filledCount} of 5 matrix elements completed`}
                          >
                            {filledCount}/5
                          </span>
                          {canEdit && !isFiltered && oppRows.length > 1 && (
                            <div
                              className="flex items-center gap-0.5 mt-0.5"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                disabled={oppIndex === 0}
                                onClick={() => onMoveWinTheme(row.id, 'up')}
                                className="p-0.5 text-slate-400 hover:text-slate-700 disabled:opacity-30 disabled:cursor-not-allowed rounded"
                                aria-label="Move theme up"
                                title="Move up"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={oppIndex === oppRows.length - 1}
                                onClick={() => onMoveWinTheme(row.id, 'down')}
                                className="p-0.5 text-slate-400 hover:text-slate-700 disabled:opacity-30 disabled:cursor-not-allowed rounded"
                                aria-label="Move theme down"
                                title="Move down"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-3 leading-relaxed">
                        {isFilled(row.hotButton) ? (
                          <div className="font-medium text-slate-900 whitespace-pre-line">
                            {row.hotButton}
                          </div>
                        ) : (
                          <span className="text-xs italic text-amber-700">
                            Needs hot button
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-3 leading-relaxed">
                        {isFilled(row.discriminator) ? (
                          <div className="text-slate-800 whitespace-pre-line">
                            {row.discriminator}
                          </div>
                        ) : (
                          <span className="text-xs italic text-amber-700">
                            Needs discriminator
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-3 leading-relaxed">
                        {isFilled(row.quantifiedBenefit) ? (
                          <div className="font-medium text-[#8E2439] whitespace-pre-line">
                            {row.quantifiedBenefit}
                          </div>
                        ) : (
                          <span className="text-xs italic text-amber-700">
                            Needs quantified benefit
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-3 leading-relaxed">
                        {isFilled(row.verifiableProof) ? (
                          <div className="text-slate-700 whitespace-pre-line">
                            {row.verifiableProof}
                          </div>
                        ) : (
                          <span className="text-xs italic text-amber-700">
                            Needs verifiable proof
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-3 leading-relaxed">
                        {isFilled(row.ghostingAngle) ? (
                          <div className="text-slate-700 whitespace-pre-line">
                            {row.ghostingAngle}
                          </div>
                        ) : (
                          <span className="text-xs italic text-amber-700">
                            Needs ghosting angle
                          </span>
                        )}
                      </td>

                      {canEdit && (
                        <td
                          className="py-3.5 pl-2 pr-4 text-right align-top"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {isDeleting ? (
                            <div className="flex flex-col items-end gap-1.5">
                              <span className="text-[11px] font-medium text-red-700">
                                Remove?
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeleteWinTheme(row.id);
                                    setConfirmDeleteId(null);
                                  }}
                                  className="px-2 py-0.5 text-[11px] font-medium text-white bg-red-600 rounded hover:bg-red-700"
                                >
                                  Yes
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-0.5 text-[11px] font-medium text-slate-600 bg-slate-100 rounded hover:bg-slate-200"
                                >
                                  No
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(row)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap"
                                title="Edit win theme"
                                aria-label="Edit win theme"
                              >
                                <Pencil className="w-3 h-3" />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(row.id)}
                                className="p-1.5 text-slate-400 hover:text-red-700 rounded hover:bg-red-50 transition-colors"
                                title="Delete win theme"
                                aria-label="Delete win theme"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Synthesized Win Theme Statement Preview */}
      {activeRow && (
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="font-semibold text-slate-900 text-sm">
                  Synthesized Win Theme Statement
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  Theme {String(activeRowIndex + 1).padStart(2, '0')} of{' '}
                  {String(oppRows.length).padStart(2, '0')}
                </span>
                <span aria-hidden="true">·</span>
                <span
                  className={`font-mono tabular-nums font-medium ${
                    countFilledElements(activeRow) === 5
                      ? 'text-emerald-700'
                      : 'text-amber-700'
                  }`}
                >
                  {countFilledElements(activeRow)}/5 elements complete
                </span>
              </div>
              <p className="mt-2.5 text-sm text-slate-800 leading-relaxed max-w-4xl">
                {synthesizeWinThemeStatement(activeRow)}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {canEdit && (
                <button
                  type="button"
                  onClick={() => handleOpenEdit(activeRow)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#8E2439] rounded-md hover:bg-[#751C2E] transition-colors whitespace-nowrap shrink-0"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Edit Theme
                </button>
              )}
              <button
                type="button"
                onClick={handleCopyStatement}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                {copiedStatement ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    Copied Statement
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-slate-500" />
                    Copy Statement
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Win Theme Modal Dialog */}
      {formOpen && canEdit && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="win-theme-modal-title"
          onClick={handleCloseForm}
        >
          <div
            className="w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-white border border-slate-200 rounded-lg shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 bg-white border-b border-slate-200 flex items-center justify-between gap-3 sticky top-0 z-10">
              <div>
                <h2
                  id="win-theme-modal-title"
                  className="text-base font-semibold text-slate-900"
                >
                  {editingId ? 'Edit Win Theme' : 'Add Win Theme'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {selectedOpportunity
                    ? `${selectedOpportunity.agency} — ${selectedOpportunity.title}`
                    : 'Map customer hot buttons to discriminators, quantified benefits, verifiable proof, and ghosting angles.'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleCloseForm}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded hover:bg-slate-100"
                aria-label="Close dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="p-6 space-y-5">
              {formError && (
                <div className="px-3.5 py-2.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-1">
                    Hot Buttons
                  </label>
                  <p className="text-[11px] text-slate-500 mb-1.5">
                    Customer pain points, mission priorities, or Section M evaluation drivers
                  </p>
                  <textarea
                    rows={3}
                    value={draft.hotButton}
                    onChange={(e) => {
                      setDraft((d) => ({ ...d, hotButton: e.target.value }));
                      if (formError) setFormError(null);
                    }}
                    placeholder="e.g., Slow ATO accreditation cycles delaying mission app deployments"
                    className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#8E2439]/20 focus:border-[#8E2439]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-1">
                    Discriminator (Feature)
                  </label>
                  <p className="text-[11px] text-slate-500 mb-1.5">
                    Unique capability, methodology, tool, or staffing advantage TENICA offers
                  </p>
                  <textarea
                    rows={3}
                    value={draft.discriminator}
                    onChange={(e) => {
                      setDraft((d) => ({ ...d, discriminator: e.target.value }));
                      if (formError) setFormError(null);
                    }}
                    placeholder="e.g., Pre-built Continuous ATO (cATO) & automated RMF compliance pipeline"
                    className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#8E2439]/20 focus:border-[#8E2439]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-1">
                    Quantified Benefit to Customer
                  </label>
                  <p className="text-[11px] text-slate-500 mb-1.5">
                    Concrete metric: % faster, $ saved, uptime improvement, or risk reduction
                  </p>
                  <textarea
                    rows={3}
                    value={draft.quantifiedBenefit}
                    onChange={(e) => {
                      setDraft((d) => ({ ...d, quantifiedBenefit: e.target.value }));
                      if (formError) setFormError(null);
                    }}
                    placeholder="e.g., Cuts initial accreditation time by 60% (from 9 months to 3.5 months)"
                    className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#8E2439]/20 focus:border-[#8E2439]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-1">
                    Verifiable Proof
                  </label>
                  <p className="text-[11px] text-slate-500 mb-1.5">
                    Past performance, CPARS ratings, contract results, or auditable outcomes
                  </p>
                  <textarea
                    rows={3}
                    value={draft.verifiableProof}
                    onChange={(e) => {
                      setDraft((d) => ({ ...d, verifiableProof: e.target.value }));
                      if (formError) setFormError(null);
                    }}
                    placeholder="e.g., Delivered 14 IL5/IL6 ATOs for Army & DISA with 100% on-time approval (CPARS: Exceptional)"
                    className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#8E2439]/20 focus:border-[#8E2439]"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-800 mb-1">
                    Ghosting Angle
                  </label>
                  <p className="text-[11px] text-slate-500 mb-1.5">
                    How to spotlight competitor or incumbent risks ethically without naming them
                  </p>
                  <textarea
                    rows={3}
                    value={draft.ghostingAngle}
                    onChange={(e) => {
                      setDraft((d) => ({ ...d, ghostingAngle: e.target.value }));
                      if (formError) setFormError(null);
                    }}
                    placeholder="e.g., Highlight schedule risk of vendors relying on manual spreadsheet-based RMF packages that stall in security review"
                    className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#8E2439]/20 focus:border-[#8E2439]"
                  />
                </div>
              </div>

              {/* Live Draft Statement Preview */}
              <div className="px-4 py-3 bg-slate-50 border border-slate-200 rounded-md">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mb-1">
                  <span className="font-semibold text-slate-700">
                    Live Win Theme Statement Preview
                  </span>
                  <span className="font-mono tabular-nums">
                    {countFilledElements(draft)}/5 elements populated
                  </span>
                </div>
                <p className="text-sm text-slate-700 leading-relaxed">
                  {synthesizeWinThemeStatement(draft)}
                </p>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={handleCloseForm}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#8E2439] rounded-md hover:bg-[#751C2E] transition-colors whitespace-nowrap"
                >
                  {editingId ? 'Save Changes' : 'Add to Matrix'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
