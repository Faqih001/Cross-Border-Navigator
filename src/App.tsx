import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  FileText,
  Printer,
  AlertCircle,
  FileCheck2,
  ClipboardCheck,
  ShieldCheck,
  Compass,
  Globe2,
  Link2,
  Check,
  Activity,
  Menu,
  X,
  MapPinned,
  FileDown,
  MessageSquare,
} from 'lucide-react';
import { parseDossierMarkdown } from './lib/dossierParser';
import { buildLaunchBrief, exportBriefToMarkdown } from './lib/launchBrief';
import { buildRequiredDocuments } from './lib/founderPlaybook';
import { generateLaunchBriefPdf } from './lib/pdfExporter';
import {
  cacheLastLaunchBrief,
  cacheParsedDossiers,
  readCachedDossiers,
  readLastLaunchBrief,
} from './lib/offlineCache';
import { getBundledDossiers } from './lib/bundledDossiers';
import { CountryDossier, SECTORS, SectorName, SourceRef } from './lib/types';
import { RouteControlBar } from './components/RouteControlBar';
import { BriefOverviewStrip } from './components/BriefOverviewStrip';
import { BriefSections } from './components/BriefSections';
import { VerifyFirstPanel } from './components/VerifyFirstPanel';
import { DossierDrawer } from './components/DossierDrawer';
import { ImportDossierModal } from './components/ImportDossierModal';
import { DocumentsNeededView } from './components/DocumentsNeededView';
import { PlaybookAndSecurityView } from './components/PlaybookAndSecurityView';
import { AdvisorChatDrawer } from './components/AdvisorChatDrawer';
import { MarketExplorerView } from './components/MarketExplorerView';
import { RegulatoryTimeline } from './components/RegulatoryTimeline';
import { ComplianceCalendar } from './components/ComplianceCalendar';
import { RiskAssessmentView } from './components/RiskAssessmentView';
import { ExpansionStrategyMap } from './components/ExpansionStrategyMap';
import { BrandMark } from './components/BrandMark';
import { PWAInstallButton, useOnlineStatus } from './components/PWAControls';
import { OfflineConnectivityGuard } from './components/OfflineConnectivityGuard';
import { BTN_PRIMARY_DARK } from './components/uiButton';
import { SyncOrigin } from './lib/syncAndConnectivity';

interface RawDossierPayload {
  fileName: string;
  rawMarkdown: string;
}

type WorkspaceTab = 'brief' | 'risk' | 'map' | 'markets' | 'documents' | 'checklist' | 'security';

function getInitialUrlParams(): {
  home: string;
  target: string;
  sector: SectorName;
  tab: WorkspaceTab;
} {
  if (typeof window === 'undefined') {
    return { home: 'tanzania', target: 'zambia', sector: 'Agritech', tab: 'brief' };
  }
  const params = new URLSearchParams(window.location.search);
  const rawHome = params.get('home') || 'tanzania';
  const rawTarget = params.get('target') || 'zambia';
  const rawSector = params.get('sector') || 'Agritech';
  const rawTab = params.get('tab') || 'brief';

  const sector: SectorName = (SECTORS as readonly string[]).includes(rawSector)
    ? (rawSector as SectorName)
    : 'Agritech';
  const validTabs: WorkspaceTab[] = [
    'brief',
    'risk',
    'map',
    'markets',
    'documents',
    'checklist',
    'security',
  ];
  const tab: WorkspaceTab = validTabs.includes(rawTab as WorkspaceTab)
    ? (rawTab as WorkspaceTab)
    : 'brief';

  return { home: rawHome, target: rawTarget, sector, tab };
}

export default function App() {
  const initialParams = useMemo(() => getInitialUrlParams(), []);
  const [dossiers, setDossiers] = useState<CountryDossier[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [homeId, setHomeId] = useState<string>(initialParams.home);
  const [targetId, setTargetId] = useState<string>(initialParams.target);
  const [sector, setSector] = useState<SectorName>(initialParams.sector);
  const [activeWorkspaceTab, setActiveWorkspaceTab] = useState<WorkspaceTab>(initialParams.tab);

  const [aiSummary, setAiSummary] = useState<string | null>(null);
  const [aiModel, setAiModel] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerFile, setDrawerFile] = useState<string>('tanzania.md');
  const [highlightedSource, setHighlightedSource] = useState<SourceRef | null>(null);

  const [importOpen, setImportOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const isOnline = useOnlineStatus();
  const [usingOfflineCache, setUsingOfflineCache] = useState(false);
  const [offlineCachedAt, setOfflineCachedAt] = useState<string | null>(null);
  const [lastServerSyncAt, setLastServerSyncAt] = useState<string | null>(null);
  const [syncOrigin, setSyncOrigin] = useState<SyncOrigin | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const previousRouteKeyRef = useRef<string | null>(null);

  const fetchDiskDossiers = useCallback(async (isManualRefresh = false) => {
    try {
      setSyncError(null);

      if (isManualRefresh && typeof navigator !== 'undefined' && !navigator.onLine) {
        setSyncError('Device is offline — server sync requires internet connectivity.');
        return;
      }

      if (isManualRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setLoadError(null);

      // Optimistically hydrate from IndexedDB if nothing is in memory yet
      if (!isManualRefresh) {
        const [cachedDossiers, cachedBrief] = await Promise.all([
          readCachedDossiers(),
          readLastLaunchBrief(),
        ]);
        if (cachedDossiers && cachedDossiers.dossiers.length > 0) {
          setDossiers(cachedDossiers.dossiers);
          setOfflineCachedAt(cachedDossiers.cachedAt);
          setLastServerSyncAt(cachedDossiers.lastServerSyncAt ?? null);
          setSyncOrigin(cachedDossiers.syncOrigin ?? 'cache');
          setLoading(false);
        }
        if (cachedBrief && typeof window !== 'undefined') {
          const urlParams = new URLSearchParams(window.location.search);
          if (!urlParams.has('home') && !urlParams.has('target') && !urlParams.has('sector')) {
            setHomeId(cachedBrief.homeId);
            setTargetId(cachedBrief.targetId);
            setSector(cachedBrief.sector);
          }
          if (cachedBrief.aiSummary) {
            setAiSummary(cachedBrief.aiSummary);
            setAiModel(cachedBrief.aiModel);
          }
        }
      }

      let parsed: CountryDossier[] = [];
      let loadedFromServer = false;
      let resolvedOrigin: SyncOrigin = 'cache';
      let serverSyncIso: string | null = null;
      let networkFetchFailed = false;

      try {
        const res = await fetch('/api/dossiers');
        const contentType = res.headers.get('content-type') || '';
        if (res.ok && contentType.includes('application/json')) {
          const data = (await res.json()) as { dossiers?: RawDossierPayload[] };
          if (Array.isArray(data.dossiers) && data.dossiers.length > 0) {
            parsed = data.dossiers
              .map((item) => parseDossierMarkdown(item.rawMarkdown, item.fileName))
              .sort((a, b) => a.countryName.localeCompare(b.countryName));
            loadedFromServer = true;
            resolvedOrigin = 'server';
            serverSyncIso = new Date().toISOString();
          }
        }
      } catch {
        networkFetchFailed = true;
      }

      if (!loadedFromServer) {
        const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
        const cached = await readCachedDossiers();
        if (isOffline && cached && cached.dossiers.length > 0) {
          setDossiers((prev) => (prev.length > 0 ? prev : cached.dossiers));
          setUsingOfflineCache(true);
          setOfflineCachedAt(cached.cachedAt);
          setLastServerSyncAt(cached.lastServerSyncAt ?? null);
          setSyncOrigin(cached.syncOrigin ?? 'cache');
          setLoadError(null);
          if (isManualRefresh) {
            setSyncError('Device is offline — local IndexedDB cache preserved.');
          }
          return;
        }

        const bundled = getBundledDossiers();
        if (bundled.length > 0) {
          parsed = bundled
            .map((item) => parseDossierMarkdown(item.rawMarkdown, item.fileName))
            .sort((a, b) => a.countryName.localeCompare(b.countryName));
          resolvedOrigin = 'bundle';
          setUsingOfflineCache(isOffline);
          setOfflineCachedAt(new Date().toISOString());
          setSyncOrigin('bundle');
          if (cached?.lastServerSyncAt) {
            setLastServerSyncAt(cached.lastServerSyncAt);
          }
          if (isManualRefresh && networkFetchFailed) {
            setSyncError('Unable to reach server /api/dossiers — bundled snapshot retained.');
          }
        } else if (cached && cached.dossiers.length > 0) {
          setDossiers((prev) => (prev.length > 0 ? prev : cached.dossiers));
          setUsingOfflineCache(true);
          setOfflineCachedAt(cached.cachedAt);
          setLastServerSyncAt(cached.lastServerSyncAt ?? null);
          setSyncOrigin(cached.syncOrigin ?? 'cache');
          setLoadError(null);
          if (isManualRefresh) {
            setSyncError('Unable to reach server — serving local IndexedDB cache.');
          }
          return;
        } else {
          throw new Error('Unable to load dossier files from /api/dossiers, cache, or bundle.');
        }
      } else {
        setUsingOfflineCache(false);
        setOfflineCachedAt(serverSyncIso);
        setLastServerSyncAt(serverSyncIso);
        setSyncOrigin('server');
      }

      setDossiers((prev) => {
        const diskIds = new Set(parsed.map((p) => p.id));
        const customOnly = prev.filter((p) => !diskIds.has(p.id));
        const merged = [...parsed, ...customOnly].sort((a, b) =>
          a.countryName.localeCompare(b.countryName),
        );
        void cacheParsedDossiers(merged, {
          syncOrigin: resolvedOrigin,
          lastServerSyncAt: serverSyncIso,
        }).then((savedMeta) => {
          setOfflineCachedAt(savedMeta.cachedAt);
          if (savedMeta.lastServerSyncAt) {
            setLastServerSyncAt(savedMeta.lastServerSyncAt);
          }
        });
        return merged;
      });

      if (parsed.length > 0) {
        setHomeId((current) =>
          parsed.some((d) => d.id === current) ? current : parsed[0].id,
        );
        setTargetId((current) =>
          parsed.some((d) => d.id === current)
            ? current
            : (parsed[1]?.id ?? parsed[0].id),
        );
      }
    } catch (err) {
      const cached = await readCachedDossiers();
      if (cached && cached.dossiers.length > 0) {
        setDossiers((prev) => (prev.length > 0 ? prev : cached.dossiers));
        setUsingOfflineCache(true);
        setOfflineCachedAt(cached.cachedAt);
        setLoadError(null);
      } else {
        setLoadError(err instanceof Error ? err.message : 'Unable to load country dossiers');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchDiskDossiers(false);
  }, [fetchDiskDossiers]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const routeKey = `${homeId}:${targetId}:${sector}`;
    if (previousRouteKeyRef.current !== null && previousRouteKeyRef.current !== routeKey) {
      setAiSummary(null);
      setAiModel(null);
      setAiError(null);
    }
    previousRouteKeyRef.current = routeKey;
  }, [homeId, targetId, sector]);

  useEffect(() => {
    if (typeof window === 'undefined' || dossiers.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    params.set('home', homeId);
    params.set('target', targetId);
    params.set('sector', sector);
    params.set('tab', activeWorkspaceTab);
    const nextUrl = `${window.location.pathname}?${params.toString()}${window.location.hash}`;
    window.history.replaceState(null, '', nextUrl);
  }, [homeId, targetId, sector, activeWorkspaceTab, dossiers.length]);

  const homeDossier = useMemo(
    () => dossiers.find((d) => d.id === homeId) || dossiers[0],
    [dossiers, homeId],
  );
  const targetDossier = useMemo(
    () => dossiers.find((d) => d.id === targetId) || dossiers[1] || dossiers[0],
    [dossiers, targetId],
  );

  const brief = useMemo(() => {
    if (!homeDossier || !targetDossier) return null;
    return buildLaunchBrief(homeDossier, targetDossier, sector);
  }, [homeDossier, targetDossier, sector]);

  useEffect(() => {
    if (!brief) return;
    void cacheLastLaunchBrief({
      homeId: brief.home.id,
      targetId: brief.target.id,
      sector: brief.sector,
      brief,
      aiSummary,
      aiModel,
    });
  }, [brief, aiSummary, aiModel]);

  const requiredDocsCount = useMemo(
    () => (brief ? buildRequiredDocuments(brief).length : 0),
    [brief],
  );

  const handleSwapCountries = () => {
    setHomeId(targetId);
    setTargetId(homeId);
  };

  const handleInspectSource = (source: SourceRef) => {
    setDrawerFile(source.file);
    setHighlightedSource(source);
    setDrawerOpen(true);
  };

  const handleImportFiles = async (items: RawDossierPayload[], saveToDisk: boolean) => {
    if (saveToDisk) {
      try {
        const res = await fetch('/api/dossiers/upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ files: items }),
        });
        if (res.ok) {
          await fetchDiskDossiers(true);
        } else if (res.status !== 404 && res.status !== 405) {
          const errPayload = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(errPayload.error || `Failed to save dossier to disk (${res.status})`);
        }
      } catch (err) {
        if (err instanceof Error && err.message.startsWith('Failed to save dossier')) {
          throw err;
        }
        // Static/serverless hosts do not allow disk writes; persist locally in IndexedDB below
      }
    }

    const newlyParsed = items.map((item) =>
      parseDossierMarkdown(item.rawMarkdown, item.fileName),
    );
    setDossiers((prev) => {
      const map = new Map(prev.map((d) => [d.id, d]));
      for (const item of newlyParsed) {
        map.set(item.id, item);
      }
      const next = Array.from(map.values()).sort((a, b) =>
        a.countryName.localeCompare(b.countryName),
      );
      void cacheParsedDossiers(next);
      return next;
    });
    if (newlyParsed.length === 1) {
      setTargetId(newlyParsed[0].id);
    } else if (newlyParsed.length >= 2) {
      setHomeId(newlyParsed[0].id);
      setTargetId(newlyParsed[1].id);
    }
  };

  const handleGenerateAiSummary = async () => {
    if (!brief) return;
    setAiLoading(true);
    setAiError(null);

    try {
      const briefContext = {
        route: `${brief.home.countryName} (${brief.home.fileName}) -> ${brief.target.countryName} (${brief.target.fileName})`,
        sector: brief.sector,
        regulators: brief.regulators.map((r) => ({
          role: r.role,
          home: `${r.homeName} [${r.homeSource.file} ${r.homeSource.section}]`,
          target: `${r.targetName} [${r.targetSource.file} ${r.targetSource.section}]`,
        })),
        targetComplianceSteps: brief.compliance.targetSteps,
        complianceSource: `${brief.compliance.targetSource.file} ${brief.compliance.targetSource.section}`,
        taxes: {
          corporateTaxHome: `${brief.taxes.corporateTax.homeRaw} [${brief.taxes.corporateTax.homeSource.file} §5]`,
          corporateTaxTarget: `${brief.taxes.corporateTax.targetRaw} [${brief.taxes.corporateTax.targetSource.file} §5]`,
          vatHome: `${brief.taxes.vat.homeRaw} [${brief.taxes.vat.homeSource.file} §5]`,
          vatTarget: `${brief.taxes.vat.targetRaw} [${brief.taxes.vat.targetSource.file} §5]`,
        },
        languages: {
          homeOfficial: brief.languages.homeOfficial.value,
          targetOfficial: brief.languages.targetOfficial.value,
          shift: brief.languages.shiftSummary,
        },
        blocs: {
          home: brief.blocs.homeBlocs.value,
          target: brief.blocs.targetBlocs.value,
          shared: brief.blocs.sharedBlocs,
          corridor: brief.blocs.corridorSummary,
        },
        topVerifyFlags: brief.verifyFlags.slice(0, 5).map((f) => ({
          severity: f.severity,
          source: `${f.source.file} ${f.source.section} line ${f.source.line}`,
          title: f.title,
        })),
      };

      const res = await fetch('/api/summarize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ briefContext }),
      });

      const payload = (await res.json()) as {
        summary?: string;
        model?: string;
        error?: string;
      };

      if (!res.ok || !payload.summary) {
        throw new Error(payload.error || `HTTP ${res.status}`);
      }

      setAiSummary(payload.summary);
      setAiModel(payload.model || 'gemini-4-hydrogen');
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to generate summary');
    } finally {
      setAiLoading(false);
    }
  };

  const handleDownloadMarkdown = () => {
    if (!brief) return;
    let verifiedFlags: Record<string, { verified: boolean; note: string }> | undefined;
    try {
      const saved = localStorage.getItem(`cbn-verified:${brief.home.id}:${brief.target.id}`);
      if (saved) {
        verifiedFlags = JSON.parse(saved) as Record<string, { verified: boolean; note: string }>;
      }
    } catch {
      // Ignore storage read errors
    }
    const md = exportBriefToMarkdown(brief, aiSummary, verifiedFlags);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `launch-brief-${brief.home.id}-to-${brief.target.id}-${brief.sector.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setExportMenuOpen(false);
  };

  const handleDownloadHighFidelityPdf = () => {
    if (!brief) return;
    let verifiedFlags: Record<string, { verified: boolean; note: string }> | undefined;
    try {
      const saved = localStorage.getItem(`cbn-verified:${brief.home.id}:${brief.target.id}`);
      if (saved) {
        verifiedFlags = JSON.parse(saved) as Record<string, { verified: boolean; note: string }>;
      }
    } catch {
      // Ignore storage read errors
    }
    generateLaunchBriefPdf(brief, {
      allDossiers: dossiers,
      aiSummary,
      verifiedFlags,
      download: true,
    });
    setExportMenuOpen(false);
  };

  const handlePrintPdf = () => {
    setExportMenuOpen(false);
    window.print();
  };

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col overflow-x-clip">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="no-print bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 lg:gap-8">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1 lg:flex-initial">
            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-expanded={mobileNavOpen}
              aria-label="Toggle navigation menu"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer shrink-0"
            >
              {mobileNavOpen ? (
                <X className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Menu className="w-5 h-5" aria-hidden="true" />
              )}
            </button>
            <a
              href="#top"
              className="inline-flex items-center gap-2 text-sm sm:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap lg:shrink-0 font-display min-w-0"
            >
              <BrandMark className="w-6 h-6 sm:w-7 sm:h-7 shrink-0" />
              <span className="truncate">Cross-Border Navigator</span>
            </a>
          </div>

          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-4 xl:gap-5 text-sm font-medium text-slate-600"
          >
            <button
              type="button"
              onClick={() => setActiveWorkspaceTab('brief')}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Launch Brief
            </button>
            <button
              type="button"
              onClick={() => setActiveWorkspaceTab('risk')}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Risk Matrix
            </button>
            <button
              type="button"
              onClick={() => setActiveWorkspaceTab('map')}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Strategy Map
            </button>
            <button
              type="button"
              onClick={() => setActiveWorkspaceTab('markets')}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Markets
            </button>
            <button
              type="button"
              onClick={() => setActiveWorkspaceTab('documents')}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Documents
            </button>
            <button
              type="button"
              onClick={() => {
                if (targetDossier) setDrawerFile(targetDossier.fileName);
                setHighlightedSource(null);
                setDrawerOpen(true);
              }}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Source Dossiers
            </button>
          </nav>

          <div className="relative shrink-0" ref={exportMenuRef}>
            <button
              type="button"
              onClick={() => setExportMenuOpen((open) => !open)}
              disabled={!brief}
              aria-expanded={exportMenuOpen}
              className={BTN_PRIMARY_DARK}
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Export Brief</span>
            </button>

            {exportMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-64 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 z-40"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleDownloadHighFidelityPdf}
                  className="w-full px-4 py-2.5 text-left text-xs font-medium text-slate-900 hover:bg-emerald-50 flex items-center gap-2.5 cursor-pointer"
                >
                  <FileDown className="w-4 h-4 text-emerald-800 shrink-0" aria-hidden="true" />
                  <span>Download High-Fidelity PDF (.pdf)</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleDownloadMarkdown}
                  className="w-full px-4 py-2.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                >
                  <FileText className="w-4 h-4 text-emerald-800 shrink-0" aria-hidden="true" />
                  <span>Download Markdown (.md)</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={handlePrintPdf}
                  className="w-full px-4 py-2.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4 text-emerald-800 shrink-0" aria-hidden="true" />
                  <span>Print View</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleCopyShareLink}
                  className="w-full px-4 py-2.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer border-t border-slate-100 mt-1 pt-2.5"
                >
                  {linkCopied ? (
                    <Check className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
                  ) : (
                    <Link2 className="w-4 h-4 text-emerald-800 shrink-0" aria-hidden="true" />
                  )}
                  <span>{linkCopied ? 'Corridor Link Copied' : 'Copy Shareable Corridor Link'}</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Mobile & Tablet Navigation Drawer */}
        {mobileNavOpen && (
          <nav
            aria-label="Mobile navigation"
            className="lg:hidden border-t border-slate-200 bg-white px-4 py-3 grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs font-medium text-slate-700"
          >
            {(
              [
                ['brief', 'Launch Brief'],
                ['risk', 'Risk Assessment'],
                ['map', 'Strategy Map'],
                ['markets', 'Compare Markets'],
                ['documents', 'Documents Needed'],
                ['checklist', 'Checklist & Playbook'],
                ['security', 'Security Audit'],
              ] as const
            ).map(([tabKey, label]) => (
              <button
                key={tabKey}
                type="button"
                onClick={() => {
                  setActiveWorkspaceTab(tabKey);
                  setMobileNavOpen(false);
                }}
                className={`min-h-[40px] px-3 py-2 rounded-lg text-left border cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 ${
                  activeWorkspaceTab === tabKey
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                if (targetDossier) setDrawerFile(targetDossier.fileName);
                setHighlightedSource(null);
                setDrawerOpen(true);
                setMobileNavOpen(false);
              }}
              className="col-span-2 sm:col-span-3 min-h-[40px] px-3 py-2 rounded-lg text-left border border-emerald-200 bg-emerald-50 text-emerald-900 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
            >
              Inspect Source Markdown Dossiers ({dossiers.length})
            </button>
            <div className="col-span-2 sm:col-span-3 empty:hidden">
              <PWAInstallButton className="w-full justify-center" />
            </div>
          </nav>
        )}
      </header>

      <main
        id="top"
        className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-5 sm:space-y-6"
      >
        {/* Hero Title & Context */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2 max-w-3xl">
            <p className="text-xs font-medium text-slate-500">
              Africa Regulatory Launch Brief · Parsed Directly from Country Markdown Dossiers
            </p>
            <h1 className="text-xl sm:text-3xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
              {brief
                ? `${brief.home.countryName} to ${brief.target.countryName} — ${brief.sector} Launch Brief`
                : 'Cross-Border Regulatory & Tax Launch Brief'}
            </h1>
            <p className="text-sm text-slate-600 max-w-2xl leading-relaxed">
              Side-by-side regulators, compliance steps, tax deltas, required documents, launch playbooks, security readiness, and automated dossier audits.
            </p>
          </div>

          {brief && (
            <div className="no-print flex items-center gap-2 text-xs text-slate-500 font-mono">
              <span>Sources:</span>
              <button
                type="button"
                onClick={() => {
                  setDrawerFile(brief.home.fileName);
                  setHighlightedSource(null);
                  setDrawerOpen(true);
                }}
                className="underline decoration-slate-300 hover:text-emerald-800 cursor-pointer"
              >
                {brief.home.fileName}
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => {
                  setDrawerFile(brief.target.fileName);
                  setHighlightedSource(null);
                  setDrawerOpen(true);
                }}
                className="underline decoration-slate-300 hover:text-emerald-800 cursor-pointer"
              >
                {brief.target.fileName}
              </button>
            </div>
          )}
        </div>

        {/* Offline Connectivity Guard */}
        <OfflineConnectivityGuard
          lastServerSyncAt={lastServerSyncAt}
          lastCachedAt={offlineCachedAt}
        />

        {/* Workspace Route & Sector Controls */}
        <RouteControlBar
          dossiers={dossiers}
          homeId={homeId}
          targetId={targetId}
          sector={sector}
          onHomeChange={setHomeId}
          onTargetChange={setTargetId}
          onSwapCountries={handleSwapCountries}
          onSectorChange={setSector}
          onOpenImport={() => setImportOpen(true)}
          onRefreshDisk={() => fetchDiskDossiers(true)}
          isRefreshing={refreshing}
        />

        {/* Workspace View Switcher */}
        {brief && (
          <div
            role="tablist"
            aria-label="Founder workspace sections"
            className="no-print flex items-center gap-1 p-1.5 bg-white border border-slate-200 rounded-xl overflow-x-auto md:flex-wrap"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeWorkspaceTab === 'brief'}
              onClick={() => setActiveWorkspaceTab('brief')}
              className={`min-h-[38px] sm:min-h-[36px] px-3 py-2 text-xs font-medium rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 ${
                activeWorkspaceTab === 'brief'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <Compass className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Launch Brief ({brief.verifyFlags.length})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeWorkspaceTab === 'risk'}
              onClick={() => setActiveWorkspaceTab('risk')}
              className={`min-h-[38px] sm:min-h-[36px] px-3 py-2 text-xs font-medium rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 ${
                activeWorkspaceTab === 'risk'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <Activity className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Risk Assessment</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeWorkspaceTab === 'map'}
              onClick={() => setActiveWorkspaceTab('map')}
              className={`min-h-[38px] sm:min-h-[36px] px-3 py-2 text-xs font-medium rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 ${
                activeWorkspaceTab === 'map'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <MapPinned className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Strategy Map</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeWorkspaceTab === 'markets'}
              onClick={() => setActiveWorkspaceTab('markets')}
              className={`min-h-[38px] sm:min-h-[36px] px-3 py-2 text-xs font-medium rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 ${
                activeWorkspaceTab === 'markets'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <Globe2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Compare Markets ({Math.max(0, dossiers.length - 1)})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeWorkspaceTab === 'documents'}
              onClick={() => setActiveWorkspaceTab('documents')}
              className={`min-h-[38px] sm:min-h-[36px] px-3 py-2 text-xs font-medium rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 ${
                activeWorkspaceTab === 'documents'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <FileCheck2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Documents ({requiredDocsCount})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeWorkspaceTab === 'checklist'}
              onClick={() => setActiveWorkspaceTab('checklist')}
              className={`min-h-[38px] sm:min-h-[36px] px-3 py-2 text-xs font-medium rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 ${
                activeWorkspaceTab === 'checklist'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <ClipboardCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Checklist &amp; Playbook</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeWorkspaceTab === 'security'}
              onClick={() => setActiveWorkspaceTab('security')}
              className={`min-h-[38px] sm:min-h-[36px] px-3 py-2 text-xs font-medium rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 ${
                activeWorkspaceTab === 'security'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Security Audit</span>
            </button>
          </div>
        )}

        {loading ? (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
            <div className="h-4 w-48 bg-slate-200 rounded mx-auto animate-pulse" />
            <div className="h-3 w-72 bg-slate-100 rounded mx-auto animate-pulse" />
            <p className="text-xs text-slate-500">Reading country dossiers from africa-regulatory/...</p>
          </div>
        ) : loadError ? (
          <div
            role="alert"
            className="bg-white border border-red-200 rounded-xl p-6 flex items-start gap-3 text-sm text-red-800"
          >
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-700" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold">Unable to load dossier files</p>
              <p className="text-red-700">{loadError}</p>
            </div>
          </div>
        ) : brief ? (
          <>
            {usingOfflineCache && isOnline && (
              <div
                role="status"
                className="no-print bg-amber-50 border border-amber-200 rounded-xl px-5 py-3 text-xs text-amber-950"
              >
                Serving cached dossier data and last generated brief from IndexedDB
                {offlineCachedAt ? ` (last synced ${new Date(offlineCachedAt).toLocaleString()})` : ''}.
              </div>
            )}

            {brief.home.id === brief.target.id && (
              <div
                role="status"
                className="no-print bg-amber-50 border border-amber-200 rounded-xl px-5 py-3 text-xs text-amber-900"
              >
                Home and target country are currently set to <strong>{brief.home.countryName}</strong>. Choose a second country or load additional <code className="font-mono">.md</code> dossiers to compare cross-border differences.
              </div>
            )}

            {activeWorkspaceTab === 'brief' && (
              <div className="space-y-8">
                <BriefOverviewStrip
                  brief={brief}
                  aiSummary={aiSummary}
                  aiModel={aiModel}
                  aiLoading={aiLoading}
                  aiError={aiError}
                  isOnline={isOnline}
                  onGenerateAiSummary={handleGenerateAiSummary}
                  onInspectSource={handleInspectSource}
                />

                <BriefSections brief={brief} onInspectSource={handleInspectSource} />

                <RegulatoryTimeline brief={brief} onInspectSource={handleInspectSource} />

                <ComplianceCalendar brief={brief} onInspectSource={handleInspectSource} />

                <VerifyFirstPanel
                  homeId={brief.home.id}
                  targetId={brief.target.id}
                  flags={brief.verifyFlags}
                  activeSector={brief.sector}
                  onInspectSource={handleInspectSource}
                />
              </div>
            )}

            {activeWorkspaceTab === 'risk' && (
              <RiskAssessmentView brief={brief} onInspectSource={handleInspectSource} />
            )}

            {activeWorkspaceTab === 'map' && (
              <ExpansionStrategyMap
                brief={brief}
                dossiers={dossiers}
                onSelectHome={(nextHome) => setHomeId(nextHome)}
                onSelectTarget={(nextTarget) => setTargetId(nextTarget)}
                onInspectSource={handleInspectSource}
              />
            )}

            {activeWorkspaceTab === 'markets' && (
              <MarketExplorerView
                brief={brief}
                dossiers={dossiers}
                onSelectCorridor={(nextHome, nextTarget, nextSector) => {
                  setHomeId(nextHome);
                  setTargetId(nextTarget);
                  setSector(nextSector);
                  setActiveWorkspaceTab('brief');
                }}
                onSelectTarget={(nextTarget) => {
                  setTargetId(nextTarget);
                  setActiveWorkspaceTab('brief');
                }}
                onInspectSource={handleInspectSource}
              />
            )}

            {activeWorkspaceTab === 'documents' && (
              <DocumentsNeededView brief={brief} onInspectSource={handleInspectSource} />
            )}

            {activeWorkspaceTab === 'checklist' && (
              <PlaybookAndSecurityView
                mode="checklist"
                brief={brief}
                onInspectSource={handleInspectSource}
              />
            )}

            {activeWorkspaceTab === 'security' && (
              <PlaybookAndSecurityView
                mode="security"
                brief={brief}
                onInspectSource={handleInspectSource}
              />
            )}

            {/* Methodology */}
            <section
              id="methodology"
              aria-labelledby="heading-methodology"
              className="no-print bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-3"
            >
              <h2 id="heading-methodology" className="text-sm font-semibold text-slate-900">
                How This Navigator Reads Dossiers (Zero Hardcoding)
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Every regulator name, compliance step, tax percentage, language, and regional bloc above is parsed live at runtime from the Markdown files in <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">africa-regulatory/*.md</code> (plus any <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">.md</code> files you upload). The automated auditor cross-checks Section 1 blocs against Section 2 harmonisation claims, checks Section 4 sector rows for leaked Section 5 VAT/corporate-tax percentages or swapped regulators, and flags generic unlocalized agencies and verification tags with exact line numbers.
              </p>
            </section>
          </>
        ) : null}
      </main>

      <footer className="border-t border-slate-200 bg-white pt-5 pb-20 sm:pb-6 mt-10 sm:mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-slate-500">
          <p>
            Planning reference only — dossiers, playbooks, and launch briefs are not legal, tax, or financial advice. Verify each item with the named authority before commitment.
          </p>
          <p className="font-mono shrink-0">Source: africa-regulatory/*.md · playbooks/*.md</p>
        </div>
      </footer>

      <DossierDrawer
        isOpen={drawerOpen}
        dossiers={dossiers}
        activeFile={drawerFile}
        homeFile={homeDossier?.fileName}
        targetFile={targetDossier?.fileName}
        highlightedSource={highlightedSource}
        flags={brief?.verifyFlags || []}
        lastServerSyncAt={lastServerSyncAt}
        lastCachedAt={offlineCachedAt}
        syncOrigin={syncOrigin}
        isOnline={isOnline}
        isSyncing={refreshing}
        syncError={syncError}
        onManualRefreshSync={() => fetchDiskDossiers(true)}
        onSelectFile={(file) => {
          setDrawerFile(file);
          setHighlightedSource(null);
        }}
        onClose={() => setDrawerOpen(false)}
      />

      <ImportDossierModal
        isOpen={importOpen}
        dossiers={dossiers}
        homeId={homeId}
        targetId={targetId}
        onClose={() => setImportOpen(false)}
        onRefreshDisk={() => fetchDiskDossiers(true)}
        onSelectHome={setHomeId}
        onSelectTarget={setTargetId}
        onInspectFile={(fileName) => {
          setDrawerFile(fileName);
          setHighlightedSource(null);
          setDrawerOpen(true);
        }}
        onImportFiles={handleImportFiles}
      />

      <AdvisorChatDrawer
        isOpen={chatOpen}
        brief={brief}
        isOnline={isOnline}
        onClose={() => setChatOpen(false)}
      />

      {/* Floating Ask AI Advisor Chatbot Button (anchored directly beneath the modal) */}
      <button
        type="button"
        onClick={() => setChatOpen((open) => !open)}
        aria-label={chatOpen ? 'Close AI Advisor' : 'Ask AI Advisor'}
        aria-haspopup="dialog"
        aria-expanded={chatOpen}
        className={`no-print fixed bottom-4 right-4 sm:bottom-5 sm:right-6 z-50 h-11 px-4 inline-flex items-center gap-2 text-xs font-semibold text-white rounded-xl shadow-lg border transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 ${
          chatOpen
            ? 'bg-emerald-900 hover:bg-slate-900 border-emerald-700'
            : 'bg-slate-900 hover:bg-emerald-900 border-slate-700/80'
        }`}
      >
        {chatOpen ? (
          <X className="w-4 h-4 shrink-0" aria-hidden="true" />
        ) : (
          <MessageSquare className="w-4 h-4 shrink-0" aria-hidden="true" />
        )}
        <span>{chatOpen ? 'Close Advisor' : 'Ask AI Advisor'}</span>
      </button>
    </div>
  );
}
