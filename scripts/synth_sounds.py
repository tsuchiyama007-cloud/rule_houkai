# 使い方：python3 scripts/synth_sounds.py assets/sounds   （numpy と ffmpeg が必要）
# 効果音・BGM をプログラムで合成する（自作なのでライセンスの心配なし）
import numpy as np, wave, subprocess, os, sys
SR = 22050
OUT = sys.argv[1]
rng = np.random.default_rng(7)

def t(d): return np.arange(int(SR * d)) / SR
def env(n, a=0.005, r=0.05, total=None):
    e = np.ones(n); na = max(1, int(SR*a)); nr = max(1, int(SR*r))
    e[:na] = np.linspace(0, 1, na); e[-nr:] *= np.linspace(1, 0, nr); return e
def sq(f, d, duty=0.5):
    ph = np.cumsum(np.broadcast_to(f, (len(t(d)),)) / SR) % 1.0
    return np.where(ph < duty, 1.0, -1.0)
def tri(f, d):
    ph = np.cumsum(np.broadcast_to(f, (len(t(d)),)) / SR) % 1.0
    return 4 * np.abs(ph - 0.5) - 1
def noise(d): return rng.uniform(-1, 1, len(t(d)))
def sweep(f0, f1, d): return np.geomspace(f0, f1, len(t(d)))
def note(n): return 440 * 2 ** ((n - 69) / 12)
def cat(*xs): return np.concatenate(xs)
def save(name, x, mp3=True):
    x = np.clip(x, -1, 1) * 0.9
    path = os.path.join(OUT, name + '.wav')
    with wave.open(path, 'w') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((x * 32767).astype('<i2').tobytes())
    if mp3:
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', path, '-codec:a', 'libmp3lame', '-b:a', '64k', os.path.join(OUT, name + '.mp3')], check=True)
        os.remove(path)

d = 0.08; save('shot', sq(sweep(1200, 500, d), d, 0.25) * env(len(t(d)), r=0.04) * 0.35)
d = 0.06; save('hit', (noise(d) * 0.5 + sq(300, d) * 0.3) * env(len(t(d)), r=0.05) * 0.5)
save('kill', cat(*[sq(note(n), 0.05, 0.5) * env(len(t(0.05)), r=0.02) for n in [72, 76, 79, 84]]) * 0.35)
d = 0.35; save('damage', (sq(sweep(220, 60, d), d) * 0.5 + noise(d) * np.linspace(0.6, 0, len(t(d)))) * env(len(t(d)), r=0.1) * 0.6)
beep = lambda f: sq(f, 0.12, 0.5) * env(len(t(0.12)), r=0.02) * 0.35
gap = np.zeros(int(SR * 0.05))
save('warning', cat(beep(988), gap, beep(740), gap, beep(988), gap, beep(740)))
d = 0.5
stab = sum(sq(note(n), d, 0.5) for n in [60, 64, 67, 70]) / 4
save('ruleStart', cat((noise(0.06) * 0.8) * env(len(t(0.06)), r=0.05), stab * env(len(t(d)), r=0.35) * 0.8))
save('ruleEnd', cat(*[tri(note(n), 0.08) * env(len(t(0.08)), r=0.04) for n in [79, 84]]) * 0.5)
fan = [(72, .12), (72, .12), (72, .12), (72, .36), (68, .36), (70, .36), (72, .2), (70, .1), (72, .6)]
save('clear', cat(*[(sq(note(n), dd, 0.5) * 0.5 + sq(note(n - 12), dd, 0.25) * 0.3) * env(len(t(dd)), r=0.03) for n, dd in fan]) * 0.6)
sad = [(67, .35), (66, .35), (65, .35), (64, 1.0)]
save('gameover', cat(*[tri(note(n) * (1 + 0.01 * np.sin(2 * np.pi * 6 * t(dd))), dd) * env(len(t(dd)), r=0.1) for n, dd in sad]) * 0.7)
d = 0.18; save('befriend', sq(sweep(500, 1500, d), d, 0.5) * env(len(t(d)), r=0.08) * 0.3)
_ab = cat(*[tri(note(n), 0.05) for n in range(72, 96, 3)]); save('ability', _ab * 0.45 * env(len(_ab), r=0.1))
d = 0.15; save('poof', noise(d) * np.exp(-t(d) * 25) * 0.5)
d = 0.03; save('button', sq(1500, d) * env(len(t(d)), r=0.02) * 0.25)
save('reaction', cat(tri(note(88), 0.12) * env(len(t(0.12)), r=0.05), tri(note(81), 0.25) * env(len(t(0.25)), r=0.15)) * 0.6)

# BGM：140BPM・8 小節のループ（ぴったりループするよう WAV のまま）
bpm = 140; beat = 60 / bpm; e8 = beat / 2
chords = [48, 48, 53, 55, 48, 48, 53, 55]  # C C F G
lead = [76, 76, 0, 72, 74, 0, 76, 79,  77, 76, 74, 72, 71, 0, 72, 0,
        81, 0, 79, 77, 76, 0, 74, 72,  74, 0, 71, 0, 67, 69, 71, 74,
        76, 76, 0, 72, 74, 0, 76, 79,  80, 79, 78, 77, 76, 0, 74, 0,
        72, 74, 76, 77, 79, 0, 84, 0,  83, 0, 79, 0, 74, 0, 72, 0]
bar = []
for b, root in enumerate(chords):
    for k in range(8):
        n = root + (7 if k % 2 else 0)
        bass = tri(note(n), e8) * env(len(t(e8)), r=0.03) * 0.5
        hat = noise(e8) * np.exp(-t(e8) * 60) * (0.18 if k % 2 else 0.08)
        ln = lead[b * 8 + k]
        mel = sq(note(ln), e8, 0.25) * env(len(t(e8)), r=0.04) * 0.22 if ln else np.zeros(len(t(e8)))
        bar.append(bass + hat + mel)
save('bgm', cat(*bar) * 0.8, mp3=False)
print('ok')
