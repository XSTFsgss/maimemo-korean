/**
 * Daily Learning Reminder helpers:
 * - Browser Notification API permission & trigger
 * - Universal recurring .ics calendar file generator (works reliably on iOS, Android, Y700 tablet, Windows, macOS)
 */

export function isNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!isNotificationSupported()) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

export function sendStudyNotification(title: string, body: string): boolean {
  if (!isNotificationSupported() || Notification.permission !== 'granted') {
    return false;
  }
  try {
    new Notification(title, {
      body,
      tag: 'momo-korean-daily-reminder',
    });
    return true;
  } catch {
    return false;
  }
}

/** Generate and download a daily recurring .ics calendar reminder */
export function downloadReminderIcs(timeHHmm: string, appUrl: string): void {
  const [hhStr = '20', mmStr = '30'] = timeHHmm.split(':');
  const hh = hhStr.padStart(2, '0');
  const mm = mmStr.padStart(2, '0');

  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const dtStart = `${y}${m}${d}T${hh}${mm}00`;
  const endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), Number(hh), Number(mm) + 20);
  const dtEnd = `${endDate.getFullYear()}${String(endDate.getMonth() + 1).padStart(2, '0')}${String(endDate.getDate()).padStart(2, '0')}T${String(endDate.getHours()).padStart(2, '0')}${String(endDate.getMinutes()).padStart(2, '0')}00`;

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//MomoKorean//Daily Study Reminder//CN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:momo-korean-daily-${hh}${mm}@maimemo-korean-app`,
    `DTSTAMP:${y}${m}${d}T000000Z`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    'RRULE:FREQ=DAILY',
    'SUMMARY:墨墨韩语 · 每日背词与听读打卡',
    `DESCRIPTION:打开墨墨韩语完成今日抗遗忘单词、听力专项与4个B站跟读视频：${appUrl}`,
    `URL:${appUrl}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT0M',
    'ACTION:DISPLAY',
    'DESCRIPTION:该背今天的韩语单词啦！',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `墨墨韩语每日提醒-${hh}${mm}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
