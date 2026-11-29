# Cross-Border Launch Navigator — Agritech · Tanzania → Zambia — Launch Checklist & Guidelines

> Prepared for the **IBM Dev Day Challenge (Group 4)** whitehacking and launch-planning session. Pulls sector & regulatory parameters directly from the **[Africa Regulatory Dossiers](./africa-regulatory/README.md)** — demonstrated on **[Tanzania (`tanzania.md`)](./africa-regulatory/tanzania.md) → [Zambia (`zambia.md`)](./africa-regulatory/zambia.md)** and applicable across all 54 African country dossiers and 6 startup sectors (`Agritech`, `Fintech`, `Healthtech`, `Edtech`, `Retail & ecommerce`, `Energy & manufacturing`). Treat every figure as a planning baseline — verify with the named authority before acting. Technology suggestions are recommendations, not mandates.

## 1. What Cross-Border Launch Navigator Is (working frame)

**Cross-Border Launch Navigator** is a regulatory, tax, and operational market-entry workspace for startup founders already operating in one African country who plan to expand into a second one. Instead of manually reading two 50-line country dossiers side by side, the tool parses `africa-regulatory/*.md` directly and generates a structured **Launch Brief**, **Regulatory Timeline**, **2×2 Risk Assessment Matrix**, **Required Documents Pack**, **Launch Checklist**, and **Verify-First Audit**.

**Group 4 Demonstration Corridor (`Agritech · Tanzania → Zambia`)**: an Agritech venture operating in Tanzania (**EAC & SADC**) expanding cross-border produce operations into Zambia (**SADC & COMESA**) must align phytosanitary & plant-health permits, agricultural land/lease diligence, **Zambia Development Agency (ZDA)** registration, and **Bank of Zambia** FX/repatriation compliance under shared **SADC** protocols while exiting **EAC** customs rules at the Tunduma–Nakonde border.

**Reference compliance pipeline**: grower/lot intake → phytosanitary inspection & SADC Certificate of Origin → customs manifest & VAT/CIT transformation (`16%` ZM VAT vs. `18%` TZ VAT) → signed compliance artifact → tamper-evident audit log.

---

## 2. Country & sector fundamentals — Zambia (Target) vs. Tanzania (Home)

| Item | Tanzania (Home · `tanzania.md`) | Zambia (Target · `zambia.md`) | Verify with |
|---|---|---|---|
| Central bank | Bank of Tanzania (TZS) | Bank of Zambia (ZMW) | Bank of Zambia (`zambia.md §2`) |
| Financial / FX regulation | Bank of Tanzania (TZS FX & payment licensing) | Bank of Zambia (ZMW FX, capital repatriation & credit/payments) | Bank of Zambia (`zambia.md §2`) |
| Data protection | PDPC (verify operational status) | ZICTA (registrar under data protection law; verify) | ZICTA (`zambia.md §2`) |
| Agritech sector (§4) | Ministry of Agriculture & plant-health authority (generic) | Ministry of Agriculture & plant-health authority (generic) | Verify exact statutory agency & fee schedule |
| Blocs | African Union; EAC; SADC | African Union; SADC; COMESA | SADC Secretariat / COMESA (`tanzania.md §1`, `zambia.md §1`) |
| Corporate income tax | 30% | 30% (35% mining) | Zambia Revenue Authority / TRA (`§5`) |
| VAT / sales tax | 18% | 16% (−2 pp delta) | Zambia Revenue Authority (`zambia.md §5`) |
| Official / business language | Swahili, English | English | Certified legal counsel (`§1`) |
| Investment promotion | Tanzania Investment Centre (TIC) | Zambia Development Agency (ZDA) | ZDA (`zambia.md §5`) |

> **Automated Verify-First Note:** Both `tanzania.md` and `zambia.md` contain template artifacts caught automatically by the Navigator's auditor (e.g., §2 mentions `WAEMU/ECOWAS/EAC harmonisation` even though neither country belongs to WAEMU/ECOWAS and Zambia is not in EAC; §4 uses generic agency names instead of exact statutory bodies).

---

## 3. Data model (dossier parser & Agritech compliance ledger)

```
CountryDossier (parsed directly from africa-regulatory/*.md)
  - id: VARCHAR (PK, e.g., "tanzania", "zambia")
  - fileName: VARCHAR
  - countryName: VARCHAR
  - centralBank: { name, source { file, section, line } }
  - dataProtection: { name, source }
  - sectorCompliance: Record<SectorName, { steps[], source }>
  - taxes: { corporateTaxRaw, corporateTaxPct, vatRaw, vatPct, investmentAgency }
  - languages: { official[], business[], spoken[] }
  - blocs: string[]

ProduceLot (Agritech operational extension)
  - lot_id (PK)
  - supplier_farm_id (FK → GrowerProfile)
  - commodity_hs_code: VARCHAR
  - origin_country: [TZ, ZM]
  - destination_country: [TZ, ZM]
  - phytosanitary_cert_no: VARCHAR
  - sadc_origin_status: [pending, verified, cleared]

GrowerProfile
  - grower_id (PK)
  - id_number: VARCHAR
  - land_tenure_ref: VARCHAR
  - kyc_tier: [basic, enhanced]
  - consent_recorded: BOOLEAN
  - primary_language: [Swahili, English, Bemba, Nyanja, Tonga]

RegulatorySubmission
  - submission_id (PK)
  - regulator: [Bank of Zambia, ZICTA, ZDA, ZRA, Ministry of Agriculture]
  - period_or_consignment: VARCHAR
  - generated_at: TIMESTAMP
  - status: [draft, submitted, accepted]
  - artifact_sha256: VARCHAR
  - file_path: VARCHAR
```

---

## 4. Data flow & architecture (as built in this repository)

```
[africa-regulatory/*.md (54 country dossiers) + user .md uploads]
    → Express API (`server.ts`: GET /api/dossiers, POST /api/dossiers/upload)
    → Pure Markdown Parser (`src/lib/dossierParser.ts`) with line-level provenance
    → Cross-Border Engine (`src/lib/launchBrief.ts` + `founderPlaybook.ts` + `riskAndTimeline.ts`)
        ├─ Side-by-side Regulators, Tax Deltas, Language Shift & Shared Blocs
        ├─ Verify-First Contradiction Auditor (critical / verify / note flags)
        ├─ Regulatory Timeline Visualizer (Gantt lead-time estimator)
        ├─ 2×2 Impact vs. Probability Risk Matrix (Regulatory / Tax / Operational)
        └─ 54-Market Screener & Tax/WHT Repatriation Simulator
    → Optional Server-Side Gemini Grounded Advisor (`POST /api/summarize`, `POST /api/chat`)
    → One-Page Print/PDF & Cited Markdown Export + Counsel Sign-off Tracking
```

**Repository implementation layers**:
- `africa-regulatory/*.md` — 54 country regulatory markdown dossiers (single source of truth)
- `server.ts` — Express API serving dossiers, sanitized uploads, playbooks, and grounded Gemini endpoints
- `src/lib/dossierParser.ts` — Line-indexed markdown table & section parser (no hardcoded country answers)
- `src/lib/launchBrief.ts` — Corridor diff engine, Verify-First auditor, and Markdown exporter
- `src/lib/riskAndTimeline.ts` — Regulatory lead-time calculator and 2×2 risk assessment matrix
- `src/lib/founderPlaybook.ts` — Dynamic Required Documents Pack, launch checklist, and security audit generator
- `src/lib/launchBrief.test.ts` — `node:test` verification suite covering all 54 dossiers, auditors, and matrix/timeline calculations

---

## 5. Technology build reference (recommendations — pick the fit)

| Layer | Implemented / Open Baseline | IBM / Enterprise Option (sugg.) | Notes |
|---|---|---|---|
| Dossier Ingestion & Parsing | TypeScript + Node `fs` (`dossierParser.ts`) | IBM Watson Discovery | Reads `africa-regulatory/*.md` directly with line provenance |
| Backend API & Grounded AI | Express (`server.ts`) + `@google/genai` | IBM watsonx.ai (Granite models) | Server-side only; zero API keys in browser bundle |
| Frontend Workspace | React 19 + TypeScript + Vite + Tailwind CSS | IBM Carbon Design System | Responsive across mobile, tablet, and desktop |
| Master Data & Dedupe (prod) | Postgres + fuzzy-match (`pg_trgm`) | IBM MDM | Dedupe cross-border growers, merchants, and customs lots |
| Compliance & Risk Governance | Dynamic Verify-First Auditor + `localStorage` sign-off | IBM OpenPages | Track counsel verification and regulatory obligations |
| Orchestration & Reporting | Cron/Airflow/Prefect + Markdown/PDF print export | IBM Watson Orchestrate / Cognos | Automated periodic tax, FX, and customs filings |
| Testing & CI | `node:test` (`tsx --test`), `tsc --noEmit`, Vite build | GitHub Actions / IBM Code Engine | Automated regression gate before deployment |

> Keep `GEMINI_API_KEY` and any production credentials strictly server-side in environment secrets (never commit `.env`); use `.env.example` for placeholder documentation only.

---

## 6. Regulatory & licensing checklist

- [ ] Confirm exact **Zambian Ministry of Agriculture & plant-health (phytosanitary)** statutory authority names and current permit fee schedules (`zambia.md §4` uses generic placeholders).
- [ ] Register investment/entity structure (**local subsidiary vs. registered foreign branch**) with the **Zambia Development Agency (ZDA)** (`zambia.md §5`) and confirm whether ZDA capital thresholds or incentives apply.
- [ ] Enrol / confirm registration thresholds with **ZICTA** (data protection registrar in Zambia — `zambia.md §2`) and **PDPC** (Tanzania — `tanzania.md §2`) before transferring farmer, agronomist, or customer PII across borders.
- [ ] Align **Bank of Zambia** FX settlement, ZMW invoicing, and dividend/royalty repatriation procedures (`zambia.md §2`) alongside **Bank of Tanzania** home-country rules (`tanzania.md §2`).
- [ ] Complete **land use and lease diligence** for any Zambian aggregation hubs, warehouses, cold-storage facilities, or outgrower land contracts (`zambia.md §4`).
- [ ] Prepare **SADC Trade Protocol & SPS Certificate of Origin** paperwork for cross-border produce (do **not** rely on Tanzania's **EAC** customs permits when entering Zambia — `zambia.md §1`).
- [ ] Resolve every flagged **Verify-First** item in Section 06 of the Launch Brief with local counsel before signing commercial or lease commitments.

## 7. Product, data & integration checklist

- [ ] Track grower/customer KYC, produce lot origin, phytosanitary certificates, customs manifests, and tax filings in a unified ledger (`§3` schema).
- [ ] Reuse **English** B2B/enterprise contracts from Tanzania (`tanzania.md §1`, `zambia.md §1`); translate or replace any **Swahili-only** field contracts, consent forms, and product labels before Zambia launch.
- [ ] Adapt grower-facing SMS/voice onboarding for **Bemba, Nyanja, and Tonga** regions where operating (`zambia.md §1`).
- [ ] Sequence incorporation, ZDA filing, ZICTA registration, tax setup, and §4 permits using the app's **Regulatory Timeline Visualizer** (target 8–12 week baseline depending on critical flags).
- [ ] Monitor high-impact/high-probability items in the **Risk Assessment** 2×2 matrix and close mitigation owners prior to border trials.

## 8. Security & data-protection checklist

- [ ] Keep **API keys and credentials out of source control** — `.gitignore` excludes `.env*` while keeping `.env.example` placeholder-only. Never commit keys, DB URLs, or personal data.
- [ ] Keep all AI calls (`/api/summarize`, `/api/chat`) strictly on the Express backend (`server.ts`) so `GEMINI_API_KEY` never reaches the browser bundle.
- [ ] Sanitize uploaded `.md` dossier filenames on `POST /api/dossiers/upload` (`^[a-z0-9][a-z0-9-_]*\.md$`) to block path traversal (`../`).
- [ ] Apply **least-privilege RBAC and ownership checks** before persisting confidential founder documents, grower IDs, or financial ledgers in a production database.
- [ ] Encrypt **PII at rest and in transit (TLS)** and log **who/what/when** accessed customer, grower, or compliance records (**ZICTA** / **PDPC** accountability).
- [ ] Fingerprint (**SHA-256**) exported compliance artifacts and track `draft → submitted` state transitions in an append-only audit log.

## 9. Tax & finance checklist

- [ ] Budget for **30% standard Corporate Income Tax** in Zambia (matching Tanzania's **30% CIT**; confirm mining 35% rate does not apply — `zambia.md §5`, `tanzania.md §5`).
- [ ] Configure billing/ERP for **16% standard VAT** in Zambia (`zambia.md §5`) vs. **18% standard VAT** in Tanzania (`tanzania.md §5`, **−2 pp** target variance).
- [ ] Confirm **withholding tax (WHT)** treatment on dividends, interest, and royalties (dossiers cite a generic **5–15%** baseline in `§5`; verify the bilateral Tanzania–Zambia Double Taxation Agreement).
- [ ] Maintain **transfer-pricing documentation** for intercompany produce sales, software licensing, or management fees between Tanzanian and Zambian entities.
- [ ] Check **ZDA** agricultural incentives, capital allowances, and VAT zero-rating on agricultural inputs/produce (`zambia.md §5`), plus any enacted **digital-service tax** if billing SaaS fees cross-border.

## 10. Expansion notes (when scaling across the 54 dossiers)

- **Shared bloc advantage**: Both Tanzania and Zambia are **SADC** members (`tanzania.md §1`, `zambia.md §1`) — standardize SADC Rules of Origin and SPS workflows first.
- **New bloc unlocked**: Expanding into Zambia opens **COMESA** market access (`zambia.md §1`) for follow-on corridors such as **Zambia → Malawi** (Edtech/Agritech inside SADC & COMESA) or **Kenya → Rwanda / Tanzania** (inside EAC).
- **Multi-sector reuse**: Switch sectors (`Fintech`, `Healthtech`, `Edtech`, `Retail & ecommerce`, `Energy & manufacturing`) or compare up to 4 candidate markets side-by-side in the **Compare Markets** tab using all 54 dossiers in `africa-regulatory/`.

---

**Status:** planning reference — verify every figure with the named national authority before acting. Nothing here is legal, tax, or financial advice; engage qualified local counsel before commitment.
