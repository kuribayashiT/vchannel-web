import { cacheLife } from "next/cache";
import {
  allDateSlugs,
  dayKey,
  formatDateSlug,
  mergeEvents,
  parseDateSlug,
  todayJstParts,
} from "@/lib/events";
import { getEventList } from "@/lib/gcs";
import { loadVTubers } from "@/lib/server-data";
import { shortenYtThumb } from "@/lib/thumbnail";
import type { VEvent } from "@/types";

type EventContext = {
  eventsMap: Map<string, VEvent[]>;
  subscriberCounts: Map<string, number>;
};

export type UpcomingBirthdayPerson = {
  channelId: string;
  name: string;
  thumb?: string;
};

export type UpcomingBirthdayDay = {
  slug: string;
  month: number;
  day: number;
  total: number;
  people: UpcomingBirthdayPerson[];
};

const BIRTHDAY_MAX_PEOPLE = 5;

function sortEventsBySubscriber(
  events: VEvent[],
  subscriberCounts: Map<string, number>,
): VEvent[] {
  return events
    .map((event, index) => ({
      event,
      index,
      subscriberCount: subscriberCounts.get(event.channelId),
    }))
    .sort((a, b) => {
      if (a.subscriberCount == null && b.subscriberCount == null) {
        return a.index - b.index;
      }
      if (a.subscriberCount == null) return 1;
      if (b.subscriberCount == null) return -1;
      if (a.subscriberCount !== b.subscriberCount) {
        return b.subscriberCount - a.subscriberCount;
      }
      return a.index - b.index;
    })
    .map((item) => item.event);
}

async function getCachedEventsContext(): Promise<EventContext> {
  "use cache";
  cacheLife("days");
  const list = await getEventList();
  let subscriberCounts = new Map<string, number>();
  try {
    const { index } = await loadVTubers();
    subscriberCounts = new Map(
      index.map((item) => [item.channelId, item.subscriberCount]),
    );
  } catch {
    subscriberCounts = new Map();
  }
  return {
    eventsMap: mergeEvents(list),
    subscriberCounts,
  };
}

export async function getCachedSortedEventsMapByDateSlug(): Promise<
  Map<string, VEvent[]>
> {
  "use cache";
  cacheLife("days");
  const { eventsMap, subscriberCounts } = await getCachedEventsContext();
  const sortedBySlug = new Map<string, VEvent[]>();
  for (const slug of allDateSlugs()) {
    const parsed = parseDateSlug(slug);
    if (!parsed) {
      sortedBySlug.set(slug, []);
      continue;
    }
    const events = eventsMap.get(dayKey(parsed.month, parsed.day)) ?? [];
    sortedBySlug.set(slug, sortEventsBySubscriber(events, subscriberCounts));
  }
  return sortedBySlug;
}

export async function getCachedSortedEventsByDateSlug(
  dateSlug: string,
): Promise<VEvent[]> {
  "use cache";
  cacheLife("days");
  const sortedBySlug = await getCachedSortedEventsMapByDateSlug();
  return sortedBySlug.get(dateSlug) ?? [];
}

/**
 * JST の今日から days 日分の誕生日（eventType === "birthday"）を返す。
 * 並びは eventList.json の順。既存のイベント集計を再利用し、新しい GCS 取得は増やさない。
 * 取得に失敗したときは空配列（トップページを落とさない）。
 */
export async function getUpcomingBirthdays(
  days = 4,
): Promise<UpcomingBirthdayDay[]> {
  "use cache";
  cacheLife("hours");
  try {
    const count = Math.max(1, Math.min(31, Math.floor(days)));
    const { eventsMap } = await getCachedEventsContext();
    const { y, m, d } = todayJstParts();
    const out: UpcomingBirthdayDay[] = [];
    for (let i = 0; i < count; i += 1) {
      const date = new Date(Date.UTC(y, m - 1, d + i));
      const month = date.getUTCMonth() + 1;
      const day = date.getUTCDate();
      const birthdays = (eventsMap.get(dayKey(month, day)) ?? []).filter(
        (event) => event.eventType === "birthday",
      );
      const people: UpcomingBirthdayPerson[] = [];
      for (const event of birthdays) {
        if (people.length >= BIRTHDAY_MAX_PEOPLE) break;
        if (!event.channelId) continue;
        const person: UpcomingBirthdayPerson = {
          channelId: event.channelId,
          name: event.name,
        };
        if (event.channelThumbnail) {
          person.thumb = shortenYtThumb(event.channelThumbnail);
        }
        people.push(person);
      }
      out.push({
        slug: formatDateSlug(month, day),
        month,
        day,
        total: birthdays.length,
        people,
      });
    }
    return out;
  } catch {
    return [];
  }
}
