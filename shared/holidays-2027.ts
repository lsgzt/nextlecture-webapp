/**
 * Official GNDEC holiday list for 2027, from college circular RK-58/14677
 * dated 10.12.2026 (the gndec.ac.in PDF still serves the 2026 list, and the
 * 2027 circular was distributed as printed pages). Ported from the Android
 * backend (pyq-rag holidays.js OFFICIAL_HOLIDAYS_2027) so the web app serves
 * the same feed for the 2027 calendar window instead of proxying a stale
 * 2026 list while the upstream PDF lags. Transcribed as printed, except
 * Republic Day: the circular prints 26.01.2026, a past date, corrected to
 * 2027-01-26.
 */

import type { CampusHoliday, HolidayFeed } from "./campus";

export const OFFICIAL_HOLIDAYS_2027_SOURCE = "GNDEC circular RK-58/14677 dated 10.12.2026";

/** Window (UTC dates, inclusive) where the official 2027 list is served directly. */
export const HOLIDAYS_2027_WINDOW = { from: "2026-12-01", to: "2027-12-31" } as const;

type Holiday2027Entry = { id: string; name: string; date: string; category: string };

const ENTRIES: Holiday2027Entry[] = [
  { id: "gndec-holiday-2027-01-15-parkash", name: "Parkash Gurpurab of Sri Guru Gobind Singh Ji", date: "2027-01-15", category: "Public holiday" },
  { id: "gndec-holiday-2027-01-26-republic", name: "Republic Day", date: "2027-01-26", category: "Public holiday" },
  { id: "gndec-holiday-2027-02-20-ravidas", name: "Birthday of Sri Guru Ravidas Ji", date: "2027-02-20", category: "Public holiday" },
  { id: "gndec-holiday-2027-03-06-shivratri", name: "Maha Shivratri", date: "2027-03-06", category: "Public holiday" },
  { id: "gndec-holiday-2027-03-10-idulfitr", name: "Eid-ul-Fitr", date: "2027-03-10", category: "Public holiday" },
  { id: "gndec-holiday-2027-03-23-holi", name: "Holi", date: "2027-03-23", category: "Public holiday" },
  { id: "gndec-holiday-2027-03-23-bhagat", name: "Martyrdom Day of Shaheed-e-Azam Bhagat Singh, Sukhdev and Rajguru", date: "2027-03-23", category: "Public holiday" },
  { id: "gndec-holiday-2027-04-14-baisakhi", name: "Baisakhi", date: "2027-04-14", category: "Public holiday" },
  { id: "gndec-holiday-2027-04-14-ambedkar", name: "Dr B.R. Ambedkar's Birth Anniversary", date: "2027-04-14", category: "Public holiday" },
  { id: "gndec-holiday-2027-04-15-ramnavami", name: "Ram Navami", date: "2027-04-15", category: "Public holiday" },
  { id: "gndec-holiday-2027-04-19-mahavir", name: "Mahavir Jayanti", date: "2027-04-19", category: "Public holiday" },
  { id: "gndec-holiday-2027-05-01-mayday", name: "May Day", date: "2027-05-01", category: "Public holiday" },
  { id: "gndec-holiday-2027-05-08-parshuram", name: "Bhagwan Parshuram Jayanti", date: "2027-05-08", category: "Public holiday" },
  { id: "gndec-holiday-2027-05-17-iduzuha", name: "Eid-ul-Zuha (Bakrid)", date: "2027-05-17", category: "Public holiday" },
  { id: "gndec-holiday-2027-06-08-arjan", name: "Martyrdom Day of Sri Guru Arjan Dev Ji", date: "2027-06-08", category: "Public holiday" },
  { id: "gndec-holiday-2027-06-18-kabir", name: "Kabir Jayanti", date: "2027-06-18", category: "Public holiday" },
  { id: "gndec-holiday-2027-07-31-udham", name: "Martyrdom Day of Shaheed Udham Singh Ji", date: "2027-07-31", category: "Public holiday" },
  { id: "gndec-holiday-2027-08-15-independence", name: "Independence Day", date: "2027-08-15", category: "Public holiday" },
  { id: "gndec-holiday-2027-08-25-janmashtami", name: "Janmashtami", date: "2027-08-25", category: "Public holiday" },
  { id: "gndec-holiday-2027-10-02-gandhi", name: "Mahatma Gandhi Jayanti", date: "2027-10-02", category: "Public holiday" },
  { id: "gndec-holiday-2027-10-09-dussehra", name: "Dussehra", date: "2027-10-09", category: "Public holiday" },
  { id: "gndec-holiday-2027-10-15-valmiki", name: "Maharishi Valmiki Jayanti", date: "2027-10-15", category: "Public holiday" },
  { id: "gndec-holiday-2027-10-29-diwali", name: "Diwali", date: "2027-10-29", category: "Public holiday" },
  { id: "gndec-holiday-2027-10-30-vishwakarma", name: "Vishwakarma Day", date: "2027-10-30", category: "Public holiday" },
  { id: "gndec-holiday-2027-11-14-nanak", name: "Gurpurab of Sri Guru Nanak Dev Ji", date: "2027-11-14", category: "Public holiday" },
  { id: "gndec-holiday-2027-11-16-sarabha", name: "Martyrdom Day of Sardar Kartar Singh Sarabha", date: "2027-11-16", category: "Public holiday" },
  { id: "gndec-holiday-2027-12-03-tegbahadur", name: "Martyrdom Day of Sri Guru Tegh Bahadur Ji", date: "2027-12-03", category: "Public holiday" },
  { id: "gndec-holiday-2027-12-25-christmas", name: "Christmas Day", date: "2027-12-25", category: "Public holiday" },
  { id: "gndec-holiday-2027-12-28-shaheedi", name: "Shaheedi Sabha, Sri Fatehgarh Sahib", date: "2027-12-28", category: "Public holiday" },
  { id: "gndec-holiday-2027-03-08-womensday", name: "International Women's Day", date: "2027-03-08", category: "Restricted holiday" },
  { id: "gndec-holiday-2027-11-01-newpunjab", name: "New Punjab Day", date: "2027-11-01", category: "Restricted holiday" },
  { id: "gndec-holiday-2027-03-05-shivratri-half", name: "Maha Shivratri (Nagar Kirtan/Sobha Yatra)", date: "2027-03-05", category: "Half-day holiday" },
  { id: "gndec-holiday-2027-06-07-arjan-half", name: "Shaheedi Diwas of Sri Guru Arjan Dev Ji (Nagar Kirtan/Sobha Yatra)", date: "2027-06-07", category: "Half-day holiday" },
  { id: "gndec-holiday-2027-10-14-valmiki-half", name: "Birthday of Maharishi Valmiki Ji (Nagar Kirtan/Sobha Yatra)", date: "2027-10-14", category: "Half-day holiday" },
  { id: "gndec-holiday-2027-11-13-nanak-half", name: "Birthday of Shri Guru Nanak Dev Ji (Nagar Kirtan/Sobha Yatra)", date: "2027-11-13", category: "Half-day holiday" },
];

function weekdayOf(date: string): string {
  return new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "UTC" }).format(
    new Date(`${date}T00:00:00Z`),
  );
}

function displayDateOf(date: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

export const OFFICIAL_HOLIDAYS_2027: CampusHoliday[] = ENTRIES.map(entry => ({
  id: entry.id,
  name: entry.name,
  date: entry.date,
  displayDate: displayDateOf(entry.date),
  weekday: weekdayOf(entry.date),
  category: entry.category,
  year: 2027,
  source: OFFICIAL_HOLIDAYS_2027_SOURCE,
})).sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));

/** The 2027 feed when [todayUtcIso] falls in the official-list window, else null. */
export function officialHolidays2027Feed(todayUtcIso: string, nowIso: string): HolidayFeed | null {
  if (todayUtcIso < HOLIDAYS_2027_WINDOW.from || todayUtcIso > HOLIDAYS_2027_WINDOW.to) return null;
  return {
    holidays: OFFICIAL_HOLIDAYS_2027,
    fetchedAt: nowIso,
    servedFromCache: false,
    stale: false,
    refreshError: null,
  };
}
