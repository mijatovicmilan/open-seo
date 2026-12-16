import { addDays, utcDay, utcDaysBefore } from "../hubDb";
import type { InspectionRepository } from "./InspectionRepository";
import { googleState, notIndexedReason, notMeantToRank } from "./pageStatus";

// Seenly growth hub, Index (fork feature, see FORK-CHANGES.md): the index
// as it stood at the end of each day, replayed from every URL Inspection
// answer kept: how many pages were indexed, how many that should rank were
// not, and each reason's count. A page counts from its first answer on.

const HISTORY_DAYS = 90;

/** The history's first day: answers before it only matter as each page's
 *  newest one by then. */
export function historyStart(now: Date): string {
  return utcDaysBefore(now, HISTORY_DAYS - 1);
}

type Answer = Awaited<
  ReturnType<typeof InspectionRepository.listHistory>
>[number];

export function indexHistory(
  answers: Answer[],
  bingHttpStatus: Map<string, number | null>,
  now: Date,
) {
  const first = answers[0]?.inspectedAt.slice(0, 10);
  if (!first) return { days: [], reasons: new Map<string, number[]>() };
  const oldest = historyStart(now);
  const today = utcDay(now);
  const state = new Map<string, { indexed: boolean; reason: string | null }>();
  const days: { date: string; indexed: number; notIndexed: number }[] = [];
  const reasons = new Map<string, number[]>();
  let next = 0;
  for (let day = first > oldest ? first : oldest; day <= today; ) {
    while (
      next < answers.length &&
      answers[next].inspectedAt.slice(0, 10) <= day
    ) {
      const answer = answers[next];
      const google = googleState(answer);
      const notMeant = notMeantToRank(
        answer.path,
        answer,
        bingHttpStatus.get(answer.path) ?? null,
      );
      state.set(answer.path, {
        indexed: google === "indexed",
        reason:
          google === "not_indexed" && !notMeant
            ? notIndexedReason(answer.coverageState).key
            : null,
      });
      next += 1;
    }
    const counts = new Map<string, number>();
    let indexed = 0;
    for (const page of state.values()) {
      if (page.indexed) indexed += 1;
      if (page.reason) {
        counts.set(page.reason, (counts.get(page.reason) ?? 0) + 1);
      }
    }
    const index = days.length;
    for (const key of new Set([...reasons.keys(), ...counts.keys()])) {
      const series = reasons.get(key) ?? days.map(() => 0);
      series[index] = counts.get(key) ?? 0;
      reasons.set(key, series);
    }
    days.push({
      date: day,
      indexed,
      notIndexed: [...counts.values()].reduce((sum, n) => sum + n, 0),
    });
    day = addDays(day, 1);
  }
  return { days, reasons };
}
