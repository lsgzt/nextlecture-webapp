/**
 * Official GNDEC holidays + ERP/homepage notices.
 * Same feed shapes as nextlecture-android (HolidayManager / ErpNoticeManager).
 */

export type CampusHoliday = {
  id: string;
  name: string;
  date: string;
  displayDate: string;
  weekday: string;
  category: string;
  year: number;
  source: string;
};

export type CampusNotice = {
  id: string;
  title: string;
  publishedDate: string;
  displayDate: string;
  url: string;
  author: string;
  source: string;
  firstSeenAt: string;
  bannerStartDate: string;
  bannerUntilDate: string;
};

export type HolidayFeed = {
  holidays: CampusHoliday[];
  fetchedAt: string | null;
  servedFromCache: boolean;
  stale: boolean;
  refreshError: string | null;
};

export type NoticeFeed = {
  notices: CampusNotice[];
  fetchedAt: string | null;
  servedFromCache: boolean;
  stale: boolean;
  refreshError: string | null;
};

export const HOLIDAY_CATEGORIES = [
  { label: "PUBLIC HOLIDAYS", category: "Public holiday" },
  { label: "RESTRICTED HOLIDAYS", category: "Restricted holiday" },
  { label: "HALF-DAY HOLIDAYS", category: "Half-day holiday" },
] as const;

export const OFFICIAL_NOTICE_BOARD_URL = "https://erp.gndec.ac.in/notice";

/** One of the seven department notice sources (Android DeptSite parity). */
export type DeptSiteInfo = {
  key: string;
  label: string;
  chipLabel: string;
  url: string;
};

/** One notice row taken from a department site's news/notice list. */
export type DeptNotice = {
  id: string;
  title: string;
  url: string;
  dept: string;
  /** ISO yyyy-MM-dd when the source publishes dates (Applied Sciences' board). */
  date: string;
  /** True when the site still marks the row with its "new" (newi.gif) bullet. */
  isNew: boolean;
};

export type DeptNoticesResponse = {
  site: DeptSiteInfo | null;
  notices: DeptNotice[];
  fetchedAt: string | null;
  stale: boolean;
  error: string | null;
};
