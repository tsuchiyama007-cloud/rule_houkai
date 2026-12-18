/** 画面の処理でエラーが起きても、アプリ全体を止めずに「ホームへ戻る」を出す */
import { Component, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { UI } from './theme';

type Props = { children: ReactNode; onReset: () => void };
type State = { error: Error | null };

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error('画面でエラーが発生しました', error);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <View style={styles.root}>
        <Text style={styles.title}>ルールが崩壊しすぎた…</Text>
        <Text style={styles.text}>問題が起きました。記録は保存されています。</Text>
        <Pressable
          testID="error-home"
          style={styles.btn}
          onPress={() => {
            this.setState({ error: null });
            this.props.onReset();
          }}
        >
          <Text style={styles.btnText}>ホームへ戻る</Text>
        </Pressable>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: UI.bg, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  title: { color: UI.red, fontSize: 24, fontWeight: '900' },
  text: { color: UI.white, fontSize: 14 },
  btn: { backgroundColor: UI.yellow, borderRadius: 12, paddingHorizontal: 24, paddingVertical: 12, marginTop: 12 },
  btnText: { color: UI.ink, fontWeight: '900', fontSize: 16 },
});
