import PptxGenJS from 'pptxgenjs';
import { CaptureActivity, GovMilestone, Opportunity } from '../types/govcon';
import { PptxExportOptions } from '../components/ExportPptxModal';
import { formatCompactCurrency, formatShortDate } from './dateUtils';
import {
  buildAnchoredOpportunities,
  buildForecastBuckets,
  getDefaultQuarterRange,
} from './forecastUtils';
import {
  addStandardSlideHeader,
  PPTX_COLORS,
  PPTX_FONT,
} from './pptxWaterfallAndCalendar';

export function buildForecastSlide(
  pptx: PptxGenJS,
  opportunities: Opportunity[],
  milestones: GovMilestone[],
  activities: CaptureActivity[],
  options: PptxExportOptions,
  startPageNum: number,
  logoDataUri?: string | null
): number {
  const pageNum = startPageNum + 1;
  const slide = pptx.addSlide();

  const defaultRange = getDefaultQuarterRange();
  const startISO = options.forecastStartDate || defaultRange.startDate;
  const stopISO = options.forecastStopDate || defaultRange.stopDate;
  const granularity = options.forecastGranularity || 'month';
  const mode = options.forecastMode || 'cumulative';

  const anchored = buildAnchoredOpportunities(opportunities, milestones, activities);
  const inRange = anchored.filter(
    (item) => item.anchorDate >= startISO && item.anchorDate <= stopISO
  );
  const buckets = buildForecastBuckets(startISO, stopISO, granularity, inRange);

  const totalCeiling = inRange.reduce((sum, i) => sum + i.opportunity.estimatedValue, 0);
  const totalWeighted = inRange.reduce((sum, i) => sum + i.weightedValue, 0);
  const totalAnnualCeiling = inRange.reduce(
    (sum, i) => sum + (i.opportunity.estimatedValuePerYear ?? i.opportunity.estimatedValue),
    0
  );
  const totalAnnualWeighted = inRange.reduce(
    (sum, i) =>
      sum +
      (i.opportunity.estimatedValuePerYear ?? i.opportunity.estimatedValue) *
        (i.opportunity.pWin / 100),
    0
  );
  const weightedYield = totalCeiling > 0 ? Math.round((totalWeighted / totalCeiling) * 100) : 0;

  const modeLabel = mode === 'cumulative' ? 'Cumulative' : 'By Period';
  const granLabel = granularity === 'month' ? 'Monthly' : 'Quarterly';

  addStandardSlideHeader(
    slide,
    pptx,
    'Pipeline Value Forecast — Ceiling vs. pWin-Weighted',
    `Horizon: ${formatShortDate(startISO)} — ${formatShortDate(stopISO)}  ·  ${granLabel} ${modeLabel}  ·  Anchored to Anticipated Award / Key Milestone Dates`,
    pageNum,
    logoDataUri
  );

  // Top KPI Strip (y: 1.08 .. 1.94)
  const kpiCards = [
    {
      label: 'TOTAL PIPELINE CEILING',
      value: formatCompactCurrency(totalCeiling),
      sub: `${inRange.length} ${inRange.length === 1 ? 'pursuit' : 'pursuits'} in forecast window`,
      accent: PPTX_COLORS.charcoal,
    },
    {
      label: 'pWIN-WEIGHTED VALUE',
      value: formatCompactCurrency(totalWeighted),
      sub: `${weightedYield}% weighted yield of ceiling`,
      accent: PPTX_COLORS.tenica,
    },
    {
      label: 'ANNUALIZED RUN-RATE',
      value: `${formatCompactCurrency(totalAnnualCeiling)}/yr`,
      sub: `${formatCompactCurrency(totalAnnualWeighted)}/yr pWin-weighted`,
      accent: PPTX_COLORS.navy,
    },
    {
      label: 'FORECAST HORIZON',
      value: `${buckets.length} ${granularity === 'month' ? 'Mos' : 'Qtrs'}`,
      sub: `${formatShortDate(startISO)} – ${formatShortDate(stopISO)}`,
      accent: PPTX_COLORS.slate700,
    },
  ];

  const cardW = 2.95;
  const cardGap = 0.177;
  kpiCards.forEach((card, idx) => {
    const cx = 0.5 + idx * (cardW + cardGap);
    const cy = 1.08;

    slide.addShape(pptx.ShapeType.rect, {
      x: cx,
      y: cy,
      w: cardW,
      h: 0.88,
      fill: { color: PPTX_COLORS.slate50 },
      line: { color: PPTX_COLORS.slate200, width: 0.75 },
    });

    slide.addText(card.label, {
      x: cx + 0.14,
      y: cy + 0.08,
      w: cardW - 0.28,
      h: 0.18,
      fontFace: PPTX_FONT.mono,
      fontSize: 7.5,
      bold: true,
      color: PPTX_COLORS.slate500,
    });

    slide.addText(card.value, {
      x: cx + 0.14,
      y: cy + 0.27,
      w: cardW - 0.28,
      h: 0.34,
      fontFace: PPTX_FONT.mono,
      fontSize: 16,
      bold: true,
      color: card.accent,
    });

    slide.addText(card.sub, {
      x: cx + 0.14,
      y: cy + 0.62,
      w: cardW - 0.28,
      h: 0.2,
      fontFace: PPTX_FONT.body,
      fontSize: 8,
      color: PPTX_COLORS.slate600,
    });
  });

  // Main Forecast Chart Frame (y: 2.10 .. 6.90, leaving clean clearance above footer at y=7.08)
  slide.addShape(pptx.ShapeType.rect, {
    x: 0.5,
    y: 2.1,
    w: 12.333,
    h: 4.82,
    fill: { color: PPTX_COLORS.white },
    line: { color: PPTX_COLORS.slate200, width: 0.75 },
  });

  if (buckets.length === 0) {
    slide.addText('No valid forecast window selected.', {
      x: 0.5,
      y: 4.2,
      w: 12.333,
      h: 0.5,
      align: 'center',
      fontFace: PPTX_FONT.body,
      fontSize: 13,
      color: PPTX_COLORS.slate500,
    });
    return pageNum;
  }

  const labels = buckets.map((b) => b.shortLabel);
  const ceilingValues = buckets.map((b) =>
    mode === 'cumulative' ? b.cumulativeCeiling : b.periodCeiling
  );
  const weightedValues = buckets.map((b) =>
    mode === 'cumulative' ? b.cumulativeWeighted : b.periodWeighted
  );

  const maxVal = Math.max(0, ...ceilingValues, ...weightedValues);
  const valAxisFormatCode =
    maxVal >= 1_000_000
      ? '$#,##0.0,,"M"'
      : maxVal >= 1_000
        ? '$#,##0,"K"'
        : '$#,##0';

  const chartData = [
    {
      name: 'Total Pipeline Ceiling',
      labels,
      values: ceilingValues,
    },
    {
      name: 'pWin-Weighted Value',
      labels,
      values: weightedValues,
    },
  ];

  if (mode === 'cumulative') {
    slide.addChart(pptx.ChartType.line, chartData, {
      x: 0.65,
      y: 2.2,
      w: 12.033,
      h: 4.62,
      chartColors: [PPTX_COLORS.slate800, PPTX_COLORS.tenica],
      lineSize: 2.5,
      lineSmooth: false,
      lineDataSymbol: 'circle',
      lineDataSymbolSize: 6,
      showLegend: true,
      legendPos: 't',
      legendFontFace: PPTX_FONT.body,
      legendFontSize: 10,
      legendColor: PPTX_COLORS.slate700,
      catAxisLabelFontFace: PPTX_FONT.mono,
      catAxisLabelFontSize: 8.5,
      catAxisLabelColor: PPTX_COLORS.slate600,
      catAxisLineColor: PPTX_COLORS.slate300,
      valAxisLabelFontFace: PPTX_FONT.mono,
      valAxisLabelFontSize: 8.5,
      valAxisLabelColor: PPTX_COLORS.slate600,
      valAxisLabelFormatCode: valAxisFormatCode,
      valAxisMinVal: 0,
      valGridLine: { color: PPTX_COLORS.slate200, style: 'dash', size: 0.5 },
      catGridLine: { style: 'none' },
      showValue: false,
    });
  } else {
    slide.addChart(pptx.ChartType.bar, chartData, {
      x: 0.65,
      y: 2.2,
      w: 12.033,
      h: 4.62,
      barDir: 'col',
      barGrouping: 'clustered',
      barGapWidthPct: 65,
      chartColors: [PPTX_COLORS.slate800, PPTX_COLORS.tenica],
      showLegend: true,
      legendPos: 't',
      legendFontFace: PPTX_FONT.body,
      legendFontSize: 10,
      legendColor: PPTX_COLORS.slate700,
      catAxisLabelFontFace: PPTX_FONT.mono,
      catAxisLabelFontSize: 8.5,
      catAxisLabelColor: PPTX_COLORS.slate600,
      catAxisLineColor: PPTX_COLORS.slate300,
      valAxisLabelFontFace: PPTX_FONT.mono,
      valAxisLabelFontSize: 8.5,
      valAxisLabelColor: PPTX_COLORS.slate600,
      valAxisLabelFormatCode: valAxisFormatCode,
      valAxisMinVal: 0,
      valGridLine: { color: PPTX_COLORS.slate200, style: 'dash', size: 0.5 },
      catGridLine: { style: 'none' },
      showValue: false,
    });
  }

  return pageNum;
}
