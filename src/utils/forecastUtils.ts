import { CaptureActivity, GovMilestone, Opportunity } from '../types/govcon';
import { getTodayISO, parseISODate, toISODate } from './dateUtils';

export type ForecastGranularity = 'month' | 'quarter';
export type ForecastChartMode = 'cumulative' | 'period';

export interface AnchoredOpportunity {
  opportunity: Opportunity;
  anchorDate: string;
  anchorSource: string;
  weightedValue: number;
}

export interface ForecastBucket {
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

export function getDefaultQuarterRange(): { startDate: string; stopDate: string } {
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

export function getCurrentFiscalYearRange(): { startDate: string; stopDate: string } {
  // Federal Fiscal Year runs Oct 1 to Sep 30
  const now = new Date();
  const fyStartYear = now.getMonth() >= 9 ? now.getFullYear() : now.getFullYear() - 1;
  return {
    startDate: `${fyStartYear}-10-01`,
    stopDate: `${fyStartYear + 1}-09-30`,
  };
}

export function getNext12MonthsRange(): { startDate: string; stopDate: string } {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const stop = new Date(now.getFullYear(), now.getMonth() + 12, 0);
  return {
    startDate: toISODate(start),
    stopDate: toISODate(stop),
  };
}

export function resolveOpportunityAnchor(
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

export function buildAnchoredOpportunities(
  opportunities: Opportunity[],
  milestones: GovMilestone[],
  activities: CaptureActivity[]
): AnchoredOpportunity[] {
  return opportunities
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
}

export function buildForecastBuckets(
  startISO: string,
  stopISO: string,
  granularity: ForecastGranularity,
  items: AnchoredOpportunity[]
): ForecastBucket[] {
  if (!startISO || !stopISO || startISO > stopISO) return [];

  const start = parseISODate(startISO);
  const stop = parseISODate(stopISO);
  const buckets: ForecastBucket[] = [];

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
      const qIdx = Math.floor(cursor.getMonth() / 3);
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
