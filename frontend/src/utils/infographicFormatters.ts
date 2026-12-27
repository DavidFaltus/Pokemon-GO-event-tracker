import type { Language } from '../data/translations';

const MONTH_NAMES: Record<Language, string[]> = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  cs: ['led', 'úno', 'bře', 'dub', 'kvě', 'čvn', 'čvc', 'srp', 'zář', 'říj', 'lis', 'pro'],
  ja: ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'],
  ru: ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'],
};

const DAY_NAMES: Record<Language, string[]> = {
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  cs: ['Ne', 'Po', 'Út', 'St', 'Čt', 'Pá', 'So'],
  ja: ['日', '月', '火', '水', '木', '金', '土'],
  ru: ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'],
};

/** Format event date range for infographic display across all 4 supported languages (cs/en/ja/ru). */
export function formatEventDateRange(
  startInput: string | Date,
  endInput: string | Date,
  lang: Language
): { dateStr: string; timeStr: string; isMultiDay: boolean } {
  const start = new Date(startInput);
  if (Number.isNaN(start.getTime())) {
    return { dateStr: '', timeStr: '', isMultiDay: false };
  }
  const rawEnd = new Date(endInput);
  const hasValidEnd = !Number.isNaN(rawEnd.getTime());
  const end = hasValidEnd ? rawEnd : start;

  const isSameDay =
    start.getFullYear() === end.getFullYear() &&
    start.getMonth() === end.getMonth() &&
    start.getDate() === end.getDate();

  const isMultiDay = !isSameDay;

  const months = MONTH_NAMES[lang] || MONTH_NAMES.en;
  const days = DAY_NAMES[lang] || DAY_NAMES.en;

  const startDay = start.getDate();
  const startMonth = months[start.getMonth()];
  const endDay = end.getDate();
  const endMonth = months[end.getMonth()];
  const startYear = start.getFullYear();
  const endYear = end.getFullYear();

  let dateStr = '';
  if (lang === 'ja') {
    if (isSameDay) {
      const dow = days[start.getDay()];
      dateStr = `${startYear}年${startMonth}${startDay}日 (${dow})`;
    } else if (startYear !== endYear) {
      dateStr = `${startYear}年${startMonth}${startDay}日 – ${endYear}年${endMonth}${endDay}日`;
    } else if (start.getMonth() === end.getMonth()) {
      dateStr = `${startYear}年${startMonth}${startDay}日 – ${endDay}日`;
    } else {
      dateStr = `${startYear}年${startMonth}${startDay}日 – ${endMonth}${endDay}日`;
    }
  } else if (isSameDay) {
    const dow = days[start.getDay()];
    dateStr = `${dow}, ${startDay} ${startMonth} ${startYear}`;
  } else if (startYear !== endYear) {
    dateStr = `${startDay} ${startMonth} ${startYear} – ${endDay} ${endMonth} ${endYear}`;
  } else if (start.getMonth() === end.getMonth()) {
    dateStr = `${startDay} – ${endDay} ${startMonth} ${startYear}`;
  } else {
    dateStr = `${startDay} ${startMonth} – ${endDay} ${endMonth} ${startYear}`;
  }

  // Format Hours cleanly: 24h for cs/ja/ru (e.g., 18:00 – 19:00), 12h AM/PM for en (e.g., 6:00 PM – 7:00 PM)
  const formatTimePart = (d: Date) => {
    const hrs = d.getHours();
    const mins = d.getMinutes().toString().padStart(2, '0');
    if (lang === 'cs' || lang === 'ja' || lang === 'ru') {
      return `${hrs.toString().padStart(2, '0')}:${mins}`;
    }
    const ampm = hrs >= 12 ? 'PM' : 'AM';
    const hrs12 = hrs % 12 || 12;
    return `${hrs12}:${mins} ${ampm}`;
  };

  const timeStr = `${formatTimePart(start)} – ${formatTimePart(end)}`;

  return { dateStr, timeStr, isMultiDay };
}
