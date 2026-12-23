import { formatDateSlug } from "@/lib/events";

export type AnniversaryToday = { y: number; m: number; d: number };

export type AnniversaryBirthdayInput = { month: number; day: number };

export type AnniversaryDebutInput = {
  year?: number;
  month: number;
  day: number;
};

export type AnniversaryText = {
  birthday: {
    /** 「◯◯の誕生日は◯月◯日です。」 */
    text: string;
    /** `/events/{slug}` の MM-DD */
    slug: string;
    /** 「◯月◯日」 */
    label: string;
  } | null;
  debut: {
    /** 「◯◯のデビュー日は◯年◯月◯日。デビューから◯年◯か月です。」 */
    text: string;
    /** 「次の周年まであと◯日（◯周年）。」。求められないときは null */
    nextText: string | null;
    slug: string;
    label: string;
    year: number | null;
  } | null;
};

const DAY_MS = 86_400_000;

function isValidMonthDay(month: number, day: number): boolean {
  return (
    Number.isInteger(month) &&
    Number.isInteger(day) &&
    month >= 1 &&
    month <= 12 &&
    day >= 1 &&
    day <= 31
  );
}

/** デビューからの経過（年・か月）。デビュー日が未来なら null */
function elapsedSince(
  debut: { year: number; month: number; day: number },
  today: AnniversaryToday,
): { years: number; months: number } | null {
  let total = (today.y - debut.year) * 12 + (today.m - debut.month);
  if (today.d < debut.day) total -= 1;
  if (total < 0) return null;
  return { years: Math.floor(total / 12), months: total % 12 };
}

function elapsedText(elapsed: { years: number; months: number }): string {
  const { years, months } = elapsed;
  if (years === 0 && months === 0) return "デビューから1か月未満です。";
  if (years === 0) return `デビューから${months}か月です。`;
  if (months === 0) return `デビューから${years}年です。`;
  return `デビューから${years}年${months}か月です。`;
}

/** 今日以降で最も近い記念日（2/29 はうるう年でない年には 3/1 として数える） */
function nextAnniversary(
  month: number,
  day: number,
  today: AnniversaryToday,
): { year: number; days: number } | null {
  const todayMs = Date.UTC(today.y, today.m - 1, today.d);
  for (const year of [today.y, today.y + 1]) {
    const ms = Date.UTC(year, month - 1, day);
    const days = Math.round((ms - todayMs) / DAY_MS);
    if (days >= 0) return { year, days };
  }
  return null;
}

/**
 * 名前・誕生日・デビュー日・現在日から、誕生日・デビュー日の文章を作る純粋関数。
 * 現在時刻は使わず、`today`（JST の今日）を引数で受け取る。
 * 誕生日もデビュー日も無いときは null。
 */
export function buildAnniversaryText(input: {
  name: string;
  birthday?: AnniversaryBirthdayInput | null;
  debut?: AnniversaryDebutInput | null;
  today: AnniversaryToday;
}): AnniversaryText | null {
  const { name, today } = input;

  const birthdayInput =
    input.birthday && isValidMonthDay(input.birthday.month, input.birthday.day)
      ? input.birthday
      : null;
  const debutInput =
    input.debut && isValidMonthDay(input.debut.month, input.debut.day)
      ? input.debut
      : null;

  if (!birthdayInput && !debutInput) return null;

  const birthday = birthdayInput
    ? {
        text: `${name}の誕生日は${birthdayInput.month}月${birthdayInput.day}日です。`,
        slug: formatDateSlug(birthdayInput.month, birthdayInput.day),
        label: `${birthdayInput.month}月${birthdayInput.day}日`,
      }
    : null;

  let debut: AnniversaryText["debut"] = null;
  if (debutInput) {
    const year =
      typeof debutInput.year === "number" && Number.isFinite(debutInput.year)
        ? debutInput.year
        : null;
    const label = `${debutInput.month}月${debutInput.day}日`;
    let text: string;
    let nextText: string | null = null;

    if (year !== null) {
      text = `${name}のデビュー日は${year}年${label}。`;
      const elapsed = elapsedSince(
        { year, month: debutInput.month, day: debutInput.day },
        today,
      );
      if (elapsed) {
        text += elapsedText(elapsed);
        const next = nextAnniversary(debutInput.month, debutInput.day, today);
        if (next) {
          const nth = next.year - year;
          if (nth >= 1) {
            nextText =
              next.days === 0
                ? `今日は${nth}周年の記念日です。`
                : `次の周年まであと${next.days}日（${nth}周年）。`;
          }
        }
      } else {
        text = `${name}のデビュー日は${year}年${label}です。`;
      }
    } else {
      text = `${name}のデビュー日は${label}です。`;
    }

    debut = {
      text,
      nextText,
      slug: formatDateSlug(debutInput.month, debutInput.day),
      label,
      year,
    };
  }

  return { birthday, debut };
}
