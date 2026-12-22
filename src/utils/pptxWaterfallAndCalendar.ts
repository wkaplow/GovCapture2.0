import PptxGenJS from 'pptxgenjs';
import {
  CaptureActivity,
  GovMilestone,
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
  formatMonthYear,
  formatShortDate,
  parseISODate,
  toISODate,
} from './dateUtils';
import { PptxExportOptions } from '../components/ExportPptxModal';

export const PPTX_COLORS = {
  charcoal: '14161A',
  tenica: '8E2439',
  tenicaDark: '751C2E',
  tenicaSoft: 'F3B8C4',
  navy: '0F172A',
  slate800: '1E293B',
  slate700: '334155',
  slate600: '475569',
  slate500: '64748B',
  slate300: 'CBD5E1',
  slate200: 'E2E8F0',
  slate100: 'F1F5F9',
  slate50: 'F8FAFC',
  white: 'FFFFFF',
  blue700: '1D4ED8',
  blue100: 'DBEAFE',
  blue50: 'EFF6FF',
  amber700: 'B45309',
  amber600: 'D97706',
  amber100: 'FEF3C7',
  red700: 'B91C1C',
  red600: 'DC2626',
  red100: 'FEE2E2',
  emerald700: '047857',
  emerald600: '059669',
};

export const PPTX_FONT = {
  heading: 'Calibri',
  body: 'Calibri',
  mono: 'Consolas',
};

export const PPTX_FOOTER_TEXT = 'TENICA Global Solutions - Confidential & Proprietary';

export function addStandardSlideFooter(slide: PptxGenJS.Slide, pptx: PptxGenJS) {
  slide.addShape(pptx.ShapeType.line, {
    x: 0.5,
    y: 7.08,
    w: 12.333,
    h: 0,
    line: { color: PPTX_COLORS.slate200, width: 0.75 },
  });

  slide.addText(PPTX_FOOTER_TEXT, {
    x: 0.5,
    y: 7.13,
    w: 12.333,
    h: 0.24,
    align: 'center',
    valign: 'middle',
    fontFace: PPTX_FONT.body,
    fontSize: 8.5,
    color: PPTX_COLORS.slate500,
  });
}

export function truncateText(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, Math.max(0, maxLen - 1)).trimEnd()}…`;
}

function daysBetween(startISO: string, endISO: string): number {
  const s = parseISODate(startISO).getTime();
  const e = parseISODate(endISO).getTime();
  return Math.round((e - s) / (1000 * 60 * 60 * 24));
}

export function addStandardSlideHeader(
  slide: PptxGenJS.Slide,
  pptx: PptxGenJS,
  sectionTitle: string,
  subtitle: string,
  pageNum: number,
  logoDataUri?: string | null
) {
  slide.background = { color: PPTX_COLORS.white };

  slide.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 0,
    w: 13.333,
    h: 0.08,
    fill: { color: PPTX_COLORS.tenica },
    line: { color: PPTX_COLORS.tenica, width: 0 },
  });

  slide.addText(sectionTitle, {
    x: 0.5,
    y: 0.25,
    w: 9.2,
    h: 0.4,
    fontFace: PPTX_FONT.heading,
    fontSize: 20,
    bold: true,
    color: PPTX_COLORS.charcoal,
  });

  slide.addText(subtitle, {
    x: 0.5,
    y: 0.63,
    w: 9.4,
    h: 0.28,
    fontFace: PPTX_FONT.body,
    fontSize: 10.5,
    color: PPTX_COLORS.slate500,
  });

  if (logoDataUri) {
    slide.addImage({
      data: logoDataUri,
      x: 10.45,
      y: 0.22,
      w: 1.5,
      h: 0.42,
    });
    slide.addText(`Slide ${pageNum}`, {
      x: 12.02,
      y: 0.3,
      w: 0.81,
      h: 0.3,
      align: 'right',
      fontFace: PPTX_FONT.mono,
      fontSize: 9.5,
      color: PPTX_COLORS.slate500,
    });
  } else {
    slide.addText(`TENICA Global Solutions  |  Slide ${pageNum}`, {
      x: 9.8,
      y: 0.3,
      w: 3.03,
      h: 0.3,
      align: 'right',
      fontFace: PPTX_FONT.mono,
      fontSize: 9.5,
      color: PPTX_COLORS.slate500,
    });
  }

  slide.addShape(pptx.ShapeType.line, {
    x: 0.5,
    y: 0.96,
    w: 12.333,
    h: 0,
    line: { color: PPTX_COLORS.slate200, width: 1 },
  });

  addStandardSlideFooter(slide, pptx);
}

export function buildWaterfallSlides(
  pptx: PptxGenJS,
  opportunities: Opportunity[],
  milestones: GovMilestone[],
  activities: CaptureActivity[],
  options: PptxExportOptions,
  todayISO: string,
  startPageNum: number,
  logoDataUri?: string | null
): number {
  let pageNum = startPageNum;
  const waterfallRows = opportunities
    .map((opp) => {
      const oppMs = milestones
        .filter((m) => m.opportunityId === opp.id)
        .sort((a, b) => a.date.localeCompare(b.date));
      const oppActs = activities
        .filter((a) => a.opportunityId === opp.id)
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
      const allDates = [
        ...oppMs.map((m) => m.date),
        ...oppActs.map((a) => a.dueDate),
      ].sort();
      return {
        opportunity: opp,
        milestones: oppMs,
        activities: oppActs,
        spanStart: allDates[0] || todayISO,
        spanEnd: allDates[allDates.length - 1] || addDays(todayISO, 14),
        nextMilestone: oppMs.find((m) => !m.completed),
      };
    })
    .sort((a, b) => a.spanStart.localeCompare(b.spanStart));

  let windowStart: string;
  let windowEnd: string;
  let totalDays: number;

  if (options.waterfallHorizon === '60d') {
    windowStart = addDays(todayISO, -15);
    windowEnd = addDays(todayISO, 45);
    totalDays = 60;
  } else if (options.waterfallHorizon === '90d') {
    windowStart = addDays(todayISO, -25);
    windowEnd = addDays(todayISO, 65);
    totalDays = 90;
  } else {
    const dates: string[] = [todayISO];
    waterfallRows.forEach((r) => dates.push(r.spanStart, r.spanEnd));
    dates.sort();
    windowStart = addDays(dates[0], -7);
    windowEnd = addDays(dates[dates.length - 1], 10);
    totalDays = Math.max(30, daysBetween(windowStart, windowEnd));
  }

  const wfPageSize = 8;
  const wfPages = Math.max(1, Math.ceil(waterfallRows.length / wfPageSize));

  const chartLeft = 0.5;
  const labelColW = 3.45;
  const trackX = chartLeft + labelColW;
  const trackW = 12.333 - labelColW;
  const headerY = 1.12;
  const headerH = 0.56;

  const pctToX = (iso: string) =>
    trackX + (daysBetween(windowStart, iso) / totalDays) * trackW;

  const startD = parseISODate(windowStart);
  const endD = parseISODate(windowEnd);
  const monthSegs: { label: string; x: number; w: number }[] = [];
  let cursor = new Date(startD.getFullYear(), startD.getMonth(), 1);
  while (cursor <= endD) {
    const mStart = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const mNext = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
    const cStart = mStart < startD ? startD : mStart;
    const cEnd = mNext > endD ? endD : mNext;
    const sOff = Math.max(0, (cStart.getTime() - startD.getTime()) / 86400000);
    const eOff = Math.min(totalDays, (cEnd.getTime() - startD.getTime()) / 86400000);
    if (eOff > sOff) {
      monthSegs.push({
        label: cursor.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
        x: trackX + (sOff / totalDays) * trackW,
        w: ((eOff - sOff) / totalDays) * trackW,
      });
    }
    cursor = mNext;
  }

  const tickStep = totalDays <= 70 ? 7 : 14;
  const ticks: { label: string; x: number }[] = [];
  for (let d = 0; d <= totalDays; d += tickStep) {
    const iso = addDays(windowStart, d);
    ticks.push({
      label: formatCompactDate(iso),
      x: trackX + (d / totalDays) * trackW,
    });
  }

  for (let p = 0; p < wfPages; p++) {
    pageNum += 1;
    const slide = pptx.addSlide();
    const slice = waterfallRows.slice(p * wfPageSize, (p + 1) * wfPageSize);

    addStandardSlideHeader(
      slide,
      pptx,
      wfPages > 1
        ? `Master Opportunity Timeline Waterfall (${p + 1}/${wfPages})`
        : 'Master Opportunity Timeline Waterfall',
      `Window: ${formatShortDate(windowStart)} — ${formatShortDate(windowEnd)}  ·  Diamonds: Gov Milestones  ·  Squares: Internal Activities`,
      pageNum,
      logoDataUri
    );

    const rowH = 0.62;
    const bodyHeight = Math.max(1, slice.length) * rowH;

    slide.addShape(pptx.ShapeType.rect, {
      x: chartLeft,
      y: headerY,
      w: 12.333,
      h: headerH + bodyHeight,
      fill: { color: PPTX_COLORS.white },
      line: { color: PPTX_COLORS.slate200, width: 1 },
    });

    slide.addShape(pptx.ShapeType.rect, {
      x: chartLeft,
      y: headerY,
      w: 12.333,
      h: headerH,
      fill: { color: PPTX_COLORS.slate100 },
      line: { color: PPTX_COLORS.slate200, width: 0.75 },
    });

    slide.addText('Opportunity & Lifecycle Stage', {
      x: chartLeft + 0.12,
      y: headerY + 0.16,
      w: labelColW - 0.24,
      h: 0.28,
      fontFace: PPTX_FONT.body,
      fontSize: 9.5,
      bold: true,
      color: PPTX_COLORS.slate700,
    });

    monthSegs.forEach((seg) => {
      slide.addShape(pptx.ShapeType.rect, {
        x: seg.x,
        y: headerY,
        w: seg.w,
        h: 0.28,
        fill: { color: PPTX_COLORS.navy },
        line: { color: PPTX_COLORS.slate700, width: 0.5 },
      });
      if (seg.w >= 0.7) {
        slide.addText(seg.label, {
          x: seg.x + 0.06,
          y: headerY + 0.03,
          w: seg.w - 0.1,
          h: 0.22,
          fontFace: PPTX_FONT.body,
          fontSize: 8.5,
          bold: true,
          color: PPTX_COLORS.white,
        });
      }
    });

    ticks.forEach((tk) => {
      if (tk.x <= trackX + trackW - 0.45) {
        slide.addText(tk.label, {
          x: tk.x + 0.03,
          y: headerY + 0.3,
          w: 0.72,
          h: 0.22,
          fontFace: PPTX_FONT.mono,
          fontSize: 7.5,
          color: PPTX_COLORS.slate600,
        });
      }
      slide.addShape(pptx.ShapeType.line, {
        x: tk.x,
        y: headerY + 0.28,
        w: 0,
        h: 0.28 + bodyHeight,
        line: { color: PPTX_COLORS.slate200, width: 0.5 },
      });
    });

    slide.addShape(pptx.ShapeType.line, {
      x: trackX,
      y: headerY,
      w: 0,
      h: headerH + bodyHeight,
      line: { color: PPTX_COLORS.slate300, width: 0.75 },
    });

    slice.forEach((row, rIdx) => {
      const y = headerY + headerH + rIdx * rowH;
      const { opportunity, milestones: rowMs, activities: rowActs } = row;

      if (rIdx % 2 === 1) {
        slide.addShape(pptx.ShapeType.rect, {
          x: chartLeft + 0.01,
          y,
          w: 12.313,
          h: rowH,
          fill: { color: PPTX_COLORS.slate50 },
          line: { color: PPTX_COLORS.slate50, width: 0 },
        });
      }

      slide.addShape(pptx.ShapeType.line, {
        x: chartLeft,
        y: y + rowH,
        w: 12.333,
        h: 0,
        line: { color: PPTX_COLORS.slate200, width: 0.5 },
      });

      slide.addText(truncateText(opportunity.title, 36), {
        x: chartLeft + 0.12,
        y: y + 0.07,
        w: labelColW - 0.95,
        h: 0.24,
        fontFace: PPTX_FONT.body,
        fontSize: 9,
        bold: true,
        color: PPTX_COLORS.navy,
      });

      slide.addText(formatCompactCurrency(opportunity.estimatedValue), {
        x: chartLeft + labelColW - 0.82,
        y: y + 0.07,
        w: 0.72,
        h: 0.24,
        align: 'right',
        fontFace: PPTX_FONT.mono,
        fontSize: 8.5,
        bold: true,
        color: PPTX_COLORS.slate700,
      });

      slide.addText(`${opportunity.agency}  ·  ${STAGE_MAP[opportunity.stage].label}`, {
        x: chartLeft + 0.12,
        y: y + 0.33,
        w: labelColW - 0.24,
        h: 0.22,
        fontFace: PPTX_FONT.body,
        fontSize: 8,
        color: opportunity.stage === 'protest' ? PPTX_COLORS.red700 : PPTX_COLORS.slate500,
      });

      const rawX1 = pctToX(row.spanStart);
      const rawX2 = pctToX(row.spanEnd);
      const x1 = Math.max(trackX, Math.min(trackX + trackW, rawX1));
      const x2 = Math.max(trackX, Math.min(trackX + trackW, rawX2));
      if (rawX2 >= trackX && rawX1 <= trackX + trackW) {
        const barW = Math.max(0.12, x2 - x1);
        const barFill =
          opportunity.stage === 'protest'
            ? PPTX_COLORS.red100
            : opportunity.stage === 'rfp_amendments'
              ? PPTX_COLORS.amber100
              : PPTX_COLORS.slate200;
        const barLine =
          opportunity.stage === 'protest'
            ? PPTX_COLORS.red600
            : opportunity.stage === 'rfp_amendments'
              ? PPTX_COLORS.amber600
              : PPTX_COLORS.slate300;
        slide.addShape(pptx.ShapeType.rect, {
          x: x1,
          y: y + rowH / 2 - 0.055,
          w: barW,
          h: 0.11,
          fill: { color: barFill },
          line: { color: barLine, width: 0.6 },
        });
      }

      rowActs.forEach((act) => {
        const ax = pctToX(act.dueDate);
        if (ax < trackX || ax > trackX + trackW) return;
        const sq = 0.09;
        slide.addShape(pptx.ShapeType.rect, {
          x: ax - sq / 2,
          y: y + rowH - 0.16,
          w: sq,
          h: sq,
          fill: {
            color:
              act.status === 'completed'
                ? PPTX_COLORS.slate300
                : act.status === 'blocked'
                  ? PPTX_COLORS.red600
                  : PPTX_COLORS.slate700,
          },
          line: { color: PPTX_COLORS.white, width: 0.5 },
        });
      });

      rowMs.forEach((ms) => {
        const mx = pctToX(ms.date);
        if (mx < trackX || mx > trackX + trackW) return;
        const sz = 0.17;
        const color = ms.completed
          ? PPTX_COLORS.emerald600
          : ms.stage === 'protest' || ms.type === 'protest_deadline'
            ? PPTX_COLORS.red600
            : ms.type === 'proposal_due' || ms.type === 'rfi_due' || ms.type === 'qa_deadline'
              ? PPTX_COLORS.amber600
              : PPTX_COLORS.blue700;

        slide.addShape(pptx.ShapeType.diamond, {
          x: mx - sz / 2,
          y: y + rowH / 2 - sz / 2,
          w: sz,
          h: sz,
          fill: { color },
          line: { color: PPTX_COLORS.white, width: 0.75 },
        });
      });

      if (row.nextMilestone) {
        const nx = pctToX(row.nextMilestone.date);
        if (nx >= trackX + 0.05 && nx <= trackX + trackW - 1.6) {
          slide.addText(
            `${formatCompactDate(row.nextMilestone.date)} · ${truncateText(row.nextMilestone.title, 24)}`,
            {
              x: nx + 0.11,
              y: y + 0.05,
              w: 1.9,
              h: 0.2,
              fontFace: PPTX_FONT.body,
              fontSize: 7.5,
              color: PPTX_COLORS.slate700,
            }
          );
        }
      }
    });

    const todayX = pctToX(todayISO);
    if (todayX >= trackX && todayX <= trackX + trackW) {
      slide.addShape(pptx.ShapeType.line, {
        x: todayX,
        y: headerY + 0.28,
        w: 0,
        h: 0.28 + bodyHeight,
        line: { color: PPTX_COLORS.blue700, width: 1.25 },
      });
      slide.addShape(pptx.ShapeType.rect, {
        x: todayX - 0.28,
        y: headerY + 0.03,
        w: 0.56,
        h: 0.21,
        fill: { color: PPTX_COLORS.blue700 },
        line: { color: PPTX_COLORS.blue700, width: 0 },
      });
      slide.addText('TODAY', {
        x: todayX - 0.28,
        y: headerY + 0.03,
        w: 0.56,
        h: 0.21,
        align: 'center',
        valign: 'middle',
        fontFace: PPTX_FONT.mono,
        fontSize: 7,
        bold: true,
        color: PPTX_COLORS.white,
      });
    }

    const legY = 6.74;
    const legendEntries = [
      { label: 'Gov Submission / Q&A Due', color: PPTX_COLORS.amber600, shape: 'diamond' as const },
      { label: 'Release / Industry Day / Orals', color: PPTX_COLORS.blue700, shape: 'diamond' as const },
      { label: 'Protest Clock', color: PPTX_COLORS.red600, shape: 'diamond' as const },
      { label: 'Completed Milestone', color: PPTX_COLORS.emerald600, shape: 'diamond' as const },
      { label: 'Internal Capture Activity', color: PPTX_COLORS.slate700, shape: 'rect' as const },
    ];
    legendEntries.forEach((item, idx) => {
      const lx = 0.5 + idx * 2.45;
      slide.addShape(
        item.shape === 'diamond' ? pptx.ShapeType.diamond : pptx.ShapeType.rect,
        {
          x: lx,
          y: legY + 0.05,
          w: 0.13,
          h: 0.13,
          fill: { color: item.color },
          line: { color: PPTX_COLORS.white, width: 0.5 },
        }
      );
      slide.addText(item.label, {
        x: lx + 0.19,
        y: legY,
        w: 2.18,
        h: 0.24,
        fontFace: PPTX_FONT.body,
        fontSize: 8.5,
        color: PPTX_COLORS.slate600,
      });
    });
  }

  return pageNum;
}

export function buildCalendarAndActionsSlides(
  pptx: PptxGenJS,
  oppMap: Map<string, Opportunity>,
  milestones: GovMilestone[],
  activities: CaptureActivity[],
  options: PptxExportOptions,
  todayISO: string,
  startPageNum: number,
  logoDataUri?: string | null
): number {
  let pageNum = startPageNum;

  if (options.includeCalendar) {
    pageNum += 1;
    const calSlide = pptx.addSlide();
    const { calendarYear, calendarMonth } = options;

    addStandardSlideHeader(
      calSlide,
      pptx,
      `Events & Deadlines Calendar — ${formatMonthYear(calendarYear, calendarMonth)}`,
      'Government milestones, Industry Days, RFP amendments, protest clocks, and internal capture activities',
      pageNum,
      logoDataUri
    );

    type CalEntry = {
      title: string;
      isGov: boolean;
      tone: 'amber' | 'blue' | 'red' | 'slate' | 'done';
    };
    const byDate = new Map<string, CalEntry[]>();
    const pushEntry = (iso: string, entry: CalEntry) => {
      const list = byDate.get(iso) || [];
      list.push(entry);
      byDate.set(iso, list);
    };

    milestones.forEach((ms) => {
      const opp = oppMap.get(ms.opportunityId);
      const prefix = opp ? `${opp.agency}: ` : '';
      const tone: CalEntry['tone'] = ms.completed
        ? 'done'
        : ms.stage === 'protest' || ms.type === 'protest_deadline'
          ? 'red'
          : ms.type === 'proposal_due' || ms.type === 'rfi_due' || ms.type === 'qa_deadline'
            ? 'amber'
            : 'blue';
      pushEntry(ms.date, {
        title: `[Gov] ${prefix}${ms.title}`,
        isGov: true,
        tone,
      });
    });

    activities.forEach((act) => {
      const opp = oppMap.get(act.opportunityId);
      const prefix = opp ? `${opp.agency}: ` : '';
      pushEntry(act.dueDate, {
        title: `${prefix}${act.title}`,
        isGov: false,
        tone: act.status === 'completed' ? 'done' : 'slate',
      });
    });

    const firstOfMonth = new Date(calendarYear, calendarMonth, 1);
    const gridStart = new Date(calendarYear, calendarMonth, 1 - firstOfMonth.getDay());
    const gridX = 0.5;
    const gridY = 1.08;
    const colW = 12.333 / 7;
    const dayHeaderH = 0.3;
    const cellH = 0.91;
    const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

    weekdays.forEach((wd, i) => {
      calSlide.addShape(pptx.ShapeType.rect, {
        x: gridX + i * colW,
        y: gridY,
        w: colW,
        h: dayHeaderH,
        fill: { color: PPTX_COLORS.navy },
        line: { color: PPTX_COLORS.slate700, width: 0.5 },
      });
      calSlide.addText(wd, {
        x: gridX + i * colW,
        y: gridY + 0.04,
        w: colW,
        h: 0.24,
        align: 'center',
        fontFace: PPTX_FONT.body,
        fontSize: 9,
        bold: true,
        color: PPTX_COLORS.white,
      });
    });

    for (let i = 0; i < 42; i++) {
      const col = i % 7;
      const row = Math.floor(i / 7);
      const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
      const iso = toISODate(d);
      const inMonth = d.getMonth() === calendarMonth;
      const isToday = iso === todayISO;
      const cx = gridX + col * colW;
      const cy = gridY + dayHeaderH + row * cellH;

      calSlide.addShape(pptx.ShapeType.rect, {
        x: cx,
        y: cy,
        w: colW,
        h: cellH,
        fill: { color: isToday ? PPTX_COLORS.blue50 : inMonth ? PPTX_COLORS.white : PPTX_COLORS.slate50 },
        line: { color: isToday ? PPTX_COLORS.blue700 : PPTX_COLORS.slate200, width: isToday ? 1.25 : 0.5 },
      });

      calSlide.addText(String(d.getDate()), {
        x: cx + 0.06,
        y: cy + 0.04,
        w: 0.4,
        h: 0.2,
        fontFace: PPTX_FONT.mono,
        fontSize: 8.5,
        bold: isToday || inMonth,
        color: isToday ? PPTX_COLORS.blue700 : inMonth ? PPTX_COLORS.slate800 : PPTX_COLORS.slate300,
      });

      const dayEvs = byDate.get(iso) || [];
      dayEvs.slice(0, 3).forEach((ev, eIdx) => {
        const ey = cy + 0.22 + eIdx * 0.21;
        const fillCol =
          ev.tone === 'amber'
            ? PPTX_COLORS.amber100
            : ev.tone === 'blue'
              ? PPTX_COLORS.blue100
              : ev.tone === 'red'
                ? PPTX_COLORS.red100
                : PPTX_COLORS.slate100;
        const textCol =
          ev.tone === 'amber'
            ? PPTX_COLORS.amber700
            : ev.tone === 'blue'
              ? PPTX_COLORS.blue700
              : ev.tone === 'red'
                ? PPTX_COLORS.red700
                : ev.tone === 'done'
                  ? PPTX_COLORS.slate500
                  : PPTX_COLORS.slate800;

        calSlide.addShape(pptx.ShapeType.rect, {
          x: cx + 0.05,
          y: ey,
          w: colW - 0.1,
          h: 0.18,
          fill: { color: fillCol },
          line: { color: fillCol, width: 0 },
        });
        calSlide.addText(truncateText(ev.title, 26), {
          x: cx + 0.08,
          y: ey,
          w: colW - 0.16,
          h: 0.18,
          fontFace: PPTX_FONT.body,
          fontSize: 6.8,
          bold: ev.isGov && ev.tone !== 'done',
          color: textCol,
          valign: 'middle',
        });
      });

      if (dayEvs.length > 3) {
        calSlide.addText(`+${dayEvs.length - 3} more`, {
          x: cx + colW - 0.65,
          y: cy + 0.04,
          w: 0.58,
          h: 0.18,
          align: 'right',
          fontFace: PPTX_FONT.mono,
          fontSize: 6.8,
          bold: true,
          color: PPTX_COLORS.blue700,
        });
      }
    }
  }

  if (options.includeActivitiesSlide) {
    pageNum += 1;
    const actSlide = pptx.addSlide();
    addStandardSlideHeader(
      actSlide,
      pptx,
      'Upcoming Government Deadlines & Priority Capture Activities',
      'Next 10 open government timeline dates paired with top near-term internal team deliverables',
      pageNum,
      logoDataUri
    );

    actSlide.addText('Upcoming Government Milestones', {
      x: 0.5,
      y: 1.1,
      w: 6.0,
      h: 0.28,
      fontFace: PPTX_FONT.heading,
      fontSize: 12,
      bold: true,
      color: PPTX_COLORS.navy,
    });

    const upcomingMs = milestones
      .filter((m) => !m.completed)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 10);

    const msHeader: PptxGenJS.TableRow = [
      { text: 'Date', options: { bold: true, color: PPTX_COLORS.white, fill: { color: PPTX_COLORS.navy }, fontSize: 8.5 } },
      { text: 'Agency / Milestone', options: { bold: true, color: PPTX_COLORS.white, fill: { color: PPTX_COLORS.navy }, fontSize: 8.5 } },
      { text: 'Timing', options: { bold: true, color: PPTX_COLORS.white, fill: { color: PPTX_COLORS.navy }, align: 'right', fontSize: 8.5 } },
    ];

    const msRows: PptxGenJS.TableRow[] =
      upcomingMs.length > 0
        ? upcomingMs.map((ms, idx) => {
            const bg = idx % 2 === 1 ? PPTX_COLORS.slate50 : PPTX_COLORS.white;
            const opp = oppMap.get(ms.opportunityId);
            const cd = formatCountdownLabel(diffDaysFromToday(ms.date), ms.completed);
            return [
              {
                text: formatCompactDate(ms.date),
                options: { fill: { color: bg }, fontFace: PPTX_FONT.mono, fontSize: 8.5, bold: true, color: PPTX_COLORS.navy },
              },
              {
                text: `${opp ? opp.agency : ''} — ${truncateText(ms.title, 42)}\n${MILESTONE_TYPE_LABELS[ms.type]} · ${ms.sourceReference}`,
                options: { fill: { color: bg }, fontFace: PPTX_FONT.body, fontSize: 8, color: PPTX_COLORS.slate700 },
              },
              {
                text: cd.label,
                options: {
                  fill: { color: bg },
                  fontFace: PPTX_FONT.mono,
                  fontSize: 8,
                  bold: cd.tone !== 'upcoming',
                  align: 'right',
                  color:
                    cd.tone === 'overdue'
                      ? PPTX_COLORS.red700
                      : cd.tone === 'urgent'
                        ? PPTX_COLORS.amber700
                        : PPTX_COLORS.slate600,
                },
              },
            ];
          })
        : [
            [
              { text: '—', options: { fontSize: 8.5, color: PPTX_COLORS.slate500 } },
              { text: 'No open government milestones scheduled.', options: { fontSize: 8.5, color: PPTX_COLORS.slate500 } },
              { text: '', options: { fontSize: 8.5 } },
            ],
          ];

    actSlide.addTable([msHeader, ...msRows], {
      x: 0.5,
      y: 1.4,
      w: 6.0,
      colW: [0.95, 4.15, 0.9],
      rowH: [0.32, ...msRows.map(() => 0.5)],
      border: { type: 'solid', pt: 0.5, color: PPTX_COLORS.slate200 },
      valign: 'middle',
      margin: [0.04, 0.06, 0.04, 0.06],
    });

    actSlide.addText('Priority Open Capture Activities', {
      x: 6.83,
      y: 1.1,
      w: 6.0,
      h: 0.28,
      fontFace: PPTX_FONT.heading,
      fontSize: 12,
      bold: true,
      color: PPTX_COLORS.navy,
    });

    const topActs = activities
      .filter((a) => a.status !== 'completed')
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .slice(0, 10);

    const actHeader: PptxGenJS.TableRow = [
      { text: 'Due', options: { bold: true, color: PPTX_COLORS.white, fill: { color: PPTX_COLORS.blue700 }, fontSize: 8.5 } },
      { text: 'Activity & Owner', options: { bold: true, color: PPTX_COLORS.white, fill: { color: PPTX_COLORS.blue700 }, fontSize: 8.5 } },
      { text: 'Status', options: { bold: true, color: PPTX_COLORS.white, fill: { color: PPTX_COLORS.blue700 }, align: 'right', fontSize: 8.5 } },
    ];

    const actRows: PptxGenJS.TableRow[] =
      topActs.length > 0
        ? topActs.map((act, idx) => {
            const bg = idx % 2 === 1 ? PPTX_COLORS.slate50 : PPTX_COLORS.white;
            const opp = oppMap.get(act.opportunityId);
            const cd = formatCountdownLabel(diffDaysFromToday(act.dueDate), false);
            const statusText =
              act.status === 'blocked'
                ? 'Blocked'
                : act.status === 'in_progress'
                  ? 'In Progress'
                  : 'Not Started';

            return [
              {
                text: formatCompactDate(act.dueDate),
                options: {
                  fill: { color: bg },
                  fontFace: PPTX_FONT.mono,
                  fontSize: 8.5,
                  bold: true,
                  color: cd.tone === 'overdue' ? PPTX_COLORS.red700 : PPTX_COLORS.navy,
                },
              },
              {
                text: `${truncateText(act.title, 44)}\n${opp ? opp.agency : ''} · ${act.owner} · ${act.category}`,
                options: { fill: { color: bg }, fontFace: PPTX_FONT.body, fontSize: 8, color: PPTX_COLORS.slate700 },
              },
              {
                text: statusText,
                options: {
                  fill: { color: bg },
                  fontFace: PPTX_FONT.body,
                  fontSize: 8,
                  bold: act.status === 'blocked',
                  align: 'right',
                  color:
                    act.status === 'blocked'
                      ? PPTX_COLORS.red700
                      : act.status === 'in_progress'
                        ? PPTX_COLORS.blue700
                        : PPTX_COLORS.slate600,
                },
              },
            ];
          })
        : [
            [
              { text: '—', options: { fontSize: 8.5, color: PPTX_COLORS.slate500 } },
              { text: 'All internal capture activities are complete.', options: { fontSize: 8.5, color: PPTX_COLORS.slate500 } },
              { text: '', options: { fontSize: 8.5 } },
            ],
          ];

    actSlide.addTable([actHeader, ...actRows], {
      x: 6.83,
      y: 1.4,
      w: 6.0,
      colW: [0.95, 4.15, 0.9],
      rowH: [0.32, ...actRows.map(() => 0.5)],
      border: { type: 'solid', pt: 0.5, color: PPTX_COLORS.slate200 },
      valign: 'middle',
      margin: [0.04, 0.06, 0.04, 0.06],
    });
  }

  return pageNum;
}
