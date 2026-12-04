/**
 * 「カレンダーに追加」用の純粋関数。
 * 現在時刻は使わない（DTSTAMP は呼び出し側が opts.now で渡す）。
 */

export type CalendarEventInput = {
  videoId: string;
  title: string;
  channelTitle?: string;
  /** 配信開始（ISO8601） */
  startIso: string;
};

const DURATION_MS = 60 * 60 * 1000;
const FOOTER = "Vちゃんねるから追加";

type Normalized = {
  videoId: string;
  title: string;
  summary: string;
  watchUrl: string;
  description: string;
  start: Date;
  end: Date;
};

function normalize(v: CalendarEventInput): Normalized | null {
  const videoId = typeof v.videoId === "string" ? v.videoId.trim() : "";
  if (videoId === "") return null;
  if (typeof v.startIso !== "string" || v.startIso.trim() === "") return null;
  const startMs = Date.parse(v.startIso);
  if (Number.isNaN(startMs)) return null;

  const title = typeof v.title === "string" ? v.title : "";
  const channel =
    typeof v.channelTitle === "string" ? v.channelTitle.trim() : "";
  const summary = channel ? `【${channel}】${title}` : title;
  const watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;

  return {
    videoId,
    title,
    summary,
    watchUrl,
    description: `${watchUrl}\n${FOOTER}`,
    start: new Date(startMs),
    end: new Date(startMs + DURATION_MS),
  };
}

/** UTC の YYYYMMDDTHHmmssZ */
function formatUtc(d: Date): string {
  return d
    .toISOString()
    .replace(/\.\d{3}Z$/, "Z")
    .replace(/[-:]/g, "");
}

/** Google カレンダーの予定作成 URL。終了は開始の 1 時間後。不正な入力は null */
export function buildGoogleCalendarUrl(v: CalendarEventInput): string | null {
  const n = normalize(v);
  if (!n) return null;
  const dates = `${formatUtc(n.start)}/${formatUtc(n.end)}`;
  return (
    "https://calendar.google.com/calendar/render?action=TEMPLATE" +
    `&text=${encodeURIComponent(n.summary)}` +
    `&dates=${encodeURIComponent(dates)}` +
    `&details=${encodeURIComponent(n.description)}`
  );
}

/** iCalendar のテキスト値のエスケープ（\ ; , 改行） */
function escapeText(s: string): string {
  return s
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n");
}

/** 75 オクテットを超える行を RFC 5545 の方式で折り返す */
function foldLine(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let cur = "";
  let bytes = 0;
  let limit = 75;
  for (const ch of Array.from(line)) {
    const b = encoder.encode(ch).length;
    if (bytes + b > limit) {
      parts.push(cur);
      cur = "";
      bytes = 0;
      limit = 74; // 先頭の空白 1 オクテット分
    }
    cur += ch;
    bytes += b;
  }
  parts.push(cur);
  return parts.join("\r\n ");
}

/** .ics の中身（行区切り CRLF）。不正な入力は null。DTSTAMP は opts.now を使う */
export function buildIcsContent(
  v: CalendarEventInput,
  opts: { now: Date },
): string | null {
  const n = normalize(v);
  if (!n) return null;
  const now = opts?.now;
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) return null;

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Vchannel//JA",
    "BEGIN:VEVENT",
    `UID:${n.videoId}@vchannel`,
    `DTSTAMP:${formatUtc(now)}`,
    `DTSTART:${formatUtc(n.start)}`,
    `DTEND:${formatUtc(n.end)}`,
    `SUMMARY:${escapeText(n.summary)}`,
    `DESCRIPTION:${escapeText(n.description)}`,
    `URL:${n.watchUrl}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(foldLine).join("\r\n");
}
