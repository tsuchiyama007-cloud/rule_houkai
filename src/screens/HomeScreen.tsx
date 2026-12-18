import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ABILITIES, ABILITY_IDS, type AbilityId } from '../data/abilities';
import { ACHIEVEMENT_IDS } from '../data/achievements';
import { CHARACTERS, type CharacterId } from '../data/entities';
import { RULE_IDS } from '../data/rules';
import { SKINS, type SkinId } from '../data/skins';
import { CharacterPreview } from '../ui/CharacterPreview';
import { dailyAbility, dailyKey, shortDate } from '../game/daily';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { SaveData } from '../systems/save';
import { Button } from '../ui/Button';
import { UI } from '../ui/theme';
import { formatSec } from '../ui/format';

type Props = {
  save: SaveData;
  ability: AbilityId;
  character: CharacterId;
  skin: SkinId;
  onSelectAbility: (id: AbilityId) => void;
  onPlay: () => void;
  onDaily: () => void;
  onOpen: (screen: 'dex' | 'achievements' | 'characters' | 'ranking' | 'settings') => void;
};

export function HomeScreen({ save, ability, character, skin, onSelectAbility, onPlay, onDaily, onOpen }: Props) {
  const insets = useSafeAreaInsets();
  const today = dailyKey();
  const todayRec = save.daily[today];
  const todayAbility = ABILITIES[dailyAbility(today)];
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: UI.bg }}
      contentContainerStyle={[styles.root, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}
    >
      <View style={styles.titleBox}>
        <Text style={styles.title} accessibilityRole="header">
          ルール崩壊！
        </Text>
        <Text style={styles.sub}>ゲームが勝手にルールを変えてくる。</Text>
      </View>

      <View style={styles.records}>
        <Text style={styles.record}>ハイスコア　{save.highScore.toLocaleString()}</Text>
        <Text style={styles.record}>最速クリア　{save.bestClearSec === null ? '—' : formatSec(save.bestClearSec)}</Text>
        <Text style={styles.recordSmall}>
          クリア {save.clears} 回 ／ ゲームオーバー {save.gameOvers} 回
        </Text>
      </View>

      <Text style={styles.section}>特殊能力をえらぶ（1 プレイ 1 回）</Text>
      <View style={styles.abilities}>
        {ABILITY_IDS.map((id) => {
          const a = ABILITIES[id];
          const on = id === ability;
          return (
            <Pressable
              key={id}
              testID={`ability-${id}`}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              onPress={() => onSelectAbility(id)}
              style={[styles.ability, on && styles.abilityOn]}
            >
              <Text style={styles.abilityIcon}>{a.icon}</Text>
              <Text style={[styles.abilityName, on && { color: UI.ink }]}>{a.name}</Text>
              <Text style={[styles.abilityDesc, on && { color: UI.ink }]}>{a.description}</Text>
            </Pressable>
          );
        })}
      </View>

      <Button testID="play" label="PLAY" big onPress={onPlay} style={styles.play} />

      <Pressable testID="daily" accessibilityRole="button" onPress={onDaily} style={styles.daily}>
        <View style={{ flex: 1 }}>
          <Text style={styles.dailyTitle}>📅 デイリーチャレンジ {shortDate(today)}</Text>
          <Text style={styles.dailySub}>
            全員同じステージ・能力は「{todayAbility.icon} {todayAbility.name}」で固定
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={styles.dailyBest}>{todayRec ? `${todayRec.best.toLocaleString()}` : '未挑戦'}</Text>
          {todayRec && <Text style={styles.dailySub}>{todayRec.attempts} 回挑戦</Text>}
        </View>
      </Pressable>

      <View style={styles.grid}>
        <Button
          testID="open-dex"
          label={`ルール図鑑 ${save.discoveredRules.length}/${RULE_IDS.length}`}
          color={UI.white}
          onPress={() => onOpen('dex')}
          style={styles.cell}
        />
        <Button
          testID="open-achievements"
          label={`実績 ${save.achievements.length}/${ACHIEVEMENT_IDS.length}`}
          color={UI.white}
          onPress={() => onOpen('achievements')}
          style={styles.cell}
        />
        <Button testID="open-ranking" label="ランキング" color={UI.white} onPress={() => onOpen('ranking')} style={styles.cell} />
        <Button testID="open-settings" label="設定" color={UI.white} onPress={() => onOpen('settings')} style={styles.cell} />
      </View>

      <Pressable testID="open-characters" onPress={() => onOpen('characters')} style={styles.charRow} accessibilityRole="button">
        <CharacterPreview id={character} skin={skin} size={64} />
        <View style={{ flex: 1 }}>
          <Text style={styles.charLabel}>キャラクター</Text>
          <Text style={styles.charName}>
            {CHARACTERS[character].name}（{SKINS[skin].name}）
          </Text>
        </View>
        <Text style={styles.charGo}>変更 ▶</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flexGrow: 1, paddingHorizontal: 24, alignItems: 'stretch' },
  titleBox: { alignItems: 'center', marginTop: 16, marginBottom: 20 },
  section: { color: UI.gray, fontSize: 13, fontWeight: '800', marginBottom: 8 },
  abilities: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 18 },
  ability: { width: '47%', flexGrow: 1, backgroundColor: UI.bg2, borderRadius: 12, padding: 10, borderWidth: 3, borderColor: 'transparent' },
  abilityOn: { backgroundColor: UI.green, borderColor: UI.ink },
  abilityIcon: { fontSize: 22 },
  abilityName: { color: UI.white, fontSize: 14, fontWeight: '900', marginTop: 2 },
  abilityDesc: { color: UI.gray, fontSize: 11, marginTop: 2, lineHeight: 15 },
  title: {
    fontSize: 52,
    fontWeight: '900',
    color: UI.yellow,
    transform: [{ rotate: '-4deg' }],
    textShadowColor: UI.red,
    textShadowOffset: { width: 4, height: 4 },
    textShadowRadius: 0,
  },
  sub: { marginTop: 14, fontSize: 15, fontWeight: '700', color: UI.white },
  records: { backgroundColor: UI.bg2, borderRadius: 14, padding: 14, marginBottom: 18, gap: 4 },
  record: { color: UI.white, fontSize: 16, fontWeight: '800' },
  recordSmall: { color: UI.gray, fontSize: 13, marginTop: 2 },
  play: { marginBottom: 12 },
  daily: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#4EA8DE', borderRadius: 14, padding: 12, borderWidth: 3, borderColor: UI.ink, marginBottom: 20 },
  dailyTitle: { color: UI.ink, fontSize: 16, fontWeight: '900' },
  dailySub: { color: UI.ink, fontSize: 11, fontWeight: '700', marginTop: 2 },
  dailyBest: { color: UI.ink, fontSize: 18, fontWeight: '900' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, justifyContent: 'space-between' },
  cell: { width: '47%' },
  charRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: UI.bg2, borderRadius: 14, padding: 8, marginTop: 14 },
  charLabel: { color: UI.gray, fontSize: 11, fontWeight: '800' },
  charName: { color: UI.white, fontSize: 15, fontWeight: '900' },
  charGo: { color: UI.yellow, fontWeight: '900', paddingRight: 8 },
});
