import Link from "next/link";
import { Cake, PartyPopper } from "lucide-react";
import {
  buildAnniversaryText,
  type AnniversaryBirthdayInput,
  type AnniversaryDebutInput,
  type AnniversaryToday,
} from "@/lib/anniversary-text";

type VTuberAnniversaryCardProps = {
  /** 表示名（displayVtuberName 済み） */
  name: string;
  birthday?: AnniversaryBirthdayInput | null;
  debut?: AnniversaryDebutInput | null;
  /** JST の今日（サーバーのキャッシュ内で取得した値） */
  today: AnniversaryToday;
  /** /debut/{year} ページがある年のときだけ渡す */
  debutYearLink?: number | null;
};

const linkClass = "text-blue-600 hover:underline dark:text-blue-400";

export function VTuberAnniversaryCard({
  name,
  birthday,
  debut,
  today,
  debutYearLink = null,
}: VTuberAnniversaryCardProps) {
  const result = buildAnniversaryText({ name, birthday, debut, today });
  if (!result) return null;

  return (
    <section
      aria-label={`${name}の誕生日・デビュー日`}
      className="mt-8 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
    >
      <h2 className="mb-3 text-base font-bold">{name}の誕生日・デビュー日</h2>
      <dl className="space-y-3 text-sm leading-7 text-zinc-700 dark:text-zinc-200">
        {result.birthday && (
          <div>
            <dt className="flex items-center gap-1.5 font-bold text-zinc-900 dark:text-zinc-100">
              <Cake size={16} aria-hidden className="shrink-0" />
              誕生日
            </dt>
            <dd className="mt-1">
              <p>{result.birthday.text}</p>
              <p>
                <Link href={`/events/${result.birthday.slug}`} className={linkClass}>
                  {result.birthday.label}が誕生日のVTuberを見る
                </Link>
              </p>
            </dd>
          </div>
        )}
        {result.debut && (
          <div>
            <dt className="flex items-center gap-1.5 font-bold text-zinc-900 dark:text-zinc-100">
              <PartyPopper size={16} aria-hidden className="shrink-0" />
              デビュー日
            </dt>
            <dd className="mt-1">
              <p>{result.debut.text}</p>
              {result.debut.nextText && <p>{result.debut.nextText}</p>}
              <p className="flex flex-wrap gap-x-3">
                <Link href={`/events/${result.debut.slug}`} className={linkClass}>
                  {result.debut.label}の記念日VTuberを見る
                </Link>
                {debutYearLink !== null && (
                  <Link href={`/debut/${debutYearLink}`} className={linkClass}>
                    {debutYearLink}年デビューのVTuber一覧へ
                  </Link>
                )}
              </p>
            </dd>
          </div>
        )}
      </dl>
    </section>
  );
}
