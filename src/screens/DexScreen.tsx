/** ルール図鑑（§11-1）：発見したルール・組み合わせ・発動回数。珍しい組み合わせには特別な説明 */
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { NAMED_COMBOS, TRIPLE_COMBO } from '../data/combos';
import { RULES, RULE_IDS, comboId, type RuleId } from '../data/rules';
import { isCompatible } from '../game/rules/compatibility';
import type { SaveData } from '../systems/save';
import { SubScreen } from '../ui/SubScreen';
import { UI } from '../ui/theme';

/** 2 つの組み合わせで、同時に発動しうるものの数 */
const ALL_PAIRS = (() => {
  const list: string[] = [];
  for (const a of RULE_IDS) for (const b of RULE_IDS) if (a < b && isCompatible(a, b)) list.push(comboId([a, b]));
  return list;
})();

const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n);

export function DexScreen({ save, onBack }: { save: SaveData; onBack: () => void }) {
  const [tab, setTab] = useState<'rules' | 'combos'>('rules');
  const found = new Set(save.discoveredRules);
  const pairs = save.discoveredCombos.filter((c) => c.split('+').length === 2);
  const triples = save.discoveredCombos.filter((c) => c.split('+').length >= 3);

  return (
    <SubScreen title="ルール図鑑" onBack={onBack}>
      <View style={styles.tabs}>
        {(['rules', 'combos'] as const).map((t) => (
          <Pressable key={t} testID={`tab-${t}`} onPress={() => setTab(t)} style={[styles.tab, tab === t && styles.tabOn]}>
            <Text style={[styles.tabText, tab === t && { color: UI.ink }]}>
              {t === 'rules' ? `ルール ${found.size}/${RULE_IDS.length}` : `組み合わせ ${pairs.length}/${ALL_PAIRS.length}`}
            </Text>
          </Pressable>
        ))}
      </View>

      {tab === 'rules' &&
        RULE_IDS.map((id) => {
          const r = RULES[id];
          if (!found.has(id)) {
            return (
              <View key={id} testID={`dex-${id}`} style={[styles.card, styles.locked]}>
                <Text style={styles.qIcon}>？</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.lockedName}>？？？</Text>
                  <Text style={styles.small}>
                    {r.reactionOnly ? 'ある行動を続けると現れるらしい…' : 'まだ出会っていない'}　{stars(r.stars)}
                  </Text>
                </View>
              </View>
            );
          }
          return (
            <View key={id} testID={`dex-${id}`} style={[styles.card, { borderColor: r.color }]}>
              <Text style={styles.icon}>{r.icon}</Text>
              <View style={{ flex: 1 }}>
                <View style={styles.row}>
                  <Text style={styles.name}>{r.name}</Text>
                  <Text style={styles.count}>{save.ruleCounts[id] ?? 0} 回</Text>
                </View>
                <Text style={styles.meta}>
                  {stars(r.stars)}　{r.durationSec} 秒{r.reactionOnly ? '　行動反応' : ''}
                </Text>
                <Text style={styles.desc}>{r.description}</Text>
                <Text style={styles.hint}>攻略：{r.hint}</Text>
              </View>
            </View>
          );
        })}

      {tab === 'combos' && (
        <>
          <Text style={styles.small}>
            同時に発動したルールの組み合わせ。名前付きのものは珍しい組み合わせ。3 つ同時は「{TRIPLE_COMBO.name}」として {triples.length} 種類発見。
          </Text>
          {save.discoveredCombos.length === 0 && <Text style={styles.empty}>まだ組み合わせを見つけていない。60 秒以上生き残ろう</Text>}
          {[...pairs, ...triples].map((c) => {
            const ids = c.split('+') as RuleId[];
            const named = NAMED_COMBOS[c];
            const triple = ids.length >= 3;
            return (
              <View key={c} testID={`combo-${c}`} style={[styles.card, (named?.rare || triple) && styles.rare]}>
                <View style={{ flex: 1 }}>
                  <View style={styles.row}>
                    <Text style={styles.name}>{named?.name ?? (triple ? TRIPLE_COMBO.name : '組み合わせ')}</Text>
                    <Text style={styles.count}>{save.comboCounts[c] ?? 0} 回</Text>
                  </View>
                  <Text style={styles.meta}>{ids.map((i) => `${RULES[i].icon} ${RULES[i].name}`).join('  ×  ')}</Text>
                  {(named || triple) && <Text style={styles.desc}>{named?.description ?? TRIPLE_COMBO.description}</Text>}
                  {(named?.rare || triple) && <Text style={styles.rareBadge}>レア</Text>}
                </View>
              </View>
            );
          })}
          {Object.entries(NAMED_COMBOS)
            .filter(([k]) => !save.discoveredCombos.includes(k))
            .map(([k, v]) => (
              <View key={k} style={[styles.card, styles.locked]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.lockedName}>？？？{v.rare ? '（レア）' : ''}</Text>
                  <Text style={styles.small}>名前の付いた組み合わせがある…</Text>
                </View>
              </View>
            ))}
        </>
      )}
    </SubScreen>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', gap: 8 },
  tab: { flex: 1, paddingVertical: 10, borderRadius: 10, backgroundColor: UI.bg2, alignItems: 'center' },
  tabOn: { backgroundColor: UI.yellow },
  tabText: { color: UI.white, fontWeight: '900', fontSize: 14 },
  card: { flexDirection: 'row', gap: 12, backgroundColor: UI.bg2, borderRadius: 14, padding: 12, borderWidth: 3, borderColor: UI.bg2 },
  locked: { opacity: 0.6 },
  rare: { borderColor: UI.yellow },
  icon: { fontSize: 30, width: 40, textAlign: 'center', color: UI.white },
  qIcon: { fontSize: 30, width: 40, textAlign: 'center', color: UI.gray, fontWeight: '900' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  name: { color: UI.white, fontSize: 17, fontWeight: '900' },
  lockedName: { color: UI.gray, fontSize: 17, fontWeight: '900' },
  count: { color: UI.yellow, fontSize: 13, fontWeight: '900' },
  meta: { color: UI.gray, fontSize: 12, fontWeight: '700', marginTop: 2 },
  desc: { color: UI.white, fontSize: 13, marginTop: 4, lineHeight: 19 },
  hint: { color: UI.yellow, fontSize: 12, fontWeight: '800', marginTop: 4 },
  small: { color: UI.gray, fontSize: 12, lineHeight: 18 },
  empty: { color: UI.gray, fontSize: 14, textAlign: 'center', marginVertical: 16 },
  rareBadge: { alignSelf: 'flex-start', marginTop: 6, backgroundColor: UI.yellow, color: UI.ink, fontSize: 10, fontWeight: '900', paddingHorizontal: 6, borderRadius: 5, overflow: 'hidden' },
});
