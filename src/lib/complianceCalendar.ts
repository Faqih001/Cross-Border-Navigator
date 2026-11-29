import { cleanAuthorityName } from './launchBrief';
import { LaunchBrief, SourceRef } from './types';

export type ComplianceCadence = 'Monthly' | 'Quarterly' | 'Semi-Annual' | 'Annual';

export interface ComplianceDeadlineEvent {
  id: string;
  title: string;
  authority: string;
  category: 'Central Bank & FX' | 'Tax & VAT' | 'Data Protection' | 'Sector & Investment';
  cadence: ComplianceCadence;
  dueDateIso: string; // YYYY-MM-DD
  dueDisplay: string;
  rrule: string;
  summary: string;
  preparationLeadDays: number;
  source: SourceRef;
}

function formatIsoDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatReadableDate(date: Date): string {
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

function nextMonthDay(anchor: Date, dayOfMonth: number, minDaysAhead = 10): Date {
  const candidate = new Date(
    Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth(), dayOfMonth),
  );
  const diffDays = (candidate.getTime() - anchor.getTime()) / (1000 * 60 * 60 * 24);
  if (diffDays < minDaysAhead) {
    return new Date(
      Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + 1, dayOfMonth),
    );
  }
  return candidate;
}

function nextQuarterEndDeadline(anchor: Date, dayAfterQuarterEnd = 15): Date {
  const quarterEndMonths = [2, 5, 8, 11]; // Mar, Jun, Sep, Dec (0-indexed)
  for (let yearOffset = 0; yearOffset <= 1; yearOffset++) {
    const year = anchor.getUTCFullYear() + yearOffset;
    for (const qMonth of quarterEndMonths) {
      // Filing due on dayAfterQuarterEnd of the month following quarter end
      const due = new Date(Date.UTC(year, qMonth + 1, dayAfterQuarterEnd));
      if (due.getTime() - anchor.getTime() >= 14 * 86400000) {
        return due;
      }
    }
  }
  return new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + 3, 15));
}

function nextMonthsAhead(anchor: Date, monthsAhead: number, dayOfMonth: number): Date {
  return new Date(
    Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + monthsAhead, dayOfMonth),
  );
}

export function buildComplianceCalendar(
  brief: LaunchBrief,
  anchorDate: Date = new Date(),
): ComplianceDeadlineEvent[] {
  const { target, sector, taxes, compliance, blocs } = brief;
  const dpName = cleanAuthorityName(target.dataProtection.name);
  const nonAuShared = blocs.sharedBlocs.filter((b) => !/african union/i.test(b));
  const anchorUtc = new Date(
    Date.UTC(anchorDate.getUTCFullYear(), anchorDate.getUTCMonth(), anchorDate.getUTCDate()),
  );

  const vatDate = nextMonthDay(anchorUtc, 20, 7);
  const cbDate = nextQuarterEndDeadline(anchorUtc, 15);
  const citDate = nextQuarterEndDeadline(anchorUtc, 30);
  const dpDate = nextMonthsAhead(anchorUtc, 11, 1);
  const sectorDate = nextMonthsAhead(anchorUtc, 6, 15);
  const ipaDate = nextMonthsAhead(anchorUtc, 12, 10);
  const customsDate = nextMonthsAhead(anchorUtc, 5, 25);

  const events: ComplianceDeadlineEvent[] = [
    {
      id: `cal-vat-${target.id}`,
      title: `Monthly VAT (${taxes.vat.targetRaw}) Return & Output/Input Ledger`,
      authority: `${target.countryName} Revenue Authority`,
      category: 'Tax & VAT',
      cadence: 'Monthly',
      dueDateIso: formatIsoDate(vatDate),
      dueDisplay: formatReadableDate(vatDate),
      rrule: 'FREQ=MONTHLY;BYMONTHDAY=20',
      summary: `Submit monthly VAT return at ${taxes.vat.targetRaw} (${taxes.vat.deltaSummary}). Confirm local e-invoicing & withholding tax receipts.`,
      preparationLeadDays: 7,
      source: taxes.vat.targetSource,
    },
    {
      id: `cal-cb-${target.id}`,
      title:
        sector === 'Fintech'
          ? `Quarterly Prudential & Transaction Return (${target.centralBank.name})`
          : `Quarterly FX Settlement & Capital Repatriation Return (${target.centralBank.name})`,
      authority: target.centralBank.name,
      category: 'Central Bank & FX',
      cadence: 'Quarterly',
      dueDateIso: formatIsoDate(cbDate),
      dueDisplay: formatReadableDate(cbDate),
      rrule: 'FREQ=MONTHLY;INTERVAL=3;BYMONTHDAY=15',
      summary:
        sector === 'Fintech'
          ? `Submit periodic fintech transaction ledger, AML/CFT compliance metrics, and capital adequacy return to ${target.centralBank.name}.`
          : `Report foreign exchange inflows, ${target.overview.currency.value} balances, and dividend repatriation schedules under ${target.centralBank.name}.`,
      preparationLeadDays: 10,
      source: target.centralBank.source,
    },
    {
      id: `cal-cit-${target.id}`,
      title: `Quarterly Provisional CIT (${taxes.corporateTax.targetRaw}) Installment`,
      authority: `${target.countryName} Revenue Authority`,
      category: 'Tax & VAT',
      cadence: 'Quarterly',
      dueDateIso: formatIsoDate(citDate),
      dueDisplay: formatReadableDate(citDate),
      rrule: 'FREQ=MONTHLY;INTERVAL=3;BYMONTHDAY=30',
      summary: `Pay quarterly corporate income tax installment (${taxes.corporateTax.targetRaw}${taxes.corporateTax.targetNote ? `, ${taxes.corporateTax.targetNote}` : ''}) and reconcile WHT (5–15%) credits.`,
      preparationLeadDays: 14,
      source: taxes.corporateTax.targetSource,
    },
    {
      id: `cal-dp-${target.id}`,
      title: `Annual Data Controller License Renewal (${dpName})`,
      authority: dpName,
      category: 'Data Protection',
      cadence: 'Annual',
      dueDateIso: formatIsoDate(dpDate),
      dueDisplay: formatReadableDate(dpDate),
      rrule: 'FREQ=YEARLY',
      summary: `Renew data protection registration and cross-border PII transfer impact assessment with ${dpName}.`,
      preparationLeadDays: 21,
      source: target.dataProtection.source,
    },
    {
      id: `cal-sector-${target.id}-${sector}`,
      title: `${sector} Statutory Permit & Compliance Inspection Renewal`,
      authority:
        sector === 'Energy & manufacturing'
          ? target.energySector.regulator
          : compliance.targetRegulator,
      category: 'Sector & Investment',
      cadence: 'Semi-Annual',
      dueDateIso: formatIsoDate(sectorDate),
      dueDisplay: formatReadableDate(sectorDate),
      rrule: 'FREQ=MONTHLY;INTERVAL=6',
      summary: `Re-verify ${sector} statutory permit compliance in ${target.countryName}: ${compliance.targetSteps.slice(0, 2).join('; ')}.`,
      preparationLeadDays: 14,
      source: compliance.targetSource,
    },
    {
      id: `cal-ipa-${target.id}`,
      title: `Annual Investment Certificate & Incentives Audit (${taxes.investmentAgency.target.value})`,
      authority: taxes.investmentAgency.target.value,
      category: 'Sector & Investment',
      cadence: 'Annual',
      dueDateIso: formatIsoDate(ipaDate),
      dueDisplay: formatReadableDate(ipaDate),
      rrule: 'FREQ=YEARLY',
      summary: `Submit annual local headcount, capex, and incentive compliance report (${taxes.incentives.target.value}) to ${taxes.investmentAgency.target.value}.`,
      preparationLeadDays: 21,
      source: taxes.investmentAgency.target.source,
    },
    {
      id: `cal-customs-${target.id}`,
      title:
        nonAuShared.length > 0
          ? `Semi-Annual ${nonAuShared.join('/')} Origin & Border Clearance Review`
          : `Semi-Annual Third-Country Customs & Import Permit Audit`,
      authority: `${target.countryName} Customs & Trade Desk`,
      category: 'Sector & Investment',
      cadence: 'Semi-Annual',
      dueDateIso: formatIsoDate(customsDate),
      dueDisplay: formatReadableDate(customsDate),
      rrule: 'FREQ=MONTHLY;INTERVAL=6',
      summary:
        nonAuShared.length > 0
          ? `Audit ${nonAuShared.join(', ')} certificates of origin, tariff exemptions, and SPS border clearances.`
          : `Renew third-country import/export permits and validate customs HS tariff classifications.`,
      preparationLeadDays: 14,
      source: blocs.targetBlocs.source,
    },
  ];

  return events.sort((a, b) => a.dueDateIso.localeCompare(b.dueDateIso));
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function formatIcsDateCompact(isoDate: string): string {
  return isoDate.replace(/-/g, '');
}

function nextDayIso(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1));
  return formatIsoDate(next);
}

export function generateComplianceIcs(
  brief: LaunchBrief,
  events: ComplianceDeadlineEvent[],
  generatedAt: Date = new Date(),
): string {
  const stamp = generatedAt.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Cross-Border Navigator//Regulatory Compliance Calendar//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(`${brief.target.countryName} (${brief.sector}) Compliance Calendar`)}`,
  ];

  for (const ev of events) {
    const dtStart = formatIcsDateCompact(ev.dueDateIso);
    const dtEnd = formatIcsDateCompact(nextDayIso(ev.dueDateIso));
    const description = `${ev.summary} | Authority: ${ev.authority} | Source: ${ev.source.file} ${ev.source.section} L${ev.source.line}`;

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${ev.id}-${brief.sector.toLowerCase().replace(/[^a-z0-9]+/g, '')}@cbn.local`);
    lines.push(`DTSTAMP:${stamp}`);
    lines.push(`DTSTART;VALUE=DATE:${dtStart}`);
    lines.push(`DTEND;VALUE=DATE:${dtEnd}`);
    lines.push(`RRULE:${ev.rrule}`);
    lines.push(`SUMMARY:${escapeIcsText(`[${brief.target.countryName}] ${ev.title}`)}`);
    lines.push(`DESCRIPTION:${escapeIcsText(description)}`);
    lines.push(`LOCATION:${escapeIcsText(`${ev.authority}, ${brief.target.countryName}`)}`);
    lines.push('BEGIN:VALARM');
    lines.push('ACTION:DISPLAY');
    lines.push(`DESCRIPTION:${escapeIcsText(`Upcoming deadline: ${ev.title}`)}`);
    lines.push(`TRIGGER:-P${ev.preparationLeadDays}D`);
    lines.push('END:VALARM');
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}
