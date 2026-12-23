import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  CalendarRange,
  ChevronRight,
  RotateCcw,
  TrendingUp,
} from 'lucide-react';
import {
  CaptureActivity,
  GovMilestone,
  LIFECYCLE_STAGES,
  LifecycleStage,
  Opportunity,
  STAGE_MAP,
} from '../types/govcon';
import {
  formatCompactCurrency,
  formatCurrency,
  formatShortDate,
  getTodayISO,
  parseISODate,
  toISODate,
} from '../utils/dateUtils';

interface PipelineForecastViewProps {
  opportunities: Opportunity[];
  milestones: GovMilestone[];
  activities: CaptureActivity[];
  onSelectOpportunity: (id: string) => void;
}

type Granularity = 'month' | 'quarter';
type ChartMode = 'cumulative' | 'period';

interface AnchoredOpportunity {
  opportunity: Opportunity;
  anchorDate: string;
  anchorSource: string;
  weightedValue: number;
}

interface TimeBucket {
  key: string;
  label: string;
  shortLabel: string;
  startISO: string;
  endISO: string;
  periodCeiling: number;
  periodWeighted: number;
  cumulativeCeiling: number;
  cumulativeWeighted: number;
  opportunities: AnchoredOpportunity[];
}

function getDefaultQuarterRange(): { startDate: string; stopDate: string } {
  const now = new Date();
  const year = now.getFullYear();
  const currentQuarter = Math.floor(now.getMonth() / 3); // 0..3
  // Start of previous quarter
  const start = new Date(year, (currentQuarter - 1) * 3, 1);
  // Last day of 3 quarters in the future (currentQuarter + 3)
  const stop = new Date(year, (currentQuarter + 4) * 3, 0);
  return {
    startDate: toISODate(start),
    stopDate: toISODate(stop),
  };
}

function getCurrentFiscalYearRange(): { startDate: string; stopDate: string } {
  // Federal Fiscal Year runs Oct 1 to Sep 30
  const now = new Date();
  const fyStartYear = now.getMonth() >= 9 ? now.getFullYear() : now.getFullYear() - 1;
  return {
    startDate: `${fyStartYear}-10-01`,
    stopDate: `${fyStartYear + 1}-09-30`,
  };
}

function getNext12MonthsRange(): { startDate: string; stopDate: string } {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const stop = new Date(now.getFullYear(), now.getMonth() + 12, 0);
  return {
    startDate: toISODate(start),
    stopDate: toISODate(stop),
  };
}

function resolveOpportunityAnchor(
  opp: Opportunity,
  oppMilestones: GovMilestone[],
  oppActivities: CaptureActivity[]
): { date: string; source: string } {
  const awardMs = oppMilestones
    .filter((m) => m.type === 'anticipated_award' && m.date)
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  if (awardMs) {
    return { date: awardMs.date, source: 'Est. Award' };
  }

  const proposalMs = oppMilestones
    .filter((m) => m.type === 'proposal_due' && m.date)
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  if (proposalMs) {
    return { date: proposalMs.date, source: 'Proposal Due' };
  }

  const datedMilestones = oppMilestones
    .filter((m) => Boolean(m.date))
    .sort((a, b) => b.date.localeCompare(a.date));
  if (datedMilestones.length > 0) {
    return { date: datedMilestones[0].date, source: 'Latest Milestone' };
  }

  const datedActivities = oppActivities
    .filter((a) => Boolean(a.dueDate))
    .sort((a, b) => b.dueDate.localeCompare(a.dueDate));
  if (datedActivities.length > 0) {
    return { date: datedActivities[0].dueDate, source: 'Latest Activity' };
  }

  return { date: opp.updatedAt || getTodayISO(), source: 'Last Updated' };
}

function buildTimeBuckets(
  startISO: string,
  stopISO: string,
  granularity: Granularity,
  items: AnchoredOpportunity[]
): TimeBucket[] {
  if (!startISO || !stopISO || startISO > stopISO) return [];

  const start = parseISODate(startISO);
  const stop = parseISODate(stopISO);
  const buckets: TimeBucket[] = [];

  if (granularity === 'month') {
    let cursor = new Date(start.getFullYear(), start.getMonth(), 1);
    let safety = 0;
    while (cursor <= stop && safety < 240) {
      safety += 1;
      const y = cursor.getFullYear();
      const m = cursor.getMonth();
      const bStart = toISODate(new Date(y, m, 1));
      const bEnd = toISODate(new Date(y, m + 1, 0));
      const shortYear = String(y).slice(2);
      const monthShort = cursor.toLocaleDateString('en-US', { month: 'short' });
      buckets.push({
        key: `${y}-${String(m + 1).padStart(2, '0')}`,
        label: cursor.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
        shortLabel: `${monthShort} '${shortYear}`,
        startISO: bStart,
        endISO: bEnd,
        periodCeiling: 0,
        periodWeighted: 0,
        cumulativeCeiling: 0,
        cumulativeWeighted: 0,
        opportunities: [],
      });
      cursor = new Date(y, m + 1, 1);
    }
  } else {
    const startQ = Math.floor(start.getMonth() / 3);
    let cursor = new Date(start.getFullYear(), startQ * 3, 1);
    let safety = 0;
    while (cursor <= stop && safety < 80) {
      safety += 1;
      const y = cursor.getFullYear();
      const qIdx = Math.floor(cursor.getMonth() / 3); // 0..3
      const bStart = toISODate(new Date(y, qIdx * 3, 1));
      const bEnd = toISODate(new Date(y, (qIdx + 1) * 3, 0));
      buckets.push({
        key: `${y}-Q${qIdx + 1}`,
        label: `Q${qIdx + 1} ${y}`,
        shortLabel: `Q${qIdx + 1} '${String(y).slice(2)}`,
        startISO: bStart,
        endISO: bEnd,
        periodCeiling: 0,
        periodWeighted: 0,
        cumulativeCeiling: 0,
        cumulativeWeighted: 0,
        opportunities: [],
      });
      cursor = new Date(y, (qIdx + 1) * 3, 1);
    }
  }

  for (const item of items) {
    if (item.anchorDate < startISO || item.anchorDate > stopISO) continue;
    const bucket = buckets.find(
      (b) => item.anchorDate >= b.startISO && item.anchorDate <= b.endISO
    );
    if (bucket) {
      bucket.opportunities.push(item);
      bucket.periodCeiling += item.opportunity.estimatedValue;
      bucket.periodWeighted += item.weightedValue;
    }
  }

  let runningCeiling = 0;
  let runningWeighted = 0;
  for (const b of buckets) {
    runningCeiling += b.periodCeiling;
    runningWeighted += b.periodWeighted;
    b.cumulativeCeiling = runningCeiling;
    b.cumulativeWeighted = runningWeighted;
  }

  return buckets;
}

function computeNiceMax(rawMax: number): number {
  if (rawMax <= 0) return 1_000_000;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawMax)));
  const normalized = rawMax / magnitude;
  let niceNormalized: number;
  if (normalized <= 1.2) niceNormalized = 1.25;
  else if (normalized <= 1.5) niceNormalized = 1.6;
  else if (normalized <= 2) niceNormalized = 2;
  else if (normalized <= 2.5) niceNormalized = 2.5;
  else if (normalized <= 3) niceNormalized = 3;
  else if (normalized <= 4) niceNormalized = 4;
  else if (normalized <= 5) niceNormalized = 5;
  else if (normalized <= 6) niceNormalized = 6;
  else if (normalized <= 8) niceNormalized = 8;
  else niceNormalized = 10;
  return niceNormalized * magnitude;
}

export const PipelineForecastView: React.FC<PipelineForecastViewProps> = ({
  opportunities,
  milestones,
  activities,
  onSelectOpportunity,
}) => {
  const defaultRange = useMemo(() => getDefaultQuarterRange(), []);
  const [startDate, setStartDate] = useState(defaultRange.startDate);
  const [stopDate, setStopDate] = useState(defaultRange.stopDate);
  const [granularity, setGranularity] = useState<Granularity>('month');
  const [chartMode, setChartMode] = useState<ChartMode>('cumulative');
  const [agencyFilter, setAgencyFilter] = useState<string>('all');
  const [stageFilter, setStageFilter] = useState<LifecycleStage | 'all'>('all');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [selectedBucketKey, setSelectedBucketKey] = useState<string | null>(null);

  const todayISO = getTodayISO();

  const agencies = useMemo(() => {
    const set = new Set(opportunities.map((o) => o.agency).filter(Boolean));
    return Array.from(set).sort();
  }, [opportunities]);

  const anchoredAll = useMemo<AnchoredOpportunity[]>(() => {
    return opportunities
      .filter((opp) => {
        if (agencyFilter !== 'all' && opp.agency !== agencyFilter) return false;
        if (stageFilter !== 'all' && opp.stage !== stageFilter) return false;
        return true;
      })
      .map((opp) => {
        const oppMs = milestones.filter((m) => m.opportunityId === opp.id);
        const oppActs = activities.filter((a) => a.opportunityId === opp.id);
        const anchor = resolveOpportunityAnchor(opp, oppMs, oppActs);
        return {
          opportunity: opp,
          anchorDate: anchor.date,
          anchorSource: anchor.source,
          weightedValue: opp.estimatedValue * (opp.pWin / 100),
        };
      })
      .sort((a, b) => a.anchorDate.localeCompare(b.anchorDate));
  }, [opportunities, milestones, activities, agencyFilter, stageFilter]);

  const isDateRangeValid = Boolean(startDate && stopDate && startDate <= stopDate);

  const inRangeItems = useMemo(() => {
    if (!isDateRangeValid) return [];
    return anchoredAll.filter(
      (item) => item.anchorDate >= startDate && item.anchorDate <= stopDate
    );
  }, [anchoredAll, startDate, stopDate, isDateRangeValid]);

  const outOfRangeCount = anchoredAll.length - inRangeItems.length;

  const buckets = useMemo(() => {
    if (!isDateRangeValid) return [];
    return buildTimeBuckets(startDate, stopDate, granularity, inRangeItems);
  }, [startDate, stopDate, granularity, inRangeItems, isDateRangeValid]);

  const selectedBucket = useMemo(
    () => buckets.find((b) => b.key === selectedBucketKey) || null,
    [buckets, selectedBucketKey]
  );

  const tableItems = selectedBucket ? selectedBucket.opportunities : inRangeItems;

  const summary = useMemo(() => {
    const totalCeiling = inRangeItems.reduce((s, i) => s + i.opportunity.estimatedValue, 0);
    const totalWeighted = inRangeItems.reduce((s, i) => s + i.weightedValue, 0);
    const totalAnnualCeiling = inRangeItems.reduce(
      (s, i) => s + (i.opportunity.estimatedValuePerYear ?? i.opportunity.estimatedValue),
      0
    );
    const totalAnnualWeighted = inRangeItems.reduce(
      (s, i) =>
        s +
        (i.opportunity.estimatedValuePerYear ?? i.opportunity.estimatedValue) *
          (i.opportunity.pWin / 100),
      0
    );
    const avgPWin =
      inRangeItems.length > 0
        ? Math.round(
            inRangeItems.reduce((s, i) => s + i.opportunity.pWin, 0) / inRangeItems.length
          )
        : 0;
    const weightedYield = totalCeiling > 0 ? Math.round((totalWeighted / totalCeiling) * 100) : 0;

    return {
      totalCeiling,
      totalWeighted,
      totalAnnualCeiling,
      totalAnnualWeighted,
      avgPWin,
      weightedYield,
      count: inRangeItems.length,
    };
  }, [inRangeItems]);

  const handleApplyDefaultRange = () => {
    const def = getDefaultQuarterRange();
    setStartDate(def.startDate);
    setStopDate(def.stopDate);
    setSelectedBucketKey(null);
  };

  const handleExpandToAll = () => {
    if (anchoredAll.length === 0) return;
    const first = parseISODate(anchoredAll[0].anchorDate);
    const last = parseISODate(anchoredAll[anchoredAll.length - 1].anchorDate);
    setStartDate(toISODate(new Date(first.getFullYear(), first.getMonth(), 1)));
    setStopDate(toISODate(new Date(last.getFullYear(), last.getMonth() + 1, 0)));
    setSelectedBucketKey(null);
  };

  // SVG Chart Geometry
  const svgW = 1040;
  const svgH = 380;
  const padL = 78;
  const padR = 28;
  const padT = 24;
  const padB = 48;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const maxRawValue = useMemo(() => {
    if (buckets.length === 0) return 0;
    return buckets.reduce((max, b) => {
      const val = chartMode === 'cumulative' ? b.cumulativeCeiling : b.periodCeiling;
      return Math.max(max, val);
    }, 0);
  }, [buckets, chartMode]);

  const yMax = computeNiceMax(maxRawValue);
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((frac) => ({
    value: yMax * frac,
    y: padT + plotH - frac * plotH,
  }));

  const getBucketX = (idx: number) => {
    if (buckets.length <= 1) return padL + plotW / 2;
    if (chartMode === 'period') {
      const slotW = plotW / buckets.length;
      return padL + idx * slotW + slotW / 2;
    }
    return padL + (idx / (buckets.length - 1)) * plotW;
  };

  const getValueY = (val: number) => padT + plotH - Math.min(1, Math.max(0, val / yMax)) * plotH;

  const todayX = useMemo(() => {
    if (buckets.length === 0 || todayISO < buckets[0].startISO) return null;
    const lastBucket = buckets[buckets.length - 1];
    if (todayISO > lastBucket.endISO) return null;
    const idx = buckets.findIndex((b) => todayISO >= b.startISO && todayISO <= b.endISO);
    if (idx === -1) return null;
    return getBucketX(idx);
  }, [buckets, todayISO, chartMode]);

  const ceilingLinePath = useMemo(() => {
    if (buckets.length === 0) return '';
    return buckets
      .map((b, i) => `${i === 0 ? 'M' : 'L'} ${getBucketX(i).toFixed(1)} ${getValueY(b.cumulativeCeiling).toFixed(1)}`)
      .join(' ');
  }, [buckets, yMax, chartMode]);

  const weightedLinePath = useMemo(() => {
    if (buckets.length === 0) return '';
    return buckets
      .map((b, i) => `${i === 0 ? 'M' : 'L'} ${getBucketX(i).toFixed(1)} ${getValueY(b.cumulativeWeighted).toFixed(1)}`)
      .join(' ');
  }, [buckets, yMax, chartMode]);

  const ceilingAreaPath = useMemo(() => {
    if (buckets.length === 0) return '';
    const firstX = getBucketX(0).toFixed(1);
    const lastX = getBucketX(buckets.length - 1).toFixed(1);
    const baseY = (padT + plotH).toFixed(1);
    return `${ceilingLinePath} L ${lastX} ${baseY} L ${firstX} ${baseY} Z`;
  }, [ceilingLinePath, buckets, chartMode]);

  const weightedAreaPath = useMemo(() => {
    if (buckets.length === 0) return '';
    const firstX = getBucketX(0).toFixed(1);
    const lastX = getBucketX(buckets.length - 1).toFixed(1);
    const baseY = (padT + plotH).toFixed(1);
    return `${weightedLinePath} L ${lastX} ${baseY} L ${firstX} ${baseY} Z`;
  }, [weightedLinePath, buckets, chartMode]);

  // Auto-thin X-axis labels so multi-year windows stay legible
  const xLabelStep = buckets.length > 28 ? 4 : buckets.length > 18 ? 3 : buckets.length > 12 ? 2 : 1;

  const activeBucket = hoveredIdx !== null ? buckets[hoveredIdx] : null;
  const activeTooltipX =
    hoveredIdx !== null && buckets.length > 0 ? getBucketX(hoveredIdx) : 0;

  return (
    <div className="space-y-6">
      {/* Executive KPI Summary Strip */}
      <section
        aria-label="Forecast Summary"
        className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-slate-200"
      >
        <div className="px-5 py-4">
          <div className="text-xs font-medium text-slate-500">Total Pipeline Ceiling</div>
          <div className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums tracking-tight">
            {formatCompactCurrency(summary.totalCeiling)}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {summary.count} {summary.count === 1 ? 'opportunity' : 'opportunities'} in range
          </div>
        </div>

        <div className="px-5 py-4">
          <div className="text-xs font-medium text-slate-500">pWin-Weighted Value</div>
          <div className="mt-1 text-2xl font-semibold text-[#8E2439] font-mono tabular-nums tracking-tight">
            {formatCompactCurrency(summary.totalWeighted)}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {summary.weightedYield}% weighted yield of ceiling
          </div>
        </div>

        <div className="px-5 py-4">
          <div className="text-xs font-medium text-slate-500">Annualized Ceiling / Weighted</div>
          <div className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums tracking-tight">
            {formatCompactCurrency(summary.totalAnnualCeiling)}
            <span className="text-sm font-normal text-slate-400">/yr</span>
          </div>
          <div className="mt-0.5 text-xs text-slate-500 font-mono tabular-nums">
            {formatCompactCurrency(summary.totalAnnualWeighted)}/yr weighted
          </div>
        </div>

        <div className="px-5 py-4">
          <div className="text-xs font-medium text-slate-500">Average pWin (In Range)</div>
          <div className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums tracking-tight">
            {summary.avgPWin}%
          </div>
          <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {formatShortDate(startDate)} — {formatShortDate(stopDate)}
          </div>
        </div>
      </section>

      {/* Date Range, Granularity & Filter Controls */}
      <section className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label
                htmlFor="forecast-start-date"
                className="block text-xs font-medium text-slate-600 mb-1"
              >
                Start Date
              </label>
              <input
                id="forecast-start-date"
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setSelectedBucketKey(null);
                }}
                className="px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#8E2439]/20 focus:border-[#8E2439]"
              />
            </div>

            <div>
              <label
                htmlFor="forecast-stop-date"
                className="block text-xs font-medium text-slate-600 mb-1"
              >
                Stop Date
              </label>
              <input
                id="forecast-stop-date"
                type="date"
                value={stopDate}
                onChange={(e) => {
                  setStopDate(e.target.value);
                  setSelectedBucketKey(null);
                }}
                className="px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#8E2439]/20 focus:border-[#8E2439]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleApplyDefaultRange}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-md hover:bg-slate-100 transition-colors whitespace-nowrap"
                title="Previous quarter through three quarters ahead"
              >
                <RotateCcw className="w-3 h-3" />
                Default (-1Q to +3Q)
              </button>
              <button
                type="button"
                onClick={() => {
                  const fy = getCurrentFiscalYearRange();
                  setStartDate(fy.startDate);
                  setStopDate(fy.stopDate);
                  setSelectedBucketKey(null);
                }}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-md hover:bg-slate-100 transition-colors whitespace-nowrap"
              >
                Current FY
              </button>
              <button
                type="button"
                onClick={() => {
                  const next12 = getNext12MonthsRange();
                  setStartDate(next12.startDate);
                  setStopDate(next12.stopDate);
                  setSelectedBucketKey(null);
                }}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-md hover:bg-slate-100 transition-colors whitespace-nowrap"
              >
                Next 12 Mo
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by Agency"
              value={agencyFilter}
              onChange={(e) => {
                setAgencyFilter(e.target.value);
                setSelectedBucketKey(null);
              }}
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-700 focus:outline-none focus:border-[#8E2439]"
            >
              <option value="all">All Agencies</option>
              {agencies.map((ag) => (
                <option key={ag} value={ag}>
                  {ag}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by Lifecycle Stage"
              value={stageFilter}
              onChange={(e) => {
                setStageFilter(e.target.value as LifecycleStage | 'all');
                setSelectedBucketKey(null);
              }}
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-700 focus:outline-none focus:border-[#8E2439]"
            >
              <option value="all">All Stages</option>
              {LIFECYCLE_STAGES.map((st) => (
                <option key={st.id} value={st.id}>
                  0{st.order}. {st.label}
                </option>
              ))}
            </select>

            <div className="flex items-center p-0.5 bg-slate-200/70 rounded-md">
              <button
                type="button"
                onClick={() => {
                  setGranularity('month');
                  setSelectedBucketKey(null);
                }}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  granularity === 'month'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => {
                  setGranularity('quarter');
                  setSelectedBucketKey(null);
                }}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  granularity === 'quarter'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Quarterly
              </button>
            </div>

            <div className="flex items-center p-0.5 bg-slate-200/70 rounded-md">
              <button
                type="button"
                onClick={() => setChartMode('cumulative')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  chartMode === 'cumulative'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <TrendingUp className="w-3.5 h-3.5" />
                Cumulative
              </button>
              <button
                type="button"
                onClick={() => setChartMode('period')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  chartMode === 'period'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                By Period
              </button>
            </div>
          </div>
        </div>

        {!isDateRangeValid && (
          <div className="px-3 py-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md">
            Start Date must be on or before Stop Date.
          </div>
        )}

        {isDateRangeValid && outOfRangeCount > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-md">
            <span>
              <span className="font-mono tabular-nums font-semibold text-slate-800">
                {outOfRangeCount}
              </span>{' '}
              {outOfRangeCount === 1 ? 'opportunity falls' : 'opportunities fall'} outside{' '}
              <span className="font-mono">{formatShortDate(startDate)}</span> –{' '}
              <span className="font-mono">{formatShortDate(stopDate)}</span> based on target award
              or milestone dates.
            </span>
            <button
              type="button"
              onClick={handleExpandToAll}
              className="text-xs font-semibold text-[#8E2439] hover:text-[#751C2E] whitespace-nowrap"
            >
              Expand Window to Fit All
            </button>
          </div>
        )}
      </section>

      {/* Main Pipeline Ceiling & pWin-Weighted Graph */}
      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Pipeline Ceiling vs. pWin-Weighted Value Over Time
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {chartMode === 'cumulative'
                ? 'Cumulative value across the selected horizon anchored to each opportunity’s anticipated award or key milestone date'
                : `Value landing in each ${granularity === 'month' ? 'month' : 'quarter'} anchored to each opportunity’s anticipated award or key milestone date`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs">
            <div className="inline-flex items-center gap-2 text-slate-700 font-medium">
              <span className="w-3 h-3 rounded-xs bg-[#1E293B] inline-block" />
              Total Pipeline Ceiling
            </div>
            <div className="inline-flex items-center gap-2 text-slate-700 font-medium">
              <span className="w-3 h-3 rounded-xs bg-[#8E2439] inline-block" />
              pWin-Weighted Value
            </div>
            {todayX !== null && (
              <div className="inline-flex items-center gap-1.5 text-slate-500">
                <span className="w-4 border-t-2 border-dashed border-blue-600 inline-block" />
                Today
              </div>
            )}
          </div>
        </div>

        {!isDateRangeValid || buckets.length === 0 ? (
          <div className="py-16 text-center text-sm text-slate-500">
            Select a valid start and stop date range to display the pipeline forecast graph.
          </div>
        ) : (
          <div className="relative">
            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              className="w-full h-auto select-none overflow-visible"
              role="img"
              aria-label="Pipeline ceiling and pWin-weighted value over time"
              onMouseLeave={() => setHoveredIdx(null)}
            >
              <defs>
                <linearGradient id="ceilingAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#1E293B" stopOpacity="0.16" />
                  <stop offset="100%" stopColor="#1E293B" stopOpacity="0.01" />
                </linearGradient>
                <linearGradient id="weightedAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#8E2439" stopOpacity="0.26" />
                  <stop offset="100%" stopColor="#8E2439" stopOpacity="0.03" />
                </linearGradient>
              </defs>

              {/* Horizontal Gridlines & Y-Axis Ticks */}
              {yTicks.map((tick, i) => (
                <g key={i}>
                  <line
                    x1={padL}
                    x2={svgW - padR}
                    y1={tick.y}
                    y2={tick.y}
                    stroke={i === 0 ? '#CBD5E1' : '#E2E8F0'}
                    strokeWidth={i === 0 ? 1.25 : 1}
                    strokeDasharray={i === 0 ? undefined : '3 3'}
                  />
                  <text
                    x={padL - 10}
                    y={tick.y + 4}
                    textAnchor="end"
                    fill="#64748B"
                    fontSize="11"
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                  >
                    {formatCompactCurrency(tick.value)}
                  </text>
                </g>
              ))}

              {/* Today Reference Line */}
              {todayX !== null && (
                <g>
                  <line
                    x1={todayX}
                    x2={todayX}
                    y1={padT}
                    y2={padT + plotH}
                    stroke="#2563EB"
                    strokeWidth="1.5"
                    strokeDasharray="4 4"
                  />
                  <rect
                    x={todayX - 24}
                    y={padT - 18}
                    width="48"
                    height="16"
                    rx="3"
                    fill="#2563EB"
                  />
                  <text
                    x={todayX}
                    y={padT - 7}
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize="9.5"
                    fontWeight="600"
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                  >
                    TODAY
                  </text>
                </g>
              )}

              {/* Series Rendering: Cumulative Area/Line OR Grouped Period Bars */}
              {chartMode === 'cumulative' ? (
                <g>
                  {buckets.length > 1 && (
                    <>
                      <path d={ceilingAreaPath} fill="url(#ceilingAreaGrad)" />
                      <path d={weightedAreaPath} fill="url(#weightedAreaGrad)" />
                      <path
                        d={ceilingLinePath}
                        fill="none"
                        stroke="#1E293B"
                        strokeWidth="2.5"
                        strokeLinejoin="round"
                        strokeLinecap="round"
                      />
                      <path
                        d={weightedLinePath}
                        fill="none"
                        stroke="#8E2439"
                        strokeWidth="2.5"
                        strokeLinejoin="round"
                        strokeLinecap="round"
                      />
                    </>
                  )}

                  {/* Hover Guide Line */}
                  {hoveredIdx !== null && (
                    <line
                      x1={getBucketX(hoveredIdx)}
                      x2={getBucketX(hoveredIdx)}
                      y1={padT}
                      y2={padT + plotH}
                      stroke="#94A3B8"
                      strokeWidth="1"
                      strokeDasharray="3 3"
                    />
                  )}

                  {/* Data Point Markers */}
                  {buckets.map((b, i) => {
                    const cx = getBucketX(i);
                    const cyCeiling = getValueY(b.cumulativeCeiling);
                    const cyWeighted = getValueY(b.cumulativeWeighted);
                    const isHovered = hoveredIdx === i;
                    const isSelected = selectedBucketKey === b.key;
                    const hasActivity = b.opportunities.length > 0;

                    return (
                      <g key={b.key}>
                        <circle
                          cx={cx}
                          cy={cyCeiling}
                          r={isHovered || isSelected ? 5.5 : hasActivity ? 4 : 2.5}
                          fill={isHovered || isSelected ? '#1E293B' : '#FFFFFF'}
                          stroke="#1E293B"
                          strokeWidth="2"
                        />
                        <circle
                          cx={cx}
                          cy={cyWeighted}
                          r={isHovered || isSelected ? 5.5 : hasActivity ? 4 : 2.5}
                          fill={isHovered || isSelected ? '#8E2439' : '#FFFFFF'}
                          stroke="#8E2439"
                          strokeWidth="2"
                        />
                      </g>
                    );
                  })}
                </g>
              ) : (
                <g>
                  {buckets.map((b, i) => {
                    const slotW = plotW / buckets.length;
                    const centerX = getBucketX(i);
                    const groupW = Math.min(44, Math.max(10, slotW * 0.68));
                    const barW = Math.max(4, (groupW - 3) / 2);
                    const ceilingY = getValueY(b.periodCeiling);
                    const weightedY = getValueY(b.periodWeighted);
                    const baseY = padT + plotH;
                    const isHovered = hoveredIdx === i;
                    const isSelected = selectedBucketKey === b.key;

                    return (
                      <g key={b.key}>
                        {(isHovered || isSelected) && (
                          <rect
                            x={padL + i * slotW}
                            y={padT}
                            width={slotW}
                            height={plotH}
                            fill="#F8FAFC"
                          />
                        )}
                        <rect
                          x={centerX - barW - 1.5}
                          y={ceilingY}
                          width={barW}
                          height={Math.max(0, baseY - ceilingY)}
                          rx="2"
                          fill="#1E293B"
                          opacity={isHovered || isSelected ? 1 : 0.88}
                        />
                        <rect
                          x={centerX + 1.5}
                          y={weightedY}
                          width={barW}
                          height={Math.max(0, baseY - weightedY)}
                          rx="2"
                          fill="#8E2439"
                          opacity={isHovered || isSelected ? 1 : 0.92}
                        />
                      </g>
                    );
                  })}
                </g>
              )}

              {/* X-Axis Labels */}
              {buckets.map((b, i) => {
                const showLabel = i % xLabelStep === 0 || i === buckets.length - 1;
                if (!showLabel) return null;
                const x = getBucketX(i);
                const isSelected = selectedBucketKey === b.key;
                return (
                  <text
                    key={b.key}
                    x={x}
                    y={padT + plotH + 22}
                    textAnchor="middle"
                    fill={isSelected ? '#8E2439' : '#475569'}
                    fontWeight={isSelected ? '700' : '500'}
                    fontSize="11"
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                  >
                    {b.shortLabel}
                  </text>
                );
              })}

              {/* Interactive Hit Targets per Bucket */}
              {buckets.map((b, i) => {
                const slotW = plotW / Math.max(1, buckets.length);
                const hitX =
                  chartMode === 'period'
                    ? padL + i * slotW
                    : i === 0
                      ? padL
                      : (getBucketX(i - 1) + getBucketX(i)) / 2;
                const hitRight =
                  chartMode === 'period'
                    ? padL + (i + 1) * slotW
                    : i === buckets.length - 1
                      ? svgW - padR
                      : (getBucketX(i) + getBucketX(i + 1)) / 2;
                return (
                  <rect
                    key={`hit-${b.key}`}
                    x={hitX}
                    y={padT}
                    width={Math.max(4, hitRight - hitX)}
                    height={plotH + 30}
                    fill="transparent"
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredIdx(i)}
                    onClick={() =>
                      setSelectedBucketKey((prev) => (prev === b.key ? null : b.key))
                    }
                  />
                );
              })}
            </svg>

            {/* Floating Hover Tooltip */}
            {activeBucket && (
              <div
                className={`pointer-events-none absolute top-3 z-20 w-72 bg-[#14161A] text-white rounded-lg shadow-xl border border-white/10 p-3.5 text-xs ${
                  activeTooltipX > svgW * 0.5 ? 'left-4' : 'right-4'
                }`}
              >
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
                  <span className="font-semibold text-white">{activeBucket.label}</span>
                  <span className="font-mono tabular-nums text-[11px] text-slate-400">
                    {activeBucket.opportunities.length}{' '}
                    {activeBucket.opportunities.length === 1 ? 'pursuit' : 'pursuits'}
                  </span>
                </div>

                <div className="mt-2 space-y-1.5 font-mono tabular-nums">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-300 font-sans">
                      {chartMode === 'cumulative' ? 'Cumulative Ceiling' : 'Period Ceiling'}
                    </span>
                    <span className="font-semibold text-white">
                      {formatCurrency(
                        chartMode === 'cumulative'
                          ? activeBucket.cumulativeCeiling
                          : activeBucket.periodCeiling
                      )}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-rose-200 font-sans">
                      {chartMode === 'cumulative' ? 'Cumulative pWin-Weighted' : 'Period pWin-Weighted'}
                    </span>
                    <span className="font-semibold text-[#F3B8C4]">
                      {formatCurrency(
                        chartMode === 'cumulative'
                          ? activeBucket.cumulativeWeighted
                          : activeBucket.periodWeighted
                      )}
                    </span>
                  </div>
                  {chartMode === 'cumulative' && activeBucket.periodCeiling > 0 && (
                    <div className="pt-1.5 mt-1.5 border-t border-white/10 text-[11px] text-slate-300 flex items-center justify-between">
                      <span className="font-sans">Added this period</span>
                      <span>
                        +{formatCompactCurrency(activeBucket.periodCeiling)} (
                        {formatCompactCurrency(activeBucket.periodWeighted)} wtd)
                      </span>
                    </div>
                  )}
                </div>

                {activeBucket.opportunities.length > 0 && (
                  <div className="mt-2.5 pt-2 border-t border-white/10 space-y-1">
                    {activeBucket.opportunities.slice(0, 3).map((item) => (
                      <div
                        key={item.opportunity.id}
                        className="flex items-center justify-between gap-2 text-[11px]"
                      >
                        <span className="truncate text-slate-200">{item.opportunity.title}</span>
                        <span className="font-mono tabular-nums text-slate-400 shrink-0">
                          {formatCompactCurrency(item.opportunity.estimatedValue)}
                        </span>
                      </div>
                    ))}
                    {activeBucket.opportunities.length > 3 && (
                      <div className="text-[11px] text-slate-400">
                        +{activeBucket.opportunities.length - 3} more
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
              <span>
                Click any {granularity === 'month' ? 'month' : 'quarter'} on the chart to filter the
                opportunities ledger below.
              </span>
              {selectedBucket && (
                <button
                  type="button"
                  onClick={() => setSelectedBucketKey(null)}
                  className="font-semibold text-[#8E2439] hover:text-[#751C2E]"
                >
                  Showing {selectedBucket.label} · Clear period filter
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Opportunities Contributing to Selected Window */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              {selectedBucket
                ? `Opportunities in ${selectedBucket.label}`
                : 'Opportunities in Selected Forecast Window'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Ordered chronologically by anticipated award date (or next primary milestone when no award date is set)
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 text-xs font-mono tabular-nums text-slate-600">
            <CalendarRange className="w-3.5 h-3.5 text-slate-400" />
            {tableItems.length} {tableItems.length === 1 ? 'pursuit' : 'pursuits'}
          </div>
        </div>

        {tableItems.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-slate-500">
            {opportunities.length === 0
              ? 'Add government opportunities to your pipeline to project ceiling and pWin-weighted value over time.'
              : 'No opportunities have a target date inside this selected period.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                  <th className="py-3 pl-5 pr-3 whitespace-nowrap">Target Date</th>
                  <th className="py-3 px-3 whitespace-nowrap">Opportunity</th>
                  <th className="py-3 px-3 whitespace-nowrap">Agency & Stage</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Pipeline Ceiling</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">pWin</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">pWin-Weighted</th>
                  <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {tableItems.map((item) => {
                  const opp = item.opportunity;
                  const stageDef = STAGE_MAP[opp.stage];
                  return (
                    <tr
                      key={opp.id}
                      onClick={() => onSelectOpportunity(opp.id)}
                      className="hover:bg-slate-50/90 cursor-pointer transition-colors group"
                    >
                      <td className="py-3 pl-5 pr-3 whitespace-nowrap">
                        <div className="text-xs font-mono tabular-nums font-semibold text-slate-900">
                          {formatShortDate(item.anchorDate)}
                        </div>
                        <div className="text-[11px] text-slate-500">{item.anchorSource}</div>
                      </td>

                      <td className="py-3 px-3 max-w-sm">
                        <div className="font-semibold text-slate-900 group-hover:text-[#8E2439] transition-colors truncate">
                          {opp.title}
                        </div>
                        <div className="text-xs text-slate-500 font-mono tabular-nums truncate">
                          {opp.solicitationNumber}
                          {opp.contractorRole === 'Sub-Contractor'
                            ? ` · Sub (${opp.primeContractorName || 'Prime TBD'})`
                            : ' · Prime'}
                        </div>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="text-xs font-medium text-slate-800">
                          {opp.agency} / {opp.subAgency}
                        </div>
                        <div className={`text-[11px] font-semibold ${stageDef.accentText}`}>
                          0{stageDef.order}. {stageDef.label}
                        </div>
                      </td>

                      <td className="py-3 px-3 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                        {formatCurrency(opp.estimatedValue)}
                      </td>

                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {opp.pWin}%
                      </td>

                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#8E2439] whitespace-nowrap">
                        {formatCurrency(item.weightedValue)}
                      </td>

                      <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectOpportunity(opp.id);
                          }}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#8E2439] hover:text-[#751C2E]"
                        >
                          Open
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
