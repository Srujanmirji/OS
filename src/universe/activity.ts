/** GitHub's public list goes back 300 events at most, so the tower has one window for each. */
export const WINDOWS = { across: 15, up: 20 } as const;
export const MOST_EVENTS = WINDOWS.across * WINDOWS.up;

const DAY = 86_400_000;
/** Watching a project or tidying away a branch is not work done. */
const NOT_WORK = new Set(['WatchEvent', 'DeleteEvent']);

/** Public work on GitHub in the past seven days, and the part of it from the past 24 hours. */
export type Activity = { week: number; today: number; /** The list ended before the week did, so there was more. */ isPartial: boolean };
export type GitHubEvent = { id: string; type: string; at: number };

/** Reads one page of GitHub's answer. Anything unexpected counts as not knowing. */
export function readEvents(answer: unknown): GitHubEvent[] | null {
  if (!Array.isArray(answer)) return null;
  return answer.flatMap((event: { id?: unknown; type?: unknown; created_at?: unknown } | null) => {
    const at = Date.parse(String(event?.created_at));
    return Number.isFinite(at) ? [{ id: String(event?.id), type: String(event?.type), at }] : [];
  });
}

export const reachesPastWeek = (events: GitHubEvent[], now: number) => events.some(({ at }) => now - at > 7 * DAY);

export function countActivity(events: GitHubEvent[], now: number, isPartial: boolean): Activity {
  // A page can shift between two requests and repeat an event.
  const work = [...new Map(events.map((event) => [event.id, event])).values()].filter(({ type, at }) => !NOT_WORK.has(type) && now - at <= 7 * DAY);
  return { week: Math.min(work.length, MOST_EVENTS), today: work.filter(({ at }) => now - at <= DAY).length, isPartial };
}
