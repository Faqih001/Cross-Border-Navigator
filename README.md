# Group 4: Cross-Border Navigator

## IBM Dev Day Challenge

**Project:** Cross-Border Navigator  
**Use Case:** Cross-Border African Expansion Planning (All 54 Countries · 6 Sectors)  
**Demonstration Route:** Tanzania → Zambia (`Agritech`)  
**Team Members:**
- FAKII MOHAMMED
- EMMANUEL KAI

---

## 1. Project Overview

Cross-Border Navigator is an offline-capable, AI-assisted regulatory, tax, and market-entry planning workspace built for startup founders expanding across Africa.

The platform parses country-specific Markdown dossiers (`africa-regulatory/*.md`) live at runtime across **54 African countries** and **6 startup sectors** (`Agritech`, `Fintech`, `Healthtech`, `Edtech`, `Retail & ecommerce`, `Energy & manufacturing`) to generate a structured cross-border Launch Brief, Risk Assessment Matrix & Compliance Gap Heatmap, Regulatory Timeline, Compliance Calendar (`.ics`), Interactive Africa Strategy Map, 54-Market Screener & Tax Simulator, Founder Document Pack & Stakeholder Matrix, Launch Checklist, and Security Audit.

Rather than treating template baselines as legal certainty, an automated **Verify-First Auditor** flags contradictions, percentage bleeds, regional bloc mismatches, and unlocalized statutory agencies with exact line-level provenance.

---

## 2. Problem Statement

Businesses expanding across African borders face fragmented regulatory systems, differing VAT and corporate tax regimes, overlapping regional economic communities (EAC, SADC, COMESA, ECOWAS, WAEMU, CEMAC), language shifts, and intermittent connectivity in target markets.

Founders need a practical workspace to:
- Compare regulatory authorities, taxes, languages, and trade blocs side by side.
- Spot compliance timeline bottlenecks and statutory verification gaps early.
- Sequence filings, track documents and agency outreach, and export recurring deadlines.
- Access cached country dossiers and launch briefs offline during field travel.

---

## 3. Our Solution

Cross-Border Navigator turns static Markdown dossiers into a live, responsive decision workspace across desktop, tablet, and mobile:
- **Zero-hardcoding runtime parsing** with file, section, and line-number citations on every metric.
- **Automated Verify-First auditing** with `localStorage`-backed counsel sign-off tracking.
- **Offline-first PWA + IndexedDB resilience** (Workbox Service Worker + IndexedDB sync status indicator + Offline Connectivity Guard).
- **Grounded Gemini AI Advisor** (server-side proxy routes for executive summaries and multi-role floating chat).
- **Tamper-evident exports** (4-page PDF brief, Markdown brief with SHA-256 content digest, RFC 5545 `.ics` compliance calendar, and formula-safe Stakeholder CSV).

---

## 4. Key Features

### Country-to-Country Launch Brief & Regulatory Timeline
Compare central banks, data protection authorities, sector regulators, corporate tax, VAT, investment promotion agencies, language shifts, and shared regional blocs—paired with a Gantt **Regulatory Timeline Visualizer** and **Compliance Calendar** exporting `.ics` filing reminders.

### Risk Assessment & Compliance Gap Heatmap
Evaluate corridor risks across a **2×2 Impact vs. Probability Matrix** and a color-coded **3×3 Compliance Gap Heatmap** (Difficulty × Time-to-Completion) ranking schedule bottlenecks so founders prioritize high-risk filings first.

### Interactive Expansion Strategy Map & 54-Market Screener
Explore a D3 + TopoJSON **Africa Strategy Map** with ease-of-entry scoring and shared-bloc overlays, screen all 53 candidate target markets from your home base, and simulate annual **Corporate Tax / WHT Repatriation / VAT Cashflow** impact.

### Founder Documents Pack & Stakeholder Matrix
Generate a sector-specific required documents checklist (`Needed` / `In Progress` / `Ready`) and manage regulatory/agency contacts in the **Stakeholder Matrix & Engagement Tracker** (`Not Contacted`, `Pending Response`, `Meeting Scheduled`, `Cleared / Approved`), persisted locally with CSV export.

### Launch Checklist & Security Audit Tabs
Follow an 8-week dependency-sequenced launch roadmap alongside an interactive engineering/regulatory checklist and pre-launch whitehacking **Security Audit** grounded in `playbooks/*.md`.

### Verify-First Contradiction Auditor & Dossier Inspector
Automatically surface template bleeds (e.g., VAT/CIT percentages inside §4 rows), swapped authorities, and regional bloc mismatches. Click any citation pill (`SourceTag`) to open the **Source Dossier Provenance Inspector** highlighting the exact Markdown line and showing live **IndexedDB Sync Status** with a **Manually Refresh Sync** trigger.

### Floating Ask AI Advisor & Plain-Language Summary
Generate concise executive summaries (`POST /api/summarize`) or open the floating **Ask AI Advisor** modal anchored above the bottom-right launcher (`POST /api/chat`) with four role tiers (`Launch Advisor`, `Fast Lookup`, `Playbook Architect`, `Deep Audit & Security`) grounded strictly in active dossier facts.

### Offline PWA, IndexedDB Cache & Connectivity Guard
Installable Progressive Web App with Workbox Service Worker caching, IndexedDB persistence for all 54 parsed dossiers and the last generated brief, plus an **Offline Connectivity Guard** banner clarifying paused network tools (AI generation and external API sync) versus available offline tools.

### Multi-Format Export with Integrity Stamps
Download a **4-page High-Fidelity PDF**, **Markdown Brief** (with UTC timestamp and **SHA-256** content fingerprint), **Compliance Calendar (`.ics`)**, **Documents Pack (`.md`)**, **Stakeholder Matrix (`.csv`)**, or shareable corridor URL.

---

## 5. Demonstration: Tanzania → Zambia (`Agritech`)

| Area | Tanzania (`tanzania.md`) | Zambia (`zambia.md`) |
|---|---|---|
| Central Bank | Bank of Tanzania (TZS) | Bank of Zambia (ZMW) |
| Data Protection | PDPC (verify operational status) | ZICTA (registrar; verify) |
| Corporate Income Tax | 30% | 30% (35% mining) |
| Standard VAT | 18% | 16% (−2 pp target delta) |
| Languages | Swahili, English | English (spoken: Bemba, Nyanja, Tonga) |
| Regional Trade Blocs | African Union; EAC; SADC | African Union; SADC; COMESA |

**Important:** Figures and country details in `africa-regulatory/*.md` are planning reference baselines and should be verified with the named authorities before commercial or legal commitment.

---

## 6. How It Works

1. **Select corridor & sector:** Pick Home country, Target country, and one of 6 sectors (or swap/import custom `.md` dossiers).
2. **Load & sync dossiers:** Loads live via `/api/dossiers`, falls back cleanly to bundled static dossiers + IndexedDB, and records server sync timestamps.
3. **Inspect Launch Brief & Risk Heatmap:** Review side-by-side regulators, tax deltas, Gantt lead times, Compliance Calendar deadlines, 2×2 Risk Matrix, and Difficulty × Lead-Time Heatmap.
4. **Track Documents & Stakeholders:** Mark filing readiness and log outreach notes/statuses per regulator.
5. **Verify & Export:** Resolve Verify-First counsel sign-offs, consult Ask AI Advisor when online, and export SHA-256-stamped PDF/Markdown briefs or `.ics` calendar invites.

---

## 7. Technology Stack

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Lucide icons
- **Visualizations & Export:** D3 + `topojson-client` + `world-atlas`, `jsPDF` + `jspdf-autotable`, RFC 5545 `.ics` generator, pure TypeScript SHA-256 integrity stamper
- **Offline & PWA:** `vite-plugin-pwa` (Workbox Service Worker), IndexedDB (`cbn-offline-cache`), Web App Manifest & multi-size favicons
- **Backend & Deployment:** Express (`server.ts`) with Vite middleware in dev; Vercel Serverless Functions (`api/dossiers.ts`, `api/playbooks.ts`, `api/summarize.ts`, `api/chat.ts`, `api/health.ts`) configured via `vercel.json`
- **AI Grounding:** `@google/genai` (server-side only via `GEMINI_API_KEY` with rate limiting & input sanitization)
- **Testing:** `node:test` via `tsx --test` + `tsc --noEmit`

---

## 8. Project Structure

```text
Cross-Border-Navigator/
├── africa-regulatory/                  # 54 country .md dossiers + _template.md + README.md
├── api/                                # Vercel serverless routes
│   ├── chat.ts                         # Grounded multi-role Gemini chat (rate-limited)
│   ├── dossiers.ts                     # Reads africa-regulatory/*.md dossiers & templates
│   ├── health.ts                       # Health & dossier count check
│   ├── playbooks.ts                    # Reads playbooks/*.md reference files
│   └── summarize.ts                    # Executive plain-language summary (rate-limited)
├── playbooks/                          # Reference Launch Checklist & Security Assessment .md files
├── public/                             # Multi-size favicons (.ico, .svg, PNGs) & PWA icons
├── src/
│   ├── components/
│   │   ├── AdvisorChatDrawer.tsx       # Floating Ask AI Advisor modal anchored above toggle button
│   │   ├── BrandMark.tsx               # SVG compass brand logo
│   │   ├── BriefOverviewStrip.tsx      # 4 KPI cards & AI executive summary panel
│   │   ├── BriefSections.tsx           # Sections 01–05 (Regulators, Steps, Taxes, Languages, Blocs)
│   │   ├── ComplianceCalendar.tsx      # Regulatory deadlines & RFC 5545 .ics export
│   │   ├── CountryDropdown.tsx         # Searchable country selector
│   │   ├── DocumentsNeededView.tsx     # Required document pack & readiness tracker
│   │   ├── DossierDrawer.tsx           # Raw markdown line inspector & IndexedDB Sync Status bar
│   │   ├── ExpansionStrategyMap.tsx    # Interactive D3 Africa choropleth & ease-of-entry panel
│   │   ├── FormattedAdvisorText.tsx    # Safe Markdown renderer for AI outputs
│   │   ├── ImportDossierModal.tsx      # Upload custom .md dossiers to disk / IndexedDB
│   │   ├── MarketExplorerView.tsx      # 54-market screener & CIT/VAT/WHT simulator
│   │   ├── OfflineConnectivityGuard.tsx# Online/offline capability & sync status banner
│   │   ├── PWAControls.tsx             # Install prompt & online-status hook
│   │   ├── PlaybookAndSecurityView.tsx # 8-week roadmap, interactive checklist & security audit
│   │   ├── RegulatoryTimeline.tsx      # Gantt lead-time visualizer
│   │   ├── RiskAssessmentView.tsx      # 2x2 Risk Matrix, Compliance Gap Heatmap & Risk Register
│   │   ├── RouteControlBar.tsx         # Corridor, sector & dossier refresh/import bar
│   │   ├── SourceTag.tsx               # Clickable file/section/line citation link
│   │   ├── StakeholderMatrix.tsx       # Regulator contact & engagement tracker + CSV export
│   │   ├── VerifyFirstPanel.tsx        # Automated contradiction flags & counsel sign-off tracker
│   │   └── uiButton.ts                 # Standardized responsive button presets
│   ├── lib/
│   │   ├── apiSecurity.ts              # Rate limiting, control-char sanitization & payload bounds
│   │   ├── bundledDossiers.ts          # Vite raw .md bundle fallback for offline/static builds
│   │   ├── complianceCalendar.ts       # Recurring filing calculator & .ics generator
│   │   ├── dossierParser.ts            # Line-indexed Markdown parser
│   │   ├── founderPlaybook.ts          # Document pack, checklist & security audit builders
│   │   ├── integrity.ts                # Synchronous SHA-256 stamper & CSV formula escaping
│   │   ├── launchBrief.test.ts         # Deterministic node:test verification suite
│   │   ├── launchBrief.ts              # Corridor diff engine, Verify-First auditor & MD export
│   │   ├── markdownFormat.ts           # Lightweight structured markdown parser
│   │   ├── marketComparison.ts         # 54-market screener, tax simulator & launch roadmap
│   │   ├── offlineCache.ts             # IndexedDB persistence for dossiers & last brief
│   │   ├── pdfExporter.ts              # 4-page jsPDF executive brief generator + SHA-256 stamp
│   │   ├── riskAndTimeline.ts          # Timeline Gantt, 2x2 Risk Matrix & Gap Heatmap engine
│   │   ├── stakeholderMatrix.ts        # Default corridor contacts, merge & safe CSV export
│   │   ├── strategyMap.ts              # Africa ISO mapping & ease-of-entry scoring
│   │   ├── syncAndConnectivity.ts      # IndexedDB/server sync status & offline guard copy
│   │   └── types.ts                    # Shared TypeScript interfaces
│   ├── App.tsx
│   ├── index.css
│   └── main.tsx
├── index.html                          # Favicons, OpenGraph/Twitter meta & entry point
├── metadata.json
├── package.json
├── README-checklist.md
├── README-vulnerability.md
├── server.ts                           # Express dev/prod server + Vite middleware
├── vercel.json                         # Vercel build, SPA rewrites & included markdown assets
└── vite.config.ts                      # Vite + Tailwind v4 + VitePWA Workbox config
```

---

## 9. Getting Started

### Prerequisites
- Node.js 20+
- npm

### Installation & Local Development

```bash
npm install
cp .env.example .env   # Add GEMINI_API_KEY for AI summary & chat routes
npm run dev            # Starts Express + Vite on http://localhost:3000
```

### Verification & Production Build

```bash
npm run lint                                    # TypeScript check (tsc --noEmit)
npx tsx --test src/lib/launchBrief.test.ts      # Run unit tests across all 54 dossiers
npm run build                                   # Build production bundle & Service Worker into dist/
```

### Vercel Deployment

Configured via `vercel.json` (`api/*.ts` bundles `africa-regulatory/**` and `playbooks/**`). Set `GEMINI_API_KEY` in Vercel Project Environment Variables for `/api/summarize` and `/api/chat`.

---

## 10. Potential Users

- African startup founders expanding across borders (`Agritech`, `Fintech`, `Healthtech`, `Edtech`, `Retail & ecommerce`, `Energy & manufacturing`).
- Small and medium-sized enterprises planning regional market entry.
- Trade, compliance, legal-ops, and market-entry advisory teams.
- Venture studios and ecosystem support organizations benchmarking 54 African markets.

---

## 11. Roadmap / Next Steps

- Optional user accounts and server-side Postgres/Cloud SQL persistence with RBAC for multi-user teams (replacing browser-local checklists and stakeholder storage).
- Live statutory feed webhooks and official gazette URL monitoring per country dossier.
- Automated CVE scanning and append-only server audit logging for Verify-First counsel approvals.

---

## 12. Disclaimer

Cross-Border Navigator is a market-entry research and planning aid. It does not replace professional legal, tax, customs, or regulatory advice. Verify every figure, deadline, and statutory authority with qualified local counsel and official regulators before making commercial commitments.

---

## 13. Acknowledgement

Developed by **Group 4** for the **IBM Dev Day Challenge**.