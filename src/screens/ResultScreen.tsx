import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { ABILITIES } from '../data/abilities';
import type { ResultNews } from '../game/progress';
import { ACHIEVEMENTS } from '../data/achievements';
import { CHARACTERS } from '../data/entities';
import { SKINS } from '../data/skins';
import { BEHAVIORS } from '../data/behaviors';
import { RULES, type RuleId } from '../data/rules';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../ui/Button';
import { formatSec } from '../ui/format';
import { shortDate } from '../game/daily';
import type { OnlineStatus } from '../systems/online';
import { UI } from '../ui/theme';
import type { GameResult } from './GameScreen';

type Props = {
  result: GameResult;
  news: ResultNews;
  online: OnlineStatus;
  onJoin: (joined: boolean) => void;
  onRetry: () => void;
  onHome: () => void;
};

const CLEAR_LINES = ['ゴールにたどり着いた！', 'ルールに勝った！', 'なんとかなった！'];
const OVER_LINES = ['ルールに負けた…', '次はいける気がする', 'ゲームのせいにしよう'];

export function ResultScreen({ result, news, online, onJoin, onRetry, onHome }: Props) {
  const { newHighScore, newBestTime, newRules, newCombos, newAchievements, newCharacters, newSkins, ranks, daily } = news;
  const rankText = [
    ranks.score ? `スコア ${ranks.score} 位` : null,
    ranks.time ? `最速 ${ranks.time} 位` : null,
    ranks.rules ? `ルール突破 ${ranks.rules} 位` : null,
  ].filter(Boolean);
  const insets = useSafeAreaInsets();
  const cleared = result.status === 'cleared';
  const lines = cleared ? CLEAR_LINES : OVER_LINES;
  const line = lines[result.seed % lines.length];
  const sc = result.score;

  const rows: [string, string][] = [
    [`生存時間 ${Math.floor(result.survivedSec)}秒`, `${sc.survival}`],
    [`敵撃破 ${result.stats.kills}体`, `${sc.kills}`],
    [`ルール突破 ${result.stats.rulesSurvived}回`, `${sc.rules}`],
    ['クリアボーナス', `${sc.clear}`],
    [`HP残存 ${cleared ? result.hpLeft : 0}`, `${sc.hp}`],
  ];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: UI.bg }}
      contentContainerStyle={[styles.root, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}
    >
      <Text testID="result-title" style={[styles.title, { color: cleared ? UI.yellow : UI.red }]}>
        {cleared ? 'クリア！' : 'ゲームオーバー'}
      </Text>
      <Text style={styles.line}>{line}</Text>

      <View style={styles.card}>
        <Text style={styles.label}>SCORE</Text>
        <Text testID="result-score" style={styles.total}>
          {sc.total.toLocaleString()}
        </Text>
        {newHighScore && <Text style={styles.badge}>ハイスコア更新！</Text>}
        {daily && (
          <Text testID="result-daily" style={styles.dailyLine}>
            📅 デイリー {shortDate(daily.key)}：{daily.newBest ? '今日のベスト更新！' : `今日のベスト ${daily.best.toLocaleString()}`}（{daily.attempts} 回目）
          </Text>
        )}
        {rankText.length > 0 && (
          <Text testID="result-ranks" style={styles.rankLine}>
            🏅 自己ランキング：{rankText.join('・')}
          </Text>
        )}
        <View style={styles.rows}>
          {rows.map(([k, v]) => (
            <View key={k} style={styles.row}>
              <Text style={styles.rowKey}>{k}</Text>
              <Text style={styles.rowVal}>+{v}</Text>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.row}>
          <Text style={styles.rowKey}>生存時間</Text>
          <Text style={styles.rowVal}>{formatSec(result.survivedSec)}</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.rowKey}>クリアタイム</Text>
          <Text style={styles.rowVal}>
            {result.clearSec === null ? '—' : formatSec(result.clearSec)}
            {newBestTime ? '  最速！' : ''}
          </Text>
        </View>
      </View>

      {(newAchievements.length > 0 || newCharacters.length > 0 || newSkins.length > 0) && (
        <View style={[styles.card, styles.newCard]} testID="result-achievements">
          <Text style={styles.cardTitle}>🏆 獲得した実績</Text>
          {newAchievements.map((id) => (
            <View key={id} style={styles.row}>
              <Text style={styles.comboText}>
                {ACHIEVEMENTS[id].icon} {ACHIEVEMENTS[id].name}
              </Text>
              <Text style={styles.newBadge}>NEW</Text>
            </View>
          ))}
          {newCharacters.map((id) => (
            <Text key={id} style={styles.unlock}>
              🎁 キャラクター「{CHARACTERS[id].name}」が使えるようになった！
            </Text>
          ))}
          {newSkins.map((id) => (
            <Text key={id} style={styles.unlock}>
              🎁 スキン「{SKINS[id].name}」が使えるようになった！
            </Text>
          ))}
        </View>
      )}

      <View style={styles.card} testID="result-rules">
        <Text style={styles.cardTitle}>遭遇したルール（{result.encountered.length}種類）</Text>
        {result.encountered.length === 0 && <Text style={styles.soon}>ルールが変わる前に終わった…</Text>}
        <View style={styles.ruleWrap}>
          {result.encountered.map((id) => (
            <View key={id} style={[styles.rule, { borderColor: RULES[id].color }]}>
              <Text style={styles.ruleText}>
                {RULES[id].icon} {RULES[id].name}
              </Text>
              {newRules.includes(id) && <Text style={styles.newBadge}>NEW</Text>}
            </View>
          ))}
        </View>
        {result.combos.length > 0 && (
          <>
            <Text style={[styles.cardTitle, { marginTop: 12 }]}>同時発動した組み合わせ</Text>
            {result.combos.map((c) => (
              <View key={c} style={styles.row}>
                <Text style={styles.comboText}>
                  {c
                    .split('+')
                    .map((id) => RULES[id as RuleId].name)
                    .join(' × ')}
                </Text>
                {newCombos.includes(c) && <Text style={styles.newBadge}>NEW</Text>}
              </View>
            ))}
          </>
        )}
        {result.stats.reactions.length > 0 && (
          <>
            <Text style={[styles.cardTitle, { marginTop: 12 }]}>👀 ゲームに見抜かれた行動</Text>
            {result.stats.reactions.map((b) => (
              <View key={b} style={styles.row}>
                <Text style={styles.comboText}>{BEHAVIORS[b].name}</Text>
                <Text style={styles.soon}>→ {RULES[BEHAVIORS[b].rule].name}</Text>
              </View>
            ))}
          </>
        )}
        <View style={[styles.row, { marginTop: 10 }]}>
          <Text style={styles.comboText}>
            {ABILITIES[result.ability].icon} {ABILITIES[result.ability].name}
          </Text>
          <Text style={styles.soon}>{result.stats.abilityUses > 0 ? '使った' : '使わなかった'}</Text>
        </View>
        {(newRules.length > 0 || newCombos.length > 0) && <Text style={styles.discover}>ルール図鑑に登録しました</Text>}
        {result.testMode && <Text style={styles.discover}>試験モードのため、記録は保存していません</Text>}
      </View>

      {!result.testMode && online.state !== 'off' && (
        <View style={[styles.card, styles.onlineCard]} testID="result-online">
          <Text style={styles.cardTitle}>🌐 オンラインランキング</Text>
          {online.state === 'ask' && (
            <>
              <Text style={styles.onlineText}>みんなとスコアを競いますか？ 名前は自動で付きます（入力なし・個人情報は送りません）。</Text>
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
                <Button testID="join-yes" label="参加する" color={UI.green} onPress={() => onJoin(true)} style={{ flex: 1 }} />
                <Button testID="join-no" label="しない" color={UI.white} onPress={() => onJoin(false)} style={{ flex: 1 }} />
              </View>
              <Text style={styles.onlineNote}>あとから設定で変えられます</Text>
            </>
          )}
          {online.state === 'sending' && <Text style={styles.onlineText}>送信中…</Text>}
          {online.state === 'error' && <Text style={styles.onlineText}>送れなかった。次に起動したときに送り直します</Text>}
          {online.state === 'done' && (
            <>
              <Text style={styles.onlineName}>{online.nickname}</Text>
              <Text testID="online-ranks" style={styles.onlineText}>
                {[
                  online.ranks.daily ? `今日のデイリー ${online.ranks.daily} 位` : null,
                  online.ranks.score ? `スコア ${online.ranks.score} 位` : null,
                  online.ranks.time ? `最速 ${online.ranks.time} 位` : null,
                  online.ranks.rules ? `ルール突破 ${online.ranks.rules} 位` : null,
                ]
                  .filter(Boolean)
                  .join('・') || '記録しました'}
                （自己ベストの順位）
              </Text>
            </>
          )}
        </View>
      )}

      <Button testID="retry" label="もう一回！" big onPress={onRetry} style={{ marginTop: 8 }} />
      <Button testID="home" label="ホームへ戻る" color={UI.white} onPress={onHome} style={{ marginTop: 14 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { paddingHorizontal: 24, alignItems: 'stretch', flexGrow: 1 },
  title: {
    fontSize: 48,
    fontWeight: '900',
    textAlign: 'center',
    transform: [{ rotate: '-4deg' }],
    textShadowColor: UI.ink,
    textShadowOffset: { width: 4, height: 4 },
    textShadowRadius: 0,
  },
  line: { color: UI.white, textAlign: 'center', fontSize: 16, fontWeight: '700', marginTop: 10, marginBottom: 18 },
  card: { backgroundColor: UI.bg2, borderRadius: 16, padding: 16, marginBottom: 16 },
  label: { color: UI.gray, fontSize: 12, fontWeight: '800', textAlign: 'center' },
  total: { color: UI.white, fontSize: 44, fontWeight: '900', textAlign: 'center', fontVariant: ['tabular-nums'] },
  badge: {
    alignSelf: 'center',
    backgroundColor: UI.red,
    color: UI.white,
    fontWeight: '900',
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: 8,
    overflow: 'hidden',
    marginTop: 4,
  },
  rows: { marginTop: 12, gap: 4 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 3, gap: 12 },
  rowKey: { color: UI.white, fontSize: 15, fontWeight: '700' },
  rowVal: { color: UI.yellow, fontSize: 15, fontWeight: '900', fontVariant: ['tabular-nums'] },
  cardTitle: { color: UI.gray, fontSize: 12, fontWeight: '800', marginBottom: 8 },
  ruleWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  rule: { borderWidth: 2, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 4, flexDirection: 'row', alignItems: 'center', gap: 6 },
  ruleText: { color: UI.white, fontSize: 14, fontWeight: '800' },
  comboText: { color: UI.white, fontSize: 14, fontWeight: '700', flexShrink: 1 },
  newBadge: { backgroundColor: UI.red, color: UI.white, fontSize: 10, fontWeight: '900', paddingHorizontal: 5, borderRadius: 5, overflow: 'hidden' },
  dailyLine: { color: '#8FD3FF', fontSize: 13, fontWeight: '900', textAlign: 'center', marginTop: 8 },
  rankLine: { color: UI.yellow, fontSize: 13, fontWeight: '900', textAlign: 'center', marginTop: 6 },
  onlineCard: { borderWidth: 3, borderColor: '#4EA8DE' },
  onlineText: { color: UI.white, fontSize: 14, fontWeight: '700', lineHeight: 20 },
  onlineName: { color: '#8FD3FF', fontSize: 16, fontWeight: '900', marginBottom: 4 },
  onlineNote: { color: UI.gray, fontSize: 11, marginTop: 8, textAlign: 'center' },
  newCard: { borderWidth: 3, borderColor: UI.yellow },
  unlock: { color: UI.yellow, fontSize: 14, fontWeight: '900', marginTop: 6 },
  discover: { color: UI.yellow, fontSize: 12, fontWeight: '800', marginTop: 10 },
  soon: { color: UI.gray, fontSize: 13, fontWeight: '700', flexShrink: 1, textAlign: 'right' },
});
