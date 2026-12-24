import PptxGenJS from 'pptxgenjs';
import {
  CaptureActivity,
  GovMilestone,
  LIFECYCLE_STAGES,
  LifecycleStage,
  Opportunity,
  STAGE_MAP,
  WinThemeEntry,
} from '../types/govcon';
import {
  diffDaysFromToday,
  formatCompactCurrency,
  formatCompactDate,
  formatCountdownLabel,
  formatShortDate,
  getTodayISO,
} from './dateUtils';
import { PptxExportOptions } from '../components/ExportPptxModal';
import {
  addStandardSlideFooter,
  addStandardSlideHeader,
  buildCalendarAndActionsSlides,
  buildWaterfallSlides,
  PPTX_COLORS,
  PPTX_FONT,
  truncateText,
} from './pptxWaterfallAndCalendar';
import { buildForecastSlide } from './pptxForecast';
import { buildWinThemeSlides } from './pptxWinThemes';

import { TENICA_LOGO_SRC } from '../components/TenicaLogo';

async function loadTenicaLogoDataUri(): Promise<string | null> {
  try {
    const res = await fetch(TENICA_LOGO_SRC);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () =>
        resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export async function exportGovConPresentation(
  opportunities: Opportunity[],
  milestones: GovMilestone[],
  activities: CaptureActivity[],
  winThemeMatrix: WinThemeEntry[],
  options: PptxExportOptions
): Promise<string> {
  const logoDataUri = await loadTenicaLogoDataUri();

  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.author = 'TENICA Global Solutions';
  pptx.company = 'TENICA Global Solutions';
  pptx.title = options.presentationTitle;
  pptx.subject = 'TENICA Global Solutions — Government Contracting BD Pipeline Briefing';

  const todayISO = getTodayISO();
  let pageNum = 0;

  const oppMap = new Map<string, Opportunity>();
  opportunities.forEach((o) => oppMap.set(o.id, o));

  const totalCeiling = opportunities.reduce((sum, o) => sum + o.estimatedValue, 0);
  const weightedValue = opportunities.reduce(
    (sum, o) => sum + o.estimatedValue * (o.pWin / 100),
    0
  );
  const upcoming14Gov = milestones.filter((m) => {
    if (m.completed) return false;
    const d = diffDaysFromToday(m.date);
    return d >= 0 && d <= 14;
  }).length;
  const openActivities = activities.filter((a) => a.status !== 'completed');
  const overdueActivities = openActivities.filter((a) => diffDaysFromToday(a.dueDate) < 0).length;

  // SLIDE 1 & 2+: EXECUTIVE SUMMARY + PIPELINE LEDGER
  if (options.includePipeline) {
    pageNum += 1;
    const cover = pptx.addSlide();
    cover.background = { color: PPTX_COLORS.slate50 };

    cover.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 0,
      w: 13.333,
      h: 2.35,
      fill: { color: PPTX_COLORS.charcoal },
      line: { color: PPTX_COLORS.charcoal, width: 0 },
    });

    cover.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 0,
      w: 13.333,
      h: 0.1,
      fill: { color: PPTX_COLORS.tenica },
      line: { color: PPTX_COLORS.tenica, width: 0 },
    });

    if (logoDataUri) {
      cover.addShape(pptx.ShapeType.roundRect, {
        x: 10.12,
        y: 0.48,
        w: 2.56,
        h: 0.86,
        rectRadius: 0.08,
        fill: { color: PPTX_COLORS.white },
        line: { color: PPTX_COLORS.slate200, width: 0.5 },
      });
      cover.addImage({
        data: logoDataUri,
        x: 10.26,
        y: 0.59,
        w: 2.28,
        h: 0.64,
      });
    }

    cover.addText('TENICA GLOBAL SOLUTIONS  ·  EXECUTIVE CAPTURE BRIEFING', {
      x: 0.65,
      y: 0.42,
      w: 9.2,
      h: 0.3,
      fontFace: PPTX_FONT.mono,
      fontSize: 10,
      bold: true,
      color: PPTX_COLORS.tenicaSoft,
    });

    cover.addText(options.presentationTitle, {
      x: 0.65,
      y: 0.8,
      w: 9.2,
      h: 0.72,
      fontFace: PPTX_FONT.heading,
      fontSize: 26,
      bold: true,
      color: PPTX_COLORS.white,
    });

    cover.addText(
      `Prepared ${formatShortDate(todayISO)}  ·  ${opportunities.length} Active Federal Pursuits  ·  ${milestones.length} Tracked Government Milestones`,
      {
        x: 0.65,
        y: 1.62,
        w: 11.5,
        h: 0.35,
        fontFace: PPTX_FONT.body,
        fontSize: 12,
        color: PPTX_COLORS.slate300,
      }
    );

    const kpiItems = [
      {
        label: 'TOTAL PIPELINE CEILING',
        value: formatCompactCurrency(totalCeiling),
        sub: `${opportunities.length} active opportunities`,
        accent: PPTX_COLORS.navy,
      },
      {
        label: 'pWIN-WEIGHTED VALUE',
        value: formatCompactCurrency(weightedValue),
        sub:
          totalCeiling > 0
            ? `${Math.round((weightedValue / totalCeiling) * 100)}% weighted pipeline yield`
            : '0% weighted yield',
        accent: PPTX_COLORS.blue700,
      },
      {
        label: 'GOV DEADLINES (14 DAYS)',
        value: String(upcoming14Gov),
        sub: `${milestones.filter((m) => !m.completed).length} total upcoming milestones`,
        accent: PPTX_COLORS.amber600,
      },
      {
        label: 'OPEN CAPTURE ACTIVITIES',
        value: String(openActivities.length),
        sub:
          overdueActivities > 0
            ? `${overdueActivities} overdue requiring action`
            : 'All tasks on schedule',
        accent: overdueActivities > 0 ? PPTX_COLORS.red600 : PPTX_COLORS.emerald600,
      },
    ];

    kpiItems.forEach((kpi, idx) => {
      const cardW = 2.86;
      const gap = 0.2;
      const x = 0.65 + idx * (cardW + gap);
      const y = 2.75;

      cover.addShape(pptx.ShapeType.rect, {
        x,
        y,
        w: cardW,
        h: 1.45,
        fill: { color: PPTX_COLORS.white },
        line: { color: PPTX_COLORS.slate200, width: 1 },
      });

      cover.addText(kpi.label, {
        x: x + 0.18,
        y: y + 0.18,
        w: cardW - 0.36,
        h: 0.24,
        fontFace: PPTX_FONT.mono,
        fontSize: 8.5,
        bold: true,
        color: PPTX_COLORS.slate500,
      });

      cover.addText(kpi.value, {
        x: x + 0.18,
        y: y + 0.48,
        w: cardW - 0.36,
        h: 0.5,
        fontFace: PPTX_FONT.mono,
        fontSize: 24,
        bold: true,
        color: kpi.accent,
      });

      cover.addText(kpi.sub, {
        x: x + 0.18,
        y: y + 1.05,
        w: cardW - 0.36,
        h: 0.25,
        fontFace: PPTX_FONT.body,
        fontSize: 9.5,
        color: PPTX_COLORS.slate600,
      });
    });

    cover.addText('Acquisition Lifecycle Distribution (Initial Capture through Protest)', {
      x: 0.65,
      y: 4.55,
      w: 12,
      h: 0.32,
      fontFace: PPTX_FONT.heading,
      fontSize: 13,
      bold: true,
      color: PPTX_COLORS.navy,
    });

    const stageStats: Record<LifecycleStage, { count: number; value: number }> = {
      initial_capture: { count: 0, value: 0 },
      rfi_response: { count: 0, value: 0 },
      draft_rfp: { count: 0, value: 0 },
      industry_day: { count: 0, value: 0 },
      final_rfp: { count: 0, value: 0 },
      rfp_amendments: { count: 0, value: 0 },
      source_selection: { count: 0, value: 0 },
      protest: { count: 0, value: 0 },
    };
    opportunities.forEach((o) => {
      stageStats[o.stage].count += 1;
      stageStats[o.stage].value += o.estimatedValue;
    });

    const stageW = 1.43;
    const stageGap = 0.085;
    LIFECYCLE_STAGES.forEach((stage, idx) => {
      const x = 0.65 + idx * (stageW + stageGap);
      const y = 4.98;
      const stat = stageStats[stage.id];
      const isProtest = stage.id === 'protest' && stat.count > 0;

      cover.addShape(pptx.ShapeType.rect, {
        x,
        y,
        w: stageW,
        h: 1.75,
        fill: { color: PPTX_COLORS.white },
        line: { color: isProtest ? PPTX_COLORS.red600 : PPTX_COLORS.slate200, width: 1 },
      });

      cover.addText(`0${stage.order}`, {
        x: x + 0.1,
        y: y + 0.12,
        w: 0.4,
        h: 0.22,
        fontFace: PPTX_FONT.mono,
        fontSize: 9,
        color: PPTX_COLORS.slate500,
      });

      cover.addText(String(stat.count), {
        x: x + 0.65,
        y: y + 0.12,
        w: stageW - 0.75,
        h: 0.22,
        align: 'right',
        fontFace: PPTX_FONT.mono,
        fontSize: 11,
        bold: true,
        color: isProtest ? PPTX_COLORS.red700 : PPTX_COLORS.navy,
      });

      cover.addText(stage.label, {
        x: x + 0.1,
        y: y + 0.45,
        w: stageW - 0.2,
        h: 0.48,
        fontFace: PPTX_FONT.heading,
        fontSize: 10.5,
        bold: true,
        color: PPTX_COLORS.slate800,
        valign: 'top',
      });

      cover.addText(stat.value > 0 ? formatCompactCurrency(stat.value) : '$0', {
        x: x + 0.1,
        y: y + 1.15,
        w: stageW - 0.2,
        h: 0.3,
        fontFace: PPTX_FONT.mono,
        fontSize: 11,
        bold: true,
        color: stat.value > 0 ? PPTX_COLORS.blue700 : PPTX_COLORS.slate500,
      });

      cover.addText(stat.count === 1 ? '1 pursuit' : `${stat.count} pursuits`, {
        x: x + 0.1,
        y: y + 1.43,
        w: stageW - 0.2,
        h: 0.2,
        fontFace: PPTX_FONT.body,
        fontSize: 8.5,
        color: PPTX_COLORS.slate500,
      });
    });

    addStandardSlideFooter(cover, pptx);

    // Paginated Pipeline Ledger Table
    const sortedOpps = [...opportunities].sort((a, b) => b.estimatedValue - a.estimatedValue);
    const pageSize = 8;
    const totalPages = Math.max(1, Math.ceil(sortedOpps.length / pageSize));

    for (let p = 0; p < totalPages; p++) {
      pageNum += 1;
      const slide = pptx.addSlide();
      const slice = sortedOpps.slice(p * pageSize, (p + 1) * pageSize);

      addStandardSlideHeader(
        slide,
        pptx,
        totalPages > 1
          ? `Business Development Pipeline Ledger (${p + 1}/${totalPages})`
          : 'Business Development Pipeline Ledger',
        `Ordered by estimated ceiling  ·  Total Pipeline: ${formatCompactCurrency(totalCeiling)}  ·  Weighted: ${formatCompactCurrency(weightedValue)}`,
        pageNum,
        logoDataUri
      );

      const headerRow: PptxGenJS.TableRow = [
        { text: 'Solicitation #', options: { bold: true, color: PPTX_COLORS.white, fill: { color: PPTX_COLORS.navy }, fontSize: 9.5 } },
        { text: 'Opportunity & Agency', options: { bold: true, color: PPTX_COLORS.white, fill: { color: PPTX_COLORS.navy }, fontSize: 9.5 } },
        { text: 'Stage', options: { bold: true, color: PPTX_COLORS.white, fill: { color: PPTX_COLORS.navy }, fontSize: 9.5 } },
        { text: 'Ceiling', options: { bold: true, color: PPTX_COLORS.white, fill: { color: PPTX_COLORS.navy }, align: 'right', fontSize: 9.5 } },
        { text: 'pWin', options: { bold: true, color: PPTX_COLORS.white, fill: { color: PPTX_COLORS.navy }, align: 'right', fontSize: 9.5 } },
        { text: 'Next Government Milestone', options: { bold: true, color: PPTX_COLORS.white, fill: { color: PPTX_COLORS.navy }, fontSize: 9.5 } },
        { text: 'Tasks', options: { bold: true, color: PPTX_COLORS.white, fill: { color: PPTX_COLORS.navy }, align: 'right', fontSize: 9.5 } },
      ];

      const bodyRows: PptxGenJS.TableRow[] = slice.map((opp, idx) => {
        const bg = idx % 2 === 1 ? PPTX_COLORS.slate50 : PPTX_COLORS.white;
        const nextMs = milestones
          .filter((m) => m.opportunityId === opp.id && !m.completed)
          .sort((a, b) => a.date.localeCompare(b.date))[0];
        const openCount = activities.filter(
          (a) => a.opportunityId === opp.id && a.status !== 'completed'
        ).length;

        let msText = 'No upcoming dates';
        let msColor = PPTX_COLORS.slate500;
        if (nextMs) {
          const cd = formatCountdownLabel(diffDaysFromToday(nextMs.date), nextMs.completed);
          msText = `${formatCompactDate(nextMs.date)} (${cd.label}) — ${truncateText(nextMs.title, 34)}`;
          msColor =
            cd.tone === 'overdue'
              ? PPTX_COLORS.red700
              : cd.tone === 'urgent'
                ? PPTX_COLORS.amber700
                : PPTX_COLORS.slate700;
        }

        const roleTag =
          opp.contractorRole === 'Sub-Contractor'
            ? `Sub${opp.primeContractorName ? ` (Prime: ${truncateText(opp.primeContractorName, 20)})` : ''}`
            : 'Prime';

        const oppMetaParts = [
          `${opp.agency} / ${opp.subAgency}`,
          opp.contractVehicle,
          opp.setAside,
          roleTag,
        ].filter(Boolean);

        return [
          { text: opp.solicitationNumber, options: { fill: { color: bg }, fontFace: PPTX_FONT.mono, fontSize: 8.5, color: PPTX_COLORS.slate700 } },
          { text: `${truncateText(opp.title, 44)}\n${oppMetaParts.join('  ·  ')}`, options: { fill: { color: bg }, fontFace: PPTX_FONT.body, fontSize: 8.5, color: PPTX_COLORS.navy } },
          { text: `0${STAGE_MAP[opp.stage].order}. ${STAGE_MAP[opp.stage].label}`, options: { fill: { color: bg }, fontFace: PPTX_FONT.body, fontSize: 9, bold: true, color: opp.stage === 'protest' ? PPTX_COLORS.red700 : PPTX_COLORS.blue700 } },
          { text: formatCompactCurrency(opp.estimatedValue), options: { fill: { color: bg }, fontFace: PPTX_FONT.mono, fontSize: 9.5, bold: true, align: 'right', color: PPTX_COLORS.navy } },
          { text: `${opp.pWin}%`, options: { fill: { color: bg }, fontFace: PPTX_FONT.mono, fontSize: 9.5, align: 'right', color: PPTX_COLORS.slate700 } },
          { text: msText, options: { fill: { color: bg }, fontFace: PPTX_FONT.body, fontSize: 8.5, color: msColor } },
          { text: `${openCount} open`, options: { fill: { color: bg }, fontFace: PPTX_FONT.mono, fontSize: 8.5, align: 'right', color: PPTX_COLORS.slate700 } },
        ];
      });

      slide.addTable([headerRow, ...bodyRows], {
        x: 0.5,
        y: 1.15,
        w: 12.333,
        colW: [1.55, 3.35, 1.48, 0.95, 0.65, 3.55, 0.8],
        rowH: [0.36, ...slice.map(() => 0.65)],
        border: { type: 'solid', pt: 0.5, color: PPTX_COLORS.slate200 },
        valign: 'middle',
        margin: [0.05, 0.08, 0.05, 0.08],
      });
    }
  }

  // PIPELINE VALUE FORECAST SLIDE
  if (options.includeForecast) {
    pageNum = buildForecastSlide(
      pptx,
      opportunities,
      milestones,
      activities,
      options,
      pageNum,
      logoDataUri
    );
  }

  // WIN THEME MATRIX SLIDES
  if (options.includeWinThemes) {
    pageNum = buildWinThemeSlides(
      pptx,
      opportunities,
      winThemeMatrix,
      pageNum,
      logoDataUri
    );
  }

  // TIMELINE WATERFALL SLIDES
  if (options.includeWaterfall) {
    pageNum = buildWaterfallSlides(
      pptx,
      opportunities,
      milestones,
      activities,
      options,
      todayISO,
      pageNum,
      logoDataUri
    );
  }

  // CALENDAR GRID & UPCOMING ACTIONS SLIDES
  pageNum = buildCalendarAndActionsSlides(
    pptx,
    oppMap,
    milestones,
    activities,
    options,
    todayISO,
    pageNum,
    logoDataUri
  );

  const fileName = `TENICA-GovCapture-Pipeline-Briefing-${todayISO}.pptx`;
  await pptx.writeFile({ fileName });
  return fileName;
}
