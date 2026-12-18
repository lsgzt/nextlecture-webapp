import { ChevronRight, Megaphone } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { CampusNotice } from "@shared/campus";
import { NoticeReader, compactNoticeTitle } from "@/components/NoticeReader";

function localDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function noticeDate(notice: CampusNotice) {
  return notice.bannerStartDate || notice.publishedDate || "";
}

function noticeUntilDate(notice: CampusNotice) {
  if (notice.bannerUntilDate) return notice.bannerUntilDate;
  const start = noticeDate(notice);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) return "";
  const date = new Date(`${start}T00:00:00`);
  date.setDate(date.getDate() + 1);
  return localDateKey(date);
}

export function getActiveNoticeBanners(
  notices: CampusNotice[],
  today = localDateKey()
) {
  return notices.filter(notice => {
    const start = noticeDate(notice);
    const until = noticeUntilDate(notice);
    return Boolean(
      notice.title && start && until && start <= today && today <= until
    );
  });
}

export function NoticeBanner({
  notices,
  className = "",
}: {
  notices: CampusNotice[];
  className?: string;
}) {
  const [today, setToday] = useState(() => localDateKey());
  const activeNotices = useMemo(
    () => getActiveNoticeBanners(notices, today),
    [notices, today]
  );
  const [activeIndex, setActiveIndex] = useState(0);
  const [selectedNotice, setSelectedNotice] = useState<CampusNotice | null>(
    null
  );
  const scrollerRef = useRef<HTMLDivElement>(null);
  const autoAdvanceRef = useRef(false);

  useEffect(() => {
    const timer = window.setInterval(() => setToday(localDateKey()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    setActiveIndex(index =>
      Math.min(index, Math.max(0, activeNotices.length - 1))
    );
  }, [activeNotices.length]);

  useEffect(() => {
    if (activeNotices.length < 2) return;
    const timer = window.setInterval(() => {
      autoAdvanceRef.current = true;
      setActiveIndex(index => (index + 1) % activeNotices.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [activeNotices.length]);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller || !activeNotices.length) return;
    if (!autoAdvanceRef.current) return;
    autoAdvanceRef.current = false;
    const child = scroller.children[activeIndex] as HTMLElement | undefined;
    if (child) {
      scroller.scrollTo({ left: child.offsetLeft, behavior: "smooth" });
    }
  }, [activeIndex, activeNotices.length]);

  if (activeNotices.length === 0) return null;

  return (
    <>
      <section className={className}>
        <div
          ref={scrollerRef}
          className="flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          onScroll={() => {
            const scroller = scrollerRef.current;
            if (!scroller || autoAdvanceRef.current) return;
            const nextIndex = Math.round(
              scroller.scrollLeft / Math.max(1, scroller.clientWidth)
            );
            if (
              nextIndex >= 0 &&
              nextIndex < activeNotices.length &&
              nextIndex !== activeIndex
            )
              setActiveIndex(nextIndex);
          }}
        >
          {activeNotices.map(notice => (
            <button
              key={notice.id}
              type="button"
              onClick={() => setSelectedNotice(notice)}
              aria-label={`Read full notice: ${notice.title}`}
              className="group relative flex min-h-[5.75rem] w-full shrink-0 snap-center items-center gap-3.5 overflow-hidden rounded-2xl border border-[#EAD9BC] bg-[#FFF1DE] px-4 py-3.5 text-left shadow-sm transition hover:border-[#DBB877] hover:shadow-md active:scale-[0.995] dark:border-[#7A5608] dark:bg-[#6B4708] dark:shadow-black/20 dark:hover:border-[#9A6E14]"
            >
              {/* soft accent glow — Android banner amber (PremiumUi.kt) */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -left-6 -top-8 h-24 w-24 rounded-full bg-[#F2B95C]/30 blur-2xl dark:bg-[#FFC766]/10"
              />
              <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#A35A00]/15 text-[#A35A00] dark:bg-[#FFC766]/15 dark:text-[#FFC766]">
                <Megaphone className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <span className="relative min-w-0 flex-1 pr-1">
                <span className="inline-flex items-center gap-1.5 text-[0.62rem] font-bold uppercase tracking-[0.14em] text-[#A35A00] dark:text-[#FFC766]">
                  <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#A35A00] shadow-[0_0_0_3px_rgba(163,90,0,0.22)] dark:bg-[#FFC766] dark:shadow-[0_0_0_3px_rgba(255,199,102,0.25)]" />
                  New · {notice.source || "GNDEC"}
                </span>
                <span className="mt-1 block truncate text-[0.95rem] font-semibold leading-5 tracking-[-0.02em] text-[#4A2E05] dark:text-[#FFE9BE]">
                  {compactNoticeTitle(notice.title)}
                </span>
                <span className="mt-0.5 block text-xs text-[#8C7346] dark:text-[#E3C57F]">
                  Official campus notice
                </span>
              </span>
              <span className="relative grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#A35A00]/10 text-[#A35A00] transition group-hover:bg-[#A35A00]/20 dark:bg-white/10 dark:text-[#FFC766] dark:group-hover:bg-white/20">
                <ChevronRight
                  className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </span>
            </button>
          ))}
        </div>
        {activeNotices.length > 1 && (
          <div
            className="mt-2.5 flex justify-center gap-1.5"
            aria-label={`${activeIndex + 1} of ${activeNotices.length} notices`}
          >
            {activeNotices.map((notice, index) => (
              <span
                key={notice.id}
                className={`h-1 rounded-full transition-all duration-300 ${
                  index === activeIndex
                    ? "w-5 bg-[#A35A00] dark:bg-[#FFC766]"
                    : "w-1.5 bg-[#A35A00]/25 dark:bg-[#FFC766]/30"
                }`}
              />
            ))}
          </div>
        )}
      </section>
      {selectedNotice && (
        <NoticeReader
          notice={selectedNotice}
          onClose={() => setSelectedNotice(null)}
        />
      )}
    </>
  );
}
