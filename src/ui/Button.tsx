import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { sound } from '../systems/sound';
import { UI } from './theme';

type Props = {
  label: string;
  onPress?: () => void;
  color?: string;
  big?: boolean;
  /** 未実装の機能（押せない・「近日公開」と表示） */
  comingSoon?: boolean;
  style?: ViewStyle;
  testID?: string;
};

export function Button({ label, onPress, color = UI.yellow, big, comingSoon, style, testID }: Props) {
  const disabled = comingSoon || !onPress;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        sound.play('button');
        onPress?.();
      }}
      style={({ pressed }) => [
        styles.base,
        big && styles.big,
        { backgroundColor: disabled ? UI.bg2 : color },
        pressed && { transform: [{ translateY: 3 }], shadowOffset: { width: 0, height: 1 } },
        style,
      ]}
    >
      <Text style={[styles.label, big && styles.bigLabel, disabled && { color: UI.gray }]}>{label}</Text>
      {comingSoon && (
        <View style={styles.soon}>
          <Text style={styles.soonText}>近日公開</Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 52,
    borderRadius: 14,
    paddingHorizontal: 18,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: UI.ink,
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  big: { minHeight: 72, borderRadius: 20 },
  label: { fontSize: 18, fontWeight: '900', color: UI.ink },
  bigLabel: { fontSize: 28, letterSpacing: 2 },
  soon: {
    position: 'absolute',
    top: -9,
    right: -6,
    backgroundColor: UI.red,
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 1,
    transform: [{ rotate: '6deg' }],
  },
  soonText: { fontSize: 10, fontWeight: '900', color: UI.white },
});
