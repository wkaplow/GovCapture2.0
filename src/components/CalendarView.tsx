import React, { useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  CalendarRange,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Square,
} from 'lucide-react';
import {
  ActivityCategory,
  ActivityPriority,
  CalendarEventItem,
  CaptureActivity,
  GovMilestone,
  MILESTONE_TYPE_LABELS,
  MilestoneType,
  Opportunity,
  STAGE_MAP,
} from '../types/govcon';
import {
  addDays,
  diffDaysFromToday,
  formatCompactDate,
  formatCountdownLabel,
  formatMonthYear,
  formatShortDate,
  getTodayISO,
  parseISODate,
  toISODate,
} from '../utils/dateUtils';

import { SafeUser } from '../types/auth';
import { UserSelect } from './UserSelect';

interface CalendarViewProps {
  opportunities: Opportunity[];
  milestones: GovMilestone[];
  activities: CaptureActivity[];
  users: SafeUser[];
  onSelectOpportunity: (id: string) => void;
  onToggleMilestone: (id: string) => void;
  onToggleActivity: (id: string) => void;
  onAddMilestone: (ms: Omit<GovMilestone, 'id'>) => void;
  onAddActivity: (act: Omit<CaptureActivity, 'id'>) => void;
  onEditActivity: (act: CaptureActivity) => void;
  canEdit?: boolean;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const CalendarView: React.FC<CalendarViewProps> = ({
  opportunities,
  milestones,
  activities,
  users,
  onSelectOpportunity,
  onToggleMilestone,
  onToggleActivity,
  onAddMilestone,
  onAddActivity,
  onEditActivity,
  canEdit = true,
}) => {
  const todayISO = getTodayISO();
  const todayDate = parseISODate(todayISO);

  const [viewMode, setViewMode] = useState<'week' | 'month' | 'quarter' | 'agenda'>('month');
  const [cursorYear, setCursorYear] = useState(todayDate.getFullYear());
  const [cursorMonth, setCursorMonth] = useState(todayDate.getMonth());
  const [selectedDate, setSelectedDate] = useState<string>(todayISO);
  const [kindFilter, setKindFilter] = useState<'all' | 'gov_milestone' | 'internal_activity'>('all');
  const [oppFilter, setOppFilter] = useState<string>('all');
  const [showCompleted, setShowCompleted] = useState<boolean>(true);

  // Quick-add on selected date
  const [showAddForm, setShowAddForm] = useState(false);
  const [addKind, setAddKind] = useState<'gov_milestone' | 'internal_activity'>('gov_milestone');
  const [addOppId, setAddOppId] = useState<string>(opportunities[0]?.id || '');
  const [addTitle, setAddTitle] = useState('');
  const [addMsType, setAddMsType] = useState<MilestoneType>('industry_day');
  const [addTime, setAddTime] = useState('14:00 EST');
  const [addCategory, setAddCategory] = useState<ActivityCategory>('Capture');
  const [addPriority, setAddPriority] = useState<ActivityPriority>('high');
  const [addOwner, setAddOwner] = useState<string>('');

  const oppMap = useMemo(() => {
    const m = new Map<string, Opportunity>();
    opportunities.forEach((o) => m.set(o.id, o));
    return m;
  }, [opportunities]);

  const allEvents = useMemo<CalendarEventItem[]>(() => {
    const items: CalendarEventItem[] = [];

    for (const ms of milestones) {
      const opp = oppMap.get(ms.opportunityId);
      if (!opp) continue;
      items.push({
        id: `ev-ms-${ms.id}`,
        sourceId: ms.id,
        kind: 'gov_milestone',
        opportunityId: opp.id,
        opportunityTitle: opp.title,
        solicitationNumber: opp.solicitationNumber,
        agency: opp.agency,
        title: ms.title,
        date: ms.date,
        time: ms.time,
        stage: ms.stage,
        subtitle: `${MILESTONE_TYPE_LABELS[ms.type]} · ${ms.sourceReference}`,
        completed: ms.completed,
        milestoneType: ms.type,
        isConfirmed: ms.isConfirmed,
      });
    }

    for (const act of activities) {
      const opp = oppMap.get(act.opportunityId);
      if (!opp) continue;
      items.push({
        id: `ev-act-${act.id}`,
        sourceId: act.id,
        kind: 'internal_activity',
        opportunityId: opp.id,
        opportunityTitle: opp.title,
        solicitationNumber: opp.solicitationNumber,
        agency: opp.agency,
        title: act.title,
        date: act.dueDate,
        stage: act.stage,
        subtitle: `${act.category} · Owner: ${act.owner}`,
        completed: act.status === 'completed',
        priority: act.priority,
      });
    }

    return items.sort((a, b) => a.date.localeCompare(b.date));
  }, [milestones, activities, oppMap]);

  const filteredEvents = useMemo(() => {
    return allEvents.filter((ev) => {
      if (kindFilter !== 'all' && ev.kind !== kindFilter) return false;
      if (oppFilter !== 'all' && ev.opportunityId !== oppFilter) return false;
      if (!showCompleted && ev.completed) return false;
      return true;
    });
  }, [allEvents, kindFilter, oppFilter, showCompleted]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEventItem[]>();
    for (const ev of filteredEvents) {
      const list = map.get(ev.date) || [];
      list.push(ev);
      map.set(ev.date, list);
    }
    return map;
  }, [filteredEvents]);

  // Build 42-cell (6-week) calendar grid for Month view
  const calendarDays = useMemo(() => {
    const firstOfMonth = new Date(cursorYear, cursorMonth, 1);
    const startOffset = firstOfMonth.getDay();
    const gridStart = new Date(cursorYear, cursorMonth, 1 - startOffset);

    const cells: { iso: string; dayNum: number; inMonth: boolean }[] = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
      cells.push({
        iso: toISODate(d),
        dayNum: d.getDate(),
        inMonth: d.getMonth() === cursorMonth,
      });
    }
    return cells;
  }, [cursorYear, cursorMonth]);

  // Build 7-day week array (Sun–Sat) anchored on selectedDate for Week view
  const weekDays = useMemo(() => {
    const anchor = parseISODate(selectedDate);
    const sunday = new Date(
      anchor.getFullYear(),
      anchor.getMonth(),
      anchor.getDate() - anchor.getDay()
    );
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(sunday.getFullYear(), sunday.getMonth(), sunday.getDate() + i);
      return {
        iso: toISODate(d),
        weekday: WEEKDAYS[i],
        dayNum: d.getDate(),
        monthShort: d.toLocaleDateString('en-US', { month: 'short' }),
      };
    });
  }, [selectedDate]);

  // Build 3-month Quarter structure anchored on cursorYear / cursorMonth
  const quarterInfo = useMemo(() => {
    const quarterIndex = Math.floor(cursorMonth / 3); // 0..3
    const startMonth = quarterIndex * 3;
    const months = [startMonth, startMonth + 1, startMonth + 2].map((monthIdx) => {
      const firstOfMonth = new Date(cursorYear, monthIdx, 1);
      const startOffset = firstOfMonth.getDay();
      const daysInMonth = new Date(cursorYear, monthIdx + 1, 0).getDate();
      const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;
      const gridStart = new Date(cursorYear, monthIdx, 1 - startOffset);

      const cells: { iso: string; dayNum: number; inMonth: boolean }[] = [];
      for (let i = 0; i < totalCells; i++) {
        const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
        cells.push({
          iso: toISODate(d),
          dayNum: d.getDate(),
          inMonth: d.getMonth() === monthIdx,
        });
      }

      const monthPrefix = `${cursorYear}-${String(monthIdx + 1).padStart(2, '0')}-`;
      const monthEvents = filteredEvents.filter((ev) => ev.date.startsWith(monthPrefix));

      return {
        year: cursorYear,
        monthIndex: monthIdx,
        label: new Date(cursorYear, monthIdx, 1).toLocaleDateString('en-US', {
          month: 'long',
          year: 'numeric',
        }),
        shortName: new Date(cursorYear, monthIdx, 1).toLocaleDateString('en-US', {
          month: 'short',
        }),
        cells,
        events: monthEvents,
      };
    });

    return {
      quarterNumber: quarterIndex + 1,
      label: `Q${quarterIndex + 1} ${cursorYear} (${months[0].shortName} – ${months[2].shortName})`,
      months,
      totalEvents: months.reduce((sum, m) => sum + m.events.length, 0),
    };
  }, [cursorYear, cursorMonth, filteredEvents]);

  const selectedDayEvents = eventsByDate.get(selectedDate) || [];

  const shiftMonth = (delta: number) => {
    const next = new Date(cursorYear, cursorMonth + delta, 1);
    setCursorYear(next.getFullYear());
    setCursorMonth(next.getMonth());
  };

  const shiftWeek = (deltaWeeks: number) => {
    const nextISO = addDays(selectedDate, deltaWeeks * 7);
    const nextDate = parseISODate(nextISO);
    setSelectedDate(nextISO);
    setCursorYear(nextDate.getFullYear());
    setCursorMonth(nextDate.getMonth());
  };

  const goToPrev = () => {
    if (viewMode === 'week') {
      shiftWeek(-1);
    } else if (viewMode === 'quarter') {
      shiftMonth(-3);
    } else {
      shiftMonth(-1);
    }
  };

  const goToNext = () => {
    if (viewMode === 'week') {
      shiftWeek(1);
    } else if (viewMode === 'quarter') {
      shiftMonth(3);
    } else {
      shiftMonth(1);
    }
  };

  const goToToday = () => {
    setCursorYear(todayDate.getFullYear());
    setCursorMonth(todayDate.getMonth());
    setSelectedDate(todayISO);
  };

  const handleSelectDay = (iso: string) => {
    setSelectedDate(iso);
    const dt = parseISODate(iso);
    setCursorYear(dt.getFullYear());
    setCursorMonth(dt.getMonth());
  };

  const getEventDotColor = (ev: CalendarEventItem): string => {
    if (ev.completed) return 'bg-slate-300';
    if (ev.stage === 'protest' || ev.milestoneType === 'protest_deadline') return 'bg-red-600';
    if (ev.kind === 'gov_milestone') {
      if (
        ev.milestoneType === 'proposal_due' ||
        ev.milestoneType === 'rfi_due' ||
        ev.milestoneType === 'qa_deadline'
      ) {
        return 'bg-amber-600';
      }
      return 'bg-blue-700';
    }
    return 'bg-slate-600';
  };

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const targetOppId = addOppId || opportunities[0]?.id;
    const opp = targetOppId ? oppMap.get(targetOppId) : undefined;
    if (!opp || !addTitle.trim()) return;

    if (addKind === 'gov_milestone') {
      onAddMilestone({
        opportunityId: opp.id,
        title: addTitle.trim(),
        type: addMsType,
        stage: opp.stage,
        date: selectedDate,
        time: addTime.trim() || undefined,
        sourceReference: 'Calendar Entry',
        isConfirmed: true,
        completed: false,
      });
    } else {
      onAddActivity({
        opportunityId: opp.id,
        title: addTitle.trim(),
        stage: opp.stage,
        category: addCategory,
        owner: addOwner.trim() || opp.captureManager,
        dueDate: selectedDate,
        priority: addPriority,
        status: 'not_started',
      });
    }

    setAddTitle('');
    setAddOwner('');
    setShowAddForm(false);
  };

  const getEventChipStyle = (ev: CalendarEventItem) => {
    if (ev.completed) {
      return 'bg-slate-100 text-slate-400 border-slate-200 line-through';
    }
    if (ev.stage === 'protest' || ev.milestoneType === 'protest_deadline') {
      return 'bg-red-50 text-red-900 border-red-200';
    }
    if (ev.kind === 'gov_milestone') {
      if (
        ev.milestoneType === 'proposal_due' ||
        ev.milestoneType === 'rfi_due' ||
        ev.milestoneType === 'qa_deadline'
      ) {
        return 'bg-amber-50 text-amber-950 border-amber-300 font-medium';
      }
      return 'bg-blue-50 text-blue-900 border-blue-200 font-medium';
    }
    return 'bg-white text-slate-700 border-slate-200';
  };

  // Agenda grouping by date
  const agendaGroups = useMemo(() => {
    const groups: { date: string; events: CalendarEventItem[] }[] = [];
    const seen = new Map<string, CalendarEventItem[]>();
    for (const ev of filteredEvents) {
      if (!seen.has(ev.date)) {
        const arr: CalendarEventItem[] = [];
        seen.set(ev.date, arr);
        groups.push({ date: ev.date, events: arr });
      }
      seen.get(ev.date)!.push(ev);
    }
    return groups;
  }, [filteredEvents]);

  return (
    <div className="space-y-5">
      {/* Calendar Toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          {viewMode !== 'agenda' && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={goToPrev}
                className="p-2 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-md hover:bg-slate-50"
                aria-label={
                  viewMode === 'week'
                    ? 'Previous week'
                    : viewMode === 'quarter'
                      ? 'Previous quarter'
                      : 'Previous month'
                }
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={goToToday}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap"
              >
                Today
              </button>
              <button
                type="button"
                onClick={goToNext}
                className="p-2 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-md hover:bg-slate-50"
                aria-label={
                  viewMode === 'week'
                    ? 'Next week'
                    : viewMode === 'quarter'
                      ? 'Next quarter'
                      : 'Next month'
                }
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <h2 className="ml-2 text-base font-semibold text-slate-900 min-w-[170px]">
                {viewMode === 'week'
                  ? `${formatCompactDate(weekDays[0].iso)} – ${formatShortDate(weekDays[6].iso)}`
                  : viewMode === 'quarter'
                    ? quarterInfo.label
                    : formatMonthYear(cursorYear, cursorMonth)}
              </h2>
            </div>
          )}

          {viewMode === 'agenda' && (
            <h2 className="text-base font-semibold text-slate-900">
              Chronological Pipeline Schedule ({filteredEvents.length} events)
            </h2>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Event Kind Filter */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
            {(
              [
                ['all', 'All Events'],
                ['gov_milestone', 'Gov Timeline'],
                ['internal_activity', 'Internal Tasks'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setKindFilter(val)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  kindFilter === val
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <select
            value={oppFilter}
            onChange={(e) => setOppFilter(e.target.value)}
            aria-label="Filter calendar by opportunity"
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-700 max-w-[200px] truncate"
          >
            <option value="all">All Opportunities</option>
            {opportunities.map((o) => (
              <option key={o.id} value={o.id}>
                {o.solicitationNumber} — {o.title}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer whitespace-nowrap px-1">
            <input
              type="checkbox"
              checked={showCompleted}
              onChange={(e) => setShowCompleted(e.target.checked)}
              className="rounded border-slate-300 text-blue-700"
            />
            Show Completed
          </label>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
            <button
              type="button"
              onClick={() => setViewMode('week')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                viewMode === 'week'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarRange className="w-3.5 h-3.5" />
              Week
            </button>
            <button
              type="button"
              onClick={() => setViewMode('month')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                viewMode === 'month'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarIcon className="w-3.5 h-3.5" />
              Month
            </button>
            <button
              type="button"
              onClick={() => setViewMode('quarter')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                viewMode === 'quarter'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              Quarter
            </button>
            <button
              type="button"
              onClick={() => setViewMode('agenda')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                viewMode === 'agenda'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              Agenda
            </button>
          </div>
        </div>
      </div>

      {/* Legend Bar (plain text legend with subtle swatches, no pills) */}
      <div className="flex flex-wrap items-center gap-5 px-1 text-xs text-slate-600">
        <span className="inline-flex items-center gap-2">
          <span className="w-3 h-3 rounded-xs bg-amber-100 border border-amber-300 inline-block" />
          Gov Submission / Q&A Deadline
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-3 h-3 rounded-xs bg-blue-100 border border-blue-200 inline-block" />
          Gov Release / Industry Day / Orals
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-3 h-3 rounded-xs bg-red-100 border border-red-200 inline-block" />
          Protest Clock / Legal Deadline
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-3 h-3 rounded-xs bg-white border border-slate-300 inline-block" />
          Internal Capture Activity
        </span>
      </div>

      {viewMode !== 'agenda' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left Calendar Surface (Week, Month, or Quarter) */}
          {viewMode === 'week' ? (
            <div className="xl:col-span-8 bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="grid grid-cols-1 sm:grid-cols-7 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
                {weekDays.map((day) => {
                  const dayEvents = eventsByDate.get(day.iso) || [];
                  const isToday = day.iso === todayISO;
                  const isSelected = day.iso === selectedDate;

                  return (
                    <div
                      key={day.iso}
                      onClick={() => handleSelectDay(day.iso)}
                      className={`min-h-[140px] sm:min-h-[460px] flex flex-col cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-blue-50/35 ring-1 ring-inset ring-blue-700'
                          : 'bg-white hover:bg-slate-50/70'
                      }`}
                    >
                      <div
                        className={`px-2.5 py-2.5 border-b border-slate-200 flex items-center justify-between ${
                          isSelected ? 'bg-blue-50/60' : 'bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold text-slate-600">
                            {day.weekday}
                          </span>
                          <span
                            className={`text-xs font-mono tabular-nums ${
                              isToday
                                ? 'font-bold text-white bg-blue-700 px-1.5 py-0.5 rounded-xs'
                                : 'font-semibold text-slate-900'
                            }`}
                          >
                            {day.monthShort} {day.dayNum}
                          </span>
                        </div>
                        {dayEvents.length > 0 && (
                          <span className="text-[10px] font-mono tabular-nums text-slate-500">
                            {dayEvents.length}
                          </span>
                        )}
                      </div>

                      <div className="p-2 space-y-1.5 flex-1">
                        {dayEvents.length === 0 ? (
                          <div className="text-[11px] text-slate-400 italic py-2 text-center">
                            No events
                          </div>
                        ) : (
                          dayEvents.map((ev) => (
                            <div
                              key={ev.id}
                              title={`${ev.agency} · ${ev.title}`}
                              className={`p-1.5 text-[11px] leading-snug rounded-xs border ${getEventChipStyle(
                                ev
                              )}`}
                            >
                              <div className="font-medium line-clamp-2">
                                {ev.kind === 'gov_milestone' ? `[Gov] ${ev.title}` : ev.title}
                              </div>
                              <div className="text-[10px] opacity-75 truncate mt-0.5 font-mono">
                                {ev.agency}
                                {ev.time ? ` · ${ev.time}` : ''}
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : viewMode === 'quarter' ? (
            <div className="xl:col-span-8 grid grid-cols-1 md:grid-cols-3 gap-4">
              {quarterInfo.months.map((m) => (
                <div
                  key={m.monthIndex}
                  className="bg-white border border-slate-200 rounded-lg overflow-hidden flex flex-col"
                >
                  <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setCursorYear(m.year);
                        setCursorMonth(m.monthIndex);
                        setViewMode('month');
                      }}
                      className="text-xs font-semibold text-slate-900 hover:text-blue-700 transition-colors"
                      title={`Open ${m.label} in Month view`}
                    >
                      {m.label}
                    </button>
                    <span className="text-[11px] font-mono tabular-nums text-slate-500">
                      {m.events.length} {m.events.length === 1 ? 'evt' : 'evts'}
                    </span>
                  </div>

                  {/* Mini Month Grid */}
                  <div className="p-2.5 border-b border-slate-200">
                    <div className="grid grid-cols-7 mb-1">
                      {WEEKDAYS.map((wd) => (
                        <div
                          key={wd}
                          className="text-center text-[10px] font-semibold text-slate-400 py-0.5"
                        >
                          {wd.slice(0, 1)}
                        </div>
                      ))}
                    </div>
                    <div className="grid grid-cols-7 gap-y-0.5">
                      {m.cells.map((cell) => {
                        const dayEvents = eventsByDate.get(cell.iso) || [];
                        const isToday = cell.iso === todayISO;
                        const isSelected = cell.iso === selectedDate;
                        return (
                          <button
                            key={cell.iso}
                            type="button"
                            onClick={() => handleSelectDay(cell.iso)}
                            className={`h-8 flex flex-col items-center justify-center rounded-xs text-[11px] font-mono tabular-nums transition-colors ${
                              isSelected
                                ? 'bg-blue-50 text-blue-900 ring-1 ring-inset ring-blue-700 font-semibold'
                                : isToday
                                  ? 'bg-blue-700 text-white font-bold'
                                  : cell.inMonth
                                    ? 'text-slate-800 hover:bg-slate-100'
                                    : 'text-slate-300 hover:bg-slate-50'
                            }`}
                          >
                            <span>{cell.dayNum}</span>
                            {dayEvents.length > 0 && cell.inMonth && (
                              <span className="flex items-center gap-0.5 mt-0.5">
                                {dayEvents.slice(0, 3).map((ev) => (
                                  <span
                                    key={ev.id}
                                    className={`w-1 h-1 rounded-full ${
                                      isToday && !isSelected ? 'bg-white' : getEventDotColor(ev)
                                    }`}
                                  />
                                ))}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Key Month Events List */}
                  <div className="p-2.5 space-y-1.5 flex-1">
                    {m.events.length === 0 ? (
                      <div className="text-[11px] text-slate-400 text-center py-3">
                        No scheduled events
                      </div>
                    ) : (
                      <>
                        {m.events.slice(0, 4).map((ev) => (
                          <button
                            key={ev.id}
                            type="button"
                            onClick={() => handleSelectDay(ev.date)}
                            className={`w-full text-left px-2 py-1 text-[11px] leading-tight rounded-xs border transition-colors ${getEventChipStyle(
                              ev
                            )} ${
                              ev.date === selectedDate ? 'ring-1 ring-blue-700' : ''
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="truncate font-medium">
                                {ev.kind === 'gov_milestone' ? `[Gov] ${ev.title}` : ev.title}
                              </span>
                              <span className="font-mono text-[10px] opacity-75 shrink-0">
                                {formatCompactDate(ev.date)}
                              </span>
                            </div>
                          </button>
                        ))}
                        {m.events.length > 4 && (
                          <button
                            type="button"
                            onClick={() => {
                              setCursorYear(m.year);
                              setCursorMonth(m.monthIndex);
                              setViewMode('month');
                            }}
                            className="w-full text-left px-1 pt-0.5 text-[11px] font-medium text-blue-700 hover:underline"
                          >
                            +{m.events.length - 4} more in {m.shortName}
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            /* Month Calendar Grid */
            <div className="xl:col-span-8 bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50">
                {WEEKDAYS.map((day) => (
                  <div
                    key={day}
                    className="py-2.5 px-2 text-center text-xs font-semibold text-slate-600"
                  >
                    {day}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 divide-x divide-y divide-slate-200 border-slate-200">
                {calendarDays.map((cell) => {
                  const dayEvents = eventsByDate.get(cell.iso) || [];
                  const isToday = cell.iso === todayISO;
                  const isSelected = cell.iso === selectedDate;

                  return (
                    <div
                      key={cell.iso}
                      onClick={() => handleSelectDay(cell.iso)}
                      className={`min-h-[112px] p-1.5 cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-blue-50/40 ring-1 ring-inset ring-blue-700'
                          : cell.inMonth
                            ? 'bg-white hover:bg-slate-50/80'
                            : 'bg-slate-50/70 hover:bg-slate-100/60'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1 px-1">
                        <span
                          className={`text-xs font-mono tabular-nums ${
                            isToday
                              ? 'font-bold text-white bg-blue-700 px-1.5 py-0.5 rounded-xs'
                              : cell.inMonth
                                ? 'font-medium text-slate-800'
                                : 'text-slate-400'
                          }`}
                        >
                          {cell.dayNum}
                        </span>
                        {dayEvents.length > 0 && (
                          <span className="text-[10px] font-mono tabular-nums text-slate-400">
                            {dayEvents.length}
                          </span>
                        )}
                      </div>

                      <div className="space-y-1">
                        {dayEvents.slice(0, 3).map((ev) => (
                          <div
                            key={ev.id}
                            title={`${ev.agency} · ${ev.title}`}
                            className={`px-1.5 py-0.5 text-[11px] leading-tight rounded-xs border truncate ${getEventChipStyle(
                              ev
                            )}`}
                          >
                            {ev.kind === 'gov_milestone' ? `[Gov] ${ev.title}` : ev.title}
                          </div>
                        ))}
                        {dayEvents.length > 3 && (
                          <div className="px-1 text-[10px] font-medium text-blue-700">
                            +{dayEvents.length - 3} more
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Right Day Inspector Panel */}
          <div className="xl:col-span-4 bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {formatShortDate(selectedDate)}
                </h3>
                <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                  {selectedDayEvents.length}{' '}
                  {selectedDayEvents.length === 1 ? 'event' : 'events'} scheduled
                </p>
              </div>
              {canEdit && opportunities.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    if (!addOppId && opportunities[0]) setAddOppId(opportunities[0].id);
                    setShowAddForm((v) => !v);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Event
                </button>
              )}
            </div>

            {showAddForm && opportunities.length > 0 && (
              <form
                onSubmit={handleQuickAdd}
                className="p-4 bg-slate-50 border-b border-slate-200 space-y-3"
              >
                <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-md">
                  <button
                    type="button"
                    onClick={() => setAddKind('gov_milestone')}
                    className={`flex-1 py-1 text-xs font-medium rounded ${
                      addKind === 'gov_milestone'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Gov Milestone
                  </button>
                  <button
                    type="button"
                    onClick={() => setAddKind('internal_activity')}
                    className={`flex-1 py-1 text-xs font-medium rounded ${
                      addKind === 'internal_activity'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Internal Activity
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Opportunity
                  </label>
                  <select
                    value={addOppId || opportunities[0].id}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setAddOppId(nextId);
                      setAddOwner(oppMap.get(nextId)?.captureManager || '');
                    }}
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                  >
                    {opportunities.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.agency} — {o.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Event Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={addTitle}
                    onChange={(e) => setAddTitle(e.target.value)}
                    placeholder={
                      addKind === 'gov_milestone'
                        ? 'e.g., Site Visit / Industry Day'
                        : 'e.g., Red Team Debrief'
                    }
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                  />
                </div>

                {addKind === 'gov_milestone' ? (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Type
                      </label>
                      <select
                        value={addMsType}
                        onChange={(e) => setAddMsType(e.target.value as MilestoneType)}
                        className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                      >
                        {Object.entries(MILESTONE_TYPE_LABELS).map(([k, lbl]) => (
                          <option key={k} value={k}>
                            {lbl}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Time
                      </label>
                      <input
                        type="text"
                        value={addTime}
                        onChange={(e) => setAddTime(e.target.value)}
                        className="w-full px-2 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Category
                        </label>
                        <select
                          value={addCategory}
                          onChange={(e) => setAddCategory(e.target.value as ActivityCategory)}
                          className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                        >
                          <option value="Capture">Capture</option>
                          <option value="Technical">Technical</option>
                          <option value="Pricing">Pricing</option>
                          <option value="Compliance">Compliance</option>
                          <option value="Teaming">Teaming</option>
                          <option value="Contracts / Legal">Contracts / Legal</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Priority
                        </label>
                        <select
                          value={addPriority}
                          onChange={(e) => setAddPriority(e.target.value as ActivityPriority)}
                          className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                        >
                          <option value="critical">Critical</option>
                          <option value="high">High</option>
                          <option value="medium">Medium</option>
                          <option value="low">Low</option>
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Owner
                      </label>
                      <UserSelect
                        users={users}
                        value={
                          addOwner ||
                          oppMap.get(addOppId || opportunities[0]?.id || '')?.captureManager ||
                          'Unassigned'
                        }
                        onChange={setAddOwner}
                        ariaLabel="Activity Owner"
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                      />
                    </div>
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowAddForm(false)}
                    className="px-2.5 py-1 text-xs text-slate-600 hover:text-slate-900"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-3 py-1 text-xs font-medium text-white bg-blue-700 rounded hover:bg-blue-800"
                  >
                    Save to {formatShortDate(selectedDate)}
                  </button>
                </div>
              </form>
            )}

            {selectedDayEvents.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No government milestones or capture activities on {formatShortDate(selectedDate)}.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 max-h-[560px] overflow-y-auto">
                {selectedDayEvents.map((ev) => (
                  <div key={ev.id} className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <button
                          type="button"
                          onClick={() =>
                            ev.kind === 'gov_milestone'
                              ? onToggleMilestone(ev.sourceId)
                              : onToggleActivity(ev.sourceId)
                          }
                          className="mt-0.5 text-slate-400 hover:text-blue-700 shrink-0"
                          aria-label="Toggle completion"
                        >
                          {ev.completed ? (
                            <CheckSquare className="w-4 h-4 text-emerald-600" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium text-slate-500">
                            {ev.kind === 'gov_milestone'
                              ? 'Government Timeline'
                              : 'Internal Capture Activity'}
                            {ev.time ? ` · ${ev.time}` : ''}
                          </div>
                          <div
                            className={`text-sm font-semibold leading-snug mt-0.5 ${
                              ev.completed ? 'line-through text-slate-400' : 'text-slate-900'
                            }`}
                          >
                            {ev.title}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">{ev.subtitle}</div>
                        </div>
                      </div>
                    </div>

                    <div className="pl-6 flex items-center justify-between gap-2 pt-1">
                      <span className="text-xs text-slate-600 truncate">
                        {ev.agency} · <span className="font-mono">{ev.solicitationNumber}</span>
                      </span>
                      <div className="flex items-center gap-2.5 shrink-0">
                        {canEdit && ev.kind === 'internal_activity' && (
                          <button
                            type="button"
                            onClick={() => {
                              const found = activities.find((a) => a.id === ev.sourceId);
                              if (found) onEditActivity(found);
                            }}
                            className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
                          >
                            <Pencil className="w-3 h-3" />
                            Edit
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onSelectOpportunity(ev.opportunityId)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-900 whitespace-nowrap"
                        >
                          Open Pursuit
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Chronological Agenda View */
        <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
          {agendaGroups.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No calendar events match the active filters.
            </div>
          ) : (
            agendaGroups.map((group) => {
              const days = diffDaysFromToday(group.date);
              const dayLabel =
                days === 0
                  ? 'Today'
                  : days === 1
                    ? 'Tomorrow'
                    : days < 0
                      ? `${Math.abs(days)}d ago`
                      : `In ${days}d`;

              return (
                <div
                  key={group.date}
                  className="grid grid-cols-1 md:grid-cols-12 px-6 py-4 gap-4"
                >
                  <div className="md:col-span-3">
                    <div className="text-sm font-semibold font-mono tabular-nums text-slate-900">
                      {formatShortDate(group.date)}
                    </div>
                    <div
                      className={`text-xs font-mono tabular-nums mt-0.5 ${
                        days === 0
                          ? 'text-blue-700 font-semibold'
                          : days < 0
                            ? 'text-slate-400'
                            : days <= 7
                              ? 'text-amber-700 font-medium'
                              : 'text-slate-500'
                      }`}
                    >
                      {dayLabel}
                    </div>
                  </div>

                  <div className="md:col-span-9 space-y-3">
                    {group.events.map((ev) => {
                      const countdown = formatCountdownLabel(days, ev.completed);
                      return (
                        <div
                          key={ev.id}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 last:pb-0 border-b last:border-b-0 border-slate-100"
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <button
                              type="button"
                              onClick={() =>
                                ev.kind === 'gov_milestone'
                                  ? onToggleMilestone(ev.sourceId)
                                  : onToggleActivity(ev.sourceId)
                              }
                              className="mt-0.5 text-slate-400 hover:text-blue-700 shrink-0"
                            >
                              {ev.completed ? (
                                <CheckSquare className="w-4 h-4 text-emerald-600" />
                              ) : (
                                <Square className="w-4 h-4" />
                              )}
                            </button>
                            <div className="min-w-0">
                              <div
                                className={`text-sm font-medium ${
                                  ev.completed
                                    ? 'line-through text-slate-400'
                                    : 'text-slate-900'
                                }`}
                              >
                                {ev.title}
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                                <span
                                  className={
                                    ev.kind === 'gov_milestone'
                                      ? 'text-blue-700 font-medium'
                                      : 'text-slate-600'
                                  }
                                >
                                  {ev.kind === 'gov_milestone'
                                    ? 'Gov Timeline'
                                    : 'Internal Task'}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{STAGE_MAP[ev.stage].label}</span>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {ev.agency} ({ev.solicitationNumber})
                                </span>
                                {ev.time && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono">{ev.time}</span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-4 shrink-0 pl-7 sm:pl-0">
                            <span
                              className={`text-xs font-mono tabular-nums ${
                                countdown.tone === 'overdue'
                                  ? 'text-red-700 font-semibold'
                                  : countdown.tone === 'urgent'
                                    ? 'text-amber-700 font-semibold'
                                    : countdown.tone === 'completed'
                                      ? 'text-emerald-700'
                                      : 'text-slate-500'
                              }`}
                            >
                              {countdown.label}
                            </span>
                            {canEdit && ev.kind === 'internal_activity' && (
                              <button
                                type="button"
                                onClick={() => {
                                  const found = activities.find((a) => a.id === ev.sourceId);
                                  if (found) onEditActivity(found);
                                }}
                                className="text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
                              >
                                Edit
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onSelectOpportunity(ev.opportunityId)}
                              className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
                            >
                              Open Pursuit
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
