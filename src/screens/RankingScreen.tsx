/**
 * ランキング（§11-4）。今は端末内の記録（自己ベスト 10 件）とデイリーチャレンジの日別ベスト。
 * オンラインランキングはサービス選定後に追加する（SPEC_NOTES N-38）。
 */
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { ABILITIES } from '../data/abilities';
import { CHARACTERS } from '../data/entities';
import { dailyAbility, dailyKey, daysBefore, shortDate } from '../game/daily';
import type { RankEntry, SaveData } from '../systems/save';
import { formatSec } from '../ui/format';
import { SubScreen } from '../ui/SubScreen';
import { UI } from '../ui/theme';
import { Button } from '../ui/Button';
import { fetchBoard, onlineAvailable, type BoardData, type OnlineBoard } from '../systems/online';

type Tab = 'score' | 'time' | 'rules' | 'daily';
const TABS: { id: Tab; label: string }[] = [
  { id: 'score', label: 'スコア' },
  { id: 'time', label: '最速' },
  { id: 'rules', label: 'ルール突破' },
  { id: 'daily', label: 'デイリー' },
];

const when = (at: string) => {
  if (!at) return '以前の記録';
  const d = new Date(at);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

function Board({ list, format, empty }: { list: RankEntry[]; format: (v: number) => string; empty: string }) {
  if (list.length === 0) return <Text style={styles.empty}>{empty}</Text>;
  return (
    <View style={styles.board}>
      {list.map((e, i) => (
        <View key={`${i}-${e.at}`} testID={`rank-${i + 1}`} style={[styles.row, i === 0 && styles.first]}>
          <Text style={[styles.rank, i < 3 && { color: UI.yellow }]}>{i + 1}</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.value}>{format(e.value)}</Text>
            <Text style={styles.meta}>
              {when(e.at)}　{CHARACTERS[e.character]?.name ?? ''}
              {e.daily ? '　📅デイリー' : ''}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

/** オンラインのランキング（サーバーから取ってくる） */
function OnlineBoardView({ board, save, onJoin }: { board: OnlineBoard; save: SaveData; onJoin: (j: boolean) => void }) {
  const [data, setData] = useState<BoardData | null>(null);
  const [error, setError] = useState(false);
  const playerId = save.online.joined ? save.online.playerId : null;
  useEffect(() => {
    if (!onlineAvailable) return;
    let alive = true;
    setData(null);
    setError(false);
    fetchBoard(board, board === 'daily' ? dailyKey() : null, playerId)
      .then((d) => alive && setData(d))
      .catch(() => alive && setError(true));
    return () => {
      alive = false;
    };
  }, [board, playerId]);

  if (!onlineAvailable) return <Text style={styles.empty}>オンラインランキングは準備中です</Text>;
  const fmt = (v: number) => (board === 'time' ? formatSec(v) : board === 'rules' ? `${v} 回突破` : `${v.toLocaleString()} 点`);
  return (
    <View style={styles.board}>
      {!save.online.joined && (
        <View style={styles.joinCard}>
          <Text style={styles.meta}>参加すると、自動の名前でランキングに載ります（個人情報は送りません）</Text>
          <Button testID="ranking-join" label="参加する" color={UI.green} onPress={() => onJoin(true)} />
        </View>
      )}
      {error && <Text style={styles.empty}>読み込めなかった。通信できる場所でもう一度開いてください</Text>}
      {!error && !data && <ActivityIndicator color={UI.yellow} style={{ marginVertical: 24 }} />}
      {data && (
        <>
          {data.me && (
            <View testID="online-me" style={[styles.row, styles.meRow]}>
              <Text style={[styles.rank, { color: UI.ink }]}>{data.me.rank}</Text>
              <View style={{ flex: 1 }}>
                <Text style={[styles.value, { color: UI.ink }]}>{fmt(data.me.value)}</Text>
                <Text style={[styles.meta, { color: UI.ink }]}>あなた（{data.me.nickname}）／ {data.total} 人中</Text>
              </View>
            </View>
          )}
          {data.entries.length === 0 && <Text style={styles.empty}>まだ誰も載っていない。一番乗りのチャンス！</Text>}
          {data.entries.map((e) => (
            <View key={`${e.rank}-${e.nickname}`} testID={`online-${e.rank}`} style={[styles.row, e.rank === 1 && styles.first]}>
              <Text style={[styles.rank, e.rank <= 3 && { color: UI.yellow }]}>{e.rank}</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.value}>{fmt(e.value)}</Text>
                <Text style={styles.meta}>{e.nickname}</Text>
              </View>
            </View>
          ))}
        </>
      )}
    </View>
  );
}

export function RankingScreen({ save, onJoin, onBack }: { save: SaveData; onJoin: (j: boolean) => void; onBack: () => void }) {
  const [tab, setTab] = useState<Tab>('score');
  const [scope, setScope] = useState<'local' | 'online'>(onlineAvailable && save.online.joined ? 'online' : 'local');
  const today = dailyKey();
  const days = Array.from({ length: 7 }, (_, i) => daysBefore(today, i));

  return (
    <SubScreen title="ランキング" onBack={onBack}>
      <View style={styles.tabs}>
        {TABS.map((t) => (
          <Pressable key={t.id} testID={`rtab-${t.id}`} onPress={() => setTab(t.id)} style={[styles.tab, tab === t.id && styles.tabOn]}>
            <Text style={[styles.tabText, tab === t.id && { color: UI.ink }]}>{t.label}</Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.tabs}>
        {(['local', 'online'] as const).map((sc) => (
          <Pressable key={sc} testID={`scope-${sc}`} onPress={() => setScope(sc)} style={[styles.tab, styles.scope, scope === sc && styles.scopeOn]}>
            <Text style={[styles.tabText, scope === sc && { color: UI.ink }]}>{sc === 'local' ? '📱 この端末' : '🌐 オンライン'}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.note}>
        {scope === 'local' ? 'この端末での自己ベスト（上位 10 件）' : `みんなの自己ベスト（上位 50 人）${tab === 'daily' ? '・今日のデイリー' : ''}`}
      </Text>

      {scope === 'online' && <OnlineBoardView board={tab} save={save} onJoin={onJoin} />}

      {scope === 'local' && tab === 'score' && (
        <Board list={save.leaderboards.score} format={(v) => `${v.toLocaleString()} 点`} empty="まだ記録がない。まずは 1 回遊ぼう" />
      )}
      {scope === 'local' && tab === 'time' && (
        <Board list={save.leaderboards.time} format={(v) => formatSec(v)} empty="まだクリアしていない" />
      )}
      {scope === 'local' && tab === 'rules' && (
        <Board list={save.leaderboards.rules} format={(v) => `${v} 回突破`} empty="ルールが終わるまで生き残ると記録される" />
      )}
      {scope === 'local' && tab === 'daily' && (
        <View style={styles.board}>
          {days.map((k) => {
            const d = save.daily[k];
            const ab = ABILITIES[dailyAbility(k)];
            return (
              <View key={k} testID={`daily-${k}`} style={[styles.row, k === today && styles.first]}>
                <Text style={styles.day}>{k === today ? '今日' : shortDate(k)}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.value}>{d ? `${d.best.toLocaleString()} 点` : '—'}</Text>
                  <Text style={styles.meta}>
                    {d ? `${d.attempts} 回挑戦${d.cleared ? '・クリア済み' : ''}${d.bestClearSec !== null ? `（${formatSec(d.bestClearSec)}）` : ''}` : '未挑戦'}
                    　{ab.icon} {ab.name}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
      )}
    </SubScreen>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', gap: 6 },
  tab: { flex: 1, paddingVertical: 10, borderRadius: 10, backgroundColor: UI.bg2, alignItems: 'center' },
  tabOn: { backgroundColor: UI.yellow },
  tabText: { color: UI.white, fontWeight: '900', fontSize: 13 },
  note: { color: UI.gray, fontSize: 11 },
  board: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: UI.bg2, borderRadius: 12, padding: 10, borderWidth: 2, borderColor: UI.bg2 },
  first: { borderColor: UI.yellow },
  rank: { width: 30, textAlign: 'center', color: UI.white, fontSize: 20, fontWeight: '900' },
  day: { width: 44, textAlign: 'center', color: UI.white, fontSize: 15, fontWeight: '900' },
  value: { color: UI.white, fontSize: 18, fontWeight: '900', fontVariant: ['tabular-nums'] },
  meta: { color: UI.gray, fontSize: 11, marginTop: 2 },
  scope: { paddingVertical: 8 },
  scopeOn: { backgroundColor: '#8FD3FF' },
  meRow: { backgroundColor: '#8FD3FF', borderColor: UI.ink },
  joinCard: { backgroundColor: UI.bg2, borderRadius: 12, padding: 12, gap: 10 },
  empty: { color: UI.gray, fontSize: 14, textAlign: 'center', marginVertical: 24 },
});
