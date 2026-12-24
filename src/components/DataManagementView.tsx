import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Lock,
  Presentation,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import { Opportunity, STAGE_MAP } from '../types/govcon';
import { SafeUser } from '../types/auth';
import { ExcelIngestOperation } from '../hooks/useGovConStore';
import { formatCurrency } from '../utils/dateUtils';
import {
  buildInitialMilestonesFromTimeline,
  downloadOpportunityExcelTemplate,
  EXCEL_TEMPLATE_COLUMNS,
  ParsedExcelOpportunityRow,
  parseOpportunityExcelFile,
  RowIngestAction,
} from '../utils/excelOpportunities';

interface DataManagementViewProps {
  opportunities: Opportunity[];
  users: SafeUser[];
  opportunityCount: number;
  milestoneCount: number;
  activityCount: number;
  amendmentCount: number;
  winThemeCount: number;
  defaultCaptureManager: string;
  canEdit: boolean;
  onOpenPptxExport: () => void;
  onExportJson: () => void;
  onImportJson: (jsonText: string) => { ok: boolean; error?: string };
  onIngestExcel: (operations: ExcelIngestOperation[]) => { added: number; replaced: number };
  onClearAllData: () => void;
  onNotify: (message: string) => void;
}

type ReviewFilter = 'all' | 'duplicate' | 'new' | 'invalid';

export const DataManagementView: React.FC<DataManagementViewProps> = ({
  opportunities,
  users,
  opportunityCount,
  milestoneCount,
  activityCount,
  amendmentCount,
  winThemeCount,
  defaultCaptureManager,
  canEdit,
  onOpenPptxExport,
  onExportJson,
  onImportJson,
  onIngestExcel,
  onClearAllData,
  onNotify,
}) => {
  const jsonFileInputRef = useRef<HTMLInputElement>(null);
  const excelFileInputRef = useRef<HTMLInputElement>(null);

  const [confirmReset, setConfirmReset] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  // Excel ingest review state
  const [excelError, setExcelError] = useState<string | null>(null);
  const [excelResultMessage, setExcelResultMessage] = useState<string | null>(null);
  const [stagedFileName, setStagedFileName] = useState<string | null>(null);
  const [stagedSheetName, setStagedSheetName] = useState<string | null>(null);
  const [stagedRows, setStagedRows] = useState<ParsedExcelOpportunityRow[]>([]);
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>('all');

  const handleJsonFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!canEdit) return;
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const result = onImportJson(String(reader.result || ''));
      if (!result.ok) {
        setImportError(result.error || 'Import failed.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleGenerateExcelTemplate = async () => {
    try {
      const fileName = await downloadOpportunityExcelTemplate(users);
      onNotify(`Downloaded Excel capture template: ${fileName}`);
    } catch {
      setExcelError('Could not generate the Excel template. Please try again.');
    }
  };

  const handleExcelFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!canEdit) return;
    const file = e.target.files?.[0];
    if (!file) return;
    setExcelError(null);
    setExcelResultMessage(null);

    const reader = new FileReader();
    reader.onload = () => {
      const buffer = reader.result;
      if (!(buffer instanceof ArrayBuffer)) {
        setExcelError('Could not read the selected Excel file.');
        return;
      }
      const parsed = parseOpportunityExcelFile(buffer, opportunities, defaultCaptureManager);
      if (!parsed.ok) {
        setExcelError(parsed.error || 'Could not parse spreadsheet.');
        setStagedRows([]);
        setStagedFileName(null);
        setStagedSheetName(null);
        return;
      }
      setStagedFileName(file.name);
      setStagedSheetName(parsed.sheetName || null);
      setStagedRows(parsed.rows);
      setReviewFilter('all');
    };
    reader.onerror = () => {
      setExcelError('Failed to read the selected spreadsheet file.');
    };
    reader.readAsArrayBuffer(file);
    e.target.value = '';
  };

  const handleSetRowAction = (rowNumber: number, action: RowIngestAction) => {
    setStagedRows((prev) =>
      prev.map((row) => (row.rowNumber === rowNumber ? { ...row, action } : row))
    );
  };

  const handleBulkDuplicateAction = (action: 'ignore' | 'replace') => {
    setStagedRows((prev) =>
      prev.map((row) => (row.status === 'duplicate' ? { ...row, action } : row))
    );
  };

  const handleCancelExcelReview = () => {
    setStagedRows([]);
    setStagedFileName(null);
    setStagedSheetName(null);
    setExcelError(null);
    setReviewFilter('all');
  };

  const reviewStats = useMemo(() => {
    let newCount = 0;
    let duplicateCount = 0;
    let invalidCount = 0;
    let toAdd = 0;
    let toReplace = 0;
    let toIgnore = 0;

    for (const row of stagedRows) {
      if (row.status === 'new') newCount += 1;
      else if (row.status === 'duplicate') duplicateCount += 1;
      else invalidCount += 1;

      if (row.action === 'add' && row.status === 'new') toAdd += 1;
      else if (row.action === 'replace' && row.status === 'duplicate') toReplace += 1;
      else toIgnore += 1;
    }

    return { newCount, duplicateCount, invalidCount, toAdd, toReplace, toIgnore };
  }, [stagedRows]);

  const filteredStagedRows = useMemo(() => {
    if (reviewFilter === 'all') return stagedRows;
    return stagedRows.filter((row) => row.status === reviewFilter);
  }, [stagedRows, reviewFilter]);

  const handleApplyExcelIngest = () => {
    if (!canEdit || stagedRows.length === 0) return;

    const operations: ExcelIngestOperation[] = [];
    for (const row of stagedRows) {
      if (row.status === 'new' && row.action === 'add') {
        operations.push({
          action: 'add',
          opportunity: row.opportunity,
          initialMilestones: buildInitialMilestonesFromTimeline(row.initialTimeline),
        });
      } else if (
        row.status === 'duplicate' &&
        row.action === 'replace' &&
        row.matchedOpportunity
      ) {
        operations.push({
          action: 'replace',
          existingOpportunityId: row.matchedOpportunity.id,
          opportunity: row.opportunity,
          initialMilestones: buildInitialMilestonesFromTimeline(row.initialTimeline),
        });
      }
    }

    if (operations.length === 0) return;

    const { added, replaced } = onIngestExcel(operations);
    const ignored = stagedRows.length - added - replaced;

    const parts: string[] = [];
    if (added > 0) parts.push(`${added} new ${added === 1 ? 'opportunity' : 'opportunities'} added`);
    if (replaced > 0)
      parts.push(`${replaced} existing ${replaced === 1 ? 'opportunity' : 'opportunities'} replaced`);
    if (ignored > 0) parts.push(`${ignored} ignored`);

    const summary = `Excel ingest complete: ${parts.join(', ')}.`;
    setExcelResultMessage(summary);
    onNotify(summary);
    setStagedRows([]);
    setStagedFileName(null);
    setStagedSheetName(null);
    setReviewFilter('all');
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
          Data Management
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Generate and ingest opportunity capture Excel spreadsheets, export executive PowerPoint briefings, and manage pipeline backups.
        </p>
      </div>

      {/* Workspace Record Summary Strip */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-y-4 lg:divide-x lg:divide-slate-200">
          <div className="pr-4">
            <div className="text-xs text-slate-500">Opportunities</div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {opportunityCount}
            </div>
          </div>

          <div className="lg:px-5 pr-4">
            <div className="text-xs text-slate-500">Gov Milestones</div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {milestoneCount}
            </div>
          </div>

          <div className="lg:px-5 pr-4">
            <div className="text-xs text-slate-500">Capture Activities</div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {activityCount}
            </div>
          </div>

          <div className="lg:pl-5">
            <div className="text-xs text-slate-500">Strategy &amp; Amendments</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                {winThemeCount}
              </span>
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                win themes · {amendmentCount} amendments
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Excel Opportunity Capture Template & Ingest */}
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <h2 className="text-base font-semibold text-slate-900">
              Excel Opportunity Capture Template &amp; Ingest
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Generate an Excel workbook containing every field needed for initial opportunity capture (one row per opportunity), then ingest your completed file. Already-captured opportunities are automatically identified so you can choose to ignore or replace each record.
            </p>
            <div className="text-xs text-slate-500 pt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-mono tabular-nums">
                {EXCEL_TEMPLATE_COLUMNS.length} capture columns
              </span>
              <span aria-hidden="true">·</span>
              <span>In-cell dropdowns for capture fields &amp; dates</span>
              <span aria-hidden="true">·</span>
              <span>Includes Field Guide sheet</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleGenerateExcelTemplate}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
              Generate Excel Template (.xlsx)
            </button>

            {canEdit ? (
              <>
                <button
                  type="button"
                  onClick={() => excelFileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#14161A] rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap"
                >
                  <Upload className="w-4 h-4" />
                  Ingest Excel Spreadsheet
                </button>
                <input
                  ref={excelFileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
                  onChange={handleExcelFileChange}
                  className="hidden"
                />
              </>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 whitespace-nowrap">
                <Lock className="w-3.5 h-3.5" />
                Read-Only accounts cannot ingest spreadsheets.
              </span>
            )}
          </div>
        </div>

        {excelError && (
          <div className="mt-4 px-4 py-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md flex items-start justify-between gap-3">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{excelError}</span>
            </div>
            <button
              type="button"
              onClick={() => setExcelError(null)}
              className="text-red-500 hover:text-red-800 shrink-0"
              aria-label="Dismiss error"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {excelResultMessage && (
          <div className="mt-4 px-4 py-3 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md flex items-start justify-between gap-3">
            <div className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
              <span>{excelResultMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setExcelResultMessage(null)}
              className="text-emerald-600 hover:text-emerald-900 shrink-0"
              aria-label="Dismiss notice"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Staged Excel Ingest Review & Duplicate Resolution */}
        {stagedRows.length > 0 && (
          <div className="mt-6 pt-6 border-t border-slate-200 space-y-4">
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  Ingest Review: {stagedFileName}
                  {stagedSheetName && (
                    <span className="font-normal text-slate-500"> ({stagedSheetName})</span>
                  )}
                </div>
                <div className="mt-1 text-xs text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono tabular-nums">
                  <span>{stagedRows.length} rows parsed</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-emerald-700 font-medium">{reviewStats.newCount} new</span>
                  <span aria-hidden="true">·</span>
                  <span
                    className={
                      reviewStats.duplicateCount > 0
                        ? 'text-amber-700 font-medium'
                        : 'text-slate-500'
                    }
                  >
                    {reviewStats.duplicateCount} already captured
                  </span>
                  {reviewStats.invalidCount > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-red-700 font-medium">
                        {reviewStats.invalidCount} invalid
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {/* Filter Tabs */}
                <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-md border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setReviewFilter('all')}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                      reviewFilter === 'all'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    All ({stagedRows.length})
                  </button>
                  {reviewStats.duplicateCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setReviewFilter('duplicate')}
                      className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                        reviewFilter === 'duplicate'
                          ? 'bg-white text-amber-800 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Already Captured ({reviewStats.duplicateCount})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setReviewFilter('new')}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                      reviewFilter === 'new'
                        ? 'bg-white text-emerald-800 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    New ({reviewStats.newCount})
                  </button>
                  {reviewStats.invalidCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setReviewFilter('invalid')}
                      className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                        reviewFilter === 'invalid'
                          ? 'bg-white text-red-700 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Invalid ({reviewStats.invalidCount})
                    </button>
                  )}
                </div>

                {/* Bulk Duplicate Resolution Actions */}
                {reviewStats.duplicateCount > 0 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleBulkDuplicateAction('ignore')}
                      className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
                    >
                      Ignore All Duplicates
                    </button>
                    <button
                      type="button"
                      onClick={() => handleBulkDuplicateAction('replace')}
                      className="px-2.5 py-1.5 text-xs font-medium text-[#8E2439] bg-white border border-[#8E2439]/40 rounded-md hover:bg-[#FDF2F4] transition-colors whitespace-nowrap"
                    >
                      Replace All Duplicates
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Parsed Rows Table */}
            <div className="border border-slate-200 rounded-md overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-2.5 px-3 w-14 font-mono">Row</th>
                    <th className="py-2.5 px-3 min-w-[240px]">Opportunity</th>
                    <th className="py-2.5 px-3 min-w-[160px]">Stage &amp; Value</th>
                    <th className="py-2.5 px-3 min-w-[260px]">Capture Status</th>
                    <th className="py-2.5 px-3 text-right w-44">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {filteredStagedRows.map((row) => {
                    const stageLabel = STAGE_MAP[row.opportunity.stage]?.label || row.opportunity.stage;
                    const totalYears = row.opportunity.baseYears + row.opportunity.optionYears;
                    const existing = row.matchedOpportunity;
                    const isIgnored = row.action === 'ignore';

                    return (
                      <tr
                        key={row.rowNumber}
                        className={`align-top transition-colors ${
                          row.status === 'invalid'
                            ? 'bg-red-50/40'
                            : row.status === 'duplicate' && row.action === 'replace'
                              ? 'bg-amber-50/40'
                              : isIgnored
                                ? 'bg-slate-50/60 text-slate-500'
                                : 'bg-white hover:bg-slate-50/70'
                        }`}
                      >
                        <td className="py-3 px-3 font-mono tabular-nums text-slate-500">
                          {row.rowNumber}
                        </td>

                        <td className="py-3 px-3">
                          <div className="font-semibold text-slate-900">
                            {row.opportunity.title || '(Missing Title)'}
                          </div>
                          <div className="mt-0.5 text-slate-600 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                            <span>{row.opportunity.agency || '(Missing Agency)'}</span>
                            {row.opportunity.subAgency &&
                              row.opportunity.subAgency !== row.opportunity.agency && (
                                <>
                                  <span aria-hidden="true">/</span>
                                  <span>{row.opportunity.subAgency}</span>
                                </>
                              )}
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-[11px] text-slate-500">
                              {row.opportunity.solicitationNumber}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{row.opportunity.contractorRole}</span>
                          </div>
                        </td>

                        <td className="py-3 px-3">
                          <div className="font-medium text-slate-800">{stageLabel}</div>
                          <div className="mt-0.5 font-mono tabular-nums text-slate-600">
                            {formatCurrency(row.opportunity.estimatedValue)}
                            <span className="text-slate-400"> · </span>
                            {row.opportunity.pWin}% pWin
                          </div>
                          {totalYears > 0 && (
                            <div className="mt-0.5 font-mono tabular-nums text-[11px] text-slate-500">
                              {formatCurrency(row.opportunity.estimatedValuePerYear)}/yr ×{' '}
                              {totalYears} {totalYears === 1 ? 'yr' : 'yrs'}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-3 space-y-1">
                          {row.status === 'new' && (
                            <div className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              <span>New Opportunity</span>
                            </div>
                          )}

                          {row.status === 'duplicate' && existing && (
                            <div className="space-y-1">
                              <div className="inline-flex items-center gap-1.5 font-medium text-amber-800">
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-600" />
                                <span>Already Captured ({row.matchReason})</span>
                              </div>
                              <div className="text-[11px] text-slate-600 leading-snug">
                                <span className="font-medium text-slate-700">Existing:</span>{' '}
                                {existing.title} ·{' '}
                                <span className="font-mono">{existing.solicitationNumber}</span> ·{' '}
                                {STAGE_MAP[existing.stage]?.label || existing.stage} ·{' '}
                                <span className="font-mono tabular-nums">
                                  {formatCurrency(existing.estimatedValue)}
                                </span>{' '}
                                · <span className="font-mono tabular-nums">{existing.pWin}%</span>
                              </div>
                            </div>
                          )}

                          {row.status === 'invalid' && (
                            <div className="space-y-1">
                              <div className="inline-flex items-center gap-1.5 font-medium text-red-700">
                                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                <span>Invalid Row</span>
                              </div>
                              <div className="text-[11px] text-red-700">
                                {row.errors.join(' · ')}
                              </div>
                            </div>
                          )}

                          {row.warnings.length > 0 && (
                            <div className="text-[11px] text-amber-700">
                              Note: {row.warnings.join(' · ')}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-3 text-right">
                          {row.status === 'duplicate' ? (
                            <div
                              className="inline-flex items-center p-0.5 bg-slate-100 border border-slate-200 rounded-md"
                              role="group"
                              aria-label={`Resolution for row ${row.rowNumber}`}
                            >
                              <button
                                type="button"
                                onClick={() => handleSetRowAction(row.rowNumber, 'ignore')}
                                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                                  row.action === 'ignore'
                                    ? 'bg-white text-slate-900 shadow-xs'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                Ignore
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSetRowAction(row.rowNumber, 'replace')}
                                className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors whitespace-nowrap ${
                                  row.action === 'replace'
                                    ? 'bg-[#8E2439] text-white'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                Replace
                              </button>
                            </div>
                          ) : row.status === 'new' ? (
                            <div
                              className="inline-flex items-center p-0.5 bg-slate-100 border border-slate-200 rounded-md"
                              role="group"
                              aria-label={`Import decision for row ${row.rowNumber}`}
                            >
                              <button
                                type="button"
                                onClick={() => handleSetRowAction(row.rowNumber, 'add')}
                                className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors whitespace-nowrap ${
                                  row.action === 'add'
                                    ? 'bg-emerald-700 text-white'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                Add
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSetRowAction(row.rowNumber, 'ignore')}
                                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                                  row.action === 'ignore'
                                    ? 'bg-white text-slate-900 shadow-xs'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                Ignore
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">Excluded</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Apply / Cancel Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <div className="space-y-0.5">
                <div className="text-xs font-medium text-slate-800 font-mono tabular-nums">
                  Ready to apply: {reviewStats.toAdd} to add · {reviewStats.toReplace} to replace ·{' '}
                  {reviewStats.toIgnore} ignored
                </div>
                <div className="text-[11px] text-slate-500">
                  Replacing an opportunity updates its capture fields while preserving existing Win Themes, Activities, and Amendments.
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleCancelExcelReview}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={reviewStats.toAdd + reviewStats.toReplace === 0}
                  onClick={handleApplyExcelIngest}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#8E2439] rounded-md hover:bg-[#751C2E] disabled:bg-slate-300 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                >
                  Apply Import ({reviewStats.toAdd + reviewStats.toReplace})
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Executive Briefing PowerPoint Export */}
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <h2 className="text-base font-semibold text-slate-900">
              Executive PowerPoint Briefing
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Build a 16:9 TENICA-branded slide deck containing your Executive Summary &amp; Pipeline Ledger, Pipeline Value Forecast chart, Initial Win Theme Matrix tables, Opportunity Timeline Waterfall, Events Calendar, and upcoming Capture Activities.
            </p>
          </div>
          <div className="shrink-0">
            <button
              type="button"
              onClick={onOpenPptxExport}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#8E2439] rounded-md hover:bg-[#751C2E] transition-colors whitespace-nowrap"
            >
              <Presentation className="w-4 h-4" />
              Export PowerPoint (.pptx)
            </button>
          </div>
        </div>
      </div>

      {/* JSON Backup Export & Import */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
        <div className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col justify-between gap-5">
          <div className="space-y-1.5">
            <h2 className="text-base font-semibold text-slate-900">
              Export Pipeline Backup
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Download a full JSON archive of all opportunities, government milestones, capture activities, RFP amendments, and Win Theme Matrix entries for offline backup or migration.
            </p>
          </div>

          <div>
            <button
              type="button"
              onClick={onExportJson}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4 text-slate-600" />
              Export
            </button>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col justify-between gap-5">
          <div className="space-y-1.5">
            <h2 className="text-base font-semibold text-slate-900">
              Import Pipeline Backup
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Restore a previously exported TENICA GovCapture JSON file. Importing replaces the current workspace dataset and creates a reversible entry in your Undo stack.
            </p>
            {importError && (
              <div className="mt-2 px-3 py-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md">
                {importError}
              </div>
            )}
          </div>

          <div>
            {canEdit ? (
              <>
                <button
                  type="button"
                  onClick={() => jsonFileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
                >
                  <Upload className="w-4 h-4 text-slate-600" />
                  Import
                </button>
                <input
                  ref={jsonFileInputRef}
                  type="file"
                  accept="application/json"
                  onChange={handleJsonFileChange}
                  className="hidden"
                />
              </>
            ) : (
              <div className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                <Lock className="w-3.5 h-3.5" />
                Read-Only accounts cannot import pipeline data.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Workspace Data Reset */}
      {canEdit && opportunityCount > 0 && (
        <div className="bg-white border border-slate-200 rounded-lg p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Clear Workspace Data
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Remove all pipeline opportunities, milestones, activities, amendments, and win themes. You can revert this action from the Undo stack.
              </p>
            </div>

            {confirmReset ? (
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs font-medium text-red-700">
                  Clear all records?
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onClearAllData();
                    setConfirmReset(false);
                  }}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-red-600 rounded-md hover:bg-red-700 transition-colors whitespace-nowrap"
                >
                  Confirm Clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-md hover:bg-slate-200 transition-colors whitespace-nowrap"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-red-700 bg-white border border-slate-300 rounded-md hover:bg-red-50 hover:border-red-200 transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Clear All Data
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
