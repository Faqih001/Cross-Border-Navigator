import { useMemo, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Flame,
  Scale,
  Settings2,
  ShieldAlert,
} from 'lucide-react';
import {
  buildComplianceGapHeatmap,
  buildRiskAssessment,
  ComplianceGapDifficulty,
  ComplianceGapDurationBucket,
  ComplianceGapItem,
  RiskCategory,
  RiskItem,
  RiskQuadrant,
} from '../lib/riskAndTimeline';
import { LaunchBrief, SourceRef } from '../lib/types';
import { SourceTag } from './SourceTag';
import { BTN_FILTER } from './uiButton';

interface RiskAssessmentViewProps {
  brief: LaunchBrief;
  onInspectSource: (source: SourceRef) => void;
}

type CategoryFilter = 'All' | RiskCategory;

interface QuadrantConfig {
  id: RiskQuadrant;
  title: string;
  axisTag: string;
  actionHint: string;
  containerClass: string;
  headerClass: string;
  badgeClass: string;
}

const QUADRANTS: QuadrantConfig[] = [
  {
    id: 'high-impact-low-prob',
    title: 'High Impact · Low Probability',
    axisTag: 'Strategic Contingency',
    actionHint: 'Monitor statutory SLA & prepare backup filing package',
    containerClass: 'border-amber-200 bg-amber-50/20',
    headerClass: 'border-b border-amber-200/80 bg-amber-50/70',
    badgeClass: 'text-amber-900',
  },
  {
    id: 'high-impact-high-prob',
    title: 'High Impact · High Probability',
    axisTag: 'Critical Priority',
    actionHint: 'Mitigate & verify with authority before legal commitment',
    containerClass: 'border-red-200 bg-red-50/25',
    headerClass: 'border-b border-red-200/80 bg-red-50/80',
    badgeClass: 'text-red-900',
  },
  {
    id: 'low-impact-low-prob',
    title: 'Low Impact · Low Probability',
    axisTag: 'Routine Baseline',
    actionHint: 'Track as standard launch checklist item',
    containerClass: 'border-emerald-200 bg-emerald-50/20',
    headerClass: 'border-b border-emerald-200/80 bg-emerald-50/60',
    badgeClass: 'text-emerald-900',
  },
  {
    id: 'low-impact-high-prob',
    title: 'Low Impact · High Probability',
    axisTag: 'Operational Friction',
    actionHint: 'Standardize in contracts, ERP & local workflows',
    containerClass: 'border-slate-200 bg-slate-50/40',
    headerClass: 'border-b border-slate-200 bg-slate-100/70',
    badgeClass: 'text-slate-800',
  },
];

const DIFFICULTY_ROWS: {
  key: ComplianceGapDifficulty;
  label: string;
  hint: string;
}[] = [
  { key: 'High', label: 'High Difficulty', hint: 'Critical flags, licensing or unnamed authority' },
  { key: 'Moderate', label: 'Moderate Difficulty', hint: 'Standard statutory filings & FX/tax setup' },
  { key: 'Low', label: 'Low Difficulty', hint: 'Shared language, bloc or central bank rules' },
];

const DURATION_COLS: {
  key: ComplianceGapDurationBucket;
  label: string;
  rangeLabel: string;
}[] = [
  { key: 'fast', label: 'Fast Track', rangeLabel: '1–2 weeks' },
  { key: 'medium', label: 'Standard Lead', rangeLabel: '3–4 weeks' },
  { key: 'extended', label: 'Extended Bottleneck', rangeLabel: '5+ weeks' },
];

function getHeatmapCellStyle(
  difficulty: ComplianceGapDifficulty,
  bucket: ComplianceGapDurationBucket,
): {
  levelLabel: ComplianceGapItem['bottleneckLevel'];
  cellClass: string;
  headerTextClass: string;
  scoreTextClass: string;
} {
  if (difficulty === 'High' && bucket === 'extended') {
    return {
      levelLabel: 'Critical Bottleneck',
      cellClass: 'bg-red-100/75 border-red-300',
      headerTextClass: 'text-red-900',
      scoreTextClass: 'text-red-800',
    };
  }
  if (
    (difficulty === 'High' && bucket === 'medium') ||
    (difficulty === 'Moderate' && bucket === 'extended')
  ) {
    return {
      levelLabel: 'Critical Bottleneck',
      cellClass: 'bg-red-50/90 border-red-200',
      headerTextClass: 'text-red-900',
      scoreTextClass: 'text-red-700',
    };
  }
  if (
    (difficulty === 'High' && bucket === 'fast') ||
    (difficulty === 'Moderate' && bucket === 'medium') ||
    (difficulty === 'Low' && bucket === 'extended')
  ) {
    return {
      levelLabel: 'Elevated Delay',
      cellClass: 'bg-amber-50/85 border-amber-200',
      headerTextClass: 'text-amber-900',
      scoreTextClass: 'text-amber-800',
    };
  }
  if (difficulty === 'Moderate' || bucket === 'medium') {
    return {
      levelLabel: 'Moderate Friction',
      cellClass: 'bg-slate-50/90 border-slate-200',
      headerTextClass: 'text-slate-800',
      scoreTextClass: 'text-slate-700',
    };
  }
  return {
    levelLabel: 'Low Friction',
    cellClass: 'bg-emerald-50/75 border-emerald-200',
    headerTextClass: 'text-emerald-900',
    scoreTextClass: 'text-emerald-800',
  };
}

function CategoryIcon({ category }: { category: RiskCategory }) {
  if (category === 'Regulatory') {
    return <ShieldAlert className="w-3.5 h-3.5 text-red-700 shrink-0" aria-hidden="true" />;
  }
  if (category === 'Tax') {
    return <Scale className="w-3.5 h-3.5 text-amber-700 shrink-0" aria-hidden="true" />;
  }
  return <Settings2 className="w-3.5 h-3.5 text-emerald-800 shrink-0" aria-hidden="true" />;
}

export function RiskAssessmentView({ brief, onInspectSource }: RiskAssessmentViewProps) {
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('All');
  const [selectedRiskId, setSelectedRiskId] = useState<string | null>(null);
  const [bottleneckOnly, setBottleneckOnly] = useState(false);
  const [selectedGapId, setSelectedGapId] = useState<string | null>(null);

  const assessment = useMemo(() => buildRiskAssessment(brief), [brief]);
  const heatmap = useMemo(() => buildComplianceGapHeatmap(brief), [brief]);

  const visibleItems = assessment.items.filter(
    (item) => categoryFilter === 'All' || item.category === categoryFilter,
  );

  const visibleGapItems = heatmap.items.filter((item) => {
    const matchesCategory = categoryFilter === 'All' || item.category === categoryFilter;
    const matchesBottleneck =
      !bottleneckOnly ||
      item.bottleneckLevel === 'Critical Bottleneck' ||
      item.bottleneckLevel === 'Elevated Delay';
    return matchesCategory && matchesBottleneck;
  });

  const selectedRisk: RiskItem | null =
    visibleItems.find((item) => item.id === selectedRiskId) || visibleItems[0] || null;

  const selectedGap: ComplianceGapItem | null =
    visibleGapItems.find((item) => item.id === selectedGapId) || visibleGapItems[0] || null;

  return (
    <div className="space-y-6">
      {/* Header & Summary Strip */}
      <section
        aria-labelledby="heading-risk-assessment"
        className="bg-white border border-slate-200 rounded-xl overflow-hidden"
      >
        <div className="px-4 sm:px-6 py-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <Activity className="w-4 h-4 text-emerald-800 shrink-0" aria-hidden="true" />
              <h2 id="heading-risk-assessment" className="text-base font-semibold text-slate-900">
                Cross-Border Risk Assessment — {brief.home.countryName} → {brief.target.countryName} ({brief.sector})
              </h2>
            </div>
            <p className="text-xs text-slate-600">
              2×2 Impact vs. Probability matrix and Compliance Gap Heatmap generated live from {brief.home.fileName} &amp; {brief.target.fileName}
            </p>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto sm:flex-wrap pb-0.5 sm:pb-0">
            {(['All', 'Regulatory', 'Tax', 'Operational'] as const).map((cat) => {
              const count =
                cat === 'All'
                  ? assessment.items.length
                  : assessment.countsByCategory[cat];
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`${BTN_FILTER} ${
                    categoryFilter === cat
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-white hover:text-slate-900'
                  }`}
                >
                  {cat} ({count})
                </button>
              );
            })}
          </div>
        </div>

        {/* 4 Summary Metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-slate-200 text-sm">
          <div className="bg-white p-4 sm:p-5 space-y-1">
            <p className="text-xs font-medium text-slate-500">Corridor Risk Index</p>
            <p className="font-mono tabular-nums text-xl font-semibold text-slate-900">
              {assessment.overallScore}/100{' '}
              <span
                className={`text-xs font-sans font-semibold ml-1 ${
                  assessment.riskTier === 'Elevated'
                    ? 'text-red-700'
                    : assessment.riskTier === 'Moderate'
                      ? 'text-amber-800'
                      : 'text-emerald-800'
                }`}
              >
                ({assessment.riskTier})
              </span>
            </p>
          </div>

          <div className="bg-white p-4 sm:p-5 space-y-1">
            <p className="text-xs font-medium text-slate-500">Critical (High × High)</p>
            <p className="font-mono tabular-nums text-xl font-semibold text-red-700">
              {assessment.countsByQuadrant['high-impact-high-prob']}
            </p>
            <p className="text-[11px] text-slate-500">Immediate mitigation before filing</p>
          </div>

          <div className="bg-white p-4 sm:p-5 space-y-1">
            <p className="text-xs font-medium text-slate-500">Timeline Bottlenecks</p>
            <p className="font-mono tabular-nums text-xl font-semibold text-slate-900">
              {heatmap.criticalBottleneckCount}{' '}
              <span className="text-xs font-sans font-normal text-slate-500">
                of {heatmap.items.length} steps
              </span>
            </p>
            <p className="text-[11px] text-slate-500">
              Avg timeline risk score: {heatmap.averageTimelineRisk}/100
            </p>
          </div>

          <div className="bg-white p-4 sm:p-5 space-y-1">
            <p className="text-xs font-medium text-slate-500">Operational Risks</p>
            <p className="font-mono tabular-nums text-xl font-semibold text-slate-900">
              {assessment.countsByCategory.Operational}
            </p>
            <p className="text-[11px] text-slate-500">Trade blocs, customs &amp; language</p>
          </div>
        </div>
      </section>

      {/* 2x2 Impact vs Probability Matrix */}
      <section
        aria-labelledby="heading-risk-matrix"
        className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 id="heading-risk-matrix" className="text-sm font-semibold text-slate-900">
              2×2 Impact vs. Probability Matrix
            </h3>
            <p className="text-xs text-slate-500">
              Y-axis: Impact (High top → Low bottom) · X-axis: Probability (Low left → High right)
            </p>
          </div>
          <div className="hidden md:flex items-center gap-4 text-[11px] font-mono text-slate-500">
            <span>← Low Probability</span>
            <span>High Probability →</span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {QUADRANTS.map((quad) => {
            const quadItems = visibleItems.filter((item) => item.quadrant === quad.id);
            return (
              <div
                key={quad.id}
                className={`border rounded-xl overflow-hidden flex flex-col ${quad.containerClass}`}
              >
                <div className={`px-4 py-3 flex items-center justify-between gap-2 ${quad.headerClass}`}>
                  <div className="min-w-0">
                    <p className={`text-xs font-semibold ${quad.badgeClass}`}>{quad.title}</p>
                    <p className="text-[11px] text-slate-600 truncate">{quad.actionHint}</p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-slate-700 bg-white/80 border border-slate-200 rounded px-2 py-0.5 shrink-0 tabular-nums">
                    {quadItems.length}
                  </span>
                </div>

                <div className="p-3 sm:p-4 space-y-2.5 flex-1">
                  {quadItems.length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-500">
                      No {categoryFilter === 'All' ? '' : `${categoryFilter.toLowerCase()} `}risks in this quadrant.
                    </div>
                  ) : (
                    quadItems.map((item) => {
                      const active = selectedRisk?.id === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setSelectedRiskId(item.id)}
                          className={`w-full text-left p-3 bg-white rounded-lg border transition-colors cursor-pointer space-y-1.5 ${
                            active
                              ? 'border-emerald-700 ring-1 ring-emerald-700 shadow-xs'
                              : 'border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                              <CategoryIcon category={item.category} />
                              <span>{item.category}</span>
                            </span>
                            <span className="font-mono text-slate-400">
                              {item.source.file} · L{item.source.line}
                            </span>
                          </div>
                          <p className="text-xs font-semibold text-slate-900 leading-snug">
                            {item.title}
                          </p>
                          <p className="text-[11px] text-slate-600 line-clamp-2 leading-relaxed">
                            {item.summary}
                          </p>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Selected Risk Mitigation Detail */}
        {selectedRisk && (
          <div className="mt-2 p-4 sm:p-5 rounded-xl border border-slate-200 bg-slate-50 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <CategoryIcon category={selectedRisk.category} />
                <span className="font-semibold text-slate-900">{selectedRisk.category} Risk</span>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span className="font-mono text-slate-600 uppercase">
                  Impact: {selectedRisk.impact} / Prob: {selectedRisk.probability}
                </span>
              </div>
              <h4 className="text-sm font-semibold text-slate-900">{selectedRisk.title}</h4>
              <p className="text-xs text-slate-700 leading-relaxed">{selectedRisk.summary}</p>
              <p className="text-xs text-emerald-950 bg-emerald-50 border border-emerald-200 rounded-md px-3 py-2">
                <strong className="font-semibold">Recommended Mitigation:</strong>{' '}
                {selectedRisk.mitigation}
              </p>
            </div>
            <div className="shrink-0 self-start lg:self-center">
              <SourceTag source={selectedRisk.source} onInspect={onInspectSource} />
            </div>
          </div>
        )}
      </section>

      {/* Compliance Gap Heatmap (Difficulty x Time-to-Completion) */}
      <section
        aria-labelledby="heading-compliance-heatmap"
        className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-5"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Flame className="w-4 h-4 text-red-700 shrink-0" aria-hidden="true" />
              <h3 id="heading-compliance-heatmap" className="text-sm font-semibold text-slate-900">
                Compliance Gap Heatmap — Difficulty vs. Time-to-Completion
              </h3>
            </div>
            <p className="text-xs text-slate-500">
              Color-coded matrix ranking compliance steps by regulatory difficulty and estimated weeks to complete so founders tackle schedule bottlenecks first
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start lg:self-auto max-w-full overflow-x-auto">
            <button
              type="button"
              onClick={() => setBottleneckOnly(false)}
              className={`min-h-[34px] sm:min-h-[30px] px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 ${
                !bottleneckOnly
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Steps ({heatmap.items.filter((i) => categoryFilter === 'All' || i.category === categoryFilter).length})
            </button>
            <button
              type="button"
              onClick={() => setBottleneckOnly(true)}
              className={`min-h-[34px] sm:min-h-[30px] px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 ${
                bottleneckOnly
                  ? 'bg-white text-red-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Priority Bottlenecks
            </button>
          </div>
        </div>

        {/* Heat Intensity Legend (Text + Swatch, zero hue-only signaling) */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 text-xs">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs bg-red-200 border border-red-400 inline-block" aria-hidden="true" />
              <span className="font-medium text-red-900">Critical Bottleneck</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs bg-amber-100 border border-amber-300 inline-block" aria-hidden="true" />
              <span className="font-medium text-amber-900">Elevated Delay</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs bg-slate-100 border border-slate-300 inline-block" aria-hidden="true" />
              <span className="font-medium text-slate-800">Moderate Friction</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs bg-emerald-100 border border-emerald-300 inline-block" aria-hidden="true" />
              <span className="font-medium text-emerald-900">Low Friction</span>
            </span>
          </div>
          <span className="text-[11px] font-mono text-slate-500">
            Top launch threat: {heatmap.topBottlenecks[0] ? `#1 (${heatmap.topBottlenecks[0].durationWeeks}w · ${heatmap.topBottlenecks[0].timelineRiskScore}/100)` : '—'}
          </span>
        </div>

        {/* Desktop Column Headers */}
        <div className="hidden md:grid md:grid-cols-[148px_repeat(3,minmax(0,1fr))] gap-3 items-end">
          <div className="text-[11px] font-mono text-slate-500 pb-1">
            Difficulty ↓ / Lead Time →
          </div>
          {DURATION_COLS.map((col) => (
            <div
              key={col.key}
              className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-2"
            >
              <span className="text-xs font-semibold text-slate-900">{col.label}</span>
              <span className="font-mono text-[11px] text-slate-600 tabular-nums">
                {col.rangeLabel}
              </span>
            </div>
          ))}
        </div>

        {/* 3x3 Heatmap Grid Rows */}
        <div className="space-y-3" data-testid="compliance-gap-heatmap">
          {DIFFICULTY_ROWS.map((row) => (
            <div
              key={row.key}
              className="grid grid-cols-1 md:grid-cols-[148px_repeat(3,minmax(0,1fr))] gap-3 items-stretch"
            >
              {/* Y-Axis Difficulty Label */}
              <div className="px-3 py-2.5 md:pt-3.5 rounded-lg bg-slate-50 border border-slate-200 flex md:flex-col justify-between md:justify-start gap-1">
                <span className="text-xs font-semibold text-slate-900">{row.label}</span>
                <span className="text-[11px] text-slate-500 leading-snug">{row.hint}</span>
              </div>

              {/* 3 Time-to-Completion Cells */}
              {DURATION_COLS.map((col) => {
                const cellItems = visibleGapItems.filter(
                  (item) => item.difficulty === row.key && item.durationBucket === col.key,
                );
                const style = getHeatmapCellStyle(row.key, col.key);

                return (
                  <div
                    key={`${row.key}-${col.key}`}
                    className={`rounded-lg border p-3 flex flex-col gap-2.5 min-h-[108px] ${style.cellClass}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className={`text-[11px] font-semibold block truncate ${style.headerTextClass}`}>
                          {style.levelLabel}
                        </span>
                        <span className="md:hidden text-[11px] font-mono text-slate-600">
                          {col.label} ({col.rangeLabel})
                        </span>
                      </div>
                      <span className="font-mono text-xs font-semibold text-slate-800 bg-white/85 border border-slate-200/80 rounded px-1.5 py-0.5 tabular-nums shrink-0">
                        {cellItems.length}
                      </span>
                    </div>

                    {cellItems.length === 0 ? (
                      <div className="flex-1 flex items-center justify-center py-3 text-[11px] text-slate-500">
                        No steps in cell
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {cellItems.map((gap) => {
                          const isSelected = selectedGap?.id === gap.id;
                          return (
                            <button
                              key={gap.id}
                              type="button"
                              onClick={() => setSelectedGapId(gap.id)}
                              className={`w-full text-left p-2.5 rounded-md bg-white border transition-colors cursor-pointer space-y-1 ${
                                isSelected
                                  ? 'border-slate-900 ring-1 ring-slate-900 shadow-xs'
                                  : 'border-slate-200/90 hover:border-slate-400'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                <span className={`font-mono font-semibold tabular-nums ${style.scoreTextClass}`}>
                                  Priority #{gap.priorityRank} · {gap.timelineRiskScore}/100
                                </span>
                                <span className="inline-flex items-center gap-1 font-mono text-slate-600 tabular-nums shrink-0">
                                  <Clock className="w-3 h-3" aria-hidden="true" />
                                  {gap.durationWeeks}w
                                </span>
                              </div>
                              <p className="text-xs font-semibold text-slate-900 leading-snug line-clamp-2">
                                {gap.title}
                              </p>
                              <p className="text-[11px] text-slate-500 truncate">
                                {gap.category} · {gap.authority}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        {/* Selected Compliance Gap Detail Inspector */}
        {selectedGap && (
          <div className="p-4 sm:p-5 rounded-xl border border-slate-200 bg-slate-50 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  Priority #{selectedGap.priorityRank}
                </span>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span className="font-semibold text-slate-800">{selectedGap.bottleneckLevel}</span>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span className="font-mono text-slate-600 tabular-nums">
                  {selectedGap.difficulty} Difficulty · Weeks {selectedGap.startWeek}–{selectedGap.endWeek} ({selectedGap.durationWeeks}w)
                </span>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span className="font-mono text-slate-700 tabular-nums">
                  Risk Score {selectedGap.timelineRiskScore}/100
                </span>
              </div>
              <h4 className="text-sm font-semibold text-slate-900">{selectedGap.title}</h4>
              <p className="text-xs text-slate-700 leading-relaxed">
                <strong className="font-medium text-slate-900">Timeline Driver:</strong>{' '}
                {selectedGap.gapReason}
              </p>
              <p className="text-xs text-emerald-950 bg-emerald-50 border border-emerald-200 rounded-md px-3 py-2">
                <strong className="font-semibold">Founder Priority Action ({selectedGap.authority}):</strong>{' '}
                {selectedGap.priorityAction}
              </p>
            </div>
            <div className="shrink-0 self-start lg:self-center">
              <SourceTag source={selectedGap.source} onInspect={onInspectSource} />
            </div>
          </div>
        )}
      </section>

      {/* Complete Risk Register Table */}
      <section
        aria-labelledby="heading-risk-register"
        className="bg-white border border-slate-200 rounded-xl overflow-hidden"
      >
        <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h3 id="heading-risk-register" className="text-sm font-semibold text-slate-900">
            Route Risk Register &amp; Source Citations ({visibleItems.length})
          </h3>
          <span className="text-xs text-slate-500">Click any source tag to inspect raw markdown</span>
        </div>

        {/* Mobile Cards (< md) */}
        <div className="md:hidden divide-y divide-slate-200 text-xs">
          {visibleItems.map((item) => (
            <div key={item.id} className="p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-900">
                  <CategoryIcon category={item.category} />
                  <span>{item.category}</span>
                </span>
                {item.quadrant === 'high-impact-high-prob' ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-red-700">
                    <AlertOctagon className="w-3.5 h-3.5" aria-hidden="true" />
                    High × High
                  </span>
                ) : item.impact === 'high' || item.probability === 'high' ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-amber-800">
                    <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                    {item.impact === 'high' ? 'High × Low' : 'Low × High'}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-800">
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Low × Low
                  </span>
                )}
              </div>
              <p className="text-sm font-semibold text-slate-900">{item.title}</p>
              <p className="text-slate-600 leading-relaxed">{item.summary}</p>
              <p className="text-slate-700 bg-slate-50 border border-slate-200 rounded-md p-2.5 leading-relaxed">
                <strong className="font-semibold text-slate-900">Mitigation:</strong> {item.mitigation}
              </p>
              <div>
                <SourceTag source={item.source} onInspect={onInspectSource} compact />
              </div>
            </div>
          ))}
        </div>

        {/* Tablet & Desktop Table (>= md) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs min-w-[720px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-600">
                <th className="py-3 px-4 sm:px-6">Category</th>
                <th className="py-3 px-4">Risk Factor</th>
                <th className="py-3 px-4">Impact × Prob</th>
                <th className="py-3 px-4">Mitigation Action</th>
                <th className="py-3 px-4 sm:px-6 text-right">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {visibleItems.map((item) => (
                <tr key={item.id} className="align-top hover:bg-slate-50/60">
                  <td className="py-3.5 px-4 sm:px-6 font-medium text-slate-900 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5">
                      <CategoryIcon category={item.category} />
                      <span>{item.category}</span>
                    </span>
                  </td>
                  <td className="py-3.5 px-4 space-y-1 max-w-xs">
                    <p className="font-semibold text-slate-900">{item.title}</p>
                    <p className="text-slate-600 leading-relaxed">{item.summary}</p>
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    {item.quadrant === 'high-impact-high-prob' ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-red-700">
                        <AlertOctagon className="w-3.5 h-3.5" aria-hidden="true" />
                        High × High
                      </span>
                    ) : item.impact === 'high' || item.probability === 'high' ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-amber-800">
                        <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                        {item.impact === 'high' ? 'High × Low' : 'Low × High'}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-800">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Low × Low
                      </span>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-slate-700 leading-relaxed max-w-sm">
                    {item.mitigation}
                  </td>
                  <td className="py-3.5 px-4 sm:px-6 text-right whitespace-nowrap">
                    <SourceTag source={item.source} onInspect={onInspectSource} compact />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
