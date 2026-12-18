import { ChevronRight, LoaderCircle, Trash2, UserPlus, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "wouter";
import { AppBottomNav } from "@/components/AppBottomNav";
import { ThemeToggle } from "@/components/ThemeToggle";
import { UniversalSearch } from "@/components/UniversalSearch";
import { addFriend, readFriends, removeFriend } from "@/lib/friends-storage";
import type { Friend } from "@/lib/friends";
import { trpc } from "@/lib/trpc";
import { BRAND_LOGO_URL } from "@shared/config";

export default function FriendsPage() {
  const [friends, setFriends] = useState<Friend[]>(() => readFriends());
  const [name, setName] = useState("");
  const [group, setGroup] = useState("");
  const [groupFilter, setGroupFilter] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [messageIsError, setMessageIsError] = useState(false);

  const groupsQuery = trpc.timetable.groups.useQuery(undefined, {
    staleTime: 15 * 60 * 1000,
    refetchOnMount: true,
    retry: 1,
  });

  const groups = useMemo(() => {
    const list = groupsQuery.data?.groups ?? [];
    return [...list].sort((a, b) => a.code.localeCompare(b.code));
  }, [groupsQuery.data?.groups]);

  const visibleGroups = useMemo(() => {
    const q = groupFilter.trim().toLowerCase();
    if (!q) return groups.slice(0, 40);
    return groups.filter(item => item.code.toLowerCase().includes(q)).slice(0, 40);
  }, [groupFilter, groups]);

  function handleAdd() {
    const result = addFriend({ name, group });
    setFriends(result.friends);
    if (result.error) {
      setMessage(result.error);
      setMessageIsError(true);
      return;
    }
    setName("");
    setGroup("");
    setGroupFilter("");
    setMessage("Friend saved on this device");
    setMessageIsError(false);
  }

  function handleRemove(friendName: string) {
    setFriends(removeFriend(friendName));
    setMessage(null);
  }

  return (
    <div className="min-h-screen bg-[#f7f8f6] text-foreground dark:bg-[#101917]">
      <header className="app-topbar">
        <div className="container flex h-16 items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <Link href="/" aria-label="NextLecture home">
              <img
                src={BRAND_LOGO_URL}
                alt="NextLecture timetable logo"
                width={32}
                height={32}
                className="h-8 w-8 shrink-0 rounded-xl object-cover shadow-sm shadow-teal-950/25"
              />
            </Link>
            <div className="min-w-0">
              <p className="truncate font-display text-lg font-semibold tracking-[-0.04em]">Friends</p>
              <p className="text-[0.65rem] font-semibold tracking-[0.13em] text-teal-700 dark:text-teal-300">
                FREE PERIODS
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <UniversalSearch />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="container grid max-w-[80rem] items-start gap-5 pt-6 app-bottom-clearance sm:pt-9 lg:grid-cols-[minmax(0,1fr)_26rem] lg:pt-10">
        <section className="rounded-3xl border border-border bg-card p-5 shadow-sm sm:p-6">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-950/45 dark:text-teal-300">
              <Users className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h1 className="font-display text-2xl font-semibold tracking-[-0.04em]">Your friends</h1>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">
                Add classmates in other sections once. Today and Tomorrow then show when they are free during your slots.
                Everything stays on this device.
              </p>
            </div>
          </div>

          {friends.length > 0 ? (
            <ul className="mt-5 divide-y divide-border border-t border-border">
              {friends.map(friend => (
                <li key={friend.name} className="flex items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{friend.name}</p>
                    <p className="text-sm font-medium text-teal-700 dark:text-teal-300">{friend.group}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemove(friend.name)}
                    className="grid h-9 w-9 place-items-center rounded-xl text-rose-600 transition hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/30"
                    aria-label={`Remove ${friend.name}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-5 rounded-2xl bg-muted/45 px-4 py-5 text-sm text-muted-foreground">
              No friends yet. Add a name and their timetable group below.
            </p>
          )}
        </section>

        <section className="rounded-3xl border border-border bg-card p-5 shadow-sm sm:p-6 lg:sticky lg:top-24">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-950/45 dark:text-teal-300">
              <UserPlus className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-xl font-semibold tracking-[-0.035em]">Add a friend</h2>
              <p className="text-sm text-muted-foreground">Name + official group code (e.g. ITB2)</p>
            </div>
          </div>

          <label className="mt-5 block">
            <span className="text-xs font-bold uppercase tracking-[0.12em] text-muted-foreground">Name</span>
            <input
              value={name}
              onChange={event => {
                setName(event.target.value);
                setMessage(null);
              }}
              placeholder="e.g. Aarav"
              className="mt-2 h-11 w-full rounded-xl border border-input bg-background px-3 text-sm outline-none transition focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10"
            />
          </label>

          <div className="mt-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-[0.12em] text-muted-foreground">Timetable group</span>
              {group ? (
                <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-bold text-teal-800 dark:bg-teal-950/40 dark:text-teal-200">
                  {group}
                </span>
              ) : null}
            </div>
            <input
              value={groupFilter}
              onChange={event => setGroupFilter(event.target.value)}
              placeholder="Search groups, for example ITB2"
              className="mt-2 h-11 w-full rounded-xl border border-input bg-background px-3 text-sm outline-none transition focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10"
            />
            {groupsQuery.isLoading ? (
              <p className="mt-3 inline-flex items-center gap-2 text-sm text-muted-foreground">
                <LoaderCircle className="h-4 w-4 animate-spin" /> Loading groups…
              </p>
            ) : groupsQuery.isError ? (
              <p className="mt-3 text-sm text-rose-700 dark:text-rose-300">
                Could not load groups. Open Home once while online, then return here.
              </p>
            ) : (
              <div className="mt-3 flex max-h-44 flex-wrap gap-2 overflow-y-auto rounded-xl border border-border p-2">
                {visibleGroups.map(item => (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => {
                      setGroup(item.code);
                      setMessage(null);
                    }}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                      group === item.code
                        ? "bg-teal-700 text-white"
                        : "bg-muted/60 text-foreground hover:bg-teal-50 dark:hover:bg-teal-950/30"
                    }`}
                  >
                    {item.code}
                  </button>
                ))}
                {visibleGroups.length === 0 ? (
                  <p className="w-full px-2 py-4 text-center text-sm text-muted-foreground">No group matches that search.</p>
                ) : null}
              </div>
            )}
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={!name.trim() || !group.trim()}
              onClick={handleAdd}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-teal-700 px-4 text-sm font-bold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Add friend
              <ChevronRight className="h-4 w-4" />
            </button>
            {message ? (
              <p className={`text-sm font-medium ${messageIsError ? "text-rose-700 dark:text-rose-300" : "text-teal-800 dark:text-teal-200"}`}>
                {message}
              </p>
            ) : null}
          </div>
        </section>
      </main>

      <AppBottomNav />
    </div>
  );
}
