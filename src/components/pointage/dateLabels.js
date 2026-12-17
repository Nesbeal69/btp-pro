// Libellés de dates indépendants du fuseau : les dates « AAAA-MM-JJ » sont lues en UTC.
const toUtcNoon = date => new Date(`${date}T12:00:00Z`);
const capitalizeFirst = text => (text ? text.charAt(0).toLocaleUpperCase() + text.slice(1) : text);

export function formatDayLabel(date, locale) {
  return capitalizeFirst(toUtcNoon(date).toLocaleDateString(locale, {
    weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC',
  }));
}

export function formatShortDay(date, locale) {
  return {
    weekday: capitalizeFirst(toUtcNoon(date).toLocaleDateString(locale, { weekday: 'short', timeZone: 'UTC' })),
    day: toUtcNoon(date).toLocaleDateString(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' }),
  };
}

export function formatWeekRange(dates, locale) {
  if (!dates.length) return '';
  const first = toUtcNoon(dates[0]);
  const last = toUtcNoon(dates[dates.length - 1]);
  const options = { day: 'numeric', month: 'short', timeZone: 'UTC' };
  return `${first.toLocaleDateString(locale, options)} – ${last.toLocaleDateString(locale, { ...options, year: 'numeric' })}`;
}
