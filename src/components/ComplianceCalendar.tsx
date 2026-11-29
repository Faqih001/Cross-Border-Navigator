import { useMemo, useState } from 'react';
import { Calendar, CalendarPlus, Download, Bell } from 'lucide-react';
import {
  buildComplianceCalendar,
  ComplianceCadence,
  ComplianceDeadlineEvent,
  generateComplianceIcs,
} from '../lib/complianceCalendar';
import { LaunchBrief, SourceRef } from '../lib/types';
import { SourceTag } from './SourceTag';

interface ComplianceCalendarProps {
  brief: LaunchBrief;
  onInspectSource: (source: SourceRef) => void;
}

type CadenceFilter = 'All' | ComplianceCadence;

export function ComplianceCalendar({ brief, onInspectSource }: ComplianceCalendarProps) {
  const [cadenceFilter, setCadenceFilter] = useState<CadenceFilter>('All');

  const events = useMemo(() => buildComplianceCalendar(brief), [brief]);
  const visibleEvents = events.filter(
    (ev) => cadenceFilter === 'All' || ev.cadence === cadenceFilter,
  );

  const downloadIcs = (items: ComplianceDeadlineEvent[], fileName: string) => {
    const icsContent = generateComplianceIcs(brief, items);
    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleExportAll = () => {
    const slug = `${brief.target.id}-${brief.sector.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    downloadIcs(visibleEvents, `compliance-calendar-${slug}.ics`);
  };

  const handleExportSingle = (ev: ComplianceDeadlineEvent) => {
    downloadIcs([ev], `${ev.id}.ics`);
  };

  const cadences: CadenceFilter[] = ['All', 'Monthly', 'Quarterly', 'Semi-Annual', 'Annual'];

  return (
    <section
      id="compliance-calendar"
      aria-labelledby="heading-compliance-calendar"
      className="bg-white border border-slate-200 rounded-xl overflow-hidden print-break-inside-avoid"
    >
      {/* Header */}
      <div className="px-4 sm:px-6 py-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2.5">
            <Calendar className="w-4 h-4 text-emerald-800 shrink-0" aria-hidden="true" />
            <h2 id="heading-compliance-calendar" className="text-base font-semibold text-slate-900">
              Compliance Calendar &amp; Filing Deadlines — {brief.target.countryName} ({brief.sector})
            </h2>
          </div>
          <p className="text-xs text-slate-600">
            Upcoming recurring statutory returns, tax filings, and license renewals parsed from {brief.target.fileName} with 7–21 day calendar reminders
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportAll}
          disabled={visibleEvents.length === 0}
          className="no-print h-9 px-3.5 inline-flex items-center gap-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 self-start lg:self-auto"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Export Calendar (.ics)</span>
        </button>
      </div>

      {/* Filter Bar */}
      <div className="no-print px-4 sm:px-6 py-3 border-b border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {cadences.map((cad) => {
            const count =
              cad === 'All' ? events.length : events.filter((e) => e.cadence === cad).length;
            const active = cadenceFilter === cad;
            return (
              <button
                key={cad}
                type="button"
                onClick={() => setCadenceFilter(cad)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white text-slate-900 border-slate-300 shadow-xs'
                    : 'bg-transparent text-slate-600 border-transparent hover:text-slate-900'
                }`}
              >
                {cad} ({count})
              </button>
            );
          })}
        </div>
        <span className="text-[11px] font-mono text-slate-500">
          RFC 5545 .ics export · Google / Outlook / Apple Calendar compatible
        </span>
      </div>

      {/* Deadline Rows */}
      <div className="divide-y divide-slate-200" data-testid="compliance-calendar-list">
        {visibleEvents.map((ev) => (
          <div
            key={ev.id}
            className="p-4 sm:px-6 sm:py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
          >
            <div className="flex items-start gap-3.5 min-w-0 flex-1">
              <div className="w-24 shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-center font-mono">
                <p className="text-[11px] font-semibold text-emerald-900 uppercase">
                  {ev.cadence}
                </p>
                <p className="text-xs font-semibold text-slate-900 tabular-nums mt-0.5">
                  {ev.dueDisplay}
                </p>
              </div>

              <div className="space-y-1 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="font-medium text-slate-800">{ev.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{ev.authority}</span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] tabular-nums">
                    <Bell className="w-3 h-3 text-amber-700" aria-hidden="true" />
                    {ev.preparationLeadDays}d lead alert
                  </span>
                </div>
                <h3 className="text-sm font-semibold text-slate-900">{ev.title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{ev.summary}</p>
              </div>
            </div>

            <div className="no-print flex flex-wrap items-center gap-2.5 shrink-0 self-start lg:self-center">
              <SourceTag source={ev.source} onInspect={onInspectSource} compact />
              <button
                type="button"
                onClick={() => handleExportSingle(ev)}
                className="h-8 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <CalendarPlus className="w-3.5 h-3.5 text-emerald-800" aria-hidden="true" />
                <span>Add (.ics)</span>
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
