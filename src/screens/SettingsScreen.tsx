/** 設定：効果音・BGM・振動・遊び方・データ消去・バージョン・クレジット・プライバシー */
import { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { nicknameFor } from '../data/nickname';
import { onlineAvailable } from '../systems/online';
import type { SaveData } from '../systems/save';
import { Button } from '../ui/Button';
import { SubScreen } from '../ui/SubScreen';
import { UI } from '../ui/theme';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const VERSION: string = require('../../app.json').expo.version;

type Props = {
  save: SaveData;
  onChange: (settings: SaveData['settings']) => void;
  onJoin: (joined: boolean) => void;
  onTutorial: () => void;
  onDeleteAll: () => void;
  onBack: () => void;
};

export function SettingsScreen({ save, onChange, onJoin, onTutorial, onDeleteAll, onBack }: Props) {
  const [confirm, setConfirm] = useState(false);
  const st = save.settings;
  const row = (key: keyof SaveData['settings'], label: string, note?: string) => (
    <View style={styles.row} key={key}>
      <View style={{ flex: 1 }}>
        <Text style={styles.label}>{label}</Text>
        {note && <Text style={styles.note}>{note}</Text>}
      </View>
      <Switch
        testID={`set-${key}`}
        value={st[key]}
        onValueChange={(v) => onChange({ ...st, [key]: v })}
        trackColor={{ true: UI.green, false: UI.bg }}
        thumbColor={UI.white}
      />
    </View>
  );

  return (
    <SubScreen title="設定" onBack={onBack}>
      <View style={styles.card}>
        {row('sound', '効果音', 'マナーモード中は鳴りません')}
        {row('bgm', 'BGM')}
        {row('vibration', '振動', 'ダメージ・ルール変更のときに震える（スマホのみ）')}
      </View>

      <View style={styles.card}>
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>オンラインランキングに参加</Text>
            <Text style={styles.note}>
              {!onlineAvailable
                ? '準備中です'
                : save.online.joined && save.online.playerId
                  ? `名前：${nicknameFor(save.online.playerId)}（自動）`
                  : 'スコア・クリアタイム・ルール突破数と、端末ごとのランダムな番号を送ります。名前は自動'}
            </Text>
          </View>
          <Switch
            testID="set-online"
            disabled={!onlineAvailable}
            value={!!save.online.joined}
            onValueChange={(v) => onJoin(v)}
            trackColor={{ true: UI.green, false: UI.bg }}
            thumbColor={UI.white}
          />
        </View>
      </View>

      <Button testID="tutorial" label="遊び方をもう一度見る" color={UI.white} onPress={onTutorial} />

      <View style={styles.card}>
        <Text style={styles.label}>記録の消去</Text>
        <Text style={styles.note}>ハイスコア・図鑑・実績・キャラクターなど、この端末の記録をすべて消します。元に戻せません。</Text>
        {!confirm ? (
          <Pressable testID="delete" onPress={() => setConfirm(true)} style={styles.danger}>
            <Text style={styles.dangerText}>記録を消す…</Text>
          </Pressable>
        ) : (
          <View style={styles.confirm}>
            <Text style={styles.warn}>本当に消しますか？</Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Pressable testID="delete-yes" onPress={() => { setConfirm(false); onDeleteAll(); }} style={[styles.danger, { flex: 1 }]}>
                <Text style={styles.dangerText}>消す</Text>
              </Pressable>
              <Pressable testID="delete-no" onPress={() => setConfirm(false)} style={[styles.cancel, { flex: 1 }]}>
                <Text style={styles.cancelText}>やめる</Text>
              </Pressable>
            </View>
          </View>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>プライバシー</Text>
        <Text style={styles.note}>
          このアプリは、名前・メールアドレス・位置情報などの個人情報を集めません。記録はこの端末の中に保存されます。オンラインランキングに参加した場合だけ、スコアなどの記録と、端末ごとのランダムな番号をランキングのサーバーへ送ります。広告を入れる場合は、事前にここでお知らせします。
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>このアプリについて</Text>
        <Text style={styles.note}>ルール崩壊！ バージョン {VERSION}</Text>
        <Text style={styles.note}>効果音・BGM・イラスト：自作（プログラムで作成）</Text>
        <Text style={styles.note}>使用ソフトウェア：Expo・React Native・React Native Skia（いずれも MIT ライセンス）ほか</Text>
      </View>
    </SubScreen>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: UI.bg2, borderRadius: 14, padding: 14, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  label: { color: UI.white, fontSize: 16, fontWeight: '900' },
  note: { color: UI.gray, fontSize: 12, lineHeight: 18, marginTop: 2 },
  danger: { backgroundColor: UI.red, borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
  dangerText: { color: UI.white, fontWeight: '900' },
  cancel: { backgroundColor: UI.white, borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
  cancelText: { color: UI.ink, fontWeight: '900' },
  confirm: { gap: 8 },
  warn: { color: UI.yellow, fontWeight: '900' },
});
