// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

// Shared with the temporary notice in the ntfy web app. Never send the device zone anywhere.
const start = Date.parse('2026-12-23T08:00:00Z');
export const noticeEnd = Date.parse('2026-12-23T08:10:00Z');

export function noticeActive(now = Date.now()): boolean {
  return now >= Date.parse('2026-12-22T00:00:00Z') && now < noticeEnd;
}

export function noticeText(language: 'en' | 'es', local: boolean, zone?: string) {
  const es = language === 'es';
  const universal = es ? '23 dic 2026, 08:00–08:10 UTC' : 'Dec 23, 2026, 08:00–08:10 UTC';
  let when = universal;
  if (local) {
    try {
      const format = new Intl.DateTimeFormat(es ? 'es' : 'en', {
        month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: zone,
      });
      when = format.formatRange(start, noticeEnd) + (es ? ' · tu hora local' : ' · your local time');
    } catch { /* Older browsers can still show the UTC window. */ }
  }
  return {
    title: es ? 'Mantenimiento de ntfy' : 'ntfy maintenance',
    when,
    details: es ? '¿Qué cambia?' : 'What to expect',
    utc: when === universal ? '' : universal,
    impact: es
      ? 'Solo se interrumpirá ntfy. Si estás sin conexión, podrías perder avisos de la última hora. Los avisos programados que sigan pendientes se borrarán. Volvé a programarlos después del mantenimiento.'
      : 'Only ntfy will be briefly unavailable. Offline devices may miss the last hour of alerts. Pending scheduled alerts will be lost. Reschedule them after maintenance.',
  };
}
