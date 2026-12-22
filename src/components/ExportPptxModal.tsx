import React, { useState } from 'react';
import { FileSpreadsheet, Loader2, X } from 'lucide-react';
import { formatMonthYear, getTodayISO, parseISODate } from '../utils/dateUtils';

export interface PptxExportOptions {
  presentationTitle: string;
  includePipeline: boolean;
  includeWaterfall: boolean;
  includeCalendar: boolean;
  includeActivitiesSlide: boolean;
  waterfallHorizon: '60d' | '90d' | 'fit';
  calendarYear: number;
  calendarMonth: number;
}

interface ExportPptxModalProps {
  isOpen: boolean;
  isExporting: boolean;
  opportunityCount: number;
  milestoneCount: number;
  activityCount: number;
  onClose: () => void;
  onExport: (options: PptxExportOptions) => Promise<void>;
}

export const ExportPptxModal: React.FC<ExportPptxModalProps> = ({
  isOpen,
  isExporting,
  opportunityCount,
  milestoneCount,
  activityCount,
  onClose,
  onExport,
}) => {
  const today = parseISODate(getTodayISO());
  const [title, setTitle] = useState('TENICA Global Solutions — BD Pipeline Review');
  const [includePipeline, setIncludePipeline] = useState(true);
  const [includeWaterfall, setIncludeWaterfall] = useState(true);
  const [includeCalendar, setIncludeCalendar] = useState(true);
  const [includeActivitiesSlide, setIncludeActivitiesSlide] = useState(true);
  const [waterfallHorizon, setWaterfallHorizon] = useState<'60d' | '90d' | 'fit'>('90d');
  const [monthOffset, setMonthOffset] = useState<number>(0);

  if (!isOpen) return null;

  const targetMonthDate = new Date(today.getFullYear(), today.getMonth() + monthOffset, 1);
  const calendarYear = targetMonthDate.getFullYear();
  const calendarMonth = targetMonthDate.getMonth();

  const nothingSelected =
    !includePipeline && !includeWaterfall && !includeCalendar && !includeActivitiesSlide;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (nothingSelected || isExporting) return;
    await onExport({
      presentationTitle: title.trim() || 'TENICA Global Solutions — BD Pipeline Review',
      includePipeline,
      includeWaterfall,
      includeCalendar,
      includeActivitiesSlide,
      waterfallHorizon,
      calendarYear,
      calendarMonth,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-pptx-title"
    >
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="w-5 h-5 text-[#8E2439]" />
            <h2 id="export-pptx-title" className="text-base font-semibold text-slate-900">
              Export PowerPoint Presentation (.pptx)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isExporting}
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-100 disabled:opacity-40"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Deck Cover Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
            />
          </div>

          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-slate-700">
              Included Briefing Slides (16:9 Widescreen)
            </div>

            <label className="flex items-start gap-3 p-3 border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer">
              <input
                type="checkbox"
                checked={includePipeline}
                onChange={(e) => setIncludePipeline(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-blue-700"
              />
              <div className="text-xs">
                <div className="font-semibold text-slate-900">
                  Executive Summary & Pipeline Ledger
                </div>
                <div className="text-slate-500 mt-0.5 tabular-nums">
                  KPI rollup, 8-stage lifecycle funnel, and table of {opportunityCount} pursuits
                </div>
              </div>
            </label>

            <label className="flex items-start gap-3 p-3 border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer">
              <input
                type="checkbox"
                checked={includeWaterfall}
                onChange={(e) => setIncludeWaterfall(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-blue-700"
              />
              <div className="text-xs">
                <div className="font-semibold text-slate-900">
                  Opportunity Timeline Waterfall
                </div>
                <div className="text-slate-500 mt-0.5 tabular-nums">
                  Visual Gantt waterfall plotting {milestoneCount} Gov milestones and spans with Today marker
                </div>
              </div>
            </label>

            <label className="flex items-start gap-3 p-3 border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer">
              <input
                type="checkbox"
                checked={includeCalendar}
                onChange={(e) => setIncludeCalendar(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-blue-700"
              />
              <div className="text-xs">
                <div className="font-semibold text-slate-900">
                  Events & Deadlines Calendar Grid
                </div>
                <div className="text-slate-500 mt-0.5">
                  Full monthly grid showing Gov deadlines, Industry Days, Protests, and internal tasks
                </div>
              </div>
            </label>

            <label className="flex items-start gap-3 p-3 border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer">
              <input
                type="checkbox"
                checked={includeActivitiesSlide}
                onChange={(e) => setIncludeActivitiesSlide(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-blue-700"
              />
              <div className="text-xs">
                <div className="font-semibold text-slate-900">
                  Upcoming Deadlines & Action Plan
                </div>
                <div className="text-slate-500 mt-0.5 tabular-nums">
                  Chronological milestones and priority breakdown of {activityCount} capture activities
                </div>
              </div>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Waterfall Time Horizon
              </label>
              <select
                value={waterfallHorizon}
                onChange={(e) => setWaterfallHorizon(e.target.value as '60d' | '90d' | 'fit')}
                disabled={!includeWaterfall}
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md disabled:bg-slate-100 disabled:text-slate-400"
              >
                <option value="60d">60-Day Tactical Window</option>
                <option value="90d">90-Day Quarterly Window</option>
                <option value="fit">Full Span (All Dates)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Calendar Grid Month
              </label>
              <select
                value={monthOffset}
                onChange={(e) => setMonthOffset(Number(e.target.value))}
                disabled={!includeCalendar}
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md disabled:bg-slate-100 disabled:text-slate-400"
              >
                {[0, 1, 2].map((offset) => {
                  const d = new Date(today.getFullYear(), today.getMonth() + offset, 1);
                  return (
                    <option key={offset} value={offset}>
                      {formatMonthYear(d.getFullYear(), d.getMonth())}
                      {offset === 0 ? ' (Current)' : ''}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              disabled={isExporting}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={nothingSelected || isExporting}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#8E2439] rounded-md hover:bg-[#751C2E] disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
            >
              {isExporting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Building Slides...
                </>
              ) : (
                'Download Presentation (.pptx)'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
