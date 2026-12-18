/**
 * 難易度の検証（腕前別のボットに遊ばせて、クリア率などを見る）。
 * ふだんの npm test では、少ない回数で「極端に簡単・難しすぎない」ことだけ確かめる。
 * 詳しい報告：BALANCE=1 npx jest __tests__/balance.test.ts
 */
import { RULES, type RuleId } from '../src/data/rules';
import { Bot, type Skill } from '../src/game/bot';
import { createGame, step } from '../src/game/engine';
import { computeScore } from '../src/game/score';

const FULL = process.env.BALANCE === '1';
const N = FULL ? 300 : 40;

function measure(skill: Skill) {
  let clears = 0;
  let survived = 0;
  let score = 0;
  const deathRule = new Map<string, number>();
  for (let seed = 1; seed <= N; seed++) {
    const s = createGame(seed * 7919);
    const bot = new Bot(skill, seed);
    while (s.status === 'playing') {
      const active = s.rules.active.map((r) => r.id);
      step(s, bot.next(s));
      if ((s.status as string) === 'gameover') {
        const key = active.length ? active.map((id: RuleId) => RULES[id].name).join('+') : 'ルールなし';
        deathRule.set(key, (deathRule.get(key) ?? 0) + 1);
      }
    }
    if (s.status === 'cleared') clears++;
    survived += s.endedAt!;
    score += computeScore(s).total;
  }
  return {
    skill,
    clearRate: clears / N,
    avgSurvived: survived / N,
    avgScore: score / N,
    deaths: [...deathRule].sort((a, b) => b[1] - a[1]).slice(0, 6),
  };
}

test('腕前に応じてクリア率が上がり、極端に簡単・難しすぎない', () => {
  const r = (['novice', 'average', 'expert'] as Skill[]).map(measure);
  if (FULL) console.log(JSON.stringify(r, null, 1));
  const [novice, average, expert] = r;
  // 少ない回数ではばらつくので、初心者と上級者の差だけを見る（詳しくは BALANCE=1 で 300 回）
  expect(novice.clearRate).toBeLessThan(expert.clearRate);
  expect(average.avgSurvived).toBeGreaterThan(novice.avgSurvived - 10);
  expect(expert.clearRate).toBeGreaterThan(0.3); // 上手な人ならクリアできる
  expect(novice.clearRate).toBeLessThan(0.9); // 初心者には簡単すぎない
  expect(novice.avgSurvived).toBeGreaterThan(25); // 初心者でもすぐには終わらない（ルール変更を体験できる）
});
