/** キャラクター・スキンの選択（§11-2。性能差なし・見た目のみ）。解放されていないものは条件を表示 */
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ACHIEVEMENTS, type AchievementId } from '../data/achievements';
import { CHARACTERS, CHARACTER_IDS, type CharacterId } from '../data/entities';
import { SKINS, SKIN_IDS, type SkinId } from '../data/skins';
import type { SaveData } from '../systems/save';
import { CharacterPreview } from '../ui/CharacterPreview';
import { SubScreen } from '../ui/SubScreen';
import { UI } from '../ui/theme';

type Props = {
  save: SaveData;
  onSelectCharacter: (id: CharacterId) => void;
  onSelectSkin: (id: SkinId) => void;
  onBack: () => void;
};

const skinUnlock = (id: SkinId) =>
  (Object.values(ACHIEVEMENTS).find((a) => a.reward?.skin === id)?.id ?? null) as AchievementId | null;

export function CharactersScreen({ save, onSelectCharacter, onSelectSkin, onBack }: Props) {
  const char = save.selectedCharacter;
  const skin = save.selectedSkin;
  return (
    <SubScreen title="キャラクター" onBack={onBack}>
      <View style={styles.hero}>
        <CharacterPreview id={char} skin={skin} size={150} />
        <Text style={styles.heroName}>{CHARACTERS[char].name}</Text>
        <Text style={styles.heroDesc}>{CHARACTERS[char].description}</Text>
        <Text style={styles.note}>キャラクターとスキンは見た目だけ。性能は同じ</Text>
      </View>

      <Text style={styles.section}>キャラクター</Text>
      <View style={styles.grid}>
        {CHARACTER_IDS.map((id) => {
          const open = save.unlockedCharacters.includes(id);
          const by = CHARACTERS[id].unlockBy;
          return (
            <Pressable
              key={id}
              testID={`char-${id}`}
              accessibilityRole="radio"
              accessibilityState={{ selected: id === char, disabled: !open }}
              disabled={!open}
              onPress={() => onSelectCharacter(id)}
              style={[styles.cell, id === char && styles.cellOn]}
            >
              <CharacterPreview id={id} skin={open ? skin : 'standard'} size={72} locked={!open} />
              <Text style={[styles.cellName, id === char && { color: UI.ink }]}>{open ? CHARACTERS[id].name : '？？？'}</Text>
              {!open && by && <Text style={styles.cond}>実績「{ACHIEVEMENTS[by as AchievementId].name}」で解放</Text>}
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.section}>スキン</Text>
      <View style={styles.grid}>
        {SKIN_IDS.map((id) => {
          const open = save.unlockedSkins.includes(id);
          const by = skinUnlock(id);
          return (
            <Pressable
              key={id}
              testID={`skin-${id}`}
              accessibilityRole="radio"
              accessibilityState={{ selected: id === skin, disabled: !open }}
              disabled={!open}
              onPress={() => onSelectSkin(id)}
              style={[styles.cell, styles.skinCell, id === skin && styles.cellOn]}
            >
              <CharacterPreview id={char} skin={id} size={60} locked={!open} />
              <Text style={[styles.cellName, id === skin && { color: UI.ink }]}>{open ? SKINS[id].name : '？？？'}</Text>
              {!open && by && <Text style={styles.cond}>実績「{ACHIEVEMENTS[by].name}」で解放</Text>}
            </Pressable>
          );
        })}
      </View>
    </SubScreen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', backgroundColor: UI.bg2, borderRadius: 16, padding: 12 },
  heroName: { color: UI.white, fontSize: 22, fontWeight: '900' },
  heroDesc: { color: UI.white, fontSize: 13, marginTop: 4 },
  note: { color: UI.gray, fontSize: 11, marginTop: 6 },
  section: { color: UI.gray, fontSize: 13, fontWeight: '800', marginTop: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  cell: { width: '47%', flexGrow: 1, alignItems: 'center', backgroundColor: UI.bg2, borderRadius: 14, padding: 8, borderWidth: 3, borderColor: 'transparent' },
  skinCell: { width: '30%' },
  cellOn: { backgroundColor: UI.yellow, borderColor: UI.ink },
  cellName: { color: UI.white, fontWeight: '900', fontSize: 13, marginTop: 2 },
  cond: { color: UI.gray, fontSize: 10, textAlign: 'center', marginTop: 2 },
});
