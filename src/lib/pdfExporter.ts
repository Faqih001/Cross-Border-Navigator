import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { buildRequiredDocuments } from './founderPlaybook';
import { sha256Hex } from './integrity';
import { buildRegulatoryTimeline, buildRiskAssessment, RiskQuadrant } from './riskAndTimeline';
import { buildCorridorStrategy } from './strategyMap';
import { CountryDossier, LaunchBrief } from './types';

export interface PdfExportOptions {
  allDossiers?: CountryDossier[];
  aiSummary?: string | null;
  verifiedFlags?: Record<string, { verified: boolean; note: string }>;
  download?: boolean;
}

const SLATE_900: [number, number, number] = [15, 23, 42];
const SLATE_700: [number, number, number] = [51, 65, 85];
const SLATE_500: [number, number, number] = [100, 116, 139];
const SLATE_200: [number, number, number] = [226, 232, 240];
const SLATE_50: [number, number, number] = [248, 250, 252];
const EMERALD_800: [number, number, number] = [6, 95, 70];
const EMERALD_600: [number, number, number] = [5, 150, 105];
const EMERALD_50: [number, number, number] = [236, 253, 245];
const AMBER_700: [number, number, number] = [180, 83, 9];
const AMBER_50: [number, number, number] = [255, 251, 235];
const RED_700: [number, number, number] = [185, 28, 28];
const RED_50: [number, number, number] = [254, 242, 242];
const WHITE: [number, number, number] = [255, 255, 255];

function asciiSafe(text: string): string {
  return text
    .replace(/→/g, '->')
    .replace(/←/g, '<-')
    .replace(/×/g, 'x')
    .replace(/·/g, ' | ')
    .replace(/§/g, 'Sec.')
    .replace(/–|—/g, '-')
    .replace(/−/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'");
}

function drawSectionHeading(doc: jsPDF, title: string, y: number, margin: number): number {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...SLATE_900);
  doc.text(asciiSafe(title), margin, y);
  doc.setDrawColor(...EMERALD_800);
  doc.setLineWidth(0.5);
  doc.line(margin, y + 2, margin + 26, y + 2);
  doc.setDrawColor(...SLATE_200);
  doc.setLineWidth(0.2);
  doc.line(margin + 26, y + 2, 210 - margin, y + 2);
  return y + 7;
}

export function generateLaunchBriefPdf(
  brief: LaunchBrief,
  options: PdfExportOptions = {},
): { doc: jsPDF; fileName: string; pageCount: number } {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;

  const timeline = buildRegulatoryTimeline(brief);
  const risk = buildRiskAssessment(brief);
  const strategy = buildCorridorStrategy(
    brief,
    options.allDossiers && options.allDossiers.length > 0
      ? options.allDossiers
      : [brief.home, brief.target],
    brief.sector,
  );
  const docsPack = buildRequiredDocuments(brief);

  // ============================================================================
  // PAGE 1: Executive Header, Key Corridor Metrics, Regulators & Taxes
  // ============================================================================
  doc.setFillColor(...SLATE_900);
  doc.rect(0, 0, pageWidth, 34, 'F');
  doc.setFillColor(...EMERALD_800);
  doc.rect(0, 34, pageWidth, 1.5, 'F');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(167, 243, 208);
  doc.text('CROSS-BORDER LAUNCH NAVIGATOR  |  EXECUTIVE REGULATORY BRIEF', margin, 11);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(...WHITE);
  doc.text(
    asciiSafe(`${brief.home.countryName} -> ${brief.target.countryName} (${brief.sector})`),
    margin,
    20,
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text(
    asciiSafe(
      `Sources: ${brief.home.fileName} & ${brief.target.fileName}  |  Generated: ${new Date().toISOString().slice(0, 10)}  |  Verify figures with named authorities`,
    ),
    margin,
    28,
  );

  // 4 Summary KPI Cards
  let y = 42;
  const cardGap = 3;
  const cardW = (contentWidth - cardGap * 3) / 4;
  const cardH = 22;

  const kpis = [
    {
      label: 'Corporate Income Tax',
      value: `${brief.taxes.corporateTax.homeRaw} -> ${brief.taxes.corporateTax.targetRaw}`,
      sub: brief.taxes.corporateTax.deltaSummary,
    },
    {
      label: 'Standard VAT',
      value: `${brief.taxes.vat.homeRaw} -> ${brief.taxes.vat.targetRaw}`,
      sub: brief.taxes.vat.deltaSummary,
    },
    {
      label: 'Entry Ease & Risk',
      value: `${strategy.easeScore}/100 Ease`,
      sub: `Risk Index ${risk.overallScore}/100 (${risk.riskTier})`,
    },
    {
      label: 'Verify-First Audit',
      value: `${brief.verifyFlags.length} Flags`,
      sub: `${brief.verifyFlags.filter((f) => f.severity === 'critical').length} critical contradictions`,
    },
  ];

  kpis.forEach((kpi, idx) => {
    const x = margin + idx * (cardW + cardGap);
    doc.setFillColor(...SLATE_50);
    doc.setDrawColor(...SLATE_200);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, y, cardW, cardH, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...SLATE_500);
    doc.text(asciiSafe(kpi.label), x + 3, y + 5.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...SLATE_900);
    doc.text(asciiSafe(kpi.value), x + 3, y + 12, { maxWidth: cardW - 6 });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(...SLATE_700);
    const subLines = doc.splitTextToSize(asciiSafe(kpi.sub), cardW - 6);
    doc.text(subLines.slice(0, 2), x + 3, y + 16.5);
  });

  y += cardH + 8;
  y = drawSectionHeading(doc, '01. Regulators & Authorities (Home vs. Target)', y, margin);

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: {
      fontSize: 8,
      cellPadding: 2.5,
      textColor: SLATE_900,
      lineColor: SLATE_200,
      lineWidth: 0.2,
    },
    headStyles: { fillColor: SLATE_900, textColor: WHITE, fontStyle: 'bold', fontSize: 8 },
    head: [['Authority Role', `${brief.home.countryName} (Home)`, `${brief.target.countryName} (Target)`, 'Dossier Citations']],
    body: brief.regulators.map((r) => [
      asciiSafe(r.role),
      asciiSafe(r.homeName),
      asciiSafe(r.targetName),
      asciiSafe(`${r.homeSource.file} L${r.homeSource.line}\n${r.targetSource.file} L${r.targetSource.line}`),
    ]),
  });

  y = (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  y = drawSectionHeading(doc, '02. Tax Deltas, Language Shift & Shared Regional Blocs', y, margin);

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: {
      fontSize: 8,
      cellPadding: 2.5,
      textColor: SLATE_900,
      lineColor: SLATE_200,
      lineWidth: 0.2,
    },
    headStyles: { fillColor: EMERALD_800, textColor: WHITE, fontStyle: 'bold', fontSize: 8 },
    head: [['Dimension', 'Comparison & Operational Impact', 'Source']],
    body: [
      [
        'Corporate Tax (CIT)',
        asciiSafe(`${brief.taxes.corporateTax.homeRaw} vs. ${brief.taxes.corporateTax.targetRaw} (${brief.taxes.corporateTax.deltaSummary})`),
        asciiSafe(`${brief.taxes.corporateTax.homeSource.file} L${brief.taxes.corporateTax.homeSource.line} / ${brief.taxes.corporateTax.targetSource.file} L${brief.taxes.corporateTax.targetSource.line}`),
      ],
      [
        'Standard VAT',
        asciiSafe(`${brief.taxes.vat.homeRaw} vs. ${brief.taxes.vat.targetRaw} (${brief.taxes.vat.deltaSummary})`),
        asciiSafe(`${brief.taxes.vat.homeSource.file} L${brief.taxes.vat.homeSource.line} / ${brief.taxes.vat.targetSource.file} L${brief.taxes.vat.targetSource.line}`),
      ],
      [
        'Investment Agency',
        asciiSafe(`${brief.taxes.investmentAgency.home.value} -> ${brief.taxes.investmentAgency.target.value}`),
        asciiSafe(`${brief.taxes.investmentAgency.target.source.file} L${brief.taxes.investmentAgency.target.source.line}`),
      ],
      [
        'Language Shift',
        asciiSafe(`${brief.languages.shiftSummary} - ${brief.languages.operationalImpact}`),
        asciiSafe(`${brief.languages.targetOfficial.source.file} L${brief.languages.targetOfficial.source.line}`),
      ],
      [
        'Regional Blocs',
        asciiSafe(`${brief.blocs.corridorSummary}${brief.blocs.implications[0]?.detail ? ` - ${brief.blocs.implications[0].detail}` : ''}`),
        asciiSafe(`${brief.blocs.targetBlocs.source.file} L${brief.blocs.targetBlocs.source.line}`),
      ],
    ],
  });

  if (options.aiSummary && options.aiSummary.trim()) {
    y = (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
    if (y < pageHeight - 48) {
      y = drawSectionHeading(doc, '03. Executive Plain-Language Summary', y, margin);
      doc.setFillColor(...EMERALD_50);
      doc.setDrawColor(167, 243, 208);
      const summaryLines = doc.splitTextToSize(asciiSafe(options.aiSummary.trim()), contentWidth - 8);
      const boxH = Math.min(pageHeight - y - 16, summaryLines.length * 3.9 + 7);
      doc.roundedRect(margin, y, contentWidth, boxH, 1.5, 1.5, 'FD');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(...SLATE_900);
      doc.text(summaryLines.slice(0, Math.floor((boxH - 5) / 3.9)), margin + 4, y + 5.5);
    }
  }

  // ============================================================================
  // PAGE 2: Visual Regulatory Timeline (Gantt) + Sector §4 & Documents Pack
  // ============================================================================
  doc.addPage();
  y = 18;
  y = drawSectionHeading(
    doc,
    `04. Regulatory Timeline Visualizer - ${brief.target.countryName} (${brief.sector})`,
    y,
    margin,
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...SLATE_700);
  doc.text(asciiSafe(timeline.criticalPathLabel), margin, y);
  y += 5;

  // Category color legend
  const catColors: Record<string, [number, number, number]> = {
    'Entity & Legal': [30, 41, 59],
    'Central Bank & Tax': [6, 95, 70],
    'Data Protection': [180, 83, 9],
    'Sector & Border': [5, 150, 105],
  };

  let legendX = margin;
  Object.entries(catColors).forEach(([cat, rgb]) => {
    doc.setFillColor(...rgb);
    doc.rect(legendX, y - 2.4, 3, 3, 'F');
    doc.setFontSize(7.5);
    doc.setTextColor(...SLATE_700);
    doc.text(cat, legendX + 4.5, y);
    legendX += 38;
  });
  y += 5;

  // Draw Gantt Container
  const labelColW = 66;
  const chartColW = contentWidth - labelColW;
  const rowH = 9.5;
  const headerH = 7;
  const visibleMilestones = timeline.milestones.slice(0, 10);
  const ganttTotalH = headerH + visibleMilestones.length * rowH;

  doc.setDrawColor(...SLATE_200);
  doc.setLineWidth(0.3);
  doc.setFillColor(...SLATE_50);
  doc.rect(margin, y, contentWidth, headerH, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...SLATE_700);
  doc.text('Compliance Workstream', margin + 2.5, y + 4.7);

  const weekW = chartColW / timeline.totalWeeks;
  for (let w = 1; w <= timeline.totalWeeks; w += 1) {
    const wx = margin + labelColW + (w - 1) * weekW;
    doc.setDrawColor(...SLATE_200);
    doc.line(wx, y, wx, y + ganttTotalH);
    doc.setFont('courier', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...SLATE_500);
    doc.text(`W${w}`, wx + weekW / 2, y + 4.7, { align: 'center' });
  }
  doc.rect(margin, y, contentWidth, ganttTotalH, 'S');

  visibleMilestones.forEach((m, idx) => {
    const ry = y + headerH + idx * rowH;
    if (idx > 0) {
      doc.setDrawColor(...SLATE_200);
      doc.line(margin, ry, margin + contentWidth, ry);
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.3);
    doc.setTextColor(...SLATE_900);
    const titleStr = doc.splitTextToSize(asciiSafe(m.title), labelColW - 4)[0] || '';
    doc.text(titleStr, margin + 2.5, ry + 4.2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(...SLATE_500);
    const authStr = doc.splitTextToSize(asciiSafe(m.authority), labelColW - 4)[0] || '';
    doc.text(authStr, margin + 2.5, ry + 7.6);

    const barX = margin + labelColW + (m.startWeek - 1) * weekW + 1;
    const barW = Math.max(8, m.durationWeeks * weekW - 2);
    const rgb = catColors[m.category] || EMERALD_800;
    doc.setFillColor(...rgb);
    doc.roundedRect(barX, ry + 2, barW, 5.5, 1, 1, 'F');

    doc.setFont('courier', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(...WHITE);
    doc.text(`W${m.startWeek}-W${m.endWeek} (${m.durationWeeks}w)`, barX + 2, ry + 5.7, {
      maxWidth: barW - 3,
    });
  });

  y += ganttTotalH + 9;
  y = drawSectionHeading(
    doc,
    `05. Sector Compliance (§4) & Priority Documents Pack (${docsPack.length} items)`,
    y,
    margin,
  );

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: {
      fontSize: 7.5,
      cellPadding: 2.2,
      textColor: SLATE_900,
      lineColor: SLATE_200,
      lineWidth: 0.2,
    },
    headStyles: { fillColor: SLATE_900, textColor: WHITE, fontStyle: 'bold', fontSize: 7.5 },
    head: [['Category', 'Required Filing / Document', 'Authority', 'Source']],
    body: docsPack.slice(0, 9).map((d) => [
      asciiSafe(d.category),
      asciiSafe(d.title),
      asciiSafe(d.issuingAuthority),
      asciiSafe(`${d.source.file} L${d.source.line}`),
    ]),
  });

  // ============================================================================
  // PAGE 3: Visual 2x2 Risk Assessment Matrix + Risk Register
  // ============================================================================
  doc.addPage();
  y = 18;
  y = drawSectionHeading(
    doc,
    `06. 2x2 Risk Assessment Matrix - Risk Index ${risk.overallScore}/100 (${risk.riskTier})`,
    y,
    margin,
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(...SLATE_700);
  doc.text(
    `Y-axis: Impact (High top -> Low bottom)  |  X-axis: Probability (Low left -> High right)  |  Critical High x High: ${risk.countsByQuadrant['high-impact-high-prob']}`,
    margin,
    y,
  );
  y += 5;

  const quadSpecs: Array<{
    id: RiskQuadrant;
    title: string;
    col: number;
    row: number;
    headerFill: [number, number, number];
    borderRgb: [number, number, number];
    titleRgb: [number, number, number];
  }> = [
    {
      id: 'high-impact-low-prob',
      title: 'High Impact | Low Probability',
      col: 0,
      row: 0,
      headerFill: AMBER_50,
      borderRgb: [253, 230, 138],
      titleRgb: AMBER_700,
    },
    {
      id: 'high-impact-high-prob',
      title: 'High Impact | High Probability (Critical)',
      col: 1,
      row: 0,
      headerFill: RED_50,
      borderRgb: [254, 202, 202],
      titleRgb: RED_700,
    },
    {
      id: 'low-impact-low-prob',
      title: 'Low Impact | Low Probability',
      col: 0,
      row: 1,
      headerFill: EMERALD_50,
      borderRgb: [167, 243, 208],
      titleRgb: EMERALD_800,
    },
    {
      id: 'low-impact-high-prob',
      title: 'Low Impact | High Probability',
      col: 1,
      row: 1,
      headerFill: SLATE_50,
      borderRgb: SLATE_200,
      titleRgb: SLATE_700,
    },
  ];

  const qGap = 4;
  const qW = (contentWidth - qGap) / 2;
  const qH = 44;

  quadSpecs.forEach((q) => {
    const qx = margin + q.col * (qW + qGap);
    const qy = y + q.row * (qH + qGap);
    const qItems = risk.items.filter((it) => it.quadrant === q.id);

    doc.setFillColor(...WHITE);
    doc.setDrawColor(...q.borderRgb);
    doc.setLineWidth(0.35);
    doc.roundedRect(qx, qy, qW, qH, 1.5, 1.5, 'FD');

    doc.setFillColor(...q.headerFill);
    doc.rect(qx, qy, qW, 7.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...q.titleRgb);
    doc.text(`${q.title} (${qItems.length})`, qx + 2.5, qy + 5);

    if (qItems.length === 0) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(7.2);
      doc.setTextColor(...SLATE_500);
      doc.text('No corridor risks in this quadrant.', qx + qW / 2, qy + 24, { align: 'center' });
    } else {
      let itemY = qy + 11.5;
      qItems.slice(0, 4).forEach((it) => {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7);
        doc.setTextColor(...SLATE_900);
        const lineText = asciiSafe(`[${it.category}] ${it.title}`);
        const truncated = doc.splitTextToSize(lineText, qW - 5)[0] || '';
        doc.text(truncated, qx + 2.5, itemY);

        doc.setFont('courier', 'normal');
        doc.setFontSize(6.2);
        doc.setTextColor(...SLATE_500);
        doc.text(asciiSafe(`${it.source.file} L${it.source.line}`), qx + 2.5, itemY + 3.1);
        itemY += 7.4;
      });
      if (qItems.length > 4) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.5);
        doc.setTextColor(...SLATE_500);
        doc.text(`+ ${qItems.length - 4} more in Risk Register below`, qx + 2.5, qy + qH - 2.5);
      }
    }
  });

  y += qH * 2 + qGap + 8;
  y = drawSectionHeading(doc, '07. Route Risk Register & Mitigation Actions', y, margin);

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: {
      fontSize: 7.4,
      cellPadding: 2.2,
      textColor: SLATE_900,
      lineColor: SLATE_200,
      lineWidth: 0.2,
    },
    headStyles: { fillColor: SLATE_900, textColor: WHITE, fontStyle: 'bold', fontSize: 7.4 },
    head: [['Category', 'Risk Factor', 'Level', 'Mitigation Action', 'Source']],
    body: risk.items.map((it) => [
      it.category,
      asciiSafe(it.title),
      it.quadrant === 'high-impact-high-prob'
        ? 'High x High'
        : it.impact === 'high'
          ? 'High x Low'
          : it.probability === 'high'
            ? 'Low x High'
            : 'Low x Low',
      asciiSafe(it.mitigation),
      asciiSafe(`${it.source.file} L${it.source.line}`),
    ]),
  });

  // ============================================================================
  // PAGE 4: Verify-First Automated Dossier Audit & Counsel Sign-Offs
  // ============================================================================
  doc.addPage();
  y = 18;
  y = drawSectionHeading(
    doc,
    `08. "Verify First" Dossier Audit & Counsel Sign-Offs (${brief.verifyFlags.length} flags)`,
    y,
    margin,
  );

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: {
      fontSize: 7.3,
      cellPadding: 2.2,
      textColor: SLATE_900,
      lineColor: SLATE_200,
      lineWidth: 0.2,
    },
    headStyles: { fillColor: RED_700, textColor: WHITE, fontStyle: 'bold', fontSize: 7.3 },
    head: [['Severity', 'Discrepancy & Counsel Action', 'Status', 'Source']],
    body: brief.verifyFlags.slice(0, 18).map((f) => {
      const state = options.verifiedFlags?.[f.id];
      const statusText = state?.verified
        ? `Verified${state.note ? `: ${state.note}` : ''}`
        : 'Pending review';
      return [
        f.severity.toUpperCase(),
        asciiSafe(`${f.title}\nAction: ${f.recommendation}`),
        asciiSafe(statusText),
        asciiSafe(`${f.source.file} L${f.source.line}`),
      ];
    }),
  });

  const digestPayload = JSON.stringify({
    route: `${brief.home.id}->${brief.target.id}`,
    sector: brief.sector,
    regulators: brief.regulators.map((r) => [r.role, r.homeName, r.targetName]),
    taxes: [brief.taxes.corporateTax.targetRaw, brief.taxes.vat.targetRaw],
    flags: brief.verifyFlags.map((f) => [f.id, Boolean(options.verifiedFlags?.[f.id]?.verified)]),
    aiSummary: options.aiSummary ?? null,
  });
  const briefSha256 = sha256Hex(digestPayload);
  const verifiedFlagCount = brief.verifyFlags.filter((f) => options.verifiedFlags?.[f.id]?.verified).length;
  const lastTableY = (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable?.finalY ?? y;
  if (lastTableY < pageHeight - 28) {
    doc.setFillColor(...SLATE_50);
    doc.setDrawColor(...SLATE_200);
    doc.roundedRect(margin, lastTableY + 6, contentWidth, 13, 1.2, 1.2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(...SLATE_900);
    doc.text(
      `Artifact Integrity Stamp | Verify-First Sign-Offs: ${verifiedFlagCount}/${brief.verifyFlags.length}`,
      margin + 3,
      lastTableY + 11,
    );
    doc.setFont('courier', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(...SLATE_700);
    doc.text(`SHA-256: ${briefSha256}`, margin + 3, lastTableY + 16);
  }

  // Apply consistent footer + page numbers across all pages
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(...SLATE_200);
    doc.setLineWidth(0.2);
    doc.line(margin, pageHeight - 12, pageWidth - margin, pageHeight - 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...SLATE_500);
    doc.text(
      asciiSafe(
        `Planning reference only - verify with named authorities | SHA-256: ${briefSha256.slice(0, 16)}...`,
      ),
      margin,
      pageHeight - 7.5,
    );
    doc.text(`Page ${p} of ${pageCount}`, pageWidth - margin, pageHeight - 7.5, { align: 'right' });
  }

  const slugSector = brief.sector.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const fileName = `launch-brief-${brief.home.id}-to-${brief.target.id}-${slugSector}.pdf`;

  if (options.download !== false) {
    doc.save(fileName);
  }

  return { doc, fileName, pageCount };
}
