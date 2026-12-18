import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Platform, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ABILITY_IDS, DEFAULT_ABILITY, type AbilityId } from './src/data/abilities';
import { CHARACTER_IDS, type CharacterId } from './src/data/entities';
import { RANDOM_RULE_IDS, type RuleId } from './src/data/rules';
import { SKIN_IDS, type SkinId } from './src/data/skins';
import { dailyAbility, dailyKey, dailySeed } from './src/game/daily';
import { applyPlay, type ResultNews } from './src/game/progress';
import { randomSeed } from './src/game/rng';
import { AchievementsScreen } from './src/screens/AchievementsScreen';
import { CharactersScreen } from './src/screens/CharactersScreen';
import { DexScreen } from './src/screens/DexScreen';
import { GameScreen, type GameResult } from './src/screens/GameScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { RankingScreen } from './src/screens/RankingScreen';
import { ResultScreen } from './src/screens/ResultScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { TutorialScreen } from './src/screens/TutorialScreen';
import { ErrorBoundary } from './src/ui/ErrorBoundary';
import { DEFAULT_SAVE, loadSave, migrate, writeSave, type SaveData } from './src/systems/save';
import { sound } from './src/systems/sound';
import { newPlayerId } from './src/data/nickname';
import { onlineAvailable, shouldRetry, submitScore, type OnlineStatus } from './src/systems/online';
import type { PendingSubmit } from './src/systems/save';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const APP_VERSION: string = require('./app.json').expo.version;

function toPending(result: GameResult): PendingSubmit {
  return {
    mode: result.dailyKey ? 'daily' : 'normal',
    dailyKey: result.dailyKey ?? undefined,
    score: result.score.total,
    clearSec: result.clearSec,
    rulesSurvived: result.stats.rulesSurvived,
    replay: result.dailyKey ? result.replay : undefined,
  };
}
import { UI } from './src/ui/theme';

/**
 * 試験モード（ブラウザのみ）：URL に ?test=mirror,turbo のように付けると、そのルールを 3 秒後から順番に出す。
 * ?test=all で 10 種類すべて。記録は保存しない。ルールの動作確認用（SPEC_NOTES N-21）。
 */
function readTestRules(): RuleId[] | undefined {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
  const v = new URLSearchParams(window.location.search).get('test');
  if (!v) return undefined;
  if (v === 'all') return [...RANDOM_RULE_IDS];
  const ids = v.split(',').filter((x): x is RuleId => (RANDOM_RULE_IDS as string[]).includes(x) || x === 'swarm');
  return ids.length ? ids : undefined;
}
const TEST_RULES = readTestRules();

const NO_NEWS: ResultNews = {
  newHighScore: false,
  newBestTime: false,
  newRules: [],
  newCombos: [],
  newAchievements: [],
  newCharacters: [],
  newSkins: [],
  ranks: { score: null, time: null, rules: null },
  daily: null,
};

type Screen =
  | { name: 'home' }
  | { name: 'dex' | 'achievements' | 'characters' | 'ranking' | 'settings' }
  | { name: 'tutorial'; then: 'normal' | 'daily' | 'settings' }
  | { name: 'game'; seed: number; key: number; dailyKey: string | null }
  | { name: 'result'; result: GameResult; news: ResultNews };

export default function App() {
  const [save, setSave] = useState<SaveData>(DEFAULT_SAVE);
  const [screen, setScreen] = useState<Screen>({ name: 'home' });

  const saveRef = useRef(save);
  saveRef.current = save;

  const [online, setOnline] = useState<OnlineStatus>({ state: 'off' });

  /** オンラインランキングへ送る。失敗したら後で送り直す（最大 5 件） */
  const send = useCallback(
    async (rec: PendingSubmit, showStatus: boolean) => {
      const o = saveRef.current.online;
      if (!onlineAvailable || !o.joined || !o.playerId) return;
      if (showStatus) setOnline({ state: 'sending' });
      try {
        const r = await submitScore(o.playerId, rec, APP_VERSION);
        if (showStatus) setOnline({ state: 'done', nickname: r.nickname, ranks: r.ranks });
      } catch (e) {
        if (showStatus) setOnline({ state: 'error' });
        if (shouldRetry(e)) {
          const cur = saveRef.current;
          commit({ ...cur, online: { ...cur.online, pending: [...cur.online.pending, rec].slice(-5) } });
        }
      }
    },
    // commit は下で定義（安定した関数）
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    loadSave().then((loaded) => {
      setSave(loaded);
      saveRef.current = loaded;
      // 前に送れなかった記録を 1 件だけ送り直す（連投制限があるため）
      const [first, ...rest] = loaded.online.pending;
      if (first) {
        const next = { ...loaded, online: { ...loaded.online, pending: rest } };
        saveRef.current = next;
        setSave(next);
        writeSave(next);
        send(first, false);
      }
    });
  }, [send]);

  useEffect(() => {
    sound.configure(save.settings);
  }, [save.settings]);

  /** 保存データを書き換えて保存する（ゲーム中には呼ばない） */
  const commit = useCallback((next: SaveData) => {
    saveRef.current = next;
    setSave(next);
    writeSave(next);
  }, []);

  /** 通常プレイはランダムなシード、デイリーは日付から作った共通のシード（§12） */
  const startGame = useCallback((daily: boolean) => {
    const key = daily ? dailyKey() : null;
    setScreen((prev) => ({
      name: 'game',
      seed: key ? dailySeed(key) : randomSeed(),
      key: (prev.name === 'game' ? prev.key : 0) + 1,
      dailyKey: key,
    }));
  }, []);
  /** リトライは同じモードで（デイリーなら日付が変わっていれば新しい日の問題） */
  const lastDailyRef = useRef(false);
  // 音はタップの処理の中で始める（ブラウザ・iPhone は、触った瞬間でないと音を出せない）
  const play = useCallback(
    (daily: boolean) => {
      // 初めての人には、先に遊び方を見せる
      if (!saveRef.current.tutorialSeen) {
        setScreen({ name: 'tutorial', then: daily ? 'daily' : 'normal' });
        return;
      }
      lastDailyRef.current = daily;
      sound.preload();
      sound.startBgm();
      startGame(daily);
    },
    [startGame],
  );
  const retry = useCallback(() => {
    sound.startBgm();
    startGame(lastDailyRef.current);
  }, [startGame]);

  const handleEnd = useCallback(
    (result: GameResult) => {
      if (result.testMode) {
        // 試験モードは記録を残さない
        setScreen({ name: 'result', result, news: NO_NEWS });
        return;
      }
      // 保存はゲーム終了時の 1 回だけ
      const { save: next, ...news } = applyPlay(saveRef.current, {
        cleared: result.status === 'cleared',
        score: result.score.total,
        clearSec: result.clearSec,
        rules: result.encountered,
        combos: result.combos,
        stats: result.stats,
        hpLeft: result.hpLeft,
        at: new Date().toISOString(),
        character: saveRef.current.selectedCharacter,
        dailyKey: result.dailyKey ?? undefined,
        replay: result.dailyKey ? result.replay : undefined,
      });
      commit(next);
      setScreen({ name: 'result', result, news });
      if (!onlineAvailable) setOnline({ state: 'off' });
      else if (next.online.joined === null) setOnline({ state: 'ask' });
      else if (next.online.joined) send(toPending(result), true);
      else setOnline({ state: 'off' });
    },
    [commit],
  );

  /** オンラインランキングに参加する／しない。参加したら、いまのリザルトの記録をすぐ送る */
  const setJoined = (joined: boolean, result: GameResult | null) => {
    const cur = saveRef.current;
    const playerId = joined ? (cur.online.playerId ?? newPlayerId()) : cur.online.playerId;
    commit({ ...cur, online: { ...cur.online, joined, playerId } });
    if (joined && result && !result.testMode) send(toPending(result), true);
    else setOnline({ state: 'off' });
  };

  const goHome = useCallback(() => {
    sound.stopBgm();
    setScreen({ name: 'home' });
  }, []);

  // Android の「戻る」：ホーム以外ならホームへ（ゲーム中は一時停止画面があるので何もしない）
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (screen.name === 'home' || screen.name === 'game') return false;
      setScreen({ name: 'home' });
      return true;
    });
    return () => sub.remove();
  }, [screen.name]);

  const ability: AbilityId = ABILITY_IDS.includes(save.selectedAbility as AbilityId)
    ? (save.selectedAbility as AbilityId)
    : DEFAULT_ABILITY;
  const character: CharacterId =
    CHARACTER_IDS.includes(save.selectedCharacter) && save.unlockedCharacters.includes(save.selectedCharacter)
      ? save.selectedCharacter
      : 'salaryman';
  const skin: SkinId =
    SKIN_IDS.includes(save.selectedSkin) && save.unlockedSkins.includes(save.selectedSkin) ? save.selectedSkin : 'standard';

  return (
    <SafeAreaProvider>
      <View style={styles.root}>
        <ErrorBoundary onReset={goHome}>
          <StatusBar style="light" hidden={screen.name === 'game'} />
          {screen.name === 'home' && (
            <HomeScreen
              save={save}
              ability={ability}
              character={character}
              skin={skin}
              onSelectAbility={(id) => commit({ ...saveRef.current, selectedAbility: id })}
              onPlay={() => play(false)}
              onDaily={() => play(true)}
              onOpen={(name) => setScreen({ name })}
            />
          )}
          {screen.name === 'dex' && <DexScreen save={save} onBack={goHome} />}
          {screen.name === 'ranking' && (
            <RankingScreen save={save} onJoin={(j) => setJoined(j, null)} onBack={goHome} />
          )}
          {screen.name === 'settings' && (
            <SettingsScreen
              save={save}
              onChange={(settings) => commit({ ...saveRef.current, settings })}
            onJoin={(j) => setJoined(j, null)}
              onTutorial={() => setScreen({ name: 'tutorial', then: 'settings' })}
              onDeleteAll={() => commit(migrate(null))}
              onBack={goHome}
            />
          )}
          {screen.name === 'tutorial' && (
            <TutorialScreen
              doneLabel={screen.then === 'settings' ? 'とじる' : 'はじめる！'}
              onDone={() => {
                const then = screen.then;
                commit({ ...saveRef.current, tutorialSeen: true });
                if (then === 'settings') setScreen({ name: 'settings' });
                else play(then === 'daily');
              }}
            />
          )}
          {screen.name === 'achievements' && <AchievementsScreen save={save} onBack={goHome} />}
          {screen.name === 'characters' && (
            <CharactersScreen
              save={save}
              onSelectCharacter={(id) => commit({ ...saveRef.current, selectedCharacter: id })}
              onSelectSkin={(id) => commit({ ...saveRef.current, selectedSkin: id })}
              onBack={goHome}
            />
          )}
          {screen.name === 'game' && (
            <GameScreen
              key={screen.key}
              seed={screen.seed}
              forcedRules={TEST_RULES}
              ability={screen.dailyKey ? dailyAbility(screen.dailyKey) : ability}
              character={character}
              skin={skin}
              dailyKey={screen.dailyKey}
              onEnd={handleEnd}
              onRetry={retry}
              onHome={goHome}
            />
          )}
          {screen.name === 'result' && (
            <ResultScreen
              result={screen.result}
              news={screen.news}
              online={online}
              onJoin={(j) => setJoined(j, screen.result)}
              onRetry={retry}
              onHome={goHome}
            />
          )}
        </ErrorBoundary>
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: UI.bg },
});
