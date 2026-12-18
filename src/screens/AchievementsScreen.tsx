/** 実績（§11-3）。取ったもの・まだのもの・ご褒美（キャラクター・スキン） */
import { StyleSheet, Text, View } from 'react-native';
import { ACHIEVEMENTS, ACHIEVEMENT_IDS } from '../data/achievements';
import { CHARACTERS } from '../data/entities';
import { SKINS } from '../data/skins';
import type { SaveData } from '../systems/save';
import { SubScreen } from '../ui/SubScreen';
import { UI } from '../ui/theme';

export function AchievementsScreen({ save, onBack }: { save: SaveData; onBack: () => void }) {
  const got = new Set(save.achievements);
  return (
    <SubScreen title="実績" onBack={onBack} right={<Text style={styles.total}>{got.size}/{ACHIEVEMENT_IDS.length}</Text>}>
      {ACHIEVEMENT_IDS.map((id) => {
        const a = ACHIEVEMENTS[id];
        const done = got.has(id);
        const reward = a.reward?.character
          ? `キャラクター「${CHARACTERS[a.reward.character].name}」`
          : a.reward?.skin
            ? `スキン「${SKINS[a.reward.skin].name}」`
            : null;
        return (
          <View key={id} testID={`ach-${id}`} style={[styles.card, done ? styles.done : styles.todo]}>
            <Text style={[styles.icon, !done && { opacity: 0.35 }]}>{a.icon}</Text>
            <View style={{ flex: 1 }}>
              <Text style={[styles.name, !done && { color: UI.gray }]}>{a.name}</Text>
              <Text style={styles.desc}>{a.description}</Text>
              {reward && <Text style={styles.reward}>🎁 {reward}</Text>}
            </View>
            <Text style={[styles.mark, { color: done ? UI.green : UI.gray }]}>{done ? '達成' : '未'}</Text>
          </View>
        );
      })}
    </SubScreen>
  );
}

const styles = StyleSheet.create({
  total: { color: UI.yellow, fontWeight: '900', fontSize: 16 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 14, padding: 12, borderWidth: 3 },
  done: { backgroundColor: UI.bg2, borderColor: UI.green },
  todo: { backgroundColor: UI.bg2, borderColor: UI.bg2 },
  icon: { fontSize: 28, width: 40, textAlign: 'center', color: UI.white },
  name: { color: UI.white, fontSize: 16, fontWeight: '900' },
  desc: { color: UI.gray, fontSize: 13, marginTop: 2, lineHeight: 18 },
  reward: { color: UI.yellow, fontSize: 12, fontWeight: '800', marginTop: 4 },
  mark: { fontSize: 13, fontWeight: '900' },
});
