import {
  ArrowRight,
  BookOpenText,
  Cake,
  CalendarRange,
  ClipboardCheck,
  DoorOpen,
  Ellipsis,
  FileDown,
  FileText,
  House,
  Megaphone,
  Smartphone,
  UserPlus,
  UsersRound,
} from "lucide-react";
import type { ComponentType } from "react";
import { Link, useLocation } from "wouter";
import { BRAND_LOGO_URL } from "@shared/config";

type DockItem = {
  href: string;
  label: string;
  Icon: ComponentType<{ className?: string }>;
  /** Route prefixes that mark this tab active (e.g. /campus covers /campus only). */
  match: string[];
};

const DOCK_ITEMS: DockItem[] = [
  { href: "/app", label: "Home", Icon: House, match: ["/app"] },
  { href: "/campus", label: "Notices", Icon: Megaphone, match: ["/campus"] },
  { href: "/vacant-rooms", label: "Rooms", Icon: DoorOpen, match: ["/vacant-rooms"] },
  { href: "/attendance", label: "Attendance", Icon: ClipboardCheck, match: ["/attendance", "/mark-attendance"] },
  { href: "/more", label: "More", Icon: Ellipsis, match: ["/more", "/profile", "/syllabus", "/papers", "/faculty", "/friends", "/downloads", "/faculty-birthdays", "/event-timeline"] },
];

/** Desktop sidebar resources — the same destinations the mobile More tab lists. */
const RESOURCE_ITEMS: DockItem[] = [
  { href: "/syllabus", label: "Syllabus AI", Icon: BookOpenText, match: ["/syllabus"] },
  { href: "/papers", label: "Previous papers", Icon: FileText, match: ["/papers"] },
  { href: "/faculty", label: "Faculty members", Icon: UsersRound, match: ["/faculty"] },
  { href: "/friends", label: "Friends", Icon: UserPlus, match: ["/friends"] },
  { href: "/downloads", label: "College downloads", Icon: FileDown, match: ["/downloads"] },
  { href: "/faculty-birthdays", label: "Faculty birthdays", Icon: Cake, match: ["/faculty-birthdays"] },
  { href: "/event-timeline", label: "Event timeline", Icon: CalendarRange, match: ["/event-timeline"] },
];

/**
 * Primary navigation, responsive by breakpoint:
 * - below lg: the floating bottom dock (mobile parity with the Android app)
 * - lg and up: the same nav becomes a full-height desktop sidebar with a
 *   brand row, a Resources section, and an Android-app card pinned to the
 *   bottom. Page roots that render this nav offset their content by the
 *   sidebar width (see `.app-dock` styles in index.css).
 */
export function AppBottomNav() {
  const [location] = useLocation();

  function isActive(item: DockItem) {
    return item.match.some(route => location === route || location.startsWith(`${route}/`));
  }

  function renderLink(item: DockItem, extraClass = "") {
    const active = isActive(item);
    return (
      <Link
        key={item.href}
        href={item.href}
        className={`app-dock-link ${extraClass}`.trim()}
        data-active={active}
        aria-current={active ? "page" : undefined}
      >
        <span className="app-dock-icon">
          <item.Icon className="h-[1.15rem] w-[1.15rem]" />
        </span>
        <span className="app-dock-label">{item.label}</span>
      </Link>
    );
  }

  return (
    <nav className="app-dock" aria-label="Main navigation">
      <div className="app-dock-inner">
        {/* Desktop-only brand row (hidden in the mobile dock). */}
        <Link href="/" className="app-dock-brand app-dock-desktop-only" aria-label="NextLecture home">
          <img
            src={BRAND_LOGO_URL}
            alt=""
            width={36}
            height={36}
            className="h-9 w-9 shrink-0 rounded-xl object-cover shadow-sm shadow-teal-950/25"
          />
          <span className="min-w-0">
            <span className="block truncate font-display text-[1.05rem] font-semibold leading-tight tracking-[-0.04em]">
              NextLecture
            </span>
            <span className="block text-[0.62rem] font-bold tracking-[0.14em] text-teal-700 dark:text-teal-300">
              GNDEC STUDENT APP
            </span>
          </span>
        </Link>

        <p className="app-dock-section app-dock-desktop-only" aria-hidden="true">
          Menu
        </p>
        {DOCK_ITEMS.map(item => renderLink(item))}

        <p className="app-dock-section app-dock-desktop-only" aria-hidden="true">
          Resources
        </p>
        {RESOURCE_ITEMS.map(item => renderLink(item, "app-dock-resource app-dock-desktop-only"))}

        <div className="app-dock-spacer app-dock-desktop-only" aria-hidden="true" />

        <Link href="/download" className="app-dock-card app-dock-desktop-only">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/15">
            <Smartphone className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-bold">Get the Android app</span>
            <span className="block truncate text-xs text-teal-50/85">Lecture reminders on your phone</span>
          </span>
          <ArrowRight className="h-4 w-4 shrink-0 opacity-80" aria-hidden="true" />
        </Link>

        <p className="app-dock-credit app-dock-desktop-only">Made for GNDEC students</p>
      </div>
    </nav>
  );
}
