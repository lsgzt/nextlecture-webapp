import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router } from "./_core/trpc";
import { findGroupTimetable, getOfficialTimetable } from "./timetable";
import { cohortGroups, getDeptTimetable } from "./deptTimetable";
import {
  matchDeptGroup,
  type DeptBranch,
  type SeniorYear,
} from "../shared/dept-groups";
import { getTemporarySectionStudent, prepareTemporarySectionBranch, searchTemporarySectionStudents } from "./temporarySections";
import { getOfficialSyllabusDocument } from "./syllabus";
import { getPreviousPapers, getPreviousPaperSessions } from "./previousPapers";
import { recoverAndroidRegistrationNumber } from "./androidProfileRecovery";
import { getVacantRooms } from "./vacantRooms";
import { getHolidayFeed, getNoticeFeed } from "./campusFeeds";
import { getDeptNoticesForStudent } from "./deptNotices";
import { getCollegeDownloads } from "./downloads";
import { getDailyQuote } from "./dailyQuote";
import {
  createMarkAttendanceSession,
  getMarkAttendanceSession,
  markAttendancePresent,
} from "./markAttendance";

const seniorYearSchema = z.union([z.literal(2), z.literal(3), z.literal(4)]);
const deptBranchSchema = z.enum(["CE", "CS", "EC", "EE", "IT", "ME", "RAI"]);
const groupInputSchema = z.object({
  group: z.string().trim().min(2).max(80),
  year: seniorYearSchema.optional(),
  branch: deptBranchSchema.optional(),
});

type SeniorSelection = { year: SeniorYear; branch: DeptBranch };

/** Senior-year inputs must carry both year and branch; omitting both keeps the 1st-year flow. */
function selectionFromInput(input: { year?: SeniorYear; branch?: DeptBranch }): SeniorSelection | undefined {
  if (input.year === undefined && input.branch === undefined) return undefined;
  if (input.year === undefined || input.branch === undefined) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Year and branch are both required for senior-year timetables.",
    });
  }
  return { year: input.year, branch: input.branch };
}

async function loadDeptGroup(group: string, selection: SeniorSelection, forceRefresh = false) {
  try {
    const dept = await getDeptTimetable(selection.branch, selection.year, { force: forceRefresh });
    const publishedCode = matchDeptGroup(dept.data.timetables.map(item => item.group.code), group);
    const timetable = publishedCode ? findGroupTimetable(dept.data, publishedCode) : null;
    if (!timetable) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: `That group is not available in the official ${selection.branch} Year ${selection.year} timetable.`,
      });
    }
    return {
      timetable,
      fetchedAt: dept.fetchedAt,
      sourceUrl: dept.sourceUrl,
      sourceGeneratedAt: dept.data.sourceGeneratedAt,
      freshness: dept.stale ? ("stale" as const) : ("fresh" as const),
      updateError: dept.updateError,
    };
  } catch (error) {
    if (error instanceof TRPCError) throw error;
    throw new TRPCError({
      code: "BAD_GATEWAY",
      message:
        error instanceof Error
          ? error.message
          : `We couldn't load the official ${selection.branch} timetable right now. Please try again shortly.`,
      cause: error,
    });
  }
}

async function loadGroup(group: string, forceRefresh = false, selection?: SeniorSelection) {
  if (selection) return loadDeptGroup(group, selection, forceRefresh);
  try {
    const result = await getOfficialTimetable(forceRefresh, group);
    const timetable = findGroupTimetable(result.cache.data, group);
    if (!timetable) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "That timetable group is not available in the latest official source.",
      });
    }
    return {
      timetable,
      fetchedAt: result.cache.fetchedAt,
      sourceUrl: result.cache.sourceUrl,
      sourceGeneratedAt: result.cache.data.sourceGeneratedAt,
      freshness: result.freshness,
      updateError: result.updateError,
    };
  } catch (error) {
    if (error instanceof TRPCError) throw error;
    throw new TRPCError({
      code: "BAD_GATEWAY",
      message: "We couldn't load the official timetable right now. Please try again shortly.",
      cause: error,
    });
  }
}

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),
  timetable: router({
    groups: publicProcedure
      .input(
        z
          .object({
            year: seniorYearSchema.optional(),
            branch: deptBranchSchema.optional(),
          })
          .optional(),
      )
      .query(async ({ input }) => {
        const selection = input ? selectionFromInput(input) : undefined;
        try {
          if (selection) {
            const dept = await getDeptTimetable(selection.branch, selection.year);
            return {
              groups: cohortGroups(dept.data, selection.branch, selection.year),
              fetchedAt: dept.fetchedAt,
              freshness: dept.stale ? ("stale" as const) : ("fresh" as const),
              updateError: dept.updateError,
            };
          }
          const result = await getOfficialTimetable(false);
          return {
            groups: result.cache.data.groups,
            fetchedAt: result.cache.fetchedAt,
            freshness: result.freshness,
            updateError: result.updateError,
          };
        } catch (error) {
          if (error instanceof TRPCError) throw error;
          throw new TRPCError({
            code: "BAD_GATEWAY",
            message: selection
              ? error instanceof Error
                ? error.message
                : `We couldn't load the official ${selection.branch} timetable. Please try again.`
              : "We couldn't reach the official timetable. Please check your connection and try again.",
            cause: error,
          });
        }
      }),
    dashboard: publicProcedure
      .input(groupInputSchema)
      .query(({ input }) => loadGroup(input.group, false, selectionFromInput(input))),
    refresh: publicProcedure
      .input(groupInputSchema)
      .mutation(({ input }) => loadGroup(input.group, true, selectionFromInput(input))),
  }),
  temporarySections: router({
    prepare: publicProcedure
      .input(z.object({ branch: z.string().trim().toUpperCase().min(2).max(5) }))
      .query(async ({ input }) => {
        try {
          return await prepareTemporarySectionBranch(input.branch);
        } catch (error) {
          const reason = error instanceof Error ? error.message : "The official document could not be read.";
          throw new TRPCError({
            code: "BAD_GATEWAY",
            message: `We couldn't prepare the official temporary-section list. ${reason}`,
            cause: error,
          });
        }
      }),
    search: publicProcedure
      .input(z.object({ branch: z.string().trim().toUpperCase().min(2).max(5), query: z.string().trim().min(2).max(80) }))
      .query(async ({ input }) => {
        try {
          return await searchTemporarySectionStudents(input.branch, input.query);
        } catch (error) {
          throw new TRPCError({
            code: "BAD_GATEWAY",
            message: "We couldn't load the official temporary-section details. You can enter your profile manually instead.",
            cause: error,
          });
        }
      }),
    profile: publicProcedure
      .input(z.object({ branch: z.string().trim().toUpperCase().min(2).max(5), crn: z.string().trim().regex(/^\d{6,16}$/) }))
      .query(async ({ input }) => {
        try {
          return await getTemporarySectionStudent(input.branch, input.crn);
        } catch (error) {
          throw new TRPCError({
            code: "BAD_GATEWAY",
            message: "We couldn't finish the official profile lookup. You can enter your profile manually instead.",
            cause: error,
          });
        }
      }),
    androidRegistration: publicProcedure
      .input(z.object({
        crn: z.string().trim().regex(/^\d{6,16}$/),
        branch: z.string().trim().toUpperCase().min(2).max(5),
        studentName: z.string().trim().min(2).max(120),
        subsection: z.string().trim().min(2).max(40),
      }))
      .query(async ({ input }) => {
        try {
          return await recoverAndroidRegistrationNumber(input);
        } catch (error) {
          throw new TRPCError({
            code: "BAD_GATEWAY",
            message: "We couldn't prepare Android attendance sync right now. You can enter the registration number manually instead.",
            cause: error,
          });
        }
      }),
  }),
  syllabus: router({
    document: publicProcedure.query(async () => {
      try {
        return await getOfficialSyllabusDocument();
      } catch (error) {
        throw new TRPCError({ code: "BAD_GATEWAY", message: "We couldn't load the official syllabus PDF. Please try again shortly.", cause: error });
      }
    }),
  }),
  previousPapers: router({
    sessions: publicProcedure.query(() => getPreviousPaperSessions()),
    papers: publicProcedure.input(z.object({ sessionId: z.string().trim().regex(/^[A-Za-z0-9_-]{20,100}$/) })).query(async ({ input }) => {
      try {
        return await getPreviousPapers(input.sessionId);
      } catch (error) {
        console.warn("[Previous papers] Unable to load Drive session", input.sessionId, error);
        throw new TRPCError({ code: "BAD_GATEWAY", message: "We couldn't load that paper archive right now. Please try the original Drive folder.", cause: error });
      }
    }),
  }),
  vacantRooms: router({
    data: publicProcedure
      .input(z.object({ forceRefresh: z.boolean().optional() }).optional())
      .query(async ({ input }) => {
        try {
          return await getVacantRooms(Boolean(input?.forceRefresh));
        } catch (error) {
          throw new TRPCError({
            code: "BAD_GATEWAY",
            message: error instanceof Error ? error.message : "Couldn't load the room timetables right now.",
            cause: error,
          });
        }
      }),
    refresh: publicProcedure.mutation(async () => {
      try {
        return await getVacantRooms(true);
      } catch (error) {
        throw new TRPCError({
          code: "BAD_GATEWAY",
          message: error instanceof Error ? error.message : "Couldn't refresh the room timetables right now.",
          cause: error,
        });
      }
    }),
  }),
  downloads: router({
    list: publicProcedure.query(async () => {
      try {
        return await getCollegeDownloads(false);
      } catch (error) {
        throw new TRPCError({
          code: "BAD_GATEWAY",
          message: "We couldn't load the official Downloads page right now. Please try again shortly.",
          cause: error,
        });
      }
    }),
  }),

  campus: router({
    holidays: publicProcedure
      .input(z.object({ forceRefresh: z.boolean().optional() }).optional())
      .query(async ({ input }) => {
        try {
          return await getHolidayFeed(Boolean(input?.forceRefresh));
        } catch (error) {
          throw new TRPCError({
            code: "BAD_GATEWAY",
            message: error instanceof Error ? error.message : "Couldn't load the official holiday list.",
            cause: error,
          });
        }
      }),
    notices: publicProcedure
      .input(z.object({ forceRefresh: z.boolean().optional() }).optional())
      .query(async ({ input }) => {
        try {
          return await getNoticeFeed(Boolean(input?.forceRefresh));
        } catch (error) {
          throw new TRPCError({
            code: "BAD_GATEWAY",
            message: error instanceof Error ? error.message : "Couldn't load official college notices.",
            cause: error,
          });
        }
      }),
    // Department notice board (Android DeptNoticesManager parity): the student's
    // own department site, resolved server-side from branch/year/group.
    deptNotices: publicProcedure
      .input(
        z.object({
          branch: z.string().max(120).optional(),
          academicYear: z.number().int().min(1).max(4).optional(),
          group: z.string().max(120).optional(),
          forceRefresh: z.boolean().optional(),
        }),
      )
      .query(async ({ input }) => {
        try {
          return await getDeptNoticesForStudent(
            { branch: input.branch, academicYear: input.academicYear, group: input.group },
            { force: Boolean(input.forceRefresh) },
          );
        } catch (error) {
          throw new TRPCError({
            code: "BAD_GATEWAY",
            message: error instanceof Error ? error.message : "Couldn't load department notices.",
            cause: error,
          });
        }
      }),
    // ZenQuotes "quote of the day" — same feed as the Android home screen.
    // Cached server-side until the 05:32 IST rotation; see server/dailyQuote.ts.
    dailyQuote: publicProcedure.query(async () => {
      try {
        return await getDailyQuote();
      } catch (error) {
        throw new TRPCError({
          code: "BAD_GATEWAY",
          message: error instanceof Error ? error.message : "Couldn't load today's quote.",
          cause: error,
        });
      }
    }),
  }),

  markAttendance: router({
    createSession: publicProcedure
      .input(
        z.object({
          subjectName: z.string().trim().min(2).max(80),
          branch: z.string().trim().toUpperCase().min(2).max(5),
        }),
      )
      .mutation(async ({ input }) => {
        try {
          return await createMarkAttendanceSession(input.subjectName, input.branch);
        } catch (error) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: error instanceof Error ? error.message : "Could not create attendance session.",
            cause: error,
          });
        }
      }),
    getSession: publicProcedure
      .input(z.object({ sessionId: z.string().trim().min(6).max(32) }))
      .query(async ({ input }) => {
        try {
          return await getMarkAttendanceSession(input.sessionId);
        } catch (error) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: error instanceof Error ? error.message : "Session not found.",
            cause: error,
          });
        }
      }),
    markPresent: publicProcedure
      .input(
        z.object({
          sessionId: z.string().trim().min(6).max(32),
          studentName: z.string().trim().min(2).max(120),
          crn: z.string().trim().regex(/^\d{6,16}$/),
        }),
      )
      .mutation(async ({ input }) => {
        try {
          return await markAttendancePresent(input.sessionId, input.studentName, input.crn);
        } catch (error) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: error instanceof Error ? error.message : "Could not mark attendance.",
            cause: error,
          });
        }
      }),
  }),

});

export type AppRouter = typeof appRouter;
