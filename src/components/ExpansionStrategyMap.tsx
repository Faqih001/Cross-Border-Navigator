import { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { Feature, FeatureCollection, Geometry } from 'geojson';
import {
  ArrowRight,
  CheckCircle2,
  Compass,
  Globe2,
  MapPin,
  Minus,
  Plus,
  RotateCcw,
  AlertTriangle,
  AlertCircle,
} from 'lucide-react';
import {
  AfricaMapNode,
  AFRICA_DOSSIER_ID_BY_ISO,
  buildCorridorStrategy,
  EXTRA_AFRICA_CONTEXT_ISOS,
} from '../lib/strategyMap';
import { CountryDossier, LaunchBrief, SourceRef } from '../lib/types';
import { SourceTag } from './SourceTag';
import { BTN_COMPACT_EMERALD, BTN_COMPACT_OUTLINE, BTN_FILTER } from './uiButton';

interface ExpansionStrategyMapProps {
  brief: LaunchBrief;
  dossiers: CountryDossier[];
  onSelectHome: (homeId: string) => void;
  onSelectTarget: (targetId: string) => void;
  onInspectSource: (source: SourceRef) => void;
}

type MapMode = 'blocs' | 'ease';

interface CountryFeatureProps {
  name?: string;
}

type AfricaFeature = Feature<Geometry, CountryFeatureProps>;

const SVG_WIDTH = 720;
const SVG_HEIGHT = 640;

export function ExpansionStrategyMap({
  brief,
  dossiers,
  onSelectHome,
  onSelectTarget,
  onInspectSource,
}: ExpansionStrategyMapProps) {
  const [africaGeo, setAfricaGeo] = useState<FeatureCollection<Geometry, CountryFeatureProps> | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [mapMode, setMapMode] = useState<MapMode>('blocs');
  const [activeBlocFilter, setActiveBlocFilter] = useState<string>('corridor');
  const [inspectedCountryId, setInspectedCountryId] = useState<string>(brief.target.id);
  const [hoveredNode, setHoveredNode] = useState<{
    node: AfricaMapNode;
    x: number;
    y: number;
  } | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const zoomBehaviorRef = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null);

  const strategy = useMemo(
    () => buildCorridorStrategy(brief, dossiers, brief.sector),
    [brief, dossiers],
  );

  // Sync inspected card with active target when user swaps route outside map
  useEffect(() => {
    setInspectedCountryId(brief.target.id);
    setActiveBlocFilter('corridor');
  }, [brief.home.id, brief.target.id]);

  // Load world-atlas 50m TopoJSON lazily and extract African continent features
  useEffect(() => {
    let cancelled = false;
    import('world-atlas/countries-50m.json')
      .then((mod) => {
        if (cancelled) return;
        const topo = (mod.default || mod) as unknown as Topology<{
          countries: GeometryCollection<CountryFeatureProps>;
        }>;
        const world = feature(topo, topo.objects.countries) as FeatureCollection<
          Geometry,
          CountryFeatureProps
        >;
        const africaFeatures = world.features.filter((f) => {
          const iso = f.id !== undefined ? String(f.id).padStart(3, '0') : '';
          const name = String(f.properties?.name || '');
          return (
            Boolean(AFRICA_DOSSIER_ID_BY_ISO[iso]) ||
            EXTRA_AFRICA_CONTEXT_ISOS.has(iso) ||
            name === 'Somaliland'
          );
        });
        setAfricaGeo({
          type: 'FeatureCollection',
          features: africaFeatures,
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setGeoError(err instanceof Error ? err.message : 'Unable to load Africa map geometry');
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Render D3 geo map whenever geo, corridor, mode, bloc filter, or selected country changes
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl || !africaGeo) return;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const defs = svg.append('defs');

    // Arrowhead marker for corridor arc
    const marker = defs
      .append('marker')
      .attr('id', 'corridor-arrow')
      .attr('viewBox', '0 -5 10 10')
      .attr('refX', 7)
      .attr('refY', 0)
      .attr('markerWidth', 6)
      .attr('markerHeight', 6)
      .attr('orient', 'auto');
    marker
      .append('path')
      .attr('d', 'M0,-4L9,0L0,4Z')
      .attr('fill', '#047857');

    // Subtle map backdrop
    svg
      .append('rect')
      .attr('width', SVG_WIDTH)
      .attr('height', SVG_HEIGHT)
      .attr('fill', '#F8FAFC');

    const rootG = svg.append('g').attr('class', 'map-zoom-layer');

    const projection = d3
      .geoNaturalEarth1()
      .fitExtent(
        [
          [30, 28],
          [SVG_WIDTH - 30, SVG_HEIGHT - 28],
        ],
        africaGeo,
      );

    const pathGen = d3.geoPath(projection);

    // Subtle graticule lines
    const graticule = d3.geoGraticule10();
    rootG
      .append('path')
      .datum(graticule)
      .attr('d', pathGen as unknown as string)
      .attr('fill', 'none')
      .attr('stroke', '#E2E8F0')
      .attr('stroke-width', 0.6)
      .attr('stroke-dasharray', '2,3');

    const easeColorScale = d3
      .scaleSequential(d3.interpolateYlGn)
      .domain([20, 100]);

    const getCountryFill = (feat: AfricaFeature): string => {
      const iso = feat.id !== undefined ? String(feat.id).padStart(3, '0') : '';
      const node = strategy.nodesByIso[iso];
      if (!node) return '#EDF2F7';

      if (node.dossier.id === brief.home.id) return '#0F172A'; // Home Slate-900
      if (node.dossier.id === brief.target.id) return '#047857'; // Target Emerald-700

      if (mapMode === 'ease') {
        return easeColorScale(node.easeFromHome);
      }

      if (activeBlocFilter === 'corridor') {
        if (node.sharedWithCorridor.length > 0) return '#6EE7B7';
        if (node.sharedWithHome.length > 0) return '#D1FAE5';
        return '#E2E8F0';
      }

      const matchesBloc = node.subBlocs.some(
        (b) => b.toUpperCase() === activeBlocFilter.toUpperCase(),
      );
      return matchesBloc ? '#34D399' : '#E2E8F0';
    };

    const getCountryStroke = (feat: AfricaFeature): { stroke: string; width: number } => {
      const iso = feat.id !== undefined ? String(feat.id).padStart(3, '0') : '';
      const node = strategy.nodesByIso[iso];
      if (!node) return { stroke: '#CBD5E1', width: 0.7 };
      if (node.dossier.id === brief.home.id || node.dossier.id === brief.target.id) {
        return { stroke: '#FFFFFF', width: 1.5 };
      }
      if (node.dossier.id === inspectedCountryId) {
        return { stroke: '#0F172A', width: 1.8 };
      }
      return { stroke: '#FFFFFF', width: 0.85 };
    };

    // Draw country polygons
    const countriesGroup = rootG.append('g').attr('class', 'countries-layer');
    countriesGroup
      .selectAll<SVGPathElement, AfricaFeature>('path.country-shape')
      .data(africaGeo.features)
      .enter()
      .append('path')
      .attr('class', 'country-shape')
      .attr('d', (d) => pathGen(d) || '')
      .attr('fill', (d) => getCountryFill(d))
      .attr('stroke', (d) => getCountryStroke(d).stroke)
      .attr('stroke-width', (d) => getCountryStroke(d).width)
      .style('cursor', (d) => {
        const iso = d.id !== undefined ? String(d.id).padStart(3, '0') : '';
        return strategy.nodesByIso[iso] ? 'pointer' : 'default';
      })
      .style('transition', 'fill 160ms ease, opacity 160ms ease')
      .on('mouseenter', function (event, d) {
        const iso = d.id !== undefined ? String(d.id).padStart(3, '0') : '';
        const node = strategy.nodesByIso[iso];
        if (!node) return;
        d3.select(this).attr('opacity', 0.86);
        const rect = svgEl.getBoundingClientRect();
        setHoveredNode({
          node,
          x: event.clientX - rect.left,
          y: event.clientY - rect.top,
        });
      })
      .on('mousemove', function (event, d) {
        const iso = d.id !== undefined ? String(d.id).padStart(3, '0') : '';
        const node = strategy.nodesByIso[iso];
        if (!node) return;
        const rect = svgEl.getBoundingClientRect();
        setHoveredNode({
          node,
          x: event.clientX - rect.left,
          y: event.clientY - rect.top,
        });
      })
      .on('mouseleave', function () {
        d3.select(this).attr('opacity', 1);
        setHoveredNode(null);
      })
      .on('click', (_event, d) => {
        const iso = d.id !== undefined ? String(d.id).padStart(3, '0') : '';
        const node = strategy.nodesByIso[iso];
        if (node) {
          setInspectedCountryId(node.dossier.id);
        }
      });

    // Helper to get geographic lon/lat centroid for a dossier ID
    const getCentroidLonLat = (dossierId: string): [number, number] | null => {
      const node = strategy.nodesById[dossierId];
      if (!node?.isoNumeric) return null;
      const feat = africaGeo.features.find(
        (f) => f.id !== undefined && String(f.id).padStart(3, '0') === node.isoNumeric,
      );
      if (!feat) return null;
      return d3.geoCentroid(feat);
    };

    // Draw clickable small markers for island dossiers so tiny islands are easy to tap
    const islandIds = ['cabo-verde', 'comoros', 'mauritius', 'sao-tome-and-principe', 'seychelles'];
    const islandGroup = rootG.append('g').attr('class', 'island-markers');
    islandIds.forEach((id) => {
      const node = strategy.nodesById[id];
      const lonLat = getCentroidLonLat(id);
      if (!node || !lonLat) return;
      const pt = projection(lonLat);
      if (!pt) return;

      const isHome = id === brief.home.id;
      const isTarget = id === brief.target.id;
      const fill = isHome
        ? '#0F172A'
        : isTarget
          ? '#047857'
          : mapMode === 'ease'
            ? easeColorScale(node.easeFromHome)
            : activeBlocFilter === 'corridor'
              ? node.sharedWithCorridor.length > 0
                ? '#34D399'
                : '#94A3B8'
              : node.subBlocs.some((b) => b.toUpperCase() === activeBlocFilter.toUpperCase())
                ? '#34D399'
                : '#94A3B8';

      islandGroup
        .append('circle')
        .attr('cx', pt[0])
        .attr('cy', pt[1])
        .attr('r', isHome || isTarget ? 6.5 : 4.5)
        .attr('fill', fill)
        .attr('stroke', '#FFFFFF')
        .attr('stroke-width', 1.3)
        .style('cursor', 'pointer')
        .on('mouseenter', (event) => {
          const rect = svgEl.getBoundingClientRect();
          setHoveredNode({
            node,
            x: event.clientX - rect.left,
            y: event.clientY - rect.top,
          });
        })
        .on('mouseleave', () => setHoveredNode(null))
        .on('click', () => setInspectedCountryId(node.dossier.id));
    });

    // Draw directional Home -> Target corridor arc
    const homeLonLat = getCentroidLonLat(brief.home.id);
    const targetLonLat = getCentroidLonLat(brief.target.id);

    if (homeLonLat && targetLonLat && brief.home.id !== brief.target.id) {
      const homePt = projection(homeLonLat);
      const targetPt = projection(targetLonLat);

      if (homePt && targetPt) {
        const dx = targetPt[0] - homePt[0];
        const dy = targetPt[1] - homePt[1];
        const dist = Math.hypot(dx, dy);
        // Curve offset perpendicular to chord for crisp visual separation
        const midX = (homePt[0] + targetPt[0]) / 2;
        const midY = (homePt[1] + targetPt[1]) / 2;
        const normX = -dy / (dist || 1);
        const normY = dx / (dist || 1);
        const arcOffset = Math.min(75, Math.max(24, dist * 0.25));
        const ctrlX = midX + normX * arcOffset;
        const ctrlY = midY + normY * arcOffset;

        const arcPath = `M ${homePt[0]},${homePt[1]} Q ${ctrlX},${ctrlY} ${targetPt[0]},${targetPt[1]}`;

        // Outer halo for contrast over dark country fills
        rootG
          .append('path')
          .attr('d', arcPath)
          .attr('fill', 'none')
          .attr('stroke', '#FFFFFF')
          .attr('stroke-width', 4.5)
          .attr('stroke-linecap', 'round')
          .attr('opacity', 0.85)
          .style('pointer-events', 'none');

        rootG
          .append('path')
          .attr('d', arcPath)
          .attr('fill', 'none')
          .attr('stroke', '#047857')
          .attr('stroke-width', 2.4)
          .attr('stroke-dasharray', '6,4')
          .attr('stroke-linecap', 'round')
          .attr('marker-end', 'url(#corridor-arrow)')
          .style('pointer-events', 'none');

        // Home & Target Pin Badges
        const drawPin = (
          pt: [number, number],
          label: string,
          bgColor: string,
        ) => {
          const g = rootG.append('g').style('pointer-events', 'none');
          g.append('circle')
            .attr('cx', pt[0])
            .attr('cy', pt[1])
            .attr('r', 5.5)
            .attr('fill', bgColor)
            .attr('stroke', '#FFFFFF')
            .attr('stroke-width', 2);

          const textW = Math.max(54, label.length * 6.5 + 14);
          const lx = pt[0] - textW / 2;
          const ly = pt[1] - 24;
          g.append('rect')
            .attr('x', lx)
            .attr('y', ly)
            .attr('width', textW)
            .attr('height', 16)
            .attr('rx', 4)
            .attr('fill', bgColor)
            .attr('stroke', '#FFFFFF')
            .attr('stroke-width', 1);

          g.append('text')
            .attr('x', pt[0])
            .attr('y', ly + 11)
            .attr('text-anchor', 'middle')
            .attr('fill', '#FFFFFF')
            .attr('font-size', '9.5px')
            .attr('font-weight', '600')
            .attr('font-family', 'ui-sans-serif, system-ui, sans-serif')
            .text(label);
        };

        drawPin(homePt, `Home: ${brief.home.countryName}`, '#0F172A');
        drawPin(targetPt, `Target: ${brief.target.countryName}`, '#047857');
      }
    }

    // D3 pan & button-driven zoom (ignore wheel so normal page scrolling never locks)
    const zoomBehavior = d3
      .zoom<SVGSVGElement, unknown>()
      .scaleExtent([1, 5])
      .filter((event) => event.type !== 'wheel')
      .on('zoom', (event) => {
        rootG.attr('transform', event.transform.toString());
      });

    svg.call(zoomBehavior);
    zoomBehaviorRef.current = zoomBehavior;
  }, [africaGeo, brief, strategy, mapMode, activeBlocFilter, inspectedCountryId]);

  const handleZoomStep = (factor: number) => {
    if (!svgRef.current || !zoomBehaviorRef.current) return;
    d3.select(svgRef.current)
      .transition()
      .duration(180)
      .call(zoomBehaviorRef.current.scaleBy, factor);
  };

  const handleZoomReset = () => {
    if (!svgRef.current || !zoomBehaviorRef.current) return;
    d3.select(svgRef.current)
      .transition()
      .duration(200)
      .call(zoomBehaviorRef.current.transform, d3.zoomIdentity);
  };

  const inspectedNode: AfricaMapNode | null =
    strategy.nodesById[inspectedCountryId] || strategy.nodesById[brief.target.id] || null;

  return (
    <div className="space-y-6">
      {/* Top Strategy Header */}
      <section
        aria-labelledby="heading-strategy-map"
        className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-4"
      >
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Globe2 className="w-4 h-4 text-emerald-800 shrink-0" aria-hidden="true" />
              <h2 id="heading-strategy-map" className="text-base font-semibold text-slate-900">
                Expansion Strategy Map — {brief.home.countryName} → {brief.target.countryName} ({brief.sector})
              </h2>
            </div>
            <p className="text-xs text-slate-600">
              Interactive D3 geographic view highlighting shared regional trade blocs and ease-of-market-entry alignment across all {dossiers.length} loaded African dossiers
            </p>
          </div>

          {/* Map Coloring Mode Switch */}
          <div
            role="group"
            aria-label="Map overlay mode"
            className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start xl:self-auto max-w-full overflow-x-auto"
          >
            <button
              type="button"
              onClick={() => setMapMode('blocs')}
              className={`min-h-[34px] sm:min-h-[30px] px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 ${
                mapMode === 'blocs'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Shared Regional Blocs
            </button>
            <button
              type="button"
              onClick={() => setMapMode('ease')}
              className={`min-h-[34px] sm:min-h-[30px] px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 ${
                mapMode === 'ease'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Ease-of-Entry Heatmap
            </button>
          </div>
        </div>

        {/* Regional Bloc Filter Strip */}
        <div className="flex items-center gap-1.5 pt-2 border-t border-slate-200 overflow-x-auto sm:flex-wrap pb-0.5 sm:pb-0">
          <span className="text-xs font-medium text-slate-500 mr-1 whitespace-nowrap shrink-0">Highlight bloc:</span>
          <button
            type="button"
            onClick={() => {
              setMapMode('blocs');
              setActiveBlocFilter('corridor');
            }}
            className={`${BTN_FILTER} ${
              mapMode === 'blocs' && activeBlocFilter === 'corridor'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-white hover:text-slate-900'
            }`}
          >
            Corridor Shared ({strategy.corridorSharedSubBlocs.join(', ') || 'AU only'})
          </button>

          {strategy.availableBlocs.map((bloc) => (
            <button
              key={bloc}
              type="button"
              onClick={() => {
                setMapMode('blocs');
                setActiveBlocFilter(bloc);
              }}
              className={`${BTN_FILTER} ${
                mapMode === 'blocs' && activeBlocFilter === bloc
                  ? 'bg-emerald-800 text-white border-emerald-800'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-white hover:text-slate-900'
              }`}
            >
              {bloc}
            </button>
          ))}
        </div>
      </section>

      {/* Main Split: Interactive D3 Map (Left) + Ease-of-Entry & Commonalities (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: D3 Map Canvas */}
        <section
          aria-label="Interactive African corridor map"
          className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden"
        >
          <div className="px-4 sm:px-5 py-3 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50/60">
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-slate-900" aria-hidden="true" />
                <span>Home</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-700" aria-hidden="true" />
                <span>Target</span>
              </span>
              {mapMode === 'blocs' ? (
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-emerald-300" aria-hidden="true" />
                  <span>
                    {activeBlocFilter === 'corridor'
                      ? 'Shared corridor bloc peers'
                      : `${activeBlocFilter} members`}
                  </span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-10 h-2.5 rounded-xs bg-gradient-to-r from-amber-100 via-emerald-300 to-emerald-700" aria-hidden="true" />
                  <span>Lower → Higher Ease Score</span>
                </span>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => handleZoomStep(1.35)}
                aria-label="Zoom in map"
                title="Zoom in"
                className="w-9 h-9 sm:w-8 sm:h-8 inline-flex items-center justify-center text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-md cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => handleZoomStep(0.75)}
                aria-label="Zoom out map"
                title="Zoom out"
                className="w-9 h-9 sm:w-8 sm:h-8 inline-flex items-center justify-center text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-md cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
              >
                <Minus className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handleZoomReset}
                aria-label="Reset map zoom"
                title="Reset map view"
                className="w-9 h-9 sm:w-8 sm:h-8 inline-flex items-center justify-center text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-md cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="relative bg-slate-50 overflow-hidden">
            {geoError ? (
              <div className="p-8 text-center text-xs text-red-700">{geoError}</div>
            ) : !africaGeo ? (
              <div className="h-[380px] sm:h-[520px] flex items-center justify-center text-xs text-slate-500">
                Loading African continent boundaries...
              </div>
            ) : (
              <svg
                ref={svgRef}
                data-testid="expansion-strategy-svg"
                viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
                className="w-full h-auto block select-none"
                role="img"
                aria-label={`D3 map of Africa showing ${brief.home.countryName} to ${brief.target.countryName} corridor`}
              />
            )}

            {/* Hover Tooltip */}
            {hoveredNode && (
              <div
                className="pointer-events-none absolute z-20 w-60 max-w-[calc(100%-1.5rem)] bg-slate-900 text-white rounded-lg px-3 py-2.5 shadow-lg text-xs space-y-1"
                style={{
                  left: Math.min(Math.max(12, hoveredNode.x + 14), 240),
                  top: Math.max(12, hoveredNode.y - 12),
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{hoveredNode.node.dossier.countryName}</span>
                  <span className="font-mono text-emerald-300 tabular-nums">
                    {hoveredNode.node.easeFromHome}/100 Ease
                  </span>
                </div>
                <p className="text-[11px] text-slate-300">
                  Blocs: {hoveredNode.node.subBlocs.join(', ') || 'AU'}
                </p>
                <p className="text-[11px] text-slate-300 tabular-nums">
                  CIT {hoveredNode.node.citRate !== null ? `${hoveredNode.node.citRate}%` : 'N/A'} · VAT{' '}
                  {hoveredNode.node.vatRate !== null ? `${hoveredNode.node.vatRate}%` : 'N/A'} ·{' '}
                  {hoveredNode.node.languageLabel}
                </p>
              </div>
            )}
          </div>

          {/* Click-Inspected Country Action Bar */}
          {inspectedNode && (
            <div className="px-4 sm:px-5 py-3.5 border-t border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <MapPin className="w-3.5 h-3.5 text-emerald-800 shrink-0" aria-hidden="true" />
                  <span className="font-semibold text-slate-900">
                    {inspectedNode.dossier.countryName}
                  </span>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span className="font-mono text-slate-600 tabular-nums">
                    {inspectedNode.easeFromHome}/100 Ease Score
                  </span>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span className="text-slate-500 truncate">
                    {inspectedNode.subBlocs.join(', ') || 'AU'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 truncate">
                  {inspectedNode.centralBank} · CIT{' '}
                  {inspectedNode.citRate !== null ? `${inspectedNode.citRate}%` : 'N/A'} · VAT{' '}
                  {inspectedNode.vatRate !== null ? `${inspectedNode.vatRate}%` : 'N/A'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => onInspectSource(inspectedNode.dossier.overview.capital.source)}
                  className={BTN_COMPACT_OUTLINE}
                >
                  Inspect .md
                </button>
                {inspectedNode.dossier.id !== brief.home.id && (
                  <button
                    type="button"
                    onClick={() => onSelectHome(inspectedNode.dossier.id)}
                    className={BTN_COMPACT_OUTLINE}
                  >
                    Set as Home
                  </button>
                )}
                {inspectedNode.dossier.id !== brief.target.id && (
                  <button
                    type="button"
                    onClick={() => onSelectTarget(inspectedNode.dossier.id)}
                    className={BTN_COMPACT_EMERALD}
                  >
                    Set as Target
                  </button>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Right: Ease of Market Entry & Dossier Commonalities */}
        <section
          aria-labelledby="heading-ease-commonalities"
          className="lg:col-span-5 space-y-5"
        >
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs font-medium text-slate-500">
                  Corridor Ease-of-Market-Entry Index
                </p>
                <h3
                  id="heading-ease-commonalities"
                  className="text-2xl font-bold font-mono tabular-nums text-slate-900"
                >
                  {strategy.easeScore}/100{' '}
                  <span
                    className={`text-sm font-sans font-semibold ml-1 ${
                      strategy.easeTier === 'High Alignment'
                        ? 'text-emerald-800'
                        : strategy.easeTier === 'Moderate Alignment'
                          ? 'text-amber-800'
                          : 'text-red-700'
                    }`}
                  >
                    ({strategy.easeTier})
                  </span>
                </h3>
              </div>
              <Compass className="w-5 h-5 text-emerald-800 shrink-0 mt-1" aria-hidden="true" />
            </div>

            <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  strategy.easeTier === 'High Alignment'
                    ? 'bg-emerald-700'
                    : strategy.easeTier === 'Moderate Alignment'
                      ? 'bg-amber-600'
                      : 'bg-red-600'
                }`}
                style={{ width: `${strategy.easeScore}%` }}
              />
            </div>

            <div className="divide-y divide-slate-200">
              {strategy.commonalities.map((dim) => (
                <div key={dim.id} className="py-3 first:pt-1 last:pb-0 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                      {dim.status === 'aligned' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
                      ) : dim.status === 'partial' ? (
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" aria-hidden="true" />
                      ) : (
                        <AlertCircle className="w-3.5 h-3.5 text-red-700 shrink-0" aria-hidden="true" />
                      )}
                      <span>{dim.factor}</span>
                    </span>
                    <span className="font-mono tabular-nums text-slate-600 shrink-0">
                      {dim.points}/{dim.maxPoints} pts
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{dim.summary}</p>
                  <div>
                    <SourceTag source={dim.source} onInspect={onInspectSource} compact />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Fellow Shared-Bloc Follow-On Markets */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                Fellow Shared-Bloc Markets ({strategy.fellowBlocMarkets.length})
              </h3>
              <span className="text-xs font-mono text-slate-500">
                {strategy.corridorSharedSubBlocs.join(', ') || 'No sub-regional overlap'}
              </span>
            </div>

            {strategy.fellowBlocMarkets.length === 0 ? (
              <p className="text-xs text-slate-600 leading-relaxed">
                {brief.home.countryName} and {brief.target.countryName} share no sub-regional trade bloc outside the African Union. Use the map’s bloc highlight strip above to inspect {brief.home.countryName}’s direct regional neighbors.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 max-h-64 overflow-y-auto">
                {strategy.fellowBlocMarkets.slice(0, 8).map((peer) => (
                  <button
                    key={peer.dossier.id}
                    type="button"
                    onClick={() => onSelectTarget(peer.dossier.id)}
                    className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 px-1 rounded transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {peer.dossier.countryName}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        Shared: {peer.sharedWithCorridor.join(', ')} · {peer.languageLabel}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-xs font-mono font-medium text-emerald-800 shrink-0 tabular-nums">
                      <span>{peer.easeFromHome}/100</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
