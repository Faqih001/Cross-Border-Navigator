import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calculator,
  Compass,
  Filter,
  Globe2,
  Pin,
  PinOff,
  Search,
} from 'lucide-react';
import {
  BENCHMARK_CORRIDORS,
  BenchmarkCorridor,
  calculateTaxImpact,
  screenTargetMarkets,
} from '../lib/marketComparison';
import { CountryDossier, LaunchBrief, SectorName, SourceRef } from '../lib/types';
import { SourceTag } from './SourceTag';
import {
  BTN_COMPACT_DARK,
  BTN_COMPACT_EMERALD,
  BTN_COMPACT_OUTLINE,
  BTN_FILTER,
} from './uiButton';

interface MarketExplorerViewProps {
  brief: LaunchBrief;
  dossiers: CountryDossier[];
  onSelectCorridor: (homeId: string, targetId: string, sector: SectorName) => void;
  onSelectTarget: (targetId: string) => void;
  onInspectSource: (source: SourceRef) => void;
}

type ScreenerFilter = 'all' | 'shared-bloc' | 'same-lang' | 'lower-cit' | 'low-risk';
type SortKey = 'fit' | 'cit' | 'vat' | 'name';

function formatUsd(amount: number | null): string {
  if (amount === null || Number.isNaN(amount)) return 'N/A';
  const abs = Math.abs(Math.round(amount));
  const formatted = abs.toLocaleString('en-US');
  return amount < 0 ? `-$${formatted}` : `$${formatted}`;
}

export function MarketExplorerView({
  brief,
  dossiers,
  onSelectCorridor,
  onSelectTarget,
  onInspectSource,
}: MarketExplorerViewProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ScreenerFilter>('all');
  const [sortBy, setSortBy] = useState<SortKey>('fit');
  const [pinnedIds, setPinnedIds] = useState<string[]>(() => [brief.target.id]);

  // Tax impact simulation inputs (founder assumptions)
  const [annualRevenueUsd, setAnnualRevenueUsd] = useState<number>(500000);
  const [profitMarginPct, setProfitMarginPct] = useState<number>(20);
  const [repatriateSharePct, setRepatriateSharePct] = useState<number>(50);
  const [whtRatePct, setWhtRatePct] = useState<number>(10);

  const screened = useMemo(
    () => screenTargetMarkets(brief.home, dossiers, brief.sector),
    [brief.home, dossiers, brief.sector],
  );

  const taxImpact = useMemo(
    () =>
      calculateTaxImpact(brief, {
        annualRevenueUsd,
        profitMarginPct,
        repatriateSharePct,
        whtRatePct,
      }),
    [brief, annualRevenueUsd, profitMarginPct, repatriateSharePct, whtRatePct],
  );

  const availableDossierIds = useMemo(
    () => new Set(dossiers.map((d) => d.id)),
    [dossiers],
  );

  const visibleRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = screened.filter((row) => {
      if (filter === 'shared-bloc' && row.sharedSubBlocs.length === 0) return false;
      if (filter === 'same-lang' && row.languageMatch === 'shift') return false;
      if (
        filter === 'lower-cit' &&
        (row.citDeltaPp === null || row.citDeltaPp > 0)
      ) {
        return false;
      }
      if (filter === 'low-risk' && row.criticalFlags > 0) return false;

      if (!q) return true;
      return (
        row.dossier.countryName.toLowerCase().includes(q) ||
        row.dossier.overview.capital.value.toLowerCase().includes(q) ||
        row.dossier.overview.regionalBlocs.value.some((b) => b.toLowerCase().includes(q)) ||
        row.centralBank.toLowerCase().includes(q) ||
        row.sectorRegulator.toLowerCase().includes(q)
      );
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'cit') {
        const aCit = a.citRate ?? 999;
        const bCit = b.citRate ?? 999;
        return aCit - bCit || b.fitScore - a.fitScore;
      }
      if (sortBy === 'vat') {
        const aVat = a.vatRate ?? 999;
        const bVat = b.vatRate ?? 999;
        return aVat - bVat || b.fitScore - a.fitScore;
      }
      if (sortBy === 'name') {
        return a.dossier.countryName.localeCompare(b.dossier.countryName);
      }
      return b.fitScore - a.fitScore || a.dossier.countryName.localeCompare(b.dossier.countryName);
    });
  }, [screened, filter, query, sortBy]);

  const pinnedRows = useMemo(
    () => screened.filter((r) => pinnedIds.includes(r.dossier.id)),
    [screened, pinnedIds],
  );

  const togglePin = (id: string) => {
    setPinnedIds((prev) => {
      if (prev.includes(id)) {
        return prev.filter((item) => item !== id);
      }
      if (prev.length >= 4) {
        return [...prev.slice(1), id];
      }
      return [...prev, id];
    });
  };

  const applyBenchmark = (corridor: BenchmarkCorridor) => {
    onSelectCorridor(corridor.homeId, corridor.targetId, corridor.sector);
    setPinnedIds([corridor.targetId]);
  };

  return (
    <div className="space-y-8">
      {/* 1. Benchmark Corridors */}
      <section
        aria-labelledby="heading-benchmark-corridors"
        className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <Compass className="w-4 h-4 text-emerald-800 shrink-0" aria-hidden="true" />
            <h2 id="heading-benchmark-corridors" className="text-base font-semibold text-slate-900">
              Quick Benchmark Corridors Across African Blocs
            </h2>
          </div>
          <span className="text-xs text-slate-500">
            1-click corridor switch to test regional &amp; sector edge cases
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {BENCHMARK_CORRIDORS.filter(
            (c) => availableDossierIds.has(c.homeId) && availableDossierIds.has(c.targetId),
          ).map((corridor) => {
            const isActive =
              brief.home.id === corridor.homeId &&
              brief.target.id === corridor.targetId &&
              brief.sector === corridor.sector;

            const homeName =
              dossiers.find((d) => d.id === corridor.homeId)?.countryName || corridor.homeId;
            const targetName =
              dossiers.find((d) => d.id === corridor.targetId)?.countryName || corridor.targetId;

            return (
              <button
                key={corridor.id}
                type="button"
                onClick={() => applyBenchmark(corridor)}
                className={`p-3.5 rounded-lg border text-left transition-colors cursor-pointer space-y-1.5 ${
                  isActive
                    ? 'border-emerald-700 bg-emerald-50/70'
                    : 'border-slate-200 bg-slate-50/50 hover:border-slate-300 hover:bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-emerald-900 truncate">{corridor.sector}</span>
                  <span className="font-mono text-[11px] text-slate-500 whitespace-nowrap shrink-0">
                    {corridor.groupLabel}
                  </span>
                </div>
                <p className="text-sm font-semibold text-slate-900">
                  {homeName} → {targetName}
                </p>
                <p className="text-xs text-slate-600 line-clamp-1">{corridor.blocAngle}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. Tax & Repatriation Impact Simulator */}
      <section
        aria-labelledby="heading-tax-simulator"
        className="bg-white border border-slate-200 rounded-xl overflow-hidden"
      >
        <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Calculator className="w-4 h-4 text-emerald-800 shrink-0" aria-hidden="true" />
            <div>
              <h2 id="heading-tax-simulator" className="text-base font-semibold text-slate-900">
                Tax &amp; Repatriation Impact Simulator ({brief.home.countryName} vs. {brief.target.countryName})
              </h2>
              <p className="text-xs text-slate-500">
                CIT &amp; VAT rates are parsed live from §5; revenue, margin, and 5–15% WHT assumptions are founder-editable
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <SourceTag source={brief.taxes.corporateTax.homeSource} onInspect={onInspectSource} compact />
            <SourceTag source={brief.taxes.corporateTax.targetSource} onInspect={onInspectSource} compact />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          {/* Controls */}
          <div className="lg:col-span-5 p-4 sm:p-6 space-y-4 bg-slate-50/40">
            <div>
              <label htmlFor="sim-revenue" className="block text-xs font-medium text-slate-700 mb-1">
                Projected Annual Target Revenue (USD)
              </label>
              <input
                id="sim-revenue"
                type="number"
                min={0}
                step={25000}
                value={annualRevenueUsd}
                onChange={(e) => setAnnualRevenueUsd(Math.max(0, Number(e.target.value) || 0))}
                className="w-full h-10 px-3 bg-white border border-slate-300 rounded-lg text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="sim-margin" className="block text-xs font-medium text-slate-700 mb-1">
                  Pre-Tax Margin (%)
                </label>
                <input
                  id="sim-margin"
                  type="number"
                  min={0}
                  max={100}
                  value={profitMarginPct}
                  onChange={(e) =>
                    setProfitMarginPct(Math.max(0, Math.min(100, Number(e.target.value) || 0)))
                  }
                  className="w-full h-10 px-3 bg-white border border-slate-300 rounded-lg text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700"
                />
              </div>
              <div>
                <label htmlFor="sim-repat" className="block text-xs font-medium text-slate-700 mb-1">
                  Repatriated Share (%)
                </label>
                <input
                  id="sim-repat"
                  type="number"
                  min={0}
                  max={100}
                  value={repatriateSharePct}
                  onChange={(e) =>
                    setRepatriateSharePct(Math.max(0, Math.min(100, Number(e.target.value) || 0)))
                  }
                  className="w-full h-10 px-3 bg-white border border-slate-300 rounded-lg text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs font-medium text-slate-700 mb-1.5">
                <label htmlFor="sim-wht">
                  Cross-Border Withholding Tax (§5 baseline: 5–15%)
                </label>
                <span className="font-mono tabular-nums font-semibold text-emerald-900">
                  {whtRatePct}%
                </span>
              </div>
              <input
                id="sim-wht"
                type="range"
                min={0}
                max={25}
                step={1}
                value={whtRatePct}
                onChange={(e) => setWhtRatePct(Number(e.target.value))}
                className="w-full accent-emerald-800 cursor-pointer"
              />
              <div className="flex justify-between text-[11px] text-slate-400 font-mono">
                <span>0%</span>
                <span>5% treaty</span>
                <span>15% standard</span>
                <span>25%</span>
              </div>
            </div>
          </div>

          {/* Calculated Comparison */}
          <div className="lg:col-span-7 p-4 sm:p-6">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="pb-2.5 pr-4">Annual Metric (USD)</th>
                    <th className="pb-2.5 px-3">{brief.home.countryName} Baseline</th>
                    <th className="pb-2.5 px-3">{brief.target.countryName} Target</th>
                    <th className="pb-2.5 pl-3 text-right">Net Impact</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  <tr>
                    <td className="py-3 pr-4 font-sans font-medium text-slate-700">
                      Corporate Income Tax
                    </td>
                    <td className="py-3 px-3 text-slate-800">
                      {formatUsd(taxImpact.home.corporateTaxUsd)}{' '}
                      <span className="text-xs text-slate-400">
                        ({taxImpact.home.citRate ?? '?'}%)
                      </span>
                    </td>
                    <td className="py-3 px-3 font-semibold text-emerald-900">
                      {formatUsd(taxImpact.target.corporateTaxUsd)}{' '}
                      <span className="text-xs font-normal text-slate-500">
                        ({taxImpact.target.citRate ?? '?'}%)
                      </span>
                    </td>
                    <td className="py-3 pl-3 text-right text-xs">
                      {taxImpact.annualCitSavingsUsd === null
                        ? 'N/A'
                        : taxImpact.annualCitSavingsUsd === 0
                          ? '0 delta'
                          : taxImpact.annualCitSavingsUsd > 0
                            ? `${formatUsd(taxImpact.annualCitSavingsUsd)} saved`
                            : `${formatUsd(Math.abs(taxImpact.annualCitSavingsUsd))} higher`}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-sans font-medium text-slate-700">
                      Cross-Border WHT on Repatriation
                    </td>
                    <td className="py-3 px-3 text-slate-400">$0 (domestic)</td>
                    <td className="py-3 px-3 font-semibold text-amber-800">
                      {formatUsd(taxImpact.target.withholdingTaxUsd)}{' '}
                      <span className="text-xs font-normal text-slate-500">
                        ({whtRatePct}% on {repatriateSharePct}%)
                      </span>
                    </td>
                    <td className="py-3 pl-3 text-right text-xs text-amber-800">
                      Verify bilateral treaty
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-sans font-medium text-slate-700">
                      Gross VAT / Sales Tax Collected
                    </td>
                    <td className="py-3 px-3 text-slate-800">
                      {formatUsd(taxImpact.home.vatCollectedUsd)}{' '}
                      <span className="text-xs text-slate-400">
                        ({taxImpact.home.vatRate ?? '?'}%)
                      </span>
                    </td>
                    <td className="py-3 px-3 font-semibold text-slate-900">
                      {formatUsd(taxImpact.target.vatCollectedUsd)}{' '}
                      <span className="text-xs font-normal text-slate-500">
                        ({taxImpact.target.vatRate ?? '?'}%)
                      </span>
                    </td>
                    <td className="py-3 pl-3 text-right text-xs text-slate-600">
                      {taxImpact.vatCashflowDeltaUsd === null
                        ? 'N/A'
                        : `${taxImpact.vatCashflowDeltaUsd >= 0 ? '+' : ''}${formatUsd(taxImpact.vatCashflowDeltaUsd)} pass-through`}
                    </td>
                  </tr>
                  <tr className="bg-slate-50/80">
                    <td className="py-3 pr-4 font-sans font-semibold text-slate-900">
                      Net Retained After CIT &amp; WHT
                    </td>
                    <td className="py-3 px-3 font-semibold text-slate-900">
                      {formatUsd(taxImpact.home.netRetainedUsd)}
                    </td>
                    <td className="py-3 px-3 font-semibold text-emerald-900">
                      {formatUsd(taxImpact.target.netRetainedUsd)}
                    </td>
                    <td className="py-3 pl-3 text-right text-xs font-semibold text-slate-800">
                      {taxImpact.netAfterTaxDeltaUsd === null
                        ? 'N/A'
                        : taxImpact.netAfterTaxDeltaUsd === 0
                          ? '0 delta'
                          : taxImpact.netAfterTaxDeltaUsd < 0
                            ? `${formatUsd(Math.abs(taxImpact.netAfterTaxDeltaUsd))} cross-border drag`
                            : `${formatUsd(taxImpact.netAfterTaxDeltaUsd)} net upside`}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Pinned Side-by-Side Comparison Matrix */}
      {pinnedRows.length > 0 && (
        <section
          aria-labelledby="heading-pinned-matrix"
          className="bg-white border border-slate-200 rounded-xl overflow-hidden"
        >
          <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
            <div>
              <h2 id="heading-pinned-matrix" className="text-base font-semibold text-slate-900">
                Shortlisted Target Markets vs. {brief.home.countryName} ({pinnedRows.length}/4 pinned)
              </h2>
              <p className="text-xs text-slate-500">
                Pin up to 4 target countries from the 54-country table below to compare regulators, blocs, and tax side-by-side
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="py-3 px-5 w-40 font-semibold">Dimension</th>
                  <th className="py-3 px-4 font-semibold text-slate-900">
                    Home: {brief.home.countryName}
                  </th>
                  {pinnedRows.map((row) => (
                    <th key={row.dossier.id} className="py-3 px-4 font-semibold text-emerald-900 min-w-[190px]">
                      <div className="flex items-center justify-between gap-2">
                        <span>{row.dossier.countryName}</span>
                        <button
                          type="button"
                          onClick={() => togglePin(row.dossier.id)}
                          title={`Unpin ${row.dossier.countryName}`}
                          className="text-slate-400 hover:text-red-700 cursor-pointer"
                        >
                          <PinOff className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                <tr>
                  <td className="py-2.5 px-5 font-medium text-slate-700">Central Bank</td>
                  <td className="py-2.5 px-4 text-slate-700">{brief.home.centralBank.name}</td>
                  {pinnedRows.map((row) => (
                    <td key={row.dossier.id} className="py-2.5 px-4 text-slate-800">
                      {row.centralBank}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 px-5 font-medium text-slate-700">
                    {brief.sector} Regulator
                  </td>
                  <td className="py-2.5 px-4 text-slate-700">
                    {brief.regulators[2]?.homeName || 'See §4'}
                  </td>
                  {pinnedRows.map((row) => (
                    <td key={row.dossier.id} className="py-2.5 px-4 text-slate-800">
                      {row.sectorRegulator}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 px-5 font-medium text-slate-700">Shared Sub-Blocs</td>
                  <td className="py-2.5 px-4 text-slate-700">
                    {brief.home.overview.regionalBlocs.value.filter((b) => !/african union/i.test(b)).join(', ')}
                  </td>
                  {pinnedRows.map((row) => (
                    <td key={row.dossier.id} className="py-2.5 px-4 font-medium text-emerald-900">
                      {row.sharedSubBlocs.length > 0 ? row.sharedSubBlocs.join(', ') : 'None (AU only)'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 px-5 font-medium text-slate-700">Official Language</td>
                  <td className="py-2.5 px-4 text-slate-700">
                    {brief.home.overview.officialLanguages.value.join(', ')}
                  </td>
                  {pinnedRows.map((row) => (
                    <td key={row.dossier.id} className="py-2.5 px-4 text-slate-800">
                      {row.languageLabel}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 px-5 font-medium text-slate-700">CIT / Standard VAT</td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700">
                    {brief.taxes.corporateTax.homeRaw} / {brief.taxes.vat.homeRaw}
                  </td>
                  {pinnedRows.map((row) => (
                    <td key={row.dossier.id} className="py-2.5 px-4 font-mono tabular-nums text-slate-900">
                      {row.dossier.tax.corporateTaxRaw} / {row.dossier.tax.vatRaw}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 px-5 font-medium text-slate-700">Critical Audit Flags</td>
                  <td className="py-2.5 px-4 font-mono text-slate-500">Baseline</td>
                  {pinnedRows.map((row) => (
                    <td key={row.dossier.id} className="py-2.5 px-4">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`font-mono font-semibold ${
                            row.criticalFlags > 0 ? 'text-red-700' : 'text-emerald-800'
                          }`}
                        >
                          {row.criticalFlags} critical
                        </span>
                        <button
                          type="button"
                          onClick={() => onSelectTarget(row.dossier.id)}
                          className="text-emerald-800 font-semibold hover:underline cursor-pointer whitespace-nowrap"
                        >
                          Open Brief →
                        </button>
                      </div>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* 4. Full 54-Country Expansion Screener */}
      <section
        aria-labelledby="heading-market-screener"
        className="bg-white border border-slate-200 rounded-xl overflow-hidden"
      >
        <div className="px-4 sm:px-6 py-5 border-b border-slate-200 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Globe2 className="w-4 h-4 text-emerald-800 shrink-0" aria-hidden="true" />
              <div>
                <h2 id="heading-market-screener" className="text-base font-semibold text-slate-900">
                  All {screened.length} Expansion Markets from {brief.home.countryName} ({brief.sector})
                </h2>
                <p className="text-xs text-slate-500">
                  Ranked by shared regional bloc, language continuity, tax parity, and dossier hygiene
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full lg:w-auto">
              <div className="relative flex-1 sm:w-56">
                <Search
                  className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter country, bloc, bank..."
                  aria-label="Filter expansion markets"
                  className="w-full h-10 sm:h-9 pl-8 pr-3 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-700"
                />
              </div>

              <select
                aria-label="Sort expansion markets"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                className="w-full sm:w-auto h-10 sm:h-9 px-3 bg-white border border-slate-300 rounded-lg text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-700 cursor-pointer"
              >
                <option value="fit">Sort: Expansion Fit</option>
                <option value="cit">Sort: Lowest CIT</option>
                <option value="vat">Sort: Lowest VAT</option>
                <option value="name">Sort: Country A–Z</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto sm:flex-wrap pb-0.5 sm:pb-0">
            <span className="inline-flex items-center gap-1 text-xs text-slate-500 mr-1 whitespace-nowrap shrink-0">
              <Filter className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Filter:</span>
            </span>
            {(
              [
                ['all', `All (${screened.length})`],
                ['shared-bloc', 'Shared Sub-Bloc'],
                ['same-lang', 'Shared Language'],
                ['lower-cit', 'CIT ≤ Home'],
                ['low-risk', '0 Critical Sector Flags'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`${BTN_FILTER} ${
                  filter === key
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-white hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Mobile Cards (< md) */}
        <div className="md:hidden divide-y divide-slate-200 text-xs">
          {visibleRows.length === 0 ? (
            <div className="py-8 px-4 text-center text-sm text-slate-500">
              No countries match your current filter.
            </div>
          ) : (
            visibleRows.map((row) => {
              const isCurrentTarget = row.dossier.id === brief.target.id;
              const isPinned = pinnedIds.includes(row.dossier.id);

              return (
                <div
                  key={row.dossier.id}
                  className={`p-4 space-y-3 ${isCurrentTarget ? 'bg-emerald-50/40' : ''}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">
                        {row.dossier.countryName}
                      </p>
                      <p className="text-slate-500 truncate">
                        {row.dossier.overview.capital.value} · {row.dossier.overview.currency.value}
                      </p>
                    </div>
                    <span className="font-mono tabular-nums font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded px-2 py-0.5 shrink-0">
                      {row.fitScore}/100 Fit
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                    <div>
                      <span className="font-sans text-slate-500 block">CIT</span>
                      <span className="font-semibold text-slate-900">
                        {row.citRate !== null ? `${row.citRate}%` : row.dossier.tax.corporateTaxRaw}
                      </span>
                    </div>
                    <div>
                      <span className="font-sans text-slate-500 block">VAT</span>
                      <span className="font-semibold text-slate-900">
                        {row.vatRate !== null ? `${row.vatRate}%` : row.dossier.tax.vatRaw}
                      </span>
                    </div>
                    <div>
                      <span className="font-sans text-slate-500 block">Blocs</span>
                      <span className="font-sans font-medium text-emerald-900 truncate block">
                        {row.sharedSubBlocs.length > 0 ? row.sharedSubBlocs.join(', ') : 'No sub-bloc'}
                      </span>
                    </div>
                    <div>
                      <span className="font-sans text-slate-500 block">Audit</span>
                      <span
                        className={
                          row.criticalFlags > 0
                            ? 'text-red-700 font-semibold'
                            : 'text-emerald-800 font-medium'
                        }
                      >
                        {row.criticalFlags} crit
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => togglePin(row.dossier.id)}
                      aria-label={
                        isPinned
                          ? `Unpin ${row.dossier.countryName}`
                          : `Pin ${row.dossier.countryName}`
                      }
                      className={`${BTN_COMPACT_OUTLINE} w-full ${
                        isPinned ? 'border-emerald-700 bg-emerald-50 text-emerald-900' : ''
                      }`}
                    >
                      <Pin className="w-3 h-3" aria-hidden="true" />
                      <span>{isPinned ? 'Pinned' : 'Pin'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onSelectTarget(row.dossier.id)}
                      className={`${isCurrentTarget ? BTN_COMPACT_DARK : BTN_COMPACT_EMERALD} w-full`}
                    >
                      <span>{isCurrentTarget ? 'Active Brief' : 'Set Target'}</span>
                      <ArrowRight className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Tablet & Desktop Table (>= md) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full min-w-[740px] text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-600">
                <th className="py-3 px-5">Country &amp; Currency</th>
                <th className="py-3 px-4">Shared Blocs</th>
                <th className="py-3 px-4">Language</th>
                <th className="py-3 px-4">CIT (Δ)</th>
                <th className="py-3 px-4">VAT (Δ)</th>
                <th className="py-3 px-4">Audit</th>
                <th className="py-3 px-4">Fit</th>
                <th className="py-3 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {visibleRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-sm text-slate-500">
                    No countries match your current filter.
                  </td>
                </tr>
              ) : (
                visibleRows.map((row) => {
                  const isCurrentTarget = row.dossier.id === brief.target.id;
                  const isPinned = pinnedIds.includes(row.dossier.id);

                  return (
                    <tr
                      key={row.dossier.id}
                      className={`hover:bg-slate-50/70 transition-colors ${
                        isCurrentTarget ? 'bg-emerald-50/40' : ''
                      }`}
                    >
                      <td className="py-3 px-5">
                        <div className="font-semibold text-slate-900 text-sm">
                          {row.dossier.countryName}
                        </div>
                        <div className="text-slate-500">
                          {row.dossier.overview.capital.value} · {row.dossier.overview.currency.value}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        {row.sharedSubBlocs.length > 0 ? (
                          <span className="font-medium text-emerald-900">
                            {row.sharedSubBlocs.join(', ')}
                          </span>
                        ) : (
                          <span className="text-slate-400">No sub-bloc</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-700">{row.languageLabel}</td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-900">
                        {row.citRate !== null ? `${row.citRate}%` : row.dossier.tax.corporateTaxRaw}
                        {row.citDeltaPp !== null && row.citDeltaPp !== 0 && (
                          <span
                            className={`ml-1 ${
                              row.citDeltaPp < 0 ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            ({row.citDeltaPp > 0 ? `+${row.citDeltaPp}` : row.citDeltaPp})
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-900">
                        {row.vatRate !== null ? `${row.vatRate}%` : row.dossier.tax.vatRaw}
                        {row.vatDeltaPp !== null && row.vatDeltaPp !== 0 && (
                          <span
                            className={`ml-1 ${
                              row.vatDeltaPp < 0 ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            ({row.vatDeltaPp > 0 ? `+${row.vatDeltaPp}` : row.vatDeltaPp})
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums">
                        <span
                          className={
                            row.criticalFlags > 0
                              ? 'text-red-700 font-semibold'
                              : 'text-emerald-800 font-medium'
                          }
                        >
                          {row.criticalFlags} crit
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums font-semibold text-slate-900">
                        {row.fitScore}/100
                      </td>
                      <td className="py-3 px-5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => togglePin(row.dossier.id)}
                            aria-label={
                              isPinned
                                ? `Unpin ${row.dossier.countryName}`
                                : `Pin ${row.dossier.countryName}`
                            }
                            className={`${BTN_COMPACT_OUTLINE} ${
                              isPinned
                                ? '!border-emerald-700 !bg-emerald-50 !text-emerald-900'
                                : ''
                            }`}
                          >
                            <Pin className="w-3 h-3" aria-hidden="true" />
                            <span>{isPinned ? 'Pinned' : 'Pin'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onSelectTarget(row.dossier.id)}
                            className={isCurrentTarget ? BTN_COMPACT_DARK : BTN_COMPACT_EMERALD}
                          >
                            <span>{isCurrentTarget ? 'Active Brief' : 'Set Target'}</span>
                            <ArrowRight className="w-3 h-3" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
