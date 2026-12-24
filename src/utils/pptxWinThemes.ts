import PptxGenJS from 'pptxgenjs';
import { Opportunity, STAGE_MAP, WinThemeEntry } from '../types/govcon';
import { formatCompactCurrency } from './dateUtils';
import {
  addStandardSlideHeader,
  PPTX_COLORS,
  PPTX_FONT,
  truncateText,
} from './pptxWaterfallAndCalendar';

const ROWS_PER_SLIDE = 5;

export function buildWinThemeSlides(
  pptx: PptxGenJS,
  opportunities: Opportunity[],
  winThemeMatrix: WinThemeEntry[],
  startPageNum: number,
  logoDataUri?: string | null
): number {
  let pageNum = startPageNum;

  const rowsByOpp = new Map<string, WinThemeEntry[]>();
  winThemeMatrix.forEach((row) => {
    const existing = rowsByOpp.get(row.opportunityId);
    if (existing) {
      existing.push(row);
    } else {
      rowsByOpp.set(row.opportunityId, [row]);
    }
  });

  const oppsWithThemes = opportunities.filter((opp) => (rowsByOpp.get(opp.id)?.length || 0) > 0);

  if (oppsWithThemes.length === 0) {
    pageNum += 1;
    const slide = pptx.addSlide();
    addStandardSlideHeader(
      slide,
      pptx,
      'Initial Win Theme Matrix',
      'Customer Hot Buttons  ·  Discriminators  ·  Quantified Benefits  ·  Verifiable Proof  ·  Ghosting Angles',
      pageNum,
      logoDataUri
    );
    slide.addText(
      'No Win Theme Matrix rows have been captured yet. Add win themes in the Win Theme Matrix workspace to populate pursuit-level strategy slides.',
      {
        x: 1.0,
        y: 3.3,
        w: 11.333,
        h: 0.9,
        align: 'center',
        valign: 'middle',
        fontFace: PPTX_FONT.body,
        fontSize: 13,
        color: PPTX_COLORS.slate500,
      }
    );
    return pageNum;
  }

  for (const opp of oppsWithThemes) {
    const rows = rowsByOpp.get(opp.id) || [];
    const totalPages = Math.ceil(rows.length / ROWS_PER_SLIDE);

    for (let p = 0; p < totalPages; p++) {
      pageNum += 1;
      const slide = pptx.addSlide();
      const slice = rows.slice(p * ROWS_PER_SLIDE, (p + 1) * ROWS_PER_SLIDE);

      const pageSuffix = totalPages > 1 ? ` (${p + 1}/${totalPages})` : '';
      const metaParts = [
        opp.solicitationNumber,
        `${opp.agency}${opp.subAgency ? ` / ${opp.subAgency}` : ''}`,
        STAGE_MAP[opp.stage].label,
        `${formatCompactCurrency(opp.estimatedValue)} · pWin ${opp.pWin}%`,
      ].filter(Boolean);

      addStandardSlideHeader(
        slide,
        pptx,
        `Win Theme Matrix — ${truncateText(opp.title, 44)}${pageSuffix}`,
        metaParts.join('  ·  '),
        pageNum,
        logoDataUri
      );

      const headerRow: PptxGenJS.TableRow = [
        {
          text: 'Hot Buttons',
          options: {
            bold: true,
            color: PPTX_COLORS.white,
            fill: { color: PPTX_COLORS.charcoal },
            fontFace: PPTX_FONT.heading,
            fontSize: 9.5,
          },
        },
        {
          text: 'Discriminator (Feature)',
          options: {
            bold: true,
            color: PPTX_COLORS.white,
            fill: { color: PPTX_COLORS.charcoal },
            fontFace: PPTX_FONT.heading,
            fontSize: 9.5,
          },
        },
        {
          text: 'Quantified Benefit to Customer',
          options: {
            bold: true,
            color: PPTX_COLORS.white,
            fill: { color: PPTX_COLORS.tenica },
            fontFace: PPTX_FONT.heading,
            fontSize: 9.5,
          },
        },
        {
          text: 'Verifiable Proof',
          options: {
            bold: true,
            color: PPTX_COLORS.white,
            fill: { color: PPTX_COLORS.charcoal },
            fontFace: PPTX_FONT.heading,
            fontSize: 9.5,
          },
        },
        {
          text: 'Ghosting Angle',
          options: {
            bold: true,
            color: PPTX_COLORS.white,
            fill: { color: PPTX_COLORS.charcoal },
            fontFace: PPTX_FONT.heading,
            fontSize: 9.5,
          },
        },
      ];

      const bodyRows: PptxGenJS.TableRow[] = slice.map((entry, idx) => {
        const bg = idx % 2 === 1 ? PPTX_COLORS.slate50 : PPTX_COLORS.white;
        const cellText = (val: string) =>
          val.trim().length > 0 ? truncateText(val.trim(), 220) : '—';

        return [
          {
            text: cellText(entry.hotButton),
            options: {
              fill: { color: bg },
              fontFace: PPTX_FONT.body,
              fontSize: 8.5,
              bold: Boolean(entry.hotButton.trim()),
              color: entry.hotButton.trim() ? PPTX_COLORS.navy : PPTX_COLORS.slate500,
            },
          },
          {
            text: cellText(entry.discriminator),
            options: {
              fill: { color: bg },
              fontFace: PPTX_FONT.body,
              fontSize: 8.5,
              color: entry.discriminator.trim() ? PPTX_COLORS.slate800 : PPTX_COLORS.slate500,
            },
          },
          {
            text: cellText(entry.quantifiedBenefit),
            options: {
              fill: { color: bg },
              fontFace: PPTX_FONT.body,
              fontSize: 8.5,
              bold: Boolean(entry.quantifiedBenefit.trim()),
              color: entry.quantifiedBenefit.trim()
                ? PPTX_COLORS.tenica
                : PPTX_COLORS.slate500,
            },
          },
          {
            text: cellText(entry.verifiableProof),
            options: {
              fill: { color: bg },
              fontFace: PPTX_FONT.body,
              fontSize: 8.5,
              color: entry.verifiableProof.trim()
                ? PPTX_COLORS.slate700
                : PPTX_COLORS.slate500,
            },
          },
          {
            text: cellText(entry.ghostingAngle),
            options: {
              fill: { color: bg },
              fontFace: PPTX_FONT.body,
              fontSize: 8.5,
              color: entry.ghostingAngle.trim()
                ? PPTX_COLORS.slate700
                : PPTX_COLORS.slate500,
            },
          },
        ];
      });

      const availableBodyH = 5.3;
      const rowH = Math.min(1.1, Math.max(0.82, availableBodyH / slice.length));

      slide.addTable([headerRow, ...bodyRows], {
        x: 0.5,
        y: 1.12,
        w: 12.333,
        colW: [2.25, 2.45, 2.45, 2.6, 2.583],
        rowH: [0.38, ...slice.map(() => rowH)],
        border: { type: 'solid', pt: 0.5, color: PPTX_COLORS.slate200 },
        valign: 'top',
        margin: [0.06, 0.08, 0.06, 0.08],
      });
    }
  }

  return pageNum;
}
