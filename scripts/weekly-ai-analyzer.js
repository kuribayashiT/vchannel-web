// 毎日のタスク補充。パイプラインが実装する未完了タスク（【Copilot】付きを除く）が
// REFILL_THRESHOLD 件を切ったら、ベンチマークと Search Console の要約をもとに REFILL_COUNT 件を
// COPILOT_TASK.md の「AI 提案タスク」セクションに追記する（scripts/benchmark/propose.mjs）。
//
// 費用を抑えるため、1 日 3 回の実行のうち JST 9 時台の回（UTC 0〜2 時）だけで補充する。
// 手動実行で今すぐ補充したいときは FORCE_TASK_REFILL=1 を付ける。
// 補充に失敗しても、その日の自動実装は止めない（exit 0）。
// 担当: Claude Code（パイプライン保守）。2026-12-19 に作り直し（以前は 0 件のときだけ 1 件追加で、
// 【Copilot】タスクを「残っている」と数えていたため 12/10〜13 に補充も実装も止まっていた）。
import { proposeTasks } from './benchmark/propose.mjs';
import { countOpenPipelineTasks, readTaskFile } from './task-md.mjs';

const REFILL_THRESHOLD = 3;
const REFILL_COUNT = 2;

async function main() {
  const open = countOpenPipelineTasks(readTaskFile());
  if (open >= REFILL_THRESHOLD) {
    console.log(`未完了タスクが ${open} 件あるため、補充しません（${REFILL_THRESHOLD} 件未満で補充）。`);
    return;
  }
  const utcHour = new Date().getUTCHours();
  if (process.env.FORCE_TASK_REFILL !== '1' && !(utcHour >= 0 && utcHour < 3)) {
    console.log(`未完了タスクは ${open} 件ですが、補充は JST 9 時台の回だけ行います。`);
    return;
  }
  console.log(`未完了タスクが ${open} 件のため、${REFILL_COUNT} 件補充します。`);
  await proposeTasks({ count: REFILL_COUNT, source: 'refill' });
}

main().catch((err) => {
  console.error('タスクの補充に失敗しました（自動実装は続けます）:', err);
});
