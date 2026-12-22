import React, { useMemo, useState } from 'react';
import {
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Pencil,
  Square,
  X,
} from 'lucide-react';
import {
  CaptureActivity,
  GovMilestone,
  LIFECYCLE_STAGES,
  LifecycleStage,
  MILESTONE_TYPE_LABELS,
  Opportunity,
  STAGE_MAP,
} from '../types/govcon';
import {
  addDays,
  diffDaysFromToday,
  formatCompactCurrency,
  formatCompactDate,
  formatCountdownLabel,
  formatShortDate,
  getTodayISO,
  parseISODate,
  toISODate,
} from '../utils/dateUtils';

interface TimelineWaterfallViewProps {
  opportunities: Opportunity[];
  milestones: GovMilestone[];
  activities: CaptureActivity[];
  onSelectOpportunity: (id: string) => void;
  onToggleMilestone: (id: string) => void;
  onToggleActivity: (id: string) => void;
  onEditActivity: (activity: CaptureActivity) => void;
  canEdit?: boolean;
}

type HorizonMode = '7d' | '30d' | '60d' | '90d' | 'fit';
type SortMode = 'waterfall' | 'next_deadline' | 'stage' | 'value';

interface WaterfallRow {
  opportunity: Opportunity;
  milestones: GovMilestone[];
  activities: CaptureActivity[];
  spanStart: string;
  spanEnd: string;
  nextMilestone?: GovMilestone;
}

type SelectedItem =
  | { kind: 'milestone'; milestone: GovMilestone; opportunity: Opportunity }
  | { kind: 'activity'; activity: CaptureActivity; opportunity: Opportunity };

function daysBetween(startISO: string, endISO: string): number {
  const s = parseISODate(startISO).getTime();
  const e = parseISODate(endISO).getTime();
  return Math.round((e - s) / (1000 * 60 * 60 * 24));
}

export const TimelineWaterfallView: React.FC<TimelineWaterfallViewProps> = ({
  opportunities,
  milestones,
  activities,
  onSelectOpportunity,
  onToggleMilestone,
  onToggleActivity,
  onEditActivity,
  canEdit = true,
}) => {
  const todayISO = getTodayISO();

  const [horizon, setHorizon] = useState<HorizonMode>('90d');
  const [windowOffsetDays, setWindowOffsetDays] = useState<number>(0);
  const [sortBy, setSortBy] = useState<SortMode>('waterfall');
  const [stageFilter, setStageFilter] = useState<LifecycleStage | 'all'>('all');
  const [agencyFilter, setAgencyFilter] = useState<string>('all');
  const [showActivities, setShowActivities] = useState<boolean>(true);
  const [selectedItem, setSelectedItem] = useState<SelectedItem | null>(null);

  const agencies = useMemo(() => {
    const s = new Set(opportunities.map((o) => o.agency));
    return Array.from(s).sort();
  }, [opportunities]);

  // Build rows with computed span start/end dates
  const rows = useMemo<WaterfallRow[]>(() => {
    const built: WaterfallRow[] = opportunities
      .filter((opp) => {
        if (stageFilter !== 'all' && opp.stage !== stageFilter) return false;
        if (agencyFilter !== 'all' && opp.agency !== agencyFilter) return false;
        return true;
      })
      .map((opp) => {
        const oppMilestones = milestones
          .filter((m) => m.opportunityId === opp.id)
          .sort((a, b) => a.date.localeCompare(b.date));
        const oppActivities = activities
          .filter((a) => a.opportunityId === opp.id)
          .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

        const allDates: string[] = [
          ...oppMilestones.map((m) => m.date),
          ...(showActivities ? oppActivities.map((a) => a.dueDate) : []),
        ].sort();

        const spanStart = allDates[0] || todayISO;
        const spanEnd = allDates[allDates.length - 1] || addDays(todayISO, 14);
        const nextMilestone = oppMilestones.find((m) => !m.completed);

        return {
          opportunity: opp,
          milestones: oppMilestones,
          activities: oppActivities,
          spanStart,
          spanEnd,
          nextMilestone,
        };
      });

    return built.sort((a, b) => {
      if (sortBy === 'waterfall') {
        // Classic waterfall cascade: earliest span start -> earliest next deadline
        const startCmp = a.spanStart.localeCompare(b.spanStart);
        if (startCmp !== 0) return startCmp;
        return a.spanEnd.localeCompare(b.spanEnd);
      }
      if (sortBy === 'next_deadline') {
        const aNext = a.nextMilestone?.date || '9999-12-31';
        const bNext = b.nextMilestone?.date || '9999-12-31';
        return aNext.localeCompare(bNext);
      }
      if (sortBy === 'stage') {
        return STAGE_MAP[a.opportunity.stage].order - STAGE_MAP[b.opportunity.stage].order;
      }
      return b.opportunity.estimatedValue - a.opportunity.estimatedValue;
    });
  }, [opportunities, milestones, activities, stageFilter, agencyFilter, showActivities, sortBy, todayISO]);

  // Compute global timeline window [windowStart, windowEnd]
  const { windowStart, windowEnd, displayEnd, totalDays } = useMemo(() => {
    const anchorISO = addDays(todayISO, windowOffsetDays);

    if (horizon === '7d') {
      const anchorDate = parseISODate(anchorISO);
      const weekStartDate = new Date(
        anchorDate.getFullYear(),
        anchorDate.getMonth(),
        anchorDate.getDate() - anchorDate.getDay()
      );
      const start = toISODate(weekStartDate);
      return {
        windowStart: start,
        windowEnd: addDays(start, 7),
        displayEnd: addDays(start, 6),
        totalDays: 7,
      };
    }
    if (horizon === '30d') {
      const start = addDays(anchorISO, -5);
      const end = addDays(anchorISO, 25);
      return { windowStart: start, windowEnd: end, displayEnd: end, totalDays: 30 };
    }
    if (horizon === '60d') {
      const start = addDays(anchorISO, -15);
      const end = addDays(anchorISO, 45);
      return { windowStart: start, windowEnd: end, displayEnd: end, totalDays: 60 };
    }
    if (horizon === '90d') {
      const start = addDays(anchorISO, -25);
      const end = addDays(anchorISO, 65);
      return { windowStart: start, windowEnd: end, displayEnd: end, totalDays: 90 };
    }

    // 'fit' mode: encompass all milestone & activity dates with padding
    const dates: string[] = [todayISO];
    for (const r of rows) {
      dates.push(r.spanStart, r.spanEnd);
    }
    dates.sort();
    const minDate = addDays(dates[0], -7);
    const maxDate = addDays(dates[dates.length - 1], 10);
    const span = Math.max(30, daysBetween(minDate, maxDate));
    return { windowStart: minDate, windowEnd: maxDate, displayEnd: maxDate, totalDays: span };
  }, [horizon, windowOffsetDays, rows, todayISO]);

  const handleChangeHorizon = (next: HorizonMode) => {
    setHorizon(next);
    setWindowOffsetDays(0);
  };

  const shiftStepDays = horizon === '7d' ? 7 : horizon === '30d' ? 30 : 30;

  const getPositionPct = (iso: string): number => {
    const offset = daysBetween(windowStart, iso);
    if (horizon === '7d') {
      return ((offset + 0.5) / totalDays) * 100;
    }
    return (offset / totalDays) * 100;
  };

  const getSpanBoundsPct = (startISO: string, endISO: string): { startPct: number; endPct: number } => {
    const startOffset = daysBetween(windowStart, startISO);
    const endOffset = daysBetween(windowStart, endISO);
    if (horizon === '7d') {
      return {
        startPct: (startOffset / totalDays) * 100,
        endPct: ((endOffset + 1) / totalDays) * 100,
      };
    }
    return {
      startPct: (startOffset / totalDays) * 100,
      endPct: (endOffset / totalDays) * 100,
    };
  };

  const todayPct = getPositionPct(todayISO);

  // Build month segments and adaptive date gridlines for the header
  const { monthSegments, gridTicks } = useMemo(() => {
    const segments: { label: string; leftPct: number; widthPct: number }[] = [];
    const startD = parseISODate(windowStart);
    const endD = parseISODate(windowEnd);

    let cursor = new Date(startD.getFullYear(), startD.getMonth(), 1);
    while (cursor < endD || (horizon !== '7d' && cursor <= endD)) {
      const monthStart = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
      const nextMonthStart = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);

      const clampedStart = monthStart < startD ? startD : monthStart;
      const clampedEnd = nextMonthStart > endD ? endD : nextMonthStart;

      const startOffset = Math.max(0, (clampedStart.getTime() - startD.getTime()) / 86400000);
      const endOffset = Math.min(totalDays, (clampedEnd.getTime() - startD.getTime()) / 86400000);

      if (endOffset > startOffset) {
        segments.push({
          label: cursor.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
          leftPct: (startOffset / totalDays) * 100,
          widthPct: ((endOffset - startOffset) / totalDays) * 100,
        });
      }
      cursor = nextMonthStart;
    }

    const ticks: { iso: string; label: string; leftPct: number }[] = [];
    if (horizon === '7d') {
      for (let d = 0; d < 7; d++) {
        const iso = addDays(windowStart, d);
        const dt = parseISODate(iso);
        const dayLabel = dt.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric' });
        ticks.push({
          iso,
          label: dayLabel,
          leftPct: (d / 7) * 100,
        });
      }
    } else {
      const stepDays = totalDays <= 35 ? 5 : totalDays <= 70 ? 7 : 14;
      for (let d = 0; d <= totalDays; d += stepDays) {
        const iso = addDays(windowStart, d);
        ticks.push({
          iso,
          label: formatCompactDate(iso),
          leftPct: (d / totalDays) * 100,
        });
      }
    }

    return { monthSegments: segments, gridTicks: ticks };
  }, [windowStart, windowEnd, totalDays, horizon]);

  const getMilestoneMarkerClasses = (ms: GovMilestone): string => {
    if (ms.completed) {
      return 'bg-emerald-600 border-white text-white';
    }
    if (ms.stage === 'protest' || ms.type === 'protest_deadline') {
      return 'bg-red-600 border-white text-white';
    }
    if (ms.type === 'proposal_due' || ms.type === 'rfi_due' || ms.type === 'qa_deadline') {
      return 'bg-amber-600 border-white text-white';
    }
    return 'bg-blue-700 border-white text-white';
  };

  // Sync live data for selected item inspector
  const liveSelectedItem = useMemo<SelectedItem | null>(() => {
    if (!selectedItem) return null;
    const opp = opportunities.find((o) => o.id === selectedItem.opportunity.id);
    if (!opp) return null;
    if (selectedItem.kind === 'milestone') {
      const ms = milestones.find((m) => m.id === selectedItem.milestone.id);
      return ms ? { kind: 'milestone', milestone: ms, opportunity: opp } : null;
    }
    const act = activities.find((a) => a.id === selectedItem.activity.id);
    return act ? { kind: 'activity', activity: act, opportunity: opp } : null;
  }, [selectedItem, opportunities, milestones, activities]);

  return (
    <div className="space-y-5">
      {/* Controls Toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Master Opportunity Timeline Waterfall
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            Showing {rows.length} {rows.length === 1 ? 'pursuit' : 'pursuits'} across{' '}
            {formatShortDate(windowStart)} — {formatShortDate(displayEnd)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Horizon Segmented Control */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
            {(
              [
                ['7d', 'Week'],
                ['30d', '30 Days'],
                ['60d', '60 Days'],
                ['90d', '90 Days'],
                ['fit', 'Full Span'],
              ] as const
            ).map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                onClick={() => handleChangeHorizon(val)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  horizon === val
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          {horizon !== 'fit' && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setWindowOffsetDays((d) => d - shiftStepDays)}
                className="p-1.5 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-md hover:bg-slate-50"
                aria-label="Previous period"
                title={`Back ${shiftStepDays} days`}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setWindowOffsetDays(0)}
                disabled={windowOffsetDays === 0}
                className="px-2 py-1 text-xs font-medium text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50 disabled:text-slate-400 disabled:hover:bg-white whitespace-nowrap"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setWindowOffsetDays((d) => d + shiftStepDays)}
                className="p-1.5 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-md hover:bg-slate-50"
                aria-label="Next period"
                title={`Forward ${shiftStepDays} days`}
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortMode)}
            aria-label="Sort waterfall"
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-700"
          >
            <option value="waterfall">Sort: Waterfall Cascade</option>
            <option value="next_deadline">Sort: Next Gov Deadline</option>
            <option value="stage">Sort: Lifecycle Stage</option>
            <option value="value">Sort: Highest Ceiling</option>
          </select>

          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value as LifecycleStage | 'all')}
            aria-label="Filter waterfall by lifecycle stage"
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
            value={agencyFilter}
            onChange={(e) => setAgencyFilter(e.target.value)}
            aria-label="Filter waterfall by agency"
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-700"
          >
            <option value="all">All Agencies</option>
            {agencies.map((ag) => (
              <option key={ag} value={ag}>
                {ag}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer whitespace-nowrap px-1">
            <input
              type="checkbox"
              checked={showActivities}
              onChange={(e) => setShowActivities(e.target.checked)}
              className="rounded border-slate-300 text-blue-700"
            />
            Plot Internal Tasks
          </label>
        </div>
      </div>

      {/* Legend Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 px-1 text-xs text-slate-600">
        <div className="flex flex-wrap items-center gap-5">
          <span className="inline-flex items-center gap-2">
            <span className="w-2.5 h-2.5 rotate-45 bg-amber-600 inline-block" />
            Gov Submission / Q&A Due
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-2.5 h-2.5 rotate-45 bg-blue-700 inline-block" />
            Release / Industry Day / Orals
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-2.5 h-2.5 rotate-45 bg-red-600 inline-block" />
            Protest Clock
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-2.5 h-2.5 rotate-45 bg-emerald-600 inline-block" />
            Completed Milestone
          </span>
          {showActivities && (
            <span className="inline-flex items-center gap-2">
              <span className="w-2 h-2 rounded-xs bg-slate-700 inline-block" />
              Internal Activity
            </span>
          )}
        </div>
        <span className="text-slate-500">Click any marker to inspect, complete, or edit</span>
      </div>

      {/* Waterfall Chart Container */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {rows.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500">
            No opportunities match the active filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <div className="min-w-[980px]">
              {/* Waterfall Header Row */}
              <div className="flex border-b border-slate-200 bg-slate-50">
                <div className="w-[310px] shrink-0 px-4 py-3 border-r border-slate-200 flex items-end justify-between">
                  <span className="text-xs font-semibold text-slate-600">
                    Opportunity & Stage
                  </span>
                  <span className="text-[11px] font-mono text-slate-400">Ceiling</span>
                </div>

                <div className="flex-1 relative h-14 select-none">
                  {/* Month Labels */}
                  <div className="absolute inset-x-0 top-0 h-7 border-b border-slate-200">
                    {monthSegments.map((seg, idx) => (
                      <div
                        key={idx}
                        style={{ left: `${seg.leftPct}%`, width: `${seg.widthPct}%` }}
                        className="absolute top-0 bottom-0 px-2 flex items-center text-xs font-semibold text-slate-700 border-r border-slate-200/80 truncate"
                      >
                        {seg.label}
                      </div>
                    ))}
                  </div>

                  {/* Weekly / Bi-Weekly Date Ticks */}
                  <div className="absolute inset-x-0 bottom-0 h-7">
                    {gridTicks.map((tick, idx) => (
                      <div
                        key={idx}
                        style={{ left: `${tick.leftPct}%` }}
                        className="absolute top-0 bottom-0 pl-1.5 flex items-center text-[11px] font-mono tabular-nums text-slate-500 border-l border-slate-200/70 whitespace-nowrap"
                      >
                        {tick.label}
                      </div>
                    ))}
                  </div>

                  {/* Today Header Marker */}
                  {todayPct >= 0 && todayPct <= 100 && (
                    <div
                      style={{ left: `${todayPct}%` }}
                      className="absolute top-0 bottom-0 w-px bg-blue-700 z-10 pointer-events-none"
                    >
                      <span className="absolute top-0.5 -translate-x-1/2 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-white bg-blue-700 rounded-xs whitespace-nowrap">
                        Today
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Opportunity Waterfall Rows */}
              <div className="divide-y divide-slate-200">
                {rows.map((row) => {
                  const { opportunity, milestones: rowMs, activities: rowActs } = row;
                  const stageDef = STAGE_MAP[opportunity.stage];

                  const { startPct: rawStartPct, endPct: rawEndPct } = getSpanBoundsPct(
                    row.spanStart,
                    row.spanEnd
                  );
                  const clampedStartPct = Math.max(0, Math.min(100, rawStartPct));
                  const clampedEndPct = Math.max(0, Math.min(100, rawEndPct));
                  const hasVisibleSpan = rawEndPct >= 0 && rawStartPct <= 100;
                  const spanWidthPct = Math.max(1.2, clampedEndPct - clampedStartPct);

                  const nextDays = row.nextMilestone
                    ? diffDaysFromToday(row.nextMilestone.date)
                    : null;
                  const nextCountdown =
                    row.nextMilestone && nextDays !== null
                      ? formatCountdownLabel(nextDays, row.nextMilestone.completed)
                      : null;

                  return (
                    <div
                      key={opportunity.id}
                      className="flex hover:bg-slate-50/70 transition-colors"
                    >
                      {/* Left Label Cell */}
                      <div className="w-[310px] shrink-0 px-4 py-3.5 border-r border-slate-200">
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectOpportunity(opportunity.id)}
                            className="text-left text-sm font-semibold text-slate-900 hover:text-blue-700 leading-snug line-clamp-1"
                            title={opportunity.title}
                          >
                            {opportunity.title}
                          </button>
                          <span className="text-xs font-mono tabular-nums font-semibold text-slate-700 shrink-0">
                            {formatCompactCurrency(opportunity.estimatedValue)}
                          </span>
                        </div>
                        <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500 truncate">
                          <span className="font-mono text-slate-600">{opportunity.agency}</span>
                          <span aria-hidden="true">·</span>
                          <span className={`font-medium ${stageDef.accentText}`}>
                            {stageDef.label}
                          </span>
                          {nextCountdown && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span
                                className={`font-mono tabular-nums ${
                                  nextCountdown.tone === 'overdue'
                                    ? 'text-red-700 font-semibold'
                                    : nextCountdown.tone === 'urgent'
                                      ? 'text-amber-700 font-semibold'
                                      : 'text-slate-500'
                                }`}
                              >
                                Next: {nextCountdown.label}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Right Waterfall Track */}
                      <div className="flex-1 relative py-3.5 min-h-[68px]">
                        {/* Background Weekly Gridlines */}
                        {gridTicks.map((tick, idx) => (
                          <div
                            key={idx}
                            style={{ left: `${tick.leftPct}%` }}
                            className="absolute top-0 bottom-0 border-l border-slate-100 pointer-events-none"
                          />
                        ))}

                        {/* Vertical Today Guide */}
                        {todayPct >= 0 && todayPct <= 100 && (
                          <div
                            style={{ left: `${todayPct}%` }}
                            className="absolute top-0 bottom-0 w-px bg-blue-700/50 pointer-events-none z-10"
                          />
                        )}

                        {/* Continuous Waterfall Lifecycle Span Bar */}
                        {hasVisibleSpan && (
                          <div
                            style={{
                              left: `${clampedStartPct}%`,
                              width: `${spanWidthPct}%`,
                            }}
                            className={`absolute top-1/2 -translate-y-1/2 h-2.5 rounded-xs ${
                              opportunity.stage === 'protest'
                                ? 'bg-red-100 border border-red-300'
                                : opportunity.stage === 'rfp_amendments'
                                  ? 'bg-amber-100 border border-amber-300'
                                  : 'bg-slate-200/90 border border-slate-300/80'
                            }`}
                          />
                        )}

                        {/* Internal Activities Track (lower subtle markers) */}
                        {showActivities &&
                          rowActs.map((act) => {
                            const pct = getPositionPct(act.dueDate);
                            if (pct < 0 || pct > 100) return null;
                            const isSelected =
                              liveSelectedItem?.kind === 'activity' &&
                              liveSelectedItem.activity.id === act.id;
                            const isDone = act.status === 'completed';

                            return (
                              <button
                                key={act.id}
                                type="button"
                                onClick={() =>
                                  setSelectedItem({
                                    kind: 'activity',
                                    activity: act,
                                    opportunity,
                                  })
                                }
                                style={{ left: `${pct}%` }}
                                title={`Task (${formatCompactDate(act.dueDate)}): ${act.title} — ${act.owner}`}
                                className={`absolute bottom-1.5 -translate-x-1/2 w-2.5 h-2.5 rounded-xs border transition-transform hover:scale-125 z-20 ${
                                  isSelected
                                    ? 'ring-2 ring-blue-700 ring-offset-1 bg-blue-700 border-white'
                                    : isDone
                                      ? 'bg-slate-300 border-white'
                                      : act.status === 'blocked'
                                        ? 'bg-red-600 border-white'
                                        : 'bg-slate-700 border-white'
                                }`}
                                aria-label={`Activity: ${act.title}`}
                              />
                            );
                          })}

                        {/* Government Milestone Diamond Markers */}
                        {rowMs.map((ms) => {
                          const pct = getPositionPct(ms.date);
                          if (pct < 0 || pct > 100) return null;
                          const isSelected =
                            liveSelectedItem?.kind === 'milestone' &&
                            liveSelectedItem.milestone.id === ms.id;

                          return (
                            <button
                              key={ms.id}
                              type="button"
                              onClick={() =>
                                setSelectedItem({
                                  kind: 'milestone',
                                  milestone: ms,
                                  opportunity,
                                })
                              }
                              style={{ left: `${pct}%` }}
                              title={`Gov Milestone (${formatCompactDate(ms.date)}): ${ms.title}`}
                              className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rotate-45 border-2 transition-transform hover:scale-125 z-30 ${getMilestoneMarkerClasses(
                                ms
                              )} ${isSelected ? 'ring-2 ring-slate-900 ring-offset-1 scale-125' : ''}`}
                              aria-label={`Milestone: ${ms.title}`}
                            />
                          );
                        })}

                        {/* Inline Label for Next Open Milestone if inside viewport */}
                        {row.nextMilestone && (() => {
                          const pct = getPositionPct(row.nextMilestone.date);
                          if (pct < 2 || pct > 84) return null;
                          return (
                            <span
                              style={{ left: `calc(${pct}% + 10px)` }}
                              className="absolute top-1.5 text-[10px] font-medium text-slate-600 whitespace-nowrap pointer-events-none max-w-[170px] truncate"
                            >
                              {formatCompactDate(row.nextMilestone.date)} · {row.nextMilestone.title}
                            </span>
                          );
                        })()}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Selected Marker Inspector Panel */}
      {liveSelectedItem && (
        <div className="bg-white border border-slate-300 rounded-lg p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          {liveSelectedItem.kind === 'milestone' ? (
            <>
              <div className="flex items-start gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => onToggleMilestone(liveSelectedItem.milestone.id)}
                  className="mt-0.5 text-slate-400 hover:text-blue-700 shrink-0"
                  aria-label="Toggle milestone complete"
                >
                  {liveSelectedItem.milestone.completed ? (
                    <CheckSquare className="w-5 h-5 text-emerald-600" />
                  ) : (
                    <Square className="w-5 h-5" />
                  )}
                </button>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-semibold text-blue-700">Government Milestone</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums font-medium text-slate-700">
                      {formatShortDate(liveSelectedItem.milestone.date)}
                      {liveSelectedItem.milestone.time
                        ? ` ${liveSelectedItem.milestone.time}`
                        : ''}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{MILESTONE_TYPE_LABELS[liveSelectedItem.milestone.type]}</span>
                    <span aria-hidden="true">·</span>
                    <span>{liveSelectedItem.milestone.sourceReference}</span>
                  </div>
                  <div className="mt-1 text-base font-semibold text-slate-900">
                    {liveSelectedItem.milestone.title}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-600">
                    {liveSelectedItem.opportunity.agency} ·{' '}
                    <span className="font-mono">
                      {liveSelectedItem.opportunity.solicitationNumber}
                    </span>{' '}
                    — {liveSelectedItem.opportunity.title}
                  </div>
                  {liveSelectedItem.milestone.notes && (
                    <p className="mt-1.5 text-xs text-slate-600">
                      {liveSelectedItem.milestone.notes}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onSelectOpportunity(liveSelectedItem.opportunity.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 whitespace-nowrap"
                >
                  Open Pursuit
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedItem(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded hover:bg-slate-100"
                  aria-label="Close inspector"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-start gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => onToggleActivity(liveSelectedItem.activity.id)}
                  className="mt-0.5 text-slate-400 hover:text-blue-700 shrink-0"
                  aria-label="Toggle activity complete"
                >
                  {liveSelectedItem.activity.status === 'completed' ? (
                    <CheckSquare className="w-5 h-5 text-emerald-600" />
                  ) : (
                    <Square className="w-5 h-5" />
                  )}
                </button>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-semibold text-slate-800">Internal Capture Activity</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums font-medium text-slate-700">
                      Due {formatShortDate(liveSelectedItem.activity.dueDate)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{liveSelectedItem.activity.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>Owner: {liveSelectedItem.activity.owner}</span>
                  </div>
                  <div className="mt-1 text-base font-semibold text-slate-900">
                    {liveSelectedItem.activity.title}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-600">
                    {liveSelectedItem.opportunity.agency} ·{' '}
                    <span className="font-mono">
                      {liveSelectedItem.opportunity.solicitationNumber}
                    </span>{' '}
                    — {liveSelectedItem.opportunity.title}
                  </div>
                  {liveSelectedItem.activity.notes && (
                    <p className="mt-1.5 text-xs text-slate-600">
                      {liveSelectedItem.activity.notes}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => onEditActivity(liveSelectedItem.activity)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Edit Activity
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onSelectOpportunity(liveSelectedItem.opportunity.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 whitespace-nowrap"
                >
                  Open Pursuit
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedItem(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded hover:bg-slate-100"
                  aria-label="Close inspector"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
