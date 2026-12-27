// The date of the Islamic calendar, as it is reckoned in Mecca (Umm al-Qura).
const MONTHS = ['Muḥarram', 'Ṣafar', 'Rabīʿ al-Awwal', 'Rabīʿ al-Thānī', 'Jumādā al-Ūlā', 'Jumādā al-Ākhirah', 'Rajab', 'Shaʿbān', 'Ramaḍān', 'Shawwāl', 'Dhū al-Qaʿdah', 'Dhū al-Ḥijjah'];

/** Such as “15 Rajab 1448”. The names are our own, because the web view of Android has none and calls the seventh month July. Empty where the calendar is unknown. */
export function hijri(d: Date): string {
  const f = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'numeric', year: 'numeric' });
  if (!f.resolvedOptions().calendar.startsWith('islamic')) return '';
  const p = f.formatToParts(d), n = (t: string) => Number(p.find((x) => x.type === t)?.value), month = MONTHS[n('month') - 1];
  return month ? `${n('day')} ${month} ${n('year')}` : '';
}
