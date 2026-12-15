import type { Metadata } from "next";
import Link from "next/link";

const PAGE_TITLE = "編集方針・データについて";
const PAGE_DESCRIPTION =
  "Vちゃんねるが掲載するデータの出どころ、更新のタイミング、記事の作り方、誤りの直し方、広告の扱いをまとめたページです。";

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: PAGE_DESCRIPTION,
  alternates: { canonical: "/editorial-policy" },
  openGraph: {
    title: PAGE_TITLE,
    description: PAGE_DESCRIPTION,
    url: "/editorial-policy",
  },
  twitter: { title: PAGE_TITLE, description: PAGE_DESCRIPTION },
};

const LINK_CLASS =
  "text-blue-600 underline hover:text-blue-500 dark:text-blue-400";

export default function EditorialPolicyPage() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-5 md:px-6 md:py-8">
      <h1 className="mb-6 text-2xl font-extrabold tracking-tight">
        編集方針・データについて
      </h1>

      <div className="space-y-6 text-sm leading-7">
        <p>
          Vちゃんねるが「誰が・どんな方針で・何を元に」情報を載せているかをまとめました。
        </p>

        <section>
          <h2 className="mb-2 text-base font-bold">データの出どころ</h2>
          <p>
            登録者数・再生回数・動画数は、YouTube Data API から取得しています。配信予定・配信中の情報は、YouTube と Holodex の公開情報を使っています。誕生日・デビュー日は、各 VTuber の公式プロフィールなどの公開情報をもとに登録しています。
          </p>
        </section>

        <section>
          <h2 className="mb-2 text-base font-bold">更新のタイミング</h2>
          <p>
            登録者数などは 1 日 1 回、配信情報は 30 分ごとに更新しています。YouTube 側の登録者数は 3 桁目以下が丸めて公開されるため、当サイトに表示する増加数は目安としてご覧ください。
          </p>
        </section>

        <section>
          <h2 className="mb-2 text-base font-bold">掲載する VTuber</h2>
          <p>
            公開情報から自動で候補を集め、本人のチャンネルと確認できるものを登録しています。運営者が定期的に確認し、VTuber ではないチャンネル・切り抜き・翻訳チャンネルなどは削除しています。
          </p>
        </section>

        <section>
          <h2 className="mb-2 text-base font-bold">記事・レポートについて</h2>
          <p>
            ガイド・特集は、Vちゃんねる編集部（運営者）が AI の支援を受けながら、サイトのデータと公開情報をもとに作成し、公開前に運営者が内容を確認しています。
          </p>
          <p className="mt-2">
            月間レポートの編集部コメントは、表の数字をもとに AI で下書きを作り、本文の数字が表と一致するか、リンク先が正しいかを自動で検査してから公開しています。
          </p>
          <p className="mt-2">
            体験談や、データで確かめられない推測は書かない方針です。
          </p>
        </section>

        <section>
          <h2 className="mb-2 text-base font-bold">誤りを見つけたら</h2>
          <p>
            掲載内容に誤りを見つけたら、
            <Link href="/contact" className={`mx-1 ${LINK_CLASS}`}>
              お問い合わせ
            </Link>
            からご連絡ください。確認のうえ、修正します。VTuber ご本人・事務所の方からの、掲載内容の修正・削除のご依頼も受け付けています。
          </p>
        </section>

        <section>
          <h2 className="mb-2 text-base font-bold">広告・アフィリエイトについて</h2>
          <p>
            サイトの運営費のために、広告やアフィリエイトリンクを載せる場合があります。ランキングや記事の内容は、広告の有無で変えません。
          </p>
        </section>

        <p>
          運営者情報は
          <Link href="/about" className={`mx-1 ${LINK_CLASS}`}>
            このサイトについて
          </Link>
          をご覧ください。
        </p>
      </div>
    </main>
  );
}
