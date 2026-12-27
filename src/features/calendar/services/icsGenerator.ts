export interface CalendarEventInput {
  title: string;
  description: string;
  location?: string;
  startDate: Date;
  durationMinutes: number;
  reminderMinutesBefore?: number;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatUtcTimestamp(date: Date): string {
  return (
    `${date.getUTCFullYear()}` +
    `${pad2(date.getUTCMonth() + 1)}` +
    `${pad2(date.getUTCDate())}T` +
    `${pad2(date.getUTCHours())}` +
    `${pad2(date.getUTCMinutes())}` +
    `${pad2(date.getUTCSeconds())}Z`
  );
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');
}

function foldIcsLine(line: string): string {
  const maxLen = 74;
  if (line.length <= maxLen) return line;
  const parts: string[] = [];
  let offset = 0;
  while (offset < line.length) {
    const chunkLen = offset === 0 ? maxLen : maxLen - 1;
    const chunk = line.slice(offset, offset + chunkLen);
    parts.push(offset === 0 ? chunk : ` ${chunk}`);
    offset += chunkLen;
  }
  return parts.join('\r\n');
}

/**
 * Calcula a data de lembrete: 2 dias antes de nextPredictedDate (às 09:00 local).
 * Se 2 dias antes já passou, agenda para amanhã às 09:00.
 */
export function computeReminderDate(nextPredictedIso: string): Date {
  const target = new Date(nextPredictedIso);
  target.setDate(target.getDate() - 2);
  target.setHours(9, 0, 0, 0);

  const now = new Date();
  if (target.getTime() < now.getTime()) {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(9, 0, 0, 0);
    return tomorrow;
  }
  return target;
}

export function generateIcsContent(event: CalendarEventInput): string {
  const now = new Date();
  const endDate = new Date(event.startDate.getTime() + event.durationMinutes * 60_000);
  const uid = `mercado-a-dois-${now.getTime()}-${Math.random().toString(36).slice(2, 8)}@mercadoadois.app`;
  const alarmMinutes = event.reminderMinutesBefore ?? 30;

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Mercado a Dois//Lista Compartilhada PWA//PT-BR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${formatUtcTimestamp(now)}`,
    `DTSTART:${formatUtcTimestamp(event.startDate)}`,
    `DTEND:${formatUtcTimestamp(endDate)}`,
    foldIcsLine(`SUMMARY:${escapeIcsText(event.title)}`),
    foldIcsLine(`DESCRIPTION:${escapeIcsText(event.description)}`),
  ];

  if (event.location?.trim()) {
    lines.push(foldIcsLine(`LOCATION:${escapeIcsText(event.location.trim())}`));
  }

  if (alarmMinutes > 0) {
    lines.push(
      'BEGIN:VALARM',
      `TRIGGER:-PT${alarmMinutes}M`,
      'ACTION:DISPLAY',
      foldIcsLine(`DESCRIPTION:${escapeIcsText(`Lembrete: ${event.title}`)}`),
      'END:VALARM',
    );
  }

  lines.push('END:VEVENT', 'END:VCALENDAR', '');

  return lines.join('\r\n');
}

export function downloadIcsFile(
  event: CalendarEventInput,
  filename = 'repor-supermercado.ics',
): void {
  const content = generateIcsContent(event);
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);

  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Gera link direto pré-preenchido para Google Calendar (sem login OAuth).
 */
export function buildGoogleCalendarTemplateUrl(event: CalendarEventInput): string {
  const endDate = new Date(event.startDate.getTime() + event.durationMinutes * 60_000);
  const dates = `${formatUtcTimestamp(event.startDate)}/${formatUtcTimestamp(endDate)}`;

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.title,
    dates,
    details: event.description,
  });

  if (event.location?.trim()) {
    params.set('location', event.location.trim());
  }

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
