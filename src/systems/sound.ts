/**
 * 効果音・BGM・振動をまとめて扱う（SoundManager）。
 * - 音源は scripts/synth_sounds.py で合成した自作の音（ライセンスの心配なし）
 * - 設定（効果音・BGM・振動）でオン・オフできる
 * - 鳴らせなくてもゲームは止めない（失敗は無視する）
 * - ブラウザは「ユーザーが触った後」しか音を出せないので、BGM は PLAY を押したときに始める
 */
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

const SOURCES = {
  shot: require('../../assets/sounds/shot.mp3'),
  hit: require('../../assets/sounds/hit.mp3'),
  kill: require('../../assets/sounds/kill.mp3'),
  damage: require('../../assets/sounds/damage.mp3'),
  warning: require('../../assets/sounds/warning.mp3'),
  ruleStart: require('../../assets/sounds/ruleStart.mp3'),
  ruleEnd: require('../../assets/sounds/ruleEnd.mp3'),
  clear: require('../../assets/sounds/clear.mp3'),
  gameover: require('../../assets/sounds/gameover.mp3'),
  befriend: require('../../assets/sounds/befriend.mp3'),
  ability: require('../../assets/sounds/ability.mp3'),
  poof: require('../../assets/sounds/poof.mp3'),
  button: require('../../assets/sounds/button.mp3'),
  reaction: require('../../assets/sounds/reaction.mp3'),
} as const;
const BGM = require('../../assets/sounds/bgm.wav');

export type SfxId = keyof typeof SOURCES;
export type SoundSettings = { sound: boolean; bgm: boolean; vibration: boolean };
export type Buzz = 'light' | 'medium' | 'heavy' | 'success' | 'error';

/** 連打される音は、何本か用意して順番に鳴らす（前の音を切らない） */
const POOL: Partial<Record<SfxId, number>> = { shot: 3, hit: 3, kill: 3, poof: 3 };
const VOLUME: Partial<Record<SfxId, number>> = { shot: 0.5, hit: 0.6, poof: 0.6, button: 0.6 };
const BGM_VOLUME = 0.45;

class SoundManager {
  private settings: SoundSettings = { sound: true, bgm: true, vibration: true };
  private players = new Map<SfxId, { list: AudioPlayer[]; next: number }>();
  private bgm: AudioPlayer | null = null;
  private ready = false;

  private init() {
    if (this.ready) return;
    this.ready = true;
    // サイレントスイッチ（マナーモード）では鳴らさない。他のアプリの音とは混ぜる
    setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {});
  }

  configure(s: SoundSettings) {
    this.settings = { ...s };
    if (!s.bgm) this.stopBgm();
  }

  private player(id: SfxId): AudioPlayer | null {
    try {
      let entry = this.players.get(id);
      if (!entry) {
        const n = POOL[id] ?? 1;
        entry = { list: Array.from({ length: n }, () => createAudioPlayer(SOURCES[id])), next: 0 };
        entry.list.forEach((p) => (p.volume = VOLUME[id] ?? 1));
        this.players.set(id, entry);
      }
      const p = entry.list[entry.next];
      entry.next = (entry.next + 1) % entry.list.length;
      return p;
    } catch {
      return null;
    }
  }

  /** 先に読み込んでおく（最初の 1 回が遅れないように） */
  preload() {
    this.init();
    for (const id of Object.keys(SOURCES) as SfxId[]) this.player(id);
  }

  play(id: SfxId) {
    if (!this.settings.sound) return;
    this.init();
    const p = this.player(id);
    if (!p) return;
    try {
      p.seekTo(0).catch(() => {});
      p.play();
    } catch {
      // 鳴らせなくても続ける
    }
  }

  startBgm() {
    if (!this.settings.bgm) return;
    this.init();
    try {
      if (!this.bgm) {
        this.bgm = createAudioPlayer(BGM);
        this.bgm.loop = true;
        this.bgm.volume = BGM_VOLUME;
      }
      this.bgm.seekTo(0).catch(() => {});
      this.bgm.play();
    } catch {
      // 無視
    }
  }

  pauseBgm() {
    try {
      this.bgm?.pause();
    } catch {
      // 無視
    }
  }

  resumeBgm() {
    if (!this.settings.bgm) return;
    try {
      this.bgm?.play();
    } catch {
      // 無視
    }
  }

  stopBgm() {
    try {
      this.bgm?.pause();
      this.bgm?.seekTo(0).catch(() => {});
    } catch {
      // 無視
    }
  }

  buzz(kind: Buzz) {
    if (!this.settings.vibration || Platform.OS === 'web') return;
    const run = () => {
      switch (kind) {
        case 'light':
          return Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        case 'medium':
          return Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        case 'heavy':
          return Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
        case 'success':
          return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        case 'error':
          return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      }
    };
    run().catch(() => {});
  }
}

export const sound = new SoundManager();
