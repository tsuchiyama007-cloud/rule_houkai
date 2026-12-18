import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { UI } from './theme';

/** ホームから開く画面の共通の枠（上に「もどる」とタイトル） */
export function SubScreen({ title, onBack, children, right }: { title: string; onBack: () => void; children: ReactNode; right?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: UI.bg }}>
      <View style={[styles.head, { paddingTop: insets.top + 8 }]}>
        <Pressable testID="back" accessibilityRole="button" onPress={onBack} hitSlop={10} style={styles.back}>
          <Text style={styles.backText}>◀ もどる</Text>
        </Pressable>
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        <View style={styles.right}>{right}</View>
      </View>
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 24 }]}>{children}</ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingBottom: 10, borderBottomWidth: 3, borderBottomColor: UI.ink, backgroundColor: UI.bg2 },
  back: { paddingVertical: 6, paddingHorizontal: 8, minWidth: 80 },
  backText: { color: UI.yellow, fontSize: 15, fontWeight: '900' },
  title: { flex: 1, textAlign: 'center', color: UI.white, fontSize: 20, fontWeight: '900' },
  right: { minWidth: 80, alignItems: 'flex-end' },
  body: { padding: 16, gap: 12 },
});
