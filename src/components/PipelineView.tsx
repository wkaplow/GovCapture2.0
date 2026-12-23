import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronRight,
  Columns3,
  LayoutList,
  Plus,
  Search,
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
  diffDaysFromToday,
  formatCompactCurrency,
  formatCompactDate,
  formatCountdownLabel,
} from '../utils/dateUtils';

interface PipelineViewProps {
  opportunities: Opportunity[];
  milestones: GovMilestone[];
  activities: CaptureActivity[];
  onSelectOpportunity: (id: string) => void;
  onUpdateStage: (id: string, stage: LifecycleStage) => void;
  onOpenNewOpportunity: () => void;
  canEdit?: boolean;
}

export const PipelineView: React.FC<PipelineViewProps> = ({
  opportunities,
  milestones,
  activities,
  onSelectOpportunity,
  onUpdateStage,
  onOpenNewOpportunity,
  canEdit = true,
}) => {
  const [viewMode, setViewMode] = useState<'table' | 'board'>('table');
  const [selectedStage, setSelectedStage] = useState<LifecycleStage | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [agencyFilter, setAgencyFilter] = useState<string>('all');

  const agencies = useMemo(() => {
    const set = new Set(opportunities.map((o) => o.agency));
    return Array.from(set).sort();
  }, [opportunities]);

  // Precompute per-opportunity next milestone and open activities count
  const oppMeta = useMemo(() => {
    const map = new Map<
      string,
      { nextMilestone?: GovMilestone; openActivities: number; overdueActivities: number }
    >();

    for (const opp of opportunities) {
      const oppMilestones = milestones
        .filter((m) => m.opportunityId === opp.id && !m.completed)
        .sort((a, b) => a.date.localeCompare(b.date));

      const oppActs = activities.filter(
        (a) => a.opportunityId === opp.id && a.status !== 'completed'
      );
      const overdueActs = oppActs.filter((a) => diffDaysFromToday(a.dueDate) < 0);

      map.set(opp.id, {
        nextMilestone: oppMilestones[0],
        openActivities: oppActs.length,
        overdueActivities: overdueActs.length,
      });
    }
    return map;
  }, [opportunities, milestones, activities]);

  // Pipeline summary metrics
  const kpis = useMemo(() => {
    const totalCeiling = opportunities.reduce((sum, o) => sum + o.estimatedValue, 0);
    const weightedValue = opportunities.reduce(
      (sum, o) => sum + o.estimatedValue * (o.pWin / 100),
      0
    );
    const upcomingGovDeadlines = milestones.filter((m) => {
      if (m.completed) return false;
      const d = diffDaysFromToday(m.date);
      return d >= 0 && d <= 14;
    }).length;
    const openTasks = activities.filter((a) => a.status !== 'completed').length;
    const protestCount = opportunities.filter((o) => o.stage === 'protest').length;

    return {
      totalCeiling,
      weightedValue,
      activeCount: opportunities.length,
      upcomingGovDeadlines,
      openTasks,
      protestCount,
    };
  }, [opportunities, milestones, activities]);

  // Per-stage counts and ceiling values for the 8-stage funnel strip
  const stageStats = useMemo(() => {
    const stats: Record<LifecycleStage, { count: number; value: number }> = {
      initial_capture: { count: 0, value: 0 },
      rfi_response: { count: 0, value: 0 },
      draft_rfp: { count: 0, value: 0 },
      industry_day: { count: 0, value: 0 },
      final_rfp: { count: 0, value: 0 },
      rfp_amendments: { count: 0, value: 0 },
      source_selection: { count: 0, value: 0 },
      protest: { count: 0, value: 0 },
    };
    for (const opp of opportunities) {
      stats[opp.stage].count += 1;
      stats[opp.stage].value += opp.estimatedValue;
    }
    return stats;
  }, [opportunities]);

  const filteredOpportunities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return opportunities.filter((opp) => {
      if (selectedStage !== 'all' && opp.stage !== selectedStage) return false;
      if (agencyFilter !== 'all' && opp.agency !== agencyFilter) return false;
      if (!q) return true;
      return (
        opp.title.toLowerCase().includes(q) ||
        opp.solicitationNumber.toLowerCase().includes(q) ||
        opp.agency.toLowerCase().includes(q) ||
        opp.subAgency.toLowerCase().includes(q) ||
        opp.captureManager.toLowerCase().includes(q) ||
        opp.contractVehicle.toLowerCase().includes(q) ||
        (opp.contractorRole || 'Prime Contractor').toLowerCase().includes(q) ||
        (opp.primeContractorName || '').toLowerCase().includes(q)
      );
    });
  }, [opportunities, selectedStage, agencyFilter, searchQuery]);

  return (
    <div className="space-y-6">
      {/* Executive KPI Strip — single flat hairline-bordered container */}
      <section
        aria-label="Pipeline Summary"
        className="grid grid-cols-2 lg:grid-cols-5 bg-white border border-slate-200 rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-slate-200"
      >
        <div className="px-5 py-4">
          <div className="text-xs font-medium text-slate-500">Total Pipeline Ceiling</div>
          <div className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums tracking-tight">
            {formatCompactCurrency(kpis.totalCeiling)}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {kpis.activeCount} active pursuits
          </div>
        </div>

        <div className="px-5 py-4">
          <div className="text-xs font-medium text-slate-500">pWin-Weighted Value</div>
          <div className="mt-1 text-2xl font-semibold text-blue-700 font-mono tabular-nums tracking-tight">
            {formatCompactCurrency(kpis.weightedValue)}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {kpis.totalCeiling > 0
              ? `${Math.round((kpis.weightedValue / kpis.totalCeiling) * 100)}% avg weighted yield`
              : '0% yield'}
          </div>
        </div>

        <div className="px-5 py-4">
          <div className="text-xs font-medium text-slate-500">Gov Deadlines (14d)</div>
          <div className="mt-1 text-2xl font-semibold text-amber-700 font-mono tabular-nums tracking-tight">
            {kpis.upcomingGovDeadlines}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">Confirmed & estimated</div>
        </div>

        <div className="px-5 py-4">
          <div className="text-xs font-medium text-slate-500">Open Capture Activities</div>
          <div className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums tracking-tight">
            {kpis.openTasks}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">Across all workstreams</div>
        </div>

        <div className="px-5 py-4 col-span-2 lg:col-span-1">
          <div className="text-xs font-medium text-slate-500">Active Protests</div>
          <div
            className={`mt-1 text-2xl font-semibold font-mono tabular-nums tracking-tight ${
              kpis.protestCount > 0 ? 'text-red-700' : 'text-slate-900'
            }`}
          >
            {kpis.protestCount}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">
            {kpis.protestCount > 0 ? 'CICA stay / GAO active' : 'No active protests'}
          </div>
        </div>
      </section>

      {/* 8-Stage GovCon Lifecycle Filter Bar */}
      <section aria-label="Acquisition Lifecycle Stages" className="bg-white border border-slate-200 rounded-lg p-4">
        <div className="flex items-center justify-between gap-4 mb-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Acquisition Lifecycle Funnel
            </h2>
            <p className="text-xs text-slate-500">
              Select a stage to filter pursuits from Initial Capture through Protest
            </p>
          </div>
          {selectedStage !== 'all' && (
            <button
              type="button"
              onClick={() => setSelectedStage('all')}
              className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
            >
              Show All Stages ({opportunities.length})
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2">
          {LIFECYCLE_STAGES.map((stage) => {
            const stat = stageStats[stage.id];
            const isSelected = selectedStage === stage.id;
            return (
              <button
                key={stage.id}
                type="button"
                onClick={() =>
                  setSelectedStage(isSelected ? 'all' : stage.id)
                }
                className={`text-left px-3 py-2.5 rounded-md border transition-colors ${
                  isSelected
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50/70 text-slate-800 border-slate-200 hover:bg-slate-100 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`text-[11px] font-mono tabular-nums ${
                      isSelected ? 'text-slate-300' : 'text-slate-400'
                    }`}
                  >
                    0{stage.order}
                  </span>
                  <span
                    className={`text-xs font-semibold font-mono tabular-nums ${
                      isSelected ? 'text-white' : 'text-slate-900'
                    }`}
                  >
                    {stat.count}
                  </span>
                </div>
                <div className="mt-1 text-xs font-semibold truncate">{stage.label}</div>
                <div
                  className={`mt-0.5 text-[11px] font-mono tabular-nums ${
                    isSelected ? 'text-slate-300' : 'text-slate-500'
                  }`}
                >
                  {stat.value > 0 ? formatCompactCurrency(stat.value) : '$0'}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Toolbar: Search, Agency Filter, View Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search solicitation #, opportunity, agency, vehicle..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
            />
          </div>

          <select
            value={agencyFilter}
            onChange={(e) => setAgencyFilter(e.target.value)}
            aria-label="Filter by Agency"
            className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-md text-slate-700 focus:outline-none focus:border-blue-700"
          >
            <option value="all">All Agencies</option>
            {agencies.map((ag) => (
              <option key={ag} value={ag}>
                {ag}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-md self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
              viewMode === 'table'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LayoutList className="w-3.5 h-3.5" />
            Pipeline Ledger
          </button>
          <button
            type="button"
            onClick={() => setViewMode('board')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
              viewMode === 'board'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Columns3 className="w-3.5 h-3.5" />
            Lifecycle Board
          </button>
        </div>
      </div>

      {/* Empty State */}
      {filteredOpportunities.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg px-6 py-12 text-center">
          <h3 className="text-base font-semibold text-slate-900">
            No matching opportunities found
          </h3>
          <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
            {opportunities.length === 0
              ? 'Add your first federal capture opportunity to track government timeline milestones and internal workstreams.'
              : 'Adjust your search query, agency filter, or selected lifecycle stage.'}
          </p>
          <div className="mt-4 flex items-center justify-center gap-3">
            {opportunities.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSelectedStage('all');
                  setAgencyFilter('all');
                  setSearchQuery('');
                }}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
              >
                Clear Filters
              </button>
            )}
            {canEdit && (
              <button
                type="button"
                onClick={onOpenNewOpportunity}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800"
              >
                <Plus className="w-4 h-4" />
                New Opportunity
              </button>
            )}
          </div>
        </div>
      ) : viewMode === 'table' ? (
        /* High-Density Pipeline Ledger Table */
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                  <th className="py-3 pl-5 pr-3 whitespace-nowrap">Solicitation & Opportunity</th>
                  <th className="py-3 px-3 whitespace-nowrap">Agency / Vehicle</th>
                  <th className="py-3 px-3 whitespace-nowrap">Lifecycle Stage</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Ceiling</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">pWin</th>
                  <th className="py-3 px-3 whitespace-nowrap">Next Gov Milestone</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Open Tasks</th>
                  <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredOpportunities.map((opp) => {
                  const meta = oppMeta.get(opp.id);
                  const stageDef = STAGE_MAP[opp.stage];
                  const nextMs = meta?.nextMilestone;
                  const days = nextMs ? diffDaysFromToday(nextMs.date) : null;
                  const countdown =
                    nextMs && days !== null
                      ? formatCountdownLabel(days, nextMs.completed)
                      : null;

                  return (
                    <tr
                      key={opp.id}
                      onClick={() => onSelectOpportunity(opp.id)}
                      className="hover:bg-slate-50/90 cursor-pointer transition-colors group"
                    >
                      <td className="py-3.5 pl-5 pr-3 max-w-sm">
                        <div className="font-semibold text-slate-900 group-hover:text-blue-700 transition-colors leading-snug">
                          {opp.title}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                          <span className="font-mono tabular-nums">{opp.solicitationNumber}</span>
                          {opp.naicsCode && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>NAICS {opp.naicsCode}</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>{opp.setAside}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-slate-700">
                            {opp.contractorRole === 'Sub-Contractor'
                              ? `Sub${opp.primeContractorName ? ` (Prime: ${opp.primeContractorName})` : ''}`
                              : 'Prime'}
                          </span>
                        </div>
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <div className="text-sm font-medium text-slate-800">
                          {opp.agency} / {opp.subAgency}
                        </div>
                        <div className="text-xs text-slate-500">
                          {opp.contractVehicle ? `${opp.contractVehicle} · ` : ''}
                          {opp.captureManager}
                        </div>
                      </td>

                      <td
                        className="py-3.5 px-3 whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {canEdit ? (
                          <select
                            aria-label={`Stage for ${opp.title}`}
                            value={opp.stage}
                            onChange={(e) =>
                              onUpdateStage(opp.id, e.target.value as LifecycleStage)
                            }
                            className={`text-xs font-semibold bg-transparent border border-slate-200 rounded px-2 py-1 focus:outline-none focus:border-blue-700 cursor-pointer ${stageDef.accentText}`}
                          >
                            {LIFECYCLE_STAGES.map((s) => (
                              <option key={s.id} value={s.id} className="text-slate-900">
                                0{s.order}. {s.label}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className={`text-xs font-semibold ${stageDef.accentText}`}>
                            0{stageDef.order}. {stageDef.label}
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <div className="font-medium text-slate-900">
                          {formatCompactCurrency(opp.estimatedValue)}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {formatCompactCurrency(opp.estimatedValuePerYear ?? opp.estimatedValue)}/yr · {(opp.baseYears ?? 1) + (opp.optionYears ?? 0)}y
                        </div>
                      </td>

                      <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {opp.pWin}%
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap">
                        {nextMs && countdown ? (
                          <div>
                            <div className="text-xs font-medium text-slate-900 max-w-[220px] truncate">
                              {nextMs.title}
                            </div>
                            <div className="mt-0.5 flex items-center gap-1.5 text-xs font-mono tabular-nums">
                              <span className="text-slate-500">
                                {formatCompactDate(nextMs.date)}
                              </span>
                              <span aria-hidden="true" className="text-slate-300">
                                ·
                              </span>
                              <span
                                className={
                                  countdown.tone === 'overdue'
                                    ? 'text-red-700 font-semibold'
                                    : countdown.tone === 'urgent'
                                      ? 'text-amber-700 font-semibold'
                                      : 'text-slate-600'
                                }
                              >
                                {countdown.label}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">No upcoming dates</span>
                        )}
                      </td>

                      <td className="py-3.5 px-3 text-right whitespace-nowrap">
                        <div className="font-mono tabular-nums text-xs font-medium text-slate-900">
                          {meta?.openActivities ?? 0} open
                        </div>
                        {(meta?.overdueActivities ?? 0) > 0 && (
                          <div className="font-mono tabular-nums text-[11px] text-red-700 font-medium">
                            {meta!.overdueActivities} overdue
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectOpportunity(opp.id);
                          }}
                          className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-900"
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
        </div>
      ) : (
        /* 8-Stage Horizontal Lifecycle Board */
        <div className="overflow-x-auto pb-2">
          <div className="grid grid-flow-col auto-cols-[290px] gap-4">
            {LIFECYCLE_STAGES.map((stage) => {
              const stageOpps = filteredOpportunities.filter((o) => o.stage === stage.id);
              const stageTotal = stageOpps.reduce((s, o) => s + o.estimatedValue, 0);
              const nextStage = LIFECYCLE_STAGES.find((s) => s.order === stage.order + 1);

              return (
                <div
                  key={stage.id}
                  className="flex flex-col bg-slate-100/70 border border-slate-200 rounded-lg"
                >
                  <div className="px-3.5 py-3 border-b border-slate-200 bg-white rounded-t-lg">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-xs font-semibold ${stage.accentText}`}>
                        0{stage.order}. {stage.label}
                      </span>
                      <span className="text-xs font-mono tabular-nums font-semibold text-slate-700">
                        {stageOpps.length}
                      </span>
                    </div>
                    <div className="mt-1 text-xs font-mono tabular-nums text-slate-500">
                      {formatCompactCurrency(stageTotal)} ceiling
                    </div>
                  </div>

                  <div className="p-2.5 space-y-2.5 flex-1 min-h-[260px]">
                    {stageOpps.length === 0 ? (
                      <div className="py-8 px-3 text-center text-xs text-slate-400">
                        No pursuits in {stage.label}
                      </div>
                    ) : (
                      stageOpps.map((opp) => {
                        const meta = oppMeta.get(opp.id);
                        const nextMs = meta?.nextMilestone;
                        const days = nextMs ? diffDaysFromToday(nextMs.date) : null;
                        const countdown =
                          nextMs && days !== null
                            ? formatCountdownLabel(days, nextMs.completed)
                            : null;

                        return (
                          <div
                            key={opp.id}
                            onClick={() => onSelectOpportunity(opp.id)}
                            className="bg-white border border-slate-200 rounded-md p-3.5 hover:border-slate-300 cursor-pointer transition-colors"
                          >
                            <div className="text-[11px] font-mono tabular-nums text-slate-500">
                              {opp.solicitationNumber} · {opp.agency}
                            </div>
                            <h3 className="mt-1 text-sm font-semibold text-slate-900 leading-snug">
                              {opp.title}
                            </h3>
                            <div className="mt-1 text-[11px] text-slate-500 truncate">
                              {opp.contractorRole === 'Sub-Contractor'
                                ? `Sub-Contractor · Prime: ${opp.primeContractorName || 'TBD'}`
                                : 'Prime Contractor'}
                            </div>
                            <div className="mt-2 flex items-center justify-between text-xs font-mono tabular-nums text-slate-700">
                              <span className="font-semibold">
                                {formatCompactCurrency(opp.estimatedValue)}
                              </span>
                              <span>pWin {opp.pWin}%</span>
                            </div>

                            {nextMs && countdown && (
                              <div className="mt-2.5 pt-2.5 border-t border-slate-100 text-xs">
                                <div className="text-slate-700 font-medium truncate">
                                  {nextMs.title}
                                </div>
                                <div className="mt-0.5 flex items-center justify-between font-mono tabular-nums text-[11px]">
                                  <span className="text-slate-500">
                                    {formatCompactDate(nextMs.date)}
                                  </span>
                                  <span
                                    className={
                                      countdown.tone === 'overdue'
                                        ? 'text-red-700 font-semibold'
                                        : countdown.tone === 'urgent'
                                          ? 'text-amber-700 font-semibold'
                                          : 'text-slate-500'
                                    }
                                  >
                                    {countdown.label}
                                  </span>
                                </div>
                              </div>
                            )}

                            <div
                              className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-xs"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <span className="text-slate-500 tabular-nums">
                                {meta?.openActivities ?? 0} open tasks
                              </span>
                              {canEdit && nextStage && (
                                <button
                                  type="button"
                                  onClick={() => onUpdateStage(opp.id, nextStage.id)}
                                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-900 whitespace-nowrap"
                                  title={`Advance to ${nextStage.label}`}
                                >
                                  Move to {nextStage.shortLabel}
                                  <ArrowRight className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
