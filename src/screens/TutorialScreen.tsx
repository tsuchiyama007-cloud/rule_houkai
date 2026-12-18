/** 遊び方（初めての 1 回目の前に自動で出す。設定からもう一度見られる） */
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../ui/Button';
import { UI } from '../ui/theme';

const PAGES = [
  {
    icon: '👆',
    title: '動かす・撃つ',
    lines: ['画面のどこでも左右にドラッグすると、自分が動く', '右下の「攻撃」で名刺を投げる（押しっぱなしで連射）', '敵や段ボールに当たると ♥ が減る。♥ 3 つが全部なくなると終わり'],
  },
  {
    icon: '⚠',
    title: 'ルールが勝手に変わる',
    lines: ['15 秒をすぎると、ゲームが勝手にルールを変えてくる', '変わる 2 秒前に予告が出る。ヒントを見て備えよう', 'ルールが終わるまで生き残ると「ルール突破」で +100 点'],
  },
  {
    icon: '👀',
    title: 'ゲームは見ている',
    lines: ['同じ攻め方ばかりしていると、ゲームに見抜かれて対抗ルールが出る', '左下の特殊能力は 1 回だけ使える。ここぞという時に', 'ホーム画面で能力を選べる'],
  },
  {
    icon: '🏁',
    title: 'ゴールを目指せ',
    lines: ['約 2 分進めばゴール', '毎日のデイリーチャレンジは全員同じステージ', '出会ったルールは図鑑に、実績でキャラクターが増える'],
  },
];

export function TutorialScreen({ onDone, doneLabel }: { onDone: () => void; doneLabel: string }) {
  const insets = useSafeAreaInsets();
  const [i, setI] = useState(0);
  const p = PAGES[i];
  const last = i === PAGES.length - 1;
  return (
    <View style={[styles.root, { paddingTop: insets.top + 40, paddingBottom: insets.bottom + 24 }]}>
      <Text style={styles.step}>遊び方 {i + 1}/{PAGES.length}</Text>
      <Text style={styles.icon}>{p.icon}</Text>
      <Text style={styles.title}>{p.title}</Text>
      <View style={styles.lines}>
        {p.lines.map((l) => (
          <Text key={l} style={styles.line}>
            ・{l}
          </Text>
        ))}
      </View>
      <View style={styles.dots}>
        {PAGES.map((_, k) => (
          <View key={k} style={[styles.dot, k === i && styles.dotOn]} />
        ))}
      </View>
      <Button testID="tutorial-next" label={last ? doneLabel : '次へ'} big onPress={() => (last ? onDone() : setI(i + 1))} />
      {!last && <Button testID="tutorial-skip" label="とばす" color={UI.white} onPress={onDone} style={{ marginTop: 12 }} />}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: UI.bg, paddingHorizontal: 24 },
  step: { color: UI.gray, fontWeight: '800', textAlign: 'center' },
  icon: { fontSize: 72, textAlign: 'center', marginTop: 24 },
  title: { color: UI.yellow, fontSize: 30, fontWeight: '900', textAlign: 'center', marginTop: 12 },
  lines: { marginTop: 24, gap: 12, flex: 1 },
  line: { color: UI.white, fontSize: 17, lineHeight: 26, fontWeight: '700' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 20 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: UI.bg2 },
  dotOn: { backgroundColor: UI.yellow },
});
