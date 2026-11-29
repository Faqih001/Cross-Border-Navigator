import { cleanAuthorityName } from './launchBrief';
import { LaunchBrief, SourceRef } from './types';

export interface TimelineMilestone {
  id: string;
  title: string;
  category: 'Entity & Legal' | 'Central Bank & Tax' | 'Data Protection' | 'Sector & Border';
  authority: string;
  startWeek: number;
  durationWeeks: number;
  endWeek: number;
  dependency: string;
  parallelizable: boolean;
  notes: string;
  source: SourceRef;
}

export interface RegulatoryTimelineResult {
  totalWeeks: number;
  criticalPathLabel: string;
  milestones: TimelineMilestone[];
}

export type RiskCategory = 'Regulatory' | 'Tax' | 'Operational';
export type RiskLevel = 'high' | 'low';
export type RiskQuadrant =
  | 'high-impact-high-prob'
  | 'high-impact-low-prob'
  | 'low-impact-high-prob'
  | 'low-impact-low-prob';

export interface RiskItem {
  id: string;
  title: string;
  category: RiskCategory;
  impact: RiskLevel;
  probability: RiskLevel;
  quadrant: RiskQuadrant;
  summary: string;
  mitigation: string;
  source: SourceRef;
}

export interface RiskAssessmentResult {
  overallScore: number;
  riskTier: 'Elevated' | 'Moderate' | 'Contained';
  items: RiskItem[];
  countsByCategory: Record<RiskCategory, number>;
  countsByQuadrant: Record<RiskQuadrant, number>;
}

export function buildRegulatoryTimeline(brief: LaunchBrief): RegulatoryTimelineResult {
  const { home, target, sector, taxes, languages, blocs, compliance, verifyFlags } = brief;
  const milestones: TimelineMilestone[] = [];
  const criticalCount = verifyFlags.filter((f) => f.severity === 'critical').length;
  const dpName = cleanAuthorityName(target.dataProtection.name);
  const nonAuShared = blocs.sharedBlocs.filter((b) => !/african union/i.test(b));

  // 1. Entity & Investment Promotion Registration
  const entityDuration = criticalCount > 0 ? 3 : 2;
  milestones.push({
    id: 'tl-entity-ipa',
    title: `Verify-First Audit & Subsidiary/Branch Registration`,
    category: 'Entity & Legal',
    authority: taxes.investmentAgency.target.value,
    startWeek: 1,
    durationWeeks: entityDuration,
    endWeek: 1 + entityDuration - 1,
    dependency: 'Initial filing prerequisite',
    parallelizable: false,
    notes:
      criticalCount > 0
        ? `Includes 1-week buffer to resolve ${criticalCount} critical dossier flag(s) before filing with ${taxes.investmentAgency.target.value}.`
        : `File incorporation & investment incentive application with ${taxes.investmentAgency.target.value}.`,
    source: taxes.investmentAgency.target.source,
  });

  // 2. Language & Contract Localization
  const langDuration = !languages.differs
    ? 1
    : languages.sharedOfficial.length === 0
      ? 4
      : 2;
  milestones.push({
    id: 'tl-language',
    title: !languages.differs
      ? `Reuse ${languages.sharedOfficial.join('/')} Legal Templates`
      : languages.sharedOfficial.length === 0
        ? `Sworn Legal Translation (${languages.targetOfficial.value.join(', ')})`
        : `Localize Consumer/Field Contracts (${languages.shiftSummary})`,
    category: 'Entity & Legal',
    authority: `Legal Counsel (${target.countryName})`,
    startWeek: 1,
    durationWeeks: langDuration,
    endWeek: langDuration,
    dependency: 'Runs parallel with entity formation',
    parallelizable: true,
    notes: languages.operationalImpact,
    source: languages.targetOfficial.source,
  });

  // 3. Tax & VAT Registration
  const taxStart = 2;
  const taxDuration = 3;
  milestones.push({
    id: 'tl-tax-vat',
    title: `CIT (${taxes.corporateTax.targetRaw}) & VAT (${taxes.vat.targetRaw}) Tax ID Setup`,
    category: 'Central Bank & Tax',
    authority: `${target.countryName} Revenue Authority`,
    startWeek: taxStart,
    durationWeeks: taxDuration,
    endWeek: taxStart + taxDuration - 1,
    dependency: 'After local entity name reservation',
    parallelizable: true,
    notes: `Confirm withholding tax rates (5–15% baseline) & e-invoicing readiness (${taxes.vat.deltaSummary}).`,
    source: taxes.vat.targetSource,
  });

  // 4. Central Bank & FX Settlement Review
  const sameCentralBank = home.centralBank.name === target.centralBank.name;
  const cbStart = 2;
  const cbDuration =
    sector === 'Fintech' ? 8 : sameCentralBank ? 2 : 4;
  milestones.push({
    id: 'tl-central-bank',
    title:
      sector === 'Fintech'
        ? `Central Bank Payment / Lending Licensing (${target.centralBank.name})`
        : `FX Settlement & Capital Repatriation Clearance`,
    category: 'Central Bank & Tax',
    authority: target.centralBank.name,
    startWeek: cbStart,
    durationWeeks: cbDuration,
    endWeek: cbStart + cbDuration - 1,
    dependency:
      sector === 'Fintech'
        ? 'Requires AML/CFT manual & local entity incorporation'
        : 'Runs parallel with corporate bank account onboarding',
    parallelizable: sector !== 'Fintech',
    notes: sameCentralBank
      ? `Shared regional central bank (${target.centralBank.name}) reduces FX friction; verify cross-border passporting.`
      : `Separate central bank jurisdiction (${target.overview.currency.value}); confirm foreign capital & dividend repatriation rules.`,
    source: target.centralBank.source,
  });

  // 5. Data Protection Registration
  const dpNeedsVerify = /verify/i.test(target.dataProtection.rawText);
  const dpSensitiveSector = sector === 'Healthtech' || sector === 'Edtech' || sector === 'Fintech';
  const dpStart = 3;
  const dpDuration = dpNeedsVerify || dpSensitiveSector ? 4 : 3;
  milestones.push({
    id: 'tl-data-protection',
    title: `Data Controller Registration (${dpName})`,
    category: 'Data Protection',
    authority: dpName,
    startWeek: dpStart,
    durationWeeks: dpDuration,
    endWeek: dpStart + dpDuration - 1,
    dependency: 'After PII & cross-border data flow mapping',
    parallelizable: true,
    notes: dpNeedsVerify
      ? `Dossier flags "${target.dataProtection.name}" — confirm operational registrar status & registration thresholds first.`
      : `Register data processing workflows and cross-border transfer safeguards with ${dpName}.`,
    source: target.dataProtection.source,
  });

  // 6+. Target Sector Compliance Steps (from §4)
  compliance.targetSteps.forEach((step, idx) => {
    const lower = step.toLowerCase();
    let duration = 4;
    let start = 3 + (idx % 2);
    if (/eia|environmental|licensing|medicines|pharmacy|board|accreditation/i.test(lower)) {
      duration = 5;
      start = 4;
    } else if (/phytosanitary|standards|customs|export|cross-border/i.test(lower)) {
      duration = 4;
      start = 4 + (idx > 1 ? 1 : 0);
    } else if (/land|lease|aml|consumer|content|ip/i.test(lower)) {
      duration = 3;
      start = 3;
    }

    const cleanStep = step.charAt(0).toUpperCase() + step.slice(1);
    milestones.push({
      id: `tl-sector-${idx}`,
      title: `${sector} Step ${idx + 1}: ${cleanStep}`,
      category: 'Sector & Border',
      authority:
        sector === 'Energy & manufacturing' && idx === 0
          ? target.energySector.regulator
          : sector === 'Fintech' && idx === 0
            ? target.centralBank.name
            : `${target.countryName} Sector Authority (§4)`,
      startWeek: start,
      durationWeeks: duration,
      endWeek: start + duration - 1,
      dependency: 'Requires corporate registration & statutory fee schedule check',
      parallelizable: idx > 0,
      notes:
        /ministry|authority|bureau|board|revenue/i.test(lower)
          ? `Confirm exact statutory agency name & permit fees (template uses generic phrasing in ${target.fileName} §4).`
          : `Parsed directly from ${target.fileName} §4 compliance row.`,
      source: compliance.targetSource,
    });
  });

  // Optional Cross-Border Trade Bloc / Customs Manifest Step
  milestones.push({
    id: 'tl-border-customs',
    title:
      nonAuShared.length > 0
        ? `${nonAuShared.join('/')} Certificate of Origin & Border Clearance`
        : `Third-Country Customs & Import Permit Setup`,
    category: 'Sector & Border',
    authority: `${home.countryName} & ${target.countryName} Customs`,
    startWeek: 5,
    durationWeeks: nonAuShared.length > 0 ? 3 : 4,
    endWeek: nonAuShared.length > 0 ? 7 : 8,
    dependency: 'Final operational readiness before first cross-border delivery',
    parallelizable: true,
    notes:
      nonAuShared.length > 0
        ? `File origin & SPS declarations under shared ${nonAuShared.join(', ')} rules.`
        : `No shared sub-regional trade bloc; expect standard third-country customs duties & permits.`,
    source: blocs.targetBlocs.source,
  });

  const totalWeeks = milestones.reduce((max, m) => Math.max(max, m.endWeek), 1);

  return {
    totalWeeks,
    criticalPathLabel: `Weeks 1–${totalWeeks} estimated end-to-end lead time (${milestones.filter((m) => m.parallelizable).length} parallel tracks)`,
    milestones,
  };
}

function getQuadrant(impact: RiskLevel, probability: RiskLevel): RiskQuadrant {
  if (impact === 'high' && probability === 'high') return 'high-impact-high-prob';
  if (impact === 'high' && probability === 'low') return 'high-impact-low-prob';
  if (impact === 'low' && probability === 'high') return 'low-impact-high-prob';
  return 'low-impact-low-prob';
}

export function buildRiskAssessment(brief: LaunchBrief): RiskAssessmentResult {
  const { home, target, sector, taxes, languages, blocs, verifyFlags } = brief;
  const items: RiskItem[] = [];
  const criticalFlags = verifyFlags.filter((f) => f.severity === 'critical');
  const dpName = cleanAuthorityName(target.dataProtection.name);
  const nonAuShared = blocs.sharedBlocs.filter((b) => !/african union/i.test(b));
  const nonAuHomeOnly = blocs.homeOnlyBlocs.filter((b) => !/african union/i.test(b));
  const nonAuTargetOnly = blocs.targetOnlyBlocs.filter((b) => !/african union/i.test(b));

  // 1. Regulatory: Critical Dossier Contradictions / Template Errors
  if (criticalFlags.length > 0) {
    const primary = criticalFlags[0];
    items.push({
      id: 'risk-dossier-contradiction',
      title: `Dossier Template Contradictions (${criticalFlags.length} critical flags)`,
      category: 'Regulatory',
      impact: 'high',
      probability: 'high',
      quadrant: getQuadrant('high', 'high'),
      summary: `Automated audit detected ${criticalFlags.length} critical contradictions (e.g., "${primary.title}"). Filing with the wrong authority delays licensing.`,
      mitigation: primary.recommendation,
      source: primary.source,
    });
  }

  // 2. Regulatory: Sector Statutory Authority Specificity & Licensing
  const unnamedFlag = verifyFlags.find(
    (f) => f.category === 'incomplete-agency' && f.sectorScope === sector,
  );
  if (unnamedFlag) {
    items.push({
      id: 'risk-sector-agency-placeholder',
      title: `Unnamed Statutory ${sector} Agency & Permit Fees`,
      category: 'Regulatory',
      impact: 'high',
      probability: 'high',
      quadrant: getQuadrant('high', 'high'),
      summary: `${target.fileName} §4 lists generic phrasing (${brief.compliance.targetRegulator}) without statutory permit classes, timelines, or fee schedules.`,
      mitigation: `Confirm the exact statutory agency and fee schedule via ${taxes.investmentAgency.target.value} or local counsel before filing.`,
      source: unnamedFlag.source,
    });
  } else {
    items.push({
      id: 'risk-sector-licensing',
      title: `${sector} Statutory Licensing (${brief.compliance.targetRegulator})`,
      category: 'Regulatory',
      impact: 'high',
      probability: 'low',
      quadrant: getQuadrant('high', 'low'),
      summary: `Primary ${sector} regulator is identified (${brief.compliance.targetRegulator}), though approval timelines still depend on complete local filings.`,
      mitigation: `Submit complete technical, AML/EIA, or product documentation early in Weeks 3–4.`,
      source: brief.compliance.targetSource,
    });
  }

  // 3. Regulatory: Data Protection Status & Sensitive Data Thresholds
  const dpVerifyFlag = verifyFlags.find(
    (f) => f.category === 'verify-marker' && f.fileName === target.fileName && /data protection/i.test(f.title),
  );
  const dpProb: RiskLevel =
    dpVerifyFlag || sector === 'Edtech' || sector === 'Healthtech' || sector === 'Fintech'
      ? 'high'
      : 'low';
  items.push({
    id: 'risk-data-protection',
    title: `Data Protection Registration & Cross-Border PII (${dpName})`,
    category: 'Regulatory',
    impact: dpVerifyFlag || sector === 'Healthtech' || sector === 'Edtech' ? 'high' : 'low',
    probability: dpProb,
    quadrant: getQuadrant(
      dpVerifyFlag || sector === 'Healthtech' || sector === 'Edtech' ? 'high' : 'low',
      dpProb,
    ),
    summary: dpVerifyFlag
      ? `${target.fileName} §2 flags "${target.dataProtection.name}" as requiring confirmation of operational status and registration thresholds.`
      : `Cross-border transfer of customer/user PII into ${target.countryName} requires ${dpName} compliance and encryption audit trails.`,
    mitigation: `Verify registration thresholds with ${dpName}, encrypt PII at rest/transit, and document breach-notification SOPs.`,
    source: target.dataProtection.source,
  });

  // 4. Tax: Withholding Tax (5-15%) & Digital-Service Tax Ambiguity
  items.push({
    id: 'risk-tax-wht-dst',
    title: `Unverified WHT (5–15%) & Digital-Service Tax Exposure`,
    category: 'Tax',
    impact: 'high',
    probability: 'high',
    quadrant: getQuadrant('high', 'high'),
    summary: `${target.fileName} §5 cites generic "5–15% verify per treaty" withholding tax and "digital-service taxes where enacted", threatening intercompany repatriation margins.`,
    mitigation: `Verify bilateral Double Taxation Agreement (DTA) rates between ${home.countryName} and ${target.countryName} and document transfer pricing.`,
    source: taxes.considerations.target.source,
  });

  // 5. Tax: Headline CIT / VAT Rate Divergence & Special Regime Note
  const citDeltaAbs = Math.abs(taxes.corporateTax.deltaPp ?? 0);
  const vatDeltaAbs = Math.abs(taxes.vat.deltaPp ?? 0);
  const hasTaxNote = Boolean(taxes.corporateTax.targetNote || taxes.vat.targetNote);
  const taxDiffImpact: RiskLevel = citDeltaAbs >= 3 || vatDeltaAbs >= 3 || hasTaxNote ? 'high' : 'low';
  const taxDiffProb: RiskLevel = citDeltaAbs > 0 || vatDeltaAbs > 0 || hasTaxNote ? 'high' : 'low';
  items.push({
    id: 'risk-tax-rate-delta',
    title: `CIT (${taxes.corporateTax.targetRaw}) & VAT (${taxes.vat.targetRaw}) Variance`,
    category: 'Tax',
    impact: taxDiffImpact,
    probability: taxDiffProb,
    quadrant: getQuadrant(taxDiffImpact, taxDiffProb),
    summary: `${taxes.corporateTax.deltaSummary}; VAT ${taxes.vat.deltaSummary}.${taxes.corporateTax.targetNote ? ` Target dossier notes special rate (${taxes.corporateTax.targetNote}).` : ''}`,
    mitigation: `Configure ERP tax tables for ${target.countryName} rates and confirm eligibility for ${taxes.investmentAgency.target.value} incentives.`,
    source: taxes.vat.targetSource,
  });

  // 6. Tax: Currency & FX Repatriation Exposure
  const sameCurrency =
    home.overview.currency.value.toLowerCase() === target.overview.currency.value.toLowerCase();
  const sameCentralBank = home.centralBank.name === target.centralBank.name;
  items.push({
    id: 'risk-fx-currency',
    title: sameCurrency
      ? `Shared Currency (${target.overview.currency.value}) — Low FX Volatility`
      : `FX Volatility & Repatriation (${home.overview.currency.value} → ${target.overview.currency.value})`,
    category: 'Tax',
    impact: sameCurrency ? 'low' : 'high',
    probability: sameCentralBank ? 'low' : 'high',
    quadrant: getQuadrant(sameCurrency ? 'low' : 'high', sameCentralBank ? 'low' : 'high'),
    summary: sameCurrency
      ? `Both markets share ${target.overview.currency.value} under ${target.centralBank.name}, minimizing currency conversion drag.`
      : `Operating in ${target.overview.currency.value} under ${target.centralBank.name} introduces FX conversion risk and central-bank repatriation approvals.`,
    mitigation: sameCurrency
      ? `Confirm cross-border settlement reporting with ${target.centralBank.name}.`
      : `Open local multi-currency settlement accounts and verify ${target.centralBank.name} repatriation documentation early.`,
    source: target.centralBank.source,
  });

  // 7. Operational: Regional Trade Bloc & Customs Corridor Alignment
  const noSharedSubBloc = nonAuShared.length === 0;
  const overlappingSplit = nonAuHomeOnly.length > 0 && nonAuTargetOnly.length > 0 && nonAuShared.length > 0;
  const blocImpact: RiskLevel = noSharedSubBloc || overlappingSplit ? 'high' : 'low';
  const blocProb: RiskLevel = noSharedSubBloc ? 'high' : overlappingSplit ? 'high' : 'low';
  items.push({
    id: 'risk-bloc-corridor',
    title: noSharedSubBloc
      ? `No Shared Sub-Regional Trade Bloc (${blocs.homeBlocs.value.join('/')} vs ${blocs.targetBlocs.value.join('/')})`
      : overlappingSplit
        ? `Overlapping Bloc Split (${nonAuHomeOnly.join('/')} → ${nonAuTargetOnly.join('/')}; shared ${nonAuShared.join('/')})`
        : `Shared ${nonAuShared.join('/')} Trade Corridor Alignment`,
    category: 'Operational',
    impact: blocImpact,
    probability: blocProb,
    quadrant: getQuadrant(blocImpact, blocProb),
    summary: noSharedSubBloc
      ? `Only AU umbrella is shared; expect standard third-country tariffs, import permits, and zero mutual regulatory recognition.`
      : overlappingSplit
        ? `${home.countryName} permits under ${nonAuHomeOnly.join('/')} stop at the border; shipments must clear via ${nonAuShared.join('/')} origin rules.`
        : `Both markets belong to ${nonAuShared.join(', ')}, enabling shared customs & recognition protocols.`,
    mitigation: noSharedSubBloc
      ? `Budget full import tariffs and incorporate a local ${target.countryName} subsidiary for onshore operations.`
      : `Anchor customs manifests and SPS certificates strictly under ${nonAuShared.join('/')} rules of origin.`,
    source: blocs.targetBlocs.source,
  });

  // 8. Operational: Official & Spoken Language Shift
  const completeShift = languages.differs && languages.sharedOfficial.length === 0;
  const partialShift = languages.differs && languages.sharedOfficial.length > 0;
  items.push({
    id: 'risk-language-ops',
    title: completeShift
      ? `Complete Official Language Shift (${languages.homeOfficial.value.join(', ')} → ${languages.targetOfficial.value.join(', ')})`
      : partialShift
        ? `Official Language Narrowing (${languages.shiftSummary})`
        : `Shared Official Language (${languages.sharedOfficial.join(', ')})`,
    category: 'Operational',
    impact: completeShift ? 'high' : 'low',
    probability: languages.differs ? 'high' : 'low',
    quadrant: getQuadrant(completeShift ? 'high' : 'low', languages.differs ? 'high' : 'low'),
    summary: languages.operationalImpact,
    mitigation: completeShift
      ? `Retain sworn legal translators for all corporate filings, regulator correspondence, and customer contracts.`
      : partialShift
        ? `Reuse ${languages.sharedOfficial.join('/')} commercial agreements while adapting consumer/field copy for local adoption.`
        : `Reuse existing ${languages.sharedOfficial.join('/')} contracts and compliance SOPs with minor local legal review.`,
    source: languages.targetOfficial.source,
  });

  const countsByCategory: Record<RiskCategory, number> = {
    Regulatory: 0,
    Tax: 0,
    Operational: 0,
  };
  const countsByQuadrant: Record<RiskQuadrant, number> = {
    'high-impact-high-prob': 0,
    'high-impact-low-prob': 0,
    'low-impact-high-prob': 0,
    'low-impact-low-prob': 0,
  };

  let weightedPoints = 0;
  for (const item of items) {
    countsByCategory[item.category] += 1;
    countsByQuadrant[item.quadrant] += 1;
    if (item.quadrant === 'high-impact-high-prob') weightedPoints += 16;
    else if (item.quadrant === 'high-impact-low-prob') weightedPoints += 10;
    else if (item.quadrant === 'low-impact-high-prob') weightedPoints += 8;
    else weightedPoints += 3;
  }

  const overallScore = Math.min(100, Math.round((weightedPoints / (items.length * 16)) * 100));
  const riskTier: RiskAssessmentResult['riskTier'] =
    overallScore >= 65 ? 'Elevated' : overallScore >= 40 ? 'Moderate' : 'Contained';

  return {
    overallScore,
    riskTier,
    items,
    countsByCategory,
    countsByQuadrant,
  };
}

export type ComplianceGapDifficulty = 'High' | 'Moderate' | 'Low';
export type ComplianceGapDurationBucket = 'fast' | 'medium' | 'extended';

export interface ComplianceGapItem {
  id: string;
  title: string;
  category: RiskCategory;
  authority: string;
  difficulty: ComplianceGapDifficulty;
  durationBucket: ComplianceGapDurationBucket;
  durationWeeks: number;
  startWeek: number;
  endWeek: number;
  timelineRiskScore: number;
  priorityRank: number;
  bottleneckLevel: 'Critical Bottleneck' | 'Elevated Delay' | 'Moderate Friction' | 'Low Friction';
  gapReason: string;
  priorityAction: string;
  source: SourceRef;
}

export interface ComplianceGapHeatmapResult {
  items: ComplianceGapItem[];
  matrixCounts: Record<ComplianceGapDifficulty, Record<ComplianceGapDurationBucket, number>>;
  topBottlenecks: ComplianceGapItem[];
  averageTimelineRisk: number;
  criticalBottleneckCount: number;
}

function getDurationBucket(durationWeeks: number): ComplianceGapDurationBucket {
  if (durationWeeks <= 2) return 'fast';
  if (durationWeeks <= 4) return 'medium';
  return 'extended';
}

function getBottleneckLevel(
  difficulty: ComplianceGapDifficulty,
  bucket: ComplianceGapDurationBucket,
): ComplianceGapItem['bottleneckLevel'] {
  if (
    (difficulty === 'High' && (bucket === 'extended' || bucket === 'medium')) ||
    (difficulty === 'Moderate' && bucket === 'extended')
  ) {
    return 'Critical Bottleneck';
  }
  if (
    (difficulty === 'High' && bucket === 'fast') ||
    (difficulty === 'Moderate' && bucket === 'medium') ||
    (difficulty === 'Low' && bucket === 'extended')
  ) {
    return 'Elevated Delay';
  }
  if (difficulty === 'Moderate' || bucket === 'medium') {
    return 'Moderate Friction';
  }
  return 'Low Friction';
}

export function buildComplianceGapHeatmap(brief: LaunchBrief): ComplianceGapHeatmapResult {
  const timeline = buildRegulatoryTimeline(brief);
  const { home, target, sector, taxes, languages, blocs, verifyFlags } = brief;

  const criticalCount = verifyFlags.filter((f) => f.severity === 'critical').length;
  const unnamedSectorFlag = verifyFlags.find(
    (f) => f.category === 'incomplete-agency' && f.sectorScope === sector,
  );
  const dpVerifyFlag = verifyFlags.some(
    (f) =>
      f.category === 'verify-marker' &&
      f.fileName === target.fileName &&
      /data protection/i.test(f.title),
  );
  const sameCentralBank = home.centralBank.name === target.centralBank.name;
  const nonAuShared = blocs.sharedBlocs.filter((b) => !/african union/i.test(b));
  const nonAuHomeOnly = blocs.homeOnlyBlocs.filter((b) => !/african union/i.test(b));
  const nonAuTargetOnly = blocs.targetOnlyBlocs.filter((b) => !/african union/i.test(b));

  const rawItems: Omit<ComplianceGapItem, 'priorityRank'>[] = timeline.milestones.map((m) => {
    let category: RiskCategory = 'Regulatory';
    let difficulty: ComplianceGapDifficulty = 'Moderate';
    let gapReason = m.notes;
    let priorityAction = `Prepare ${m.authority} dossier package ahead of Week ${m.startWeek}.`;
    let extraWeight = m.parallelizable ? 0 : 8;

    if (m.id === 'tl-entity-ipa') {
      category = 'Regulatory';
      difficulty = criticalCount > 0 ? 'High' : 'Moderate';
      if (criticalCount > 0) extraWeight += 6;
      priorityAction =
        criticalCount > 0
          ? `Resolve ${criticalCount} critical Verify-First contradiction(s) before filing incorporation with ${taxes.investmentAgency.target.value}.`
          : `Submit incorporation and investor certificate package to ${taxes.investmentAgency.target.value}.`;
    } else if (m.id === 'tl-language') {
      category = 'Operational';
      const completeShift = languages.differs && languages.sharedOfficial.length === 0;
      difficulty = completeShift ? 'High' : languages.differs ? 'Moderate' : 'Low';
      gapReason = completeShift
        ? `No shared official language (${languages.shiftSummary}); statutory filings and contracts require certified translation.`
        : languages.operationalImpact;
      priorityAction = completeShift
        ? `Engage sworn legal translators in ${target.countryName} during Week 1 to avoid downstream licensing rejection.`
        : languages.differs
          ? `Adapt customer-facing & field operational docs (${languages.shiftSummary}) while reusing shared official contracts.`
          : `Reuse existing ${languages.sharedOfficial.join('/')} agreements with minimal local counsel adaptation.`;
    } else if (m.id === 'tl-tax-vat') {
      category = 'Tax';
      const citDeltaAbs = Math.abs(taxes.corporateTax.deltaPp ?? 0);
      const vatDeltaAbs = Math.abs(taxes.vat.deltaPp ?? 0);
      difficulty =
        citDeltaAbs >= 5 || vatDeltaAbs >= 4 || Boolean(taxes.corporateTax.targetNote)
          ? 'High'
          : 'Moderate';
      gapReason = `CIT ${taxes.corporateTax.deltaSummary}; VAT ${taxes.vat.deltaSummary}. WHT (5–15%) & e-invoicing rules require confirmation.`;
      priorityAction = `Confirm bilateral DTA withholding tax rates and configure ERP VAT (${taxes.vat.targetRaw}) compliance.`;
    } else if (m.id === 'tl-central-bank') {
      category = sector === 'Fintech' ? 'Regulatory' : 'Tax';
      if (sector === 'Fintech') {
        difficulty = 'High';
        extraWeight += 10;
        gapReason = `${target.centralBank.name} payment/lending licensing requires full AML/CFT controls, local governance, and capital thresholds.`;
        priorityAction = `Initiate pre-application engagement with ${target.centralBank.name} immediately alongside entity setup.`;
      } else {
        difficulty = sameCentralBank ? 'Low' : 'Moderate';
        priorityAction = sameCentralBank
          ? `Verify shared ${target.centralBank.name} settlement reporting with your commercial bank.`
          : `Open onshore multi-currency accounts and document capital repatriation approvals with ${target.centralBank.name}.`;
      }
    } else if (m.id === 'tl-data-protection') {
      category = 'Regulatory';
      const sensitive = sector === 'Fintech' || sector === 'Healthtech' || sector === 'Edtech';
      difficulty = dpVerifyFlag || sensitive ? 'High' : 'Moderate';
      if (dpVerifyFlag) extraWeight += 6;
      priorityAction = dpVerifyFlag
        ? `Verify operational registrar status and cross-border PII transfer rules with ${cleanAuthorityName(target.dataProtection.name)} before launch.`
        : `Submit data controller registration and PII cross-border transfer safeguards to ${cleanAuthorityName(target.dataProtection.name)}.`;
    } else if (m.id === 'tl-border-customs') {
      category = 'Operational';
      const noSubBloc = nonAuShared.length === 0;
      const splitBloc = nonAuHomeOnly.length > 0 && nonAuTargetOnly.length > 0 && nonAuShared.length > 0;
      difficulty = noSubBloc ? 'High' : splitBloc ? 'Moderate' : 'Low';
      priorityAction = noSubBloc
        ? `Establish onshore customs broker relationships and third-country import tariffs for ${target.countryName}.`
        : `Prepare ${nonAuShared.join('/')} Certificates of Origin and SPS clearances prior to first shipment.`;
    } else {
      // Sector §4 compliance steps
      category = 'Regulatory';
      const genericAgencyInStep = /ministry|authority|bureau|board|revenue/i.test(m.title);
      const heavyLicenseStep = /eia|environmental|licensing|medicines|pharmacy|board|accreditation/i.test(
        m.title,
      );
      if ((unnamedSectorFlag && genericAgencyInStep) || heavyLicenseStep) {
        difficulty = 'High';
        if (unnamedSectorFlag) extraWeight += 8;
      } else if (m.durationWeeks >= 4) {
        difficulty = 'Moderate';
      } else {
        difficulty = 'Low';
      }
      priorityAction = genericAgencyInStep
        ? `Verify exact statutory authority name, permit class, and official fee schedule in ${target.countryName} before filing.`
        : `Assign an internal compliance owner to submit ${m.title} documentation by Week ${m.startWeek}.`;
    }

    const durationBucket = getDurationBucket(m.durationWeeks);
    const diffWeight = difficulty === 'High' ? 3 : difficulty === 'Moderate' ? 2 : 1;
    const durWeight = durationBucket === 'extended' ? 3 : durationBucket === 'medium' ? 2 : 1;
    const baseScore = diffWeight * 16 + durWeight * 12 + extraWeight;
    const timelineRiskScore = Math.max(14, Math.min(98, baseScore));

    return {
      id: `gap-${m.id}`,
      title: m.title,
      category,
      authority: m.authority,
      difficulty,
      durationBucket,
      durationWeeks: m.durationWeeks,
      startWeek: m.startWeek,
      endWeek: m.endWeek,
      timelineRiskScore,
      bottleneckLevel: getBottleneckLevel(difficulty, durationBucket),
      gapReason,
      priorityAction,
      source: m.source,
    };
  });

  const sorted = [...rawItems].sort(
    (a, b) =>
      b.timelineRiskScore - a.timelineRiskScore ||
      b.durationWeeks - a.durationWeeks ||
      a.title.localeCompare(b.title),
  );

  const items: ComplianceGapItem[] = sorted.map((item, idx) => ({
    ...item,
    priorityRank: idx + 1,
  }));

  const matrixCounts: Record<ComplianceGapDifficulty, Record<ComplianceGapDurationBucket, number>> = {
    High: { fast: 0, medium: 0, extended: 0 },
    Moderate: { fast: 0, medium: 0, extended: 0 },
    Low: { fast: 0, medium: 0, extended: 0 },
  };

  let sumScore = 0;
  let criticalBottleneckCount = 0;
  for (const item of items) {
    matrixCounts[item.difficulty][item.durationBucket] += 1;
    sumScore += item.timelineRiskScore;
    if (item.bottleneckLevel === 'Critical Bottleneck') {
      criticalBottleneckCount += 1;
    }
  }

  return {
    items,
    matrixCounts,
    topBottlenecks: items.slice(0, 3),
    averageTimelineRisk: items.length > 0 ? Math.round(sumScore / items.length) : 0,
    criticalBottleneckCount,
  };
}

