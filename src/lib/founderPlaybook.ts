import { LaunchBrief, SourceRef } from './types';
import { cleanAuthorityName } from './launchBrief';

export interface RequiredDocumentItem {
  id: string;
  category:
    | 'Corporate & Investment'
    | 'Tax & FX Banking'
    | 'Sector & Border Permits'
    | 'Language & Translation'
    | 'Data Protection & Security';
  title: string;
  issuingAuthority: string;
  purpose: string;
  triggerReason: string;
  source: SourceRef;
}

export interface PlaybookChecklistSection {
  title: string;
  items: { id: string; text: string; source?: SourceRef }[];
}

export interface SecurityAuditFinding {
  domain: string;
  test: string;
  risk: string;
  severity: 'Critical' | 'High' | 'Medium' | 'Hardening';
  recommendation: string;
}

export function buildRequiredDocuments(brief: LaunchBrief): RequiredDocumentItem[] {
  const { home, target, sector, languages, blocs, taxes } = brief;
  const docs: RequiredDocumentItem[] = [];

  // 1. Corporate & Investment
  docs.push(
    {
      id: `doc-${target.id}-incorp`,
      category: 'Corporate & Investment',
      title: `Certificate of Incorporation / Foreign Company Registration in ${target.countryName}`,
      issuingAuthority: `Corporate Registry (${target.countryName})`,
      purpose: `Establish legal standing for a local subsidiary or registered branch (as flagged in §5 tax-planning considerations).`,
      triggerReason: `Required for holding-structure decision (subsidiary vs. branch) in ${target.countryName}.`,
      source: taxes.considerations.target.source,
    },
    {
      id: `doc-${target.id}-board-res`,
      category: 'Corporate & Investment',
      title: `Parent Company Board Resolution & Constitutional Docs (${home.countryName})`,
      issuingAuthority: `${home.countryName} Corporate Secretary / Registry`,
      purpose: `Authorizes cross-border expansion, bank account opening, and appointment of local resident directors.`,
      triggerReason: `Cross-border expansion from ${home.countryName} into ${target.countryName}.`,
      source: home.overview.capital.source,
    },
    {
      id: `doc-${target.id}-ipa`,
      category: 'Corporate & Investment',
      title: `Investment Registration & Incentive Application (${taxes.investmentAgency.target.value})`,
      issuingAuthority: taxes.investmentAgency.target.value,
      purpose: `Unlock available incentives: ${taxes.incentives.target.value.join('; ') || 'See §5'}.`,
      triggerReason: `Named investment promotion agency in ${target.fileName} §5.`,
      source: taxes.investmentAgency.target.source,
    },
  );

  // 2. Tax & FX Banking
  docs.push(
    {
      id: `doc-${target.id}-tax-vat`,
      category: 'Tax & FX Banking',
      title: `Taxpayer Registration (CIT ${taxes.corporateTax.targetRaw} & VAT ${taxes.vat.targetRaw})`,
      issuingAuthority: `${target.countryName} National Revenue Authority`,
      purpose: `Enable compliant local invoicing (${taxes.vat.deltaSummary}) and corporate tax filings.`,
      triggerReason: `CIT (${taxes.corporateTax.targetRaw}) and VAT (${taxes.vat.targetRaw}) specified in ${target.fileName} §5.`,
      source: taxes.vat.targetSource,
    },
    {
      id: `doc-${target.id}-fx-bank`,
      category: 'Tax & FX Banking',
      title: `Central Bank FX / Cross-Border Settlement Mandate (${target.centralBank.name})`,
      issuingAuthority: target.centralBank.name,
      purpose: `Support ${target.overview.currency.value} operations and dividend/royalty repatriation.`,
      triggerReason: `${target.countryName} operates under ${target.centralBank.name} (${target.overview.currency.value}).`,
      source: target.centralBank.source,
    },
    {
      id: `doc-${target.id}-wht-dta`,
      category: 'Tax & FX Banking',
      title: `Transfer Pricing File & Bilateral Withholding Tax / DTA Assessment`,
      issuingAuthority: `${home.countryName} & ${target.countryName} Tax Advisors`,
      purpose: `Document intercompany pricing and verify withholding tax (dossier cites generic 5–15% range).`,
      triggerReason: `Intercompany flows between ${home.countryName} and ${target.countryName}.`,
      source: taxes.considerations.target.source,
    },
  );

  // 3. Sector & Border Permits
  const secSource = brief.compliance.targetSource;
  if (sector === 'Agritech') {
    docs.push(
      {
        id: `doc-${target.id}-agro-phyto`,
        category: 'Sector & Border Permits',
        title: `Phytosanitary & Plant-Health Import/Export Permit`,
        issuingAuthority: `${target.countryName} Ministry of Agriculture & Plant-Health Authority (verify exact statutory agency)`,
        purpose: `Certify cross-border produce, seeds, or agricultural inputs at customs posts.`,
        triggerReason: `Explicitly required in ${target.fileName} §4 Agritech row.`,
        source: secSource,
      },
      {
        id: `doc-${target.id}-agro-land`,
        category: 'Sector & Border Permits',
        title: `Agricultural Land Use, Warehouse Lease & Tenure Diligence Pack`,
        issuingAuthority: `${target.countryName} Lands / Local Authority`,
        purpose: `Verify legal title or lease rights for aggregation hubs, cold storage, or outgrower land.`,
        triggerReason: `"Land use and lease diligence" required in ${target.fileName} §4 Agritech row.`,
        source: secSource,
      },
    );
  } else if (sector === 'Fintech') {
    docs.push(
      {
        id: `doc-${target.id}-fin-license`,
        category: 'Sector & Border Permits',
        title: `Payment / Lending License Application (${target.centralBank.name})`,
        issuingAuthority: target.centralBank.name,
        purpose: `Authorize payment processing, wallet, or lending products (note: §4 mistakenly swaps DP authority).`,
        triggerReason: `Required in ${target.fileName} §2 Central Bank guidance.`,
        source: target.centralBank.source,
      },
      {
        id: `doc-${target.id}-fin-aml`,
        category: 'Sector & Border Permits',
        title: `AML/CFT Compliance Manual, KYC Tiers & Consumer-Credit Disclosure Pack`,
        issuingAuthority: `${target.centralBank.name} / Financial Intelligence Unit`,
        purpose: `Demonstrate transaction monitoring, suspicious activity reporting, and fee transparency.`,
        triggerReason: `AML/CFT registration & consumer-credit rules in ${target.fileName} §2 & §4.`,
        source: secSource,
      },
    );
  } else if (sector === 'Healthtech') {
    docs.push(
      {
        id: `doc-${target.id}-health-moh`,
        category: 'Sector & Border Permits',
        title: `Ministry of Health Service Approval & Medicines / Medical Device Registration`,
        issuingAuthority: `${target.countryName} Ministry of Health & Pharmacy/Medicines Board`,
        purpose: `Approve telehealth/clinical services, pharmaceuticals, or medical devices.`,
        triggerReason: `Required in ${target.fileName} §4 Healthtech row.`,
        source: secSource,
      },
    );
  } else if (sector === 'Edtech') {
    docs.push(
      {
        id: `doc-${target.id}-ed-accred`,
        category: 'Sector & Border Permits',
        title: `Curriculum Accreditation & IP / Content Licensing Pack`,
        issuingAuthority: `${target.countryName} Ministry of Education`,
        purpose: `Accredit educational content and confirm copyright/licensing for local schools.`,
        triggerReason: `Required in ${target.fileName} §4 Edtech row.`,
        source: secSource,
      },
    );
  } else if (sector === 'Retail & ecommerce') {
    docs.push(
      {
        id: `doc-${target.id}-retail-standards`,
        category: 'Sector & Border Permits',
        title: `Standards Bureau Product Compliance & Consumer-Protection Registration`,
        issuingAuthority: `${target.countryName} Standards Bureau & Consumer Protection Authority`,
        purpose: `Certify product safety/labeling and register consumer refund/complaint terms.`,
        triggerReason: `Required in ${target.fileName} §4 Retail & ecommerce row.`,
        source: secSource,
      },
    );
  } else {
    docs.push(
      {
        id: `doc-${target.id}-energy-license`,
        category: 'Sector & Border Permits',
        title: `Generation/Utility License (${target.energySector.regulator}) & EIA Clearance`,
        issuingAuthority: target.energySector.regulator,
        purpose: `Cover licensing thresholds, tariff structure, interconnection, and Environmental Impact Assessment.`,
        triggerReason: `Required in ${target.fileName} §3 and §4 Energy & manufacturing row.`,
        source: target.energySector.source,
      },
    );
  }

  // Cross-border bloc customs certificate
  const nonAuShared = blocs.sharedBlocs.filter((b) => !/african union/i.test(b));
  docs.push({
    id: `doc-${target.id}-bloc-origin`,
    category: 'Sector & Border Permits',
    title:
      nonAuShared.length > 0
        ? `${nonAuShared.join(' / ')} Certificate of Origin & Cross-Border Customs Manifest`
        : `Third-Country Customs Import Permit & Tariff Declaration`,
    issuingAuthority: `${home.countryName} & ${target.countryName} Customs / Trade Chamber`,
    purpose:
      nonAuShared.length > 0
        ? `Claim preferential tariff treatment under shared ${nonAuShared.join(', ')} rules instead of non-shared bloc permits.`
        : `Clear goods across borders without a shared sub-regional trade bloc.`,
    triggerReason: `Bloc corridor: ${blocs.corridorSummary}.`,
    source: blocs.targetBlocs.source,
  });

  // 4. Language & Translation
  if (languages.differs) {
    docs.push({
      id: `doc-${target.id}-lang-sworn`,
      category: 'Language & Translation',
      title:
        languages.addedOfficial.length > 0
          ? `Sworn Legal Translation into ${languages.addedOfficial.join(', ')}`
          : `Re-issued ${languages.targetOfficial.value.join('/')} Contracts & Packaging (Replacing ${languages.droppedOfficial.join(', ')})`,
      issuingAuthority: `Certified Legal Translator (${target.countryName})`,
      purpose: languages.operationalImpact,
      triggerReason: `Official language shift: ${languages.homeOfficial.value.join(', ')} → ${languages.targetOfficial.value.join(', ')}.`,
      source: languages.targetOfficial.source,
    });
  }

  // 5. Data Protection & Security
  const dpAuthority = cleanAuthorityName(target.dataProtection.name);
  docs.push(
    {
      id: `doc-${target.id}-dp-reg`,
      category: 'Data Protection & Security',
      title: `Data Controller / Processor Registration (${dpAuthority})`,
      issuingAuthority: dpAuthority,
      purpose:
        sector === 'Edtech'
          ? `Register consumer & minors' data processing workflows and verify statutory thresholds.`
          : sector === 'Healthtech'
            ? `Register sensitive health data processing and explicit patient consent flows.`
            : `Verify operational status and register consumer/partner PII processing thresholds.`,
      triggerReason: `Data protection requirement in ${target.fileName} §2.`,
      source: target.dataProtection.source,
    },
    {
      id: `doc-${target.id}-sec-audit`,
      category: 'Data Protection & Security',
      title: `PII Encryption, Access Audit Log & Breach Notification SOP`,
      issuingAuthority: `Internal Security / Compliance Lead`,
      purpose: `Demonstrate technical safeguards, least-privilege access logging, and breach response.`,
      triggerReason: `Required for defensible data-protection compliance in ${target.countryName}.`,
      source: target.dataProtection.source,
    },
  );

  return docs;
}

export function buildPlaybookChecklistSections(brief: LaunchBrief): PlaybookChecklistSection[] {
  const { home, target, sector, taxes, languages, blocs } = brief;
  const dpName = cleanAuthorityName(target.dataProtection.name);
  const nonAuShared = blocs.sharedBlocs.filter((b) => !/african union/i.test(b));

  const sectorSpecificRegItems: { id: string; text: string; source?: SourceRef }[] = [
    {
      id: 'reg-cb',
      text: `Confirm ${target.centralBank.name} rules for ${target.overview.currency.value} settlement, FX repatriation, and any payment/credit licensing.`,
      source: target.centralBank.source,
    },
    {
      id: 'reg-dp',
      text: `Verify operational status and registration thresholds with ${dpName} before processing user PII at scale.`,
      source: target.dataProtection.source,
    },
    {
      id: 'reg-ipa',
      text: `Evaluate entity setup (local subsidiary vs. branch) and incentive eligibility with ${taxes.investmentAgency.target.value}.`,
      source: taxes.investmentAgency.target.source,
    },
  ];

  brief.compliance.targetSteps.forEach((step, idx) => {
    sectorSpecificRegItems.push({
      id: `reg-sec-${idx}`,
      text: `Complete ${sector} §4 requirement: ${step.charAt(0).toUpperCase() + step.slice(1)} (confirm exact statutory agency name & fees).`,
      source: brief.compliance.targetSource,
    });
  });

  return [
    {
      title: '6. Regulatory & Licensing Checklist',
      items: sectorSpecificRegItems,
    },
    {
      title: '7. Product, Data & Integration Checklist',
      items: [
        {
          id: 'prod-model',
          text: `Implement ${sector} core compliance ledger (entity/customer KYC, transaction/shipment tracking, and immutable report artifacts).`,
        },
        {
          id: 'prod-lang',
          text: languages.differs
            ? `Adapt product UI, contracts, and labels: ${languages.shiftSummary} (spoken locally: ${languages.targetSpoken.value.join(', ')}).`
            : `Reuse ${languages.sharedOfficial.join(', ')} product contracts and regulatory templates; localize field copy where needed.`,
          source: languages.targetOfficial.source,
        },
        {
          id: 'prod-bloc',
          text:
            nonAuShared.length > 0
              ? `Configure cross-border workflows for shared ${nonAuShared.join(', ')} protocols (do not apply exited ${blocs.homeOnlyBlocs.filter((b) => !/african union/i.test(b)).join(', ') || 'home-only'} permits in ${target.countryName}).`
              : `Configure standard third-country import/service compliance (${home.countryName} and ${target.countryName} share no sub-regional trade bloc).`,
          source: blocs.targetBlocs.source,
        },
        {
          id: 'prod-audit',
          text: 'Automate scheduled compliance/tax reporting pipelines with repeatable ETL and tamper-evident audit logs.',
        },
      ],
    },
    {
      title: '8. Security & Data-Protection Checklist',
      items: [
        {
          id: 'sec-keys',
          text: 'Keep API keys, database URLs, and signing secrets out of version control (.env excluded via .gitignore); run mock-first in dev.',
        },
        {
          id: 'sec-rbac',
          text: 'Enforce role-based authorization and ownership checks on every customer, shipment/loan, and report endpoint.',
        },
        {
          id: 'sec-pii',
          text: `Encrypt PII at rest and in transit, and maintain access logs on who/what/when read regulated data (${dpName} readiness).`,
        },
        {
          id: 'sec-sign',
          text: 'Fingerprint/hash generated regulatory & tax submission artifacts so post-generation tampering is detectable.',
        },
      ],
    },
    {
      title: '9. Tax & Finance Checklist',
      items: [
        {
          id: 'tax-cit',
          text: `Register for Corporate Income Tax (${taxes.corporateTax.targetRaw} in ${target.countryName} vs. ${taxes.corporateTax.homeRaw} in ${home.countryName}).`,
          source: taxes.corporateTax.targetSource,
        },
        {
          id: 'tax-vat',
          text: `Configure billing/ERP for Standard VAT (${taxes.vat.targetRaw} in ${target.countryName}; ${taxes.vat.deltaSummary}).`,
          source: taxes.vat.targetSource,
        },
        {
          id: 'tax-wht',
          text: 'Verify bilateral withholding tax rates (5–15% generic baseline in §5), transfer-pricing files, and any enacted digital-service taxes.',
          source: taxes.considerations.target.source,
        },
      ],
    },
  ];
}

export function buildSecurityAuditFindings(brief: LaunchBrief): SecurityAuditFinding[] {
  const { target, sector } = brief;
  const dpName = cleanAuthorityName(target.dataProtection.name);

  return [
    {
      domain: '1. Secrets & Credential Handling',
      test: 'Scan repo for committed .env, API keys, DB credentials, or silent mock auto-fallback in prod',
      risk: 'Leaked keys or silent mock-mode fallthrough in production generates unauthenticated or invalid regulatory submissions.',
      severity: 'Critical',
      recommendation:
        'Keep secrets strictly server-side in a secrets manager, enforce fail-closed prod checks, and scan git history.',
    },
    {
      domain: '2. API Authorization & IDOR',
      test: `Check GET /reports/:id, customer/grower records, and POST /reports/generate for ownership enforcement`,
      risk: 'Sequential or guessable record IDs without tenancy/role checks allow cross-tenant PII & financial data reads (IDOR).',
      severity: 'Critical',
      recommendation:
        'Use non-enumerable UUIDs, enforce server-side ownership checks on every object read/write, and role-gate report generation.',
    },
    {
      domain: '3. Report & Audit Trail Integrity',
      test: `Verify generated ${sector} compliance/tax artifacts cannot be altered silently after creation`,
      risk: 'Unsigned PDF/CSV/Markdown filings undermine defensibility during central bank, revenue authority, or customs audits.',
      severity: 'Critical',
      recommendation:
        'Hash/sign every exported compliance artifact (SHA-256 digest) and record draft → submitted transitions in an append-only audit log.',
    },
    {
      domain: '4. Injection & Dossier Parsing Safety',
      test: 'Verify parameterized DB queries and sanitization of uploaded .md dossiers or untrusted text in exports',
      risk: 'String-concatenated SQL or unsanitized HTML/XML rendering creates SQLi/XSS vectors when ingesting external documents.',
      severity: 'High',
      recommendation:
        'Use parameterized queries everywhere, sanitize uploaded filenames (no ../ traversal), and escape rendered report fields.',
    },
    {
      domain: '5. Authentication, MFA & Rate Control',
      test: 'Verify MFA on operator/admin logins and rate limits on auth and AI/reporting endpoints',
      risk: 'Missing MFA or rate limiting exposes admin compliance consoles to credential stuffing and API quota exhaustion.',
      severity: 'High',
      recommendation:
        'Require MFA for operator accounts, enforce short-lived scoped tokens, and rate-limit write & LLM endpoints.',
    },
    {
      domain: `6. Data Protection (${dpName}) Readiness`,
      test: `Verify PII encryption at rest/in transit, access logging, and retention policies for ${target.countryName}`,
      risk: `Transferring ${brief.home.countryName} user/partner data into ${target.countryName} without ${dpName} registration or encryption violates local data law.`,
      severity: 'High',
      recommendation: `Confirm ${dpName} thresholds, encrypt PII at rest/transit, log PII reads, and document retention/breach SOPs.`,
    },
    {
      domain: '7. Dossier Grounding & Template Hygiene',
      test: `Audit ${brief.home.fileName} & ${target.fileName} for template bleeds (${brief.verifyFlags.filter((f) => f.severity === 'critical').length} critical flags found)`,
      risk: 'Blindly acting on unverified dossier entries (e.g., VAT % leaked into Fintech DP fees or wrong regional blocs) causes filing rejections.',
      severity: 'Medium',
      recommendation:
        'Resolve every flagged Verify-First item with the named national authority before legal commitment.',
    },
  ];
}

export function buildDynamicChecklistMarkdown(brief: LaunchBrief): string {
  const { home, target, sector, taxes, languages, blocs } = brief;
  const sections = buildPlaybookChecklistSections(brief);
  const docs = buildRequiredDocuments(brief);

  const lines: string[] = [
    `# Cross-Border ${sector} — ${home.countryName} → ${target.countryName} — Launch Checklist & Guidelines`,
    ``,
    `> Planning baseline generated from \`${home.fileName}\` and \`${target.fileName}\`. Verify every figure with the named authority before acting. Not legal, tax, or financial advice.`,
    ``,
    `## 1. Working Frame`,
    `- **Route**: ${home.countryName} (Home) → ${target.countryName} (Target)`,
    `- **Sector**: ${sector}`,
    `- **Regional Bloc Angle**: ${blocs.corridorSummary}`,
    ``,
    `## 2. Country & Sector Fundamentals — ${target.countryName} vs. ${home.countryName}`,
    `| Item | ${home.countryName} (${home.fileName}) | ${target.countryName} (${target.fileName}) | Verify with |`,
    `| --- | --- | --- | --- |`,
    `| Central bank | ${home.centralBank.name} | ${target.centralBank.name} | ${target.centralBank.name} |`,
    `| Data protection | ${home.dataProtection.name} | ${target.dataProtection.name} | ${cleanAuthorityName(target.dataProtection.name)} |`,
    `| Sector regulator (${sector}) | ${brief.regulators[2]?.homeName || 'See §4'} | ${brief.regulators[2]?.targetName || 'See §4'} | Named statutory agency |`,
    `| Blocs | ${blocs.homeBlocs.value.join('; ')} | ${blocs.targetBlocs.value.join('; ')} | Regional trade secretariat |`,
    `| Corporate income tax | ${taxes.corporateTax.homeRaw} | ${taxes.corporateTax.targetRaw} | ${target.countryName} revenue authority |`,
    `| VAT / sales tax | ${taxes.vat.homeRaw} | ${taxes.vat.targetRaw} (${taxes.vat.deltaSummary}) | ${target.countryName} revenue authority |`,
    `| Official / business language | ${languages.homeOfficial.value.join(', ')} | ${languages.targetOfficial.value.join(', ')} | ${languages.shiftSummary} |`,
    `| Investment promotion | ${taxes.investmentAgency.home.value} | ${taxes.investmentAgency.target.value} | ${taxes.investmentAgency.target.value} |`,
    ``,
    `## 3. Core Compliance Data Model`,
    `\`\`\``,
    `EntityRegistration (entity_id PK, home_country, target_country, agency_ref, status)`,
    `ComplianceFiling (filing_id PK, sector, regulator, period, due_date, status, artifact_sha256)`,
    `TaxLedger (entry_id PK, cit_rate, vat_rate, withholding_rate, currency)`,
    `AuditLog (log_id PK, actor, action, target_ref, timestamp)`,
    `\`\`\``,
    ``,
    `## 4. Required Documents Pack (${docs.length} items)`,
    ...docs.map(
      (d) =>
        `- [ ] **${d.title}** (${d.category}) — *Authority:* ${d.issuingAuthority} · *Source:* ${d.source.file} ${d.source.section} L${d.source.line}`,
    ),
    ``,
    ...sections.flatMap((sec) => [
      `## ${sec.title}`,
      ...sec.items.map(
        (it) =>
          `- [ ] ${it.text}${it.source ? ` *(${it.source.file} ${it.source.section} L${it.source.line})*` : ''}`,
      ),
      ``,
    ]),
    `## 10. Expansion & Verify-First Notes`,
    ...brief.verifyFlags.slice(0, 6).map(
      (f) =>
        `- **[${f.severity.toUpperCase()}] ${f.title}** *(${f.source.file} L${f.source.line})*: ${f.recommendation}`,
    ),
  ];

  return lines.join('\n');
}

export function buildDynamicVulnerabilityMarkdown(brief: LaunchBrief): string {
  const { home, target, sector } = brief;
  const findings = buildSecurityAuditFindings(brief);

  const lines: string[] = [
    `# Cross-Border ${sector} (${home.countryName} → ${target.countryName}) — Vulnerability Test & Recommendations`,
    ``,
    `> Security & data-integrity assessment template grounded in \`${home.fileName}\` and \`${target.fileName}\`. Re-test against your deployed build before Go-Live.`,
    ``,
    `| Domain | Test | Observed Risk | Severity | Recommendation |`,
    `| --- | --- | --- | --- | --- |`,
    ...findings.map(
      (f) => `| ${f.domain} | ${f.test} | ${f.risk} | ${f.severity} | ${f.recommendation} |`,
    ),
    ``,
    `## Prioritised Remediation (${target.countryName} Launch)`,
    ...findings.map(
      (f, i) => `${i + 1}. **[${f.severity.toUpperCase()}] ${f.domain}**: ${f.recommendation}`,
    ),
  ];

  return lines.join('\n');
}
