import Link from "next/link";
import { formatNumber } from "@/lib/format";
import { RATE_MIN_SUBSCRIBERS } from "@/lib/ranking";

type RankingGuideProps = {
  /** 今週の増加数 1 位。取得に失敗したときは null（差し込み文を出さない） */
  topGrowth: { name: string; growth: number } | null;
};

const linkClass = "text-blue-600 hover:underline dark:text-blue-400";

export function RankingGuide({ topGrowth }: RankingGuideProps) {
  const minMan = formatNumber(RATE_MIN_SUBSCRIBERS / 10_000);
  return (
    <section
      aria-labelledby="ranking-guide-heading"
      className="mt-8 rounded-xl border border-zinc-200 bg-white p-4 shadow-sm md:p-6 dark:border-zinc-800 dark:bg-zinc-900"
    >
      <h2
        id="ranking-guide-heading"
        className="mb-4 text-lg font-bold text-zinc-900 dark:text-zinc-100"
      >
        ランキングの読み方
      </h2>
      <div className="space-y-5 text-sm leading-7 text-zinc-700 dark:text-zinc-300">
        <div>
          <h3 className="mb-1 text-base font-bold text-zinc-900 dark:text-zinc-100">
            1. 登録者数ランキングは何を表すか
          </h3>
          <p>
            YouTube登録者数ランキングは、Vちゃんねるに登録しているVTuberのチャンネル登録者数を、多い順に並べたものです。
            チャンネルの知名度や支持の広がりを見る目安になりますが、配信の見られ方や動画の再生数とは別の指標です。
            同時視聴者数や動画本数のタブと見比べると、活動のスタイルの違いも見えてきます。
          </p>
        </div>
        <div>
          <h3 className="mb-1 text-base font-bold text-zinc-900 dark:text-zinc-100">
            2. 増加数と伸び率の違い
          </h3>
          <p>
            増加数は期間中に増えた登録者の人数そのもので、もともと規模の大きいチャンネルが上位に入りやすい指標です。
            伸び率は増加数を期間開始時の登録者数で割った割合で、規模の小さいチャンネルの勢いも拾えます。
            {topGrowth && (
              <>
                {" "}
                今週の増加数 1位は{topGrowth.name}（+
                {formatNumber(topGrowth.growth)}人）です。
              </>
            )}
          </p>
        </div>
        <div>
          <h3 className="mb-1 text-base font-bold text-zinc-900 dark:text-zinc-100">
            3. 集計の基準日と更新頻度
          </h3>
          <p>
            登録者数などの元データは、YouTube Data API
            で取得できる公開データをもとに、Vちゃんねるが毎日集計しています。
            週間同時視聴者数は配信データの更新に合わせて数分おきに、そのほかのランキングは1時間ほどのキャッシュを挟んで反映されます。
            増加数と伸び率は直近の集計日までの1週間または約1か月の変化で、集計期間は各タブの見出しに表示しています。
          </p>
        </div>
        <div>
          <h3 className="mb-1 text-base font-bold text-zinc-900 dark:text-zinc-100">
            4. 数字の注意点
          </h3>
          <p>
            登録者数を非公開にしている、または非表示にしているチャンネルは、ランキングから除いています。
            YouTubeの登録者数は概数で公開されるため、増加数や伸び率はあくまで目安としてご覧ください。
            伸び率は登録者{minMan}万人以上が対象で、登録されて間もないVTuberは比較する期間のデータが足りず載らないことがあります。
          </p>
        </div>
      </div>
      <p className="mt-5 border-t border-zinc-100 pt-3 text-xs text-zinc-500 dark:border-zinc-800">
        データの扱いや編集の考え方は
        <Link href="/editorial-policy" className={linkClass}>
          編集方針・データについて
        </Link>
        にまとめています。
      </p>
    </section>
  );
}
