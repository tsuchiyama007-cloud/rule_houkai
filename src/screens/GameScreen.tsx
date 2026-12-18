/**
 * ゲーム画面。時計（requestAnimationFrame）と入力をロジックへつなぎ、描画と HUD を出すだけ。
 * ゲームのルールはここに書かない（src/game/ に書く）。
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HEALTH, STEP, WORLD_H, WORLD_W } from '../game/config';
import { shortDate } from '../game/daily';
import { createGame, progress, remainingSec, step } from '../game/engine';
import { ReplayRecorder, type ReplayLog } from '../game/replay';
import { ABILITIES, type AbilityId } from '../data/abilities';
import type { CharacterId } from '../data/entities';
import type { SkinId } from '../data/skins';
import { RULES, type RuleId } from '../data/rules';
import { computeScore, type ScoreBreakdown } from '../game/score';
import type { GameState, GameStats, GameStatus } from '../game/types';
import { InputController, type Rect } from '../input/controller';
import { EFFECT_LIFE, type Effect } from '../render/drawGame';
import { GameCanvas } from '../render/GameCanvas';
import { Button } from '../ui/Button';
import { RuleBanner, RuleChips } from '../ui/RuleBanner';
import { formatSec } from '../ui/format';
import { UI } from '../ui/theme';
import { sound, type SfxId } from '../systems/sound';

export type GameResult = {
  seed: number;
  status: Exclude<GameStatus, 'playing'>;
  score: ScoreBreakdown;
  /** 生存時間（秒） */
  survivedSec: number;
  /** クリアタイム（クリア時のみ） */
  clearSec: number | null;
  stats: GameStats;
  hpLeft: number;
  /** 出会ったルール（出た順） */
  encountered: RuleId[];
  /** 同時発動した組み合わせ */
  combos: string[];
  /** 試験モードだったか（記録を保存しない） */
  testMode: boolean;
  ability: AbilityId;
  /** 入力の記録（リプレイ） */
  replay: ReplayLog;
  /** デイリーチャレンジならその日付 */
  dailyKey: string | null;
};

type Props = {
  seed: number;
  /** 試験モード：この順でルールを出す（ブラウザの ?test=…） */
  forcedRules?: RuleId[];
  /** 選んだ特殊能力 */
  ability: AbilityId;
  character: CharacterId;
  skin: SkinId;
  /** デイリーチャレンジならその日付（日本時間 YYYY-MM-DD） */
  dailyKey?: string | null;
  onEnd: (r: GameResult) => void;
  onRetry: () => void;
  onHome: () => void;
};

/** ストア用の画面写真を撮るときだけ、試験モードの表示を隠す（URL に &shots を付ける。開発用） */
const HIDE_TEST_LABEL =
  Platform.OS === 'web' && typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('shots');

/** 画面下の操作エリアの高さ（ここにボタンを置き、ゲーム画面とは重ねない） */
const CONTROL_H = 112;
const ATTACK_SIZE = 88;
const ABILITY_SIZE = 64;
/** 終了してからリザルトへ移るまで（演出を見せる） */
const END_DELAY = 1.4;

export function GameScreen({ seed, forcedRules, ability, character, skin, dailyKey = null, onEnd, onRetry, onHome }: Props) {
  const { width: W, height: H } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  // ワールド（360×640）を、上の安全領域と下の操作エリアを除いた場所に収める
  const availH = H - insets.top - insets.bottom - CONTROL_H;
  const scale = Math.max(0.3, Math.min(W / WORLD_W, availH / WORLD_H));
  const worldLeft = (W - WORLD_W * scale) / 2;
  const worldTop = insets.top + Math.max(0, (availH - WORLD_H * scale) / 2);
  const controlsTop = H - insets.bottom - CONTROL_H;

  // ボタンはゲーム画面の幅の中に置く（パソコンの横長画面でも親指が届く位置）
  const worldRight = worldLeft + WORLD_W * scale;
  const attackRect: Rect = { x: worldRight - 14 - ATTACK_SIZE, y: controlsTop + (CONTROL_H - ATTACK_SIZE) / 2, w: ATTACK_SIZE, h: ATTACK_SIZE };
  const abilityRect: Rect = { x: worldLeft + 14, y: controlsTop + (CONTROL_H - ABILITY_SIZE) / 2, w: ABILITY_SIZE, h: ABILITY_SIZE };

  const stateRef = useRef<GameState>(createGame(seed, { forcedRules, ability, character, skin }));
  const recorderRef = useRef(new ReplayRecorder(seed, { ability }));
  /** 画面中央に一瞬出すメッセージ（特殊能力・拒否・解除など） */
  const toastRef = useRef<{ text: string; color: string; left: number } | null>(null);
  const effectsRef = useRef<Effect[]>([]);
  const shakeRef = useRef(0);
  const pausedRef = useRef(false);
  const endTimerRef = useRef<number | null>(null);
  const endedRef = useRef(false);
  const inputRef = useRef(new InputController());
  const [frame, setFrame] = useState(0);
  const [paused, setPausedState] = useState(false);

  inputRef.current.worldPerPixel = 1 / scale;
  inputRef.current.buttons = { attack: attackRect, ability: abilityRect };

  const setPaused = useCallback((p: boolean) => {
    if (stateRef.current.status !== 'playing') return;
    pausedRef.current = p;
    inputRef.current.reset();
    setPausedState(p);
    if (p) sound.pauseBgm();
    else sound.resumeBgm();
  }, []);

  // ゲームループ：経過時間を STEP 刻みでロジックに渡す（固定時間ステップ）
  useEffect(() => {
    let raf = 0;
    let last: number | null = null;
    let acc = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = last === null ? 0 : Math.min(0.1, (now - last) / 1000);
      last = now;
      if (pausedRef.current) return;
      const s = stateRef.current;
      acc += dt;
      let steps = 0;
      const sfx = new Set<SfxId>();
      while (acc >= STEP && steps < 6) {
        acc -= STEP;
        steps++;
        if (s.status === 'playing') {
          const input = inputRef.current.take();
          recorderRef.current.push(input);
          step(s, input);
        } else {
          step(s, inputRef.current.take());
        }
        for (const ev of s.events) {
          playEventSound(ev, s, sfx);
          if (ev.type === 'kill') effectsRef.current.push({ kind: 'pop', x: ev.x, y: ev.y, age: 0 });
          else if (ev.type === 'hit') effectsRef.current.push({ kind: 'spark', x: ev.x, y: ev.y, age: 0 });
          else if (ev.type === 'blocked') effectsRef.current.push({ kind: 'spark', x: ev.x, y: ev.y, age: 0 });
          else if (ev.type === 'poof') effectsRef.current.push({ kind: 'poof', x: ev.x, y: ev.y, age: 0 });
          else if (ev.type === 'befriend') effectsRef.current.push({ kind: 'heart', x: ev.x, y: ev.y, age: 0 });
          else if (ev.type === 'damage' || ev.type === 'gameover' || ev.type === 'ruleStart') shakeRef.current = 0.35;
          else if (ev.type === 'abilityUsed') {
            const a = ABILITIES[ev.id];
            toastRef.current = { text: `${a.icon} ${a.name}！`, color: UI.yellow, left: 1.2 };
          } else if (ev.type === 'abilityFailed') toastRef.current = { text: ev.reason, color: UI.gray, left: 1 };
          else if (ev.type === 'ruleVetoed') toastRef.current = { text: `✋ ${RULES[ev.id].name}を拒否！`, color: UI.green, left: 1.4 };
          else if (ev.type === 'ruleReset') toastRef.current = { text: `🔄 ${RULES[ev.id].name}を解除！`, color: UI.green, left: 1.4 };
        }
      }
      if (steps === 6) acc = 0; // 処理落ちしたら追いつこうとしない
      for (const id of sfx) sound.play(id);
      for (const f of effectsRef.current) f.age += dt;
      effectsRef.current = effectsRef.current.filter((f) => f.age < EFFECT_LIFE[f.kind]);
      shakeRef.current = Math.max(0, shakeRef.current - dt);
      if (toastRef.current) {
        toastRef.current.left -= dt;
        if (toastRef.current.left <= 0) toastRef.current = null;
      }

      if (s.status !== 'playing' && !endedRef.current) {
        endTimerRef.current = (endTimerRef.current ?? 0) + dt;
        if (endTimerRef.current >= END_DELAY) {
          endedRef.current = true;
          onEnd(toResult(s, recorderRef.current.log(), dailyKey));
        }
      }
      setFrame((n) => n + 1);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [onEnd]);

  // アプリが裏に回ったら自動で一時停止
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active') setPaused(true);
    });
    return () => sub.remove();
  }, [setPaused]);

  // パソコンのブラウザ用キーボード操作（SPEC_NOTES N-10）
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const down = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        setPaused(!pausedRef.current);
        return;
      }
      if ([' ', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) e.preventDefault();
      if (!pausedRef.current) inputRef.current.keyDown(e.key, e.repeat);
    };
    const up = (e: KeyboardEvent) => inputRef.current.keyUp(e.key);
    const blur = () => inputRef.current.reset();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, [setPaused]);

  // タッチ（複数指）。ボタンの判定は InputController が座標で行う
  const eachTouch = (e: GestureResponderEvent, fn: (id: string, x: number, y: number) => void) => {
    const list = e.nativeEvent.changedTouches as unknown as ArrayLike<{ identifier: number | string; pageX: number; pageY: number }>;
    for (let i = 0; i < list.length; i++) fn(`t${list[i].identifier}`, list[i].pageX, list[i].pageY);
  };
  const onTouchStart = (e: GestureResponderEvent) => {
    if (pausedRef.current) return;
    eachTouch(e, (id, x, y) => inputRef.current.pointerDown(id, x, y));
  };
  const onTouchMove = (e: GestureResponderEvent) => eachTouch(e, (id, x) => inputRef.current.pointerMove(id, x));
  const onTouchEnd = (e: GestureResponderEvent) => eachTouch(e, (id) => inputRef.current.pointerUp(id));

  // パソコンのマウス（ブラウザのみ。タッチは上の処理に任せる）
  type PEvent = { nativeEvent: { pointerType?: string; pointerId: number; pageX: number; pageY: number } };
  const mouseProps =
    Platform.OS === 'web'
      ? {
          onPointerDown: (e: PEvent) => {
            if (e.nativeEvent.pointerType !== 'mouse' || pausedRef.current) return;
            inputRef.current.pointerDown(`m${e.nativeEvent.pointerId}`, e.nativeEvent.pageX, e.nativeEvent.pageY);
          },
          onPointerMove: (e: PEvent) => {
            if (e.nativeEvent.pointerType !== 'mouse') return;
            inputRef.current.pointerMove(`m${e.nativeEvent.pointerId}`, e.nativeEvent.pageX);
          },
          onPointerUp: (e: PEvent) => {
            if (e.nativeEvent.pointerType !== 'mouse') return;
            inputRef.current.pointerUp(`m${e.nativeEvent.pointerId}`);
          },
          onPointerLeave: (e: PEvent) => {
            if (e.nativeEvent.pointerType !== 'mouse') return;
            inputRef.current.pointerUp(`m${e.nativeEvent.pointerId}`);
          },
        }
      : {};

  const s = stateRef.current;
  const live = computeScore(s);
  const shake = shakeRef.current > 0 ? 8 * scale * (shakeRef.current / 0.35) : 0;
  const shakeX = shake ? Math.sin(frame * 2.3) * shake : 0;
  const shakeY = shake ? Math.cos(frame * 1.7) * shake : 0;
  const attackDown = inputRef.current.isPressed('attack');
  const attackOff = !s.mods.attackEnabled;
  const abilityLeft = s.player.abilityUses;
  const abilityDown = inputRef.current.isPressed('ability');
  const toast = toastRef.current;

  return (
    <View
      testID="game-root"
      style={[styles.root, Platform.OS === 'web' ? ({ touchAction: 'none', userSelect: 'none' } as object) : null]}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onTouchCancel={onTouchEnd}
      {...mouseProps}
    >
      <View style={{ position: 'absolute', left: worldLeft, top: worldTop }} pointerEvents="none">
        <GameCanvas state={s} effects={effectsRef.current} frame={frame} scale={scale} shakeX={shakeX} shakeY={shakeY} />
      </View>

      {/* HUD：HP・スコア・残り時間・進み具合 */}
      <View style={[styles.hud, { top: worldTop + 8, left: worldLeft + 8, right: worldLeft + 8 }]} pointerEvents="box-none">
        <View style={styles.hudRow} pointerEvents="box-none">
          <View style={styles.hudBox} pointerEvents="none">
            <Text testID="hp" style={styles.hearts}>
              {'♥'.repeat(s.player.hp)}
              <Text style={styles.heartsEmpty}>{'♥'.repeat(HEALTH.max - s.player.hp)}</Text>
            </Text>
          </View>
          <View style={[styles.hudBox, { alignItems: 'center' }]} pointerEvents="none">
            <Text style={styles.hudLabel}>SCORE</Text>
            <Text testID="score" style={styles.hudValue}>
              {live.total.toLocaleString()}
            </Text>
          </View>
          <View style={[styles.hudBox, { alignItems: 'center' }]} pointerEvents="none">
            <Text style={styles.hudLabel}>のこり</Text>
            <Text testID="time" style={styles.hudValue}>
              {formatSec(remainingSec(s), 0)}
            </Text>
          </View>
          <Pressable
            testID="pause"
            accessibilityRole="button"
            accessibilityLabel="一時停止"
            onPress={() => setPaused(true)}
            style={styles.pauseBtn}
            hitSlop={10}
          >
            <Text style={styles.pauseIcon}>Ⅱ</Text>
          </Pressable>
        </View>
        <View style={styles.progress} pointerEvents="none">
          <View style={[styles.progressFill, { width: `${progress(s) * 100}%` }]} />
          <Text style={[styles.progressGoal, s.mods.goalEscape && styles.progressGoalRun]}>{s.mods.goalEscape ? '🏃GOAL' : 'GOAL'}</Text>
        </View>
        <RuleChips state={s} />
        {s.rules.forced && !HIDE_TEST_LABEL && <Text style={styles.testLabel}>試験モード（記録は保存しません）</Text>}
        {dailyKey && <Text testID="daily-label" style={styles.dailyLabel}>📅 デイリー {shortDate(dailyKey)}</Text>}
      </View>

      {/* ルールの予告・発動（WarningController の表示） */}
      <View style={[styles.banner, { top: worldTop + WORLD_H * scale * 0.3, left: worldLeft, width: WORLD_W * scale }]} pointerEvents="none">
        <RuleBanner state={s} />
      </View>

      {/* 操作エリア（見た目だけ。判定は InputController） */}
      <View style={[styles.controls, { top: controlsTop, height: CONTROL_H }]} pointerEvents="none">
        <View
          testID="ability"
          style={[
            styles.circle,
            styles.ability,
            { left: abilityRect.x, top: abilityRect.y - controlsTop, width: ABILITY_SIZE, height: ABILITY_SIZE },
            abilityLeft > 0 ? styles.abilityReady : styles.abilityUsed,
            abilityDown && abilityLeft > 0 && styles.attackDown,
          ]}
        >
          <Text style={styles.abilityIcon}>{ABILITIES[s.player.ability].icon}</Text>
          <Text style={styles.abilityCount}>{abilityLeft > 0 ? `残${abilityLeft}` : '使用済'}</Text>
          <Text style={styles.abilityName} numberOfLines={1}>
            {s.player.vetoArmed ? '拒否 準備OK' : ABILITIES[s.player.ability].name}
          </Text>
        </View>
        <Text style={[styles.moveHint, s.mods.invertX && styles.moveHintInv]}>
          {s.mods.invertX ? '⇄ 左右が逆になってる！' : '◀ ドラッグで移動 ▶'}
        </Text>
        <View
          testID="attack"
          style={[
            styles.circle,
            styles.attack,
            { left: attackRect.x, top: attackRect.y - controlsTop, width: ATTACK_SIZE, height: ATTACK_SIZE },
            attackDown && !attackOff && styles.attackDown,
            attackOff && styles.attackOff,
          ]}
        >
          <Text style={styles.attackText}>{attackOff ? '🚫' : '攻撃'}</Text>
          {attackOff && <Text style={styles.attackOffText}>禁止中</Text>}
        </View>
      </View>

      {toast && (
        <View style={[styles.toastWrap, { top: worldTop + WORLD_H * scale * 0.55 }]} pointerEvents="none">
          <Text testID="toast" style={[styles.toast, { color: toast.color }]}>
            {toast.text}
          </Text>
        </View>
      )}

      {s.status !== 'playing' && (
        <View style={styles.center} pointerEvents="none">
          <Text testID="end-banner" style={[styles.endText, { color: s.status === 'cleared' ? UI.yellow : UI.red }]}>
            {s.status === 'cleared' ? 'ゴール！！' : 'ぐはぁ…'}
          </Text>
        </View>
      )}

      {paused && (
        <View style={styles.pauseOverlay}>
          <Text style={styles.pauseTitle}>一時停止</Text>
          <Button testID="resume" label="再開" onPress={() => setPaused(false)} style={styles.pauseItem} />
          <Button label="やり直す" color={UI.green} onPress={onRetry} style={styles.pauseItem} />
          <Button label="ホームへ" color={UI.white} onPress={onHome} style={styles.pauseItem} />
          {Platform.OS === 'web' && <Text style={styles.keys}>キー操作：←→ 移動／Space 攻撃／Shift 特殊能力／Esc 一時停止</Text>}
        </View>
      )}
    </View>
  );
}

/** ゲームの出来事に合わせて効果音と振動（同じ音は 1 フレームに 1 回だけ） */
function playEventSound(ev: GameState['events'][number], s: GameState, sfx: Set<SfxId>) {
  switch (ev.type) {
    case 'shot':
    case 'hit':
    case 'kill':
    case 'poof':
    case 'befriend':
      sfx.add(ev.type);
      break;
    case 'blocked':
      sfx.add('hit');
      break;
    case 'damage':
      sfx.add('damage');
      sound.buzz('heavy');
      break;
    case 'ruleWarning':
      sfx.add(s.rules.pending?.reason ? 'reaction' : 'warning');
      break;
    case 'ruleStart':
      sfx.add('ruleStart');
      sound.buzz('medium');
      break;
    case 'ruleEnd':
      if (ev.survived && s.status === 'playing') sfx.add('ruleEnd');
      break;
    case 'abilityUsed':
    case 'ruleVetoed':
    case 'ruleReset':
      sfx.add('ability');
      sound.buzz('light');
      break;
    case 'abilityFailed':
      sfx.add('button');
      break;
    case 'clear':
      sound.stopBgm();
      sfx.add('clear');
      sound.buzz('success');
      break;
    case 'gameover':
      sound.stopBgm();
      sfx.add('gameover');
      sound.buzz('error');
      break;
  }
}

function toResult(s: GameState, replay: ReplayLog, dailyKey: string | null): GameResult {
  const ended = s.endedAt ?? s.elapsed;
  return {
    seed: s.seed,
    status: s.status === 'cleared' ? 'cleared' : 'gameover',
    score: computeScore(s),
    survivedSec: ended,
    clearSec: s.status === 'cleared' ? ended : null,
    stats: { ...s.stats },
    hpLeft: s.player.hp,
    encountered: [...s.rules.encountered],
    combos: [...s.rules.combos],
    testMode: s.rules.forced !== null,
    replay,
    dailyKey,
    ability: s.player.ability,
  };
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#3A3226', overflow: 'hidden' },
  hud: { position: 'absolute' },
  hudRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  hudBox: { backgroundColor: 'rgba(27,27,58,0.82)', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 4, flex: 1, minHeight: 40, justifyContent: 'center' },
  hearts: { color: UI.red, fontSize: 22, fontWeight: '900', letterSpacing: 1 },
  heartsEmpty: { color: 'rgba(255,255,255,0.25)' },
  hudLabel: { color: UI.gray, fontSize: 9, fontWeight: '800' },
  hudValue: { color: UI.white, fontSize: 17, fontWeight: '900', fontVariant: ['tabular-nums'] },
  pauseBtn: { width: 40, height: 40, borderRadius: 10, backgroundColor: 'rgba(27,27,58,0.82)', alignItems: 'center', justifyContent: 'center' },
  pauseIcon: { color: UI.white, fontSize: 18, fontWeight: '900' },
  progress: { marginTop: 6, height: 10, borderRadius: 5, backgroundColor: 'rgba(27,27,58,0.6)', overflow: 'hidden', justifyContent: 'center' },
  progressFill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: UI.yellow },
  progressGoal: { position: 'absolute', right: 4, fontSize: 7, fontWeight: '900', color: UI.white },
  progressGoalRun: { color: UI.yellow },
  testLabel: { marginTop: 4, alignSelf: 'flex-start', color: UI.ink, backgroundColor: UI.yellow, fontSize: 10, fontWeight: '900', paddingHorizontal: 6, borderRadius: 4, overflow: 'hidden' },
  banner: { position: 'absolute' },
  dailyLabel: { marginTop: 4, alignSelf: 'flex-start', color: UI.white, backgroundColor: '#4EA8DE', fontSize: 10, fontWeight: '900', paddingHorizontal: 6, borderRadius: 4, overflow: 'hidden' },
  moveHintInv: { color: '#A66CFF' },
  attackOff: { backgroundColor: '#55556F' },
  attackOffText: { position: 'absolute', bottom: 10, color: UI.white, fontSize: 11, fontWeight: '900' },
  controls: { position: 'absolute', left: 0, right: 0, backgroundColor: UI.bg, borderTopWidth: 3, borderTopColor: UI.ink },
  circle: { position: 'absolute', borderRadius: 999, alignItems: 'center', justifyContent: 'center', borderWidth: 4, borderColor: UI.ink },
  attack: { backgroundColor: UI.red, shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 0, shadowOffset: { width: 0, height: 5 }, elevation: 5 },
  attackDown: { transform: [{ translateY: 4 }, { scale: 0.95 }], backgroundColor: '#C9284D' },
  attackText: { color: UI.white, fontSize: 22, fontWeight: '900' },
  ability: { backgroundColor: UI.bg2 },
  abilityReady: { backgroundColor: UI.green },
  abilityUsed: { backgroundColor: UI.bg2, opacity: 0.6 },
  abilityIcon: { fontSize: 24 },
  abilityCount: { color: UI.ink, fontSize: 10, fontWeight: '900' },
  abilityName: { position: 'absolute', bottom: -18, color: UI.gray, fontSize: 10, fontWeight: '700', width: 100, textAlign: 'center' },
  toastWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  toast: { fontSize: 24, fontWeight: '900', backgroundColor: 'rgba(27,27,58,0.85)', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 12, overflow: 'hidden' },
  moveHint: { position: 'absolute', left: 0, right: 0, top: CONTROL_H / 2 - 9, textAlign: 'center', color: UI.gray, fontSize: 13, fontWeight: '700' },
  center: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  endText: { fontSize: 56, fontWeight: '900', transform: [{ rotate: '-6deg' }], textShadowColor: UI.ink, textShadowOffset: { width: 4, height: 4 }, textShadowRadius: 0 },
  pauseOverlay: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(27,27,58,0.9)', alignItems: 'center', justifyContent: 'center', gap: 14 },
  pauseTitle: { color: UI.white, fontSize: 32, fontWeight: '900', marginBottom: 12 },
  pauseItem: { width: 220 },
  keys: { color: UI.gray, fontSize: 12, marginTop: 16 },
});
