/**
 * ルールの予告・発動の表示（WarningController の表示部分。§4-3・§13-2）。
 * - 予告中：ルールのアイコン・予告文・残り秒数・攻略のヒント（約 2 秒）
 * - 発動した瞬間：ルール名を大きくスタンプ表示（1 秒）
 * - 発動中：アイコン・名前・残り時間のバー（RuleChips）
 * 状態は読むだけ。タッチは受けない（pointerEvents="none"）。
 */
import { StyleSheet, Text, View } from 'react-native';
import { BEHAVIORS } from '../data/behaviors';
import { RULES } from '../data/rules';
import type { GameState } from '../game/types';
import { UI } from './theme';

const STAMP_SEC = 1;

export function RuleBanner({ state }: { state: GameState }) {
  const p = state.rules.pending;
  const stamp = [...state.rules.active].reverse().find((r) => state.elapsed - r.startedAt < STAMP_SEC);

  if (p && state.status === 'playing') {
    const def = RULES[p.id];
    const left = Math.max(0, p.startsAt - state.elapsed);
    const shake = Math.sin(state.elapsed * 40) * 3;
    return (
      <View testID="rule-warning" style={[styles.warn, { borderColor: def.color, transform: [{ translateX: shake }] }]} pointerEvents="none">
        <View style={[styles.warnHead, { backgroundColor: def.color }]}>
          <Text style={styles.warnLabel}>{p.reason ? '👀 ゲームに見抜かれた！' : '⚠ ルール変更'}</Text>
          <Text style={styles.warnCount}>あと {left.toFixed(1)} 秒</Text>
        </View>
        <View style={styles.warnBody}>
          <Text style={styles.warnIcon}>{def.icon}</Text>
          <View style={{ flex: 1 }}>
            {p.reason && <Text testID="reaction-callout" style={styles.callout}>「{BEHAVIORS[p.reason].callout}」</Text>}
            <Text style={styles.warnText}>{def.warning}</Text>
            <Text style={styles.warnHint}>{def.hint}</Text>
          </View>
        </View>
      </View>
    );
  }

  if (stamp && state.status === 'playing') {
    const def = RULES[stamp.id];
    const t = (state.elapsed - stamp.startedAt) / STAMP_SEC;
    const scale = 1.6 - Math.min(1, t * 4) * 0.6;
    return (
      <View style={styles.stampWrap} pointerEvents="none">
        <View testID="rule-stamp" style={[styles.stamp, { borderColor: def.color, opacity: t > 0.75 ? (1 - t) * 4 : 1, transform: [{ scale }, { rotate: '-5deg' }] }]}>
          <Text style={styles.stampIcon}>{def.icon}</Text>
          <Text style={[styles.stampText, { color: def.color }]}>{def.name}！</Text>
        </View>
      </View>
    );
  }
  return null;
}

/** 発動中のルール一覧（HUD の下） */
export function RuleChips({ state }: { state: GameState }) {
  if (state.rules.active.length === 0) return null;
  return (
    <View style={styles.chips} pointerEvents="none">
      {state.rules.active.map((r) => {
        const def = RULES[r.id];
        const left = Math.max(0, r.endsAt - state.elapsed);
        return (
          <View key={`${r.id}-${r.startedAt}`} testID={`rule-chip-${r.id}`} style={[styles.chip, { borderColor: def.color }]}>
            <Text style={styles.chipText} numberOfLines={1}>
              {def.icon} {def.name}
            </Text>
            <View style={styles.chipBar}>
              <View style={[styles.chipFill, { backgroundColor: def.color, width: `${(left / def.durationSec) * 100}%` }]} />
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  warn: {
    marginHorizontal: 18,
    backgroundColor: 'rgba(27,27,58,0.92)',
    borderRadius: 14,
    borderWidth: 3,
    overflow: 'hidden',
  },
  warnHead: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 10, paddingVertical: 3 },
  warnLabel: { color: UI.ink, fontWeight: '900', fontSize: 13 },
  warnCount: { color: UI.ink, fontWeight: '900', fontSize: 13, fontVariant: ['tabular-nums'] },
  warnBody: { flexDirection: 'row', alignItems: 'center', padding: 10, gap: 10 },
  warnIcon: { fontSize: 34, color: UI.white, width: 44, textAlign: 'center' },
  warnText: { color: UI.white, fontSize: 18, fontWeight: '900' },
  callout: { color: '#FF9FB2', fontSize: 15, fontWeight: '900', marginBottom: 2 },
  warnHint: { color: UI.yellow, fontSize: 13, fontWeight: '800', marginTop: 2 },
  stampWrap: { alignItems: 'center' },
  stamp: {
    backgroundColor: UI.white,
    borderWidth: 5,
    borderRadius: 18,
    paddingHorizontal: 18,
    paddingVertical: 8,
    alignItems: 'center',
  },
  stampIcon: { fontSize: 30 },
  stampText: { fontSize: 34, fontWeight: '900' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  chip: {
    backgroundColor: 'rgba(27,27,58,0.85)',
    borderWidth: 2,
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingTop: 2,
    paddingBottom: 4,
    minWidth: 92,
  },
  chipText: { color: UI.white, fontSize: 12, fontWeight: '900' },
  chipBar: { height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.15)', marginTop: 2, overflow: 'hidden' },
  chipFill: { height: 4 },
});
