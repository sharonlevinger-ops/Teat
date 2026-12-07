# Offline sound design for Neon Grid (numpy + ffmpeg): power-up, laser zap, mechanical lock,
# discharge, glitch, system crash, wire whoosh. Writes small mono MP3s next to this file.
import numpy as np, wave, subprocess
SR = 44100
rng = np.random.default_rng(11)
def lp(x, f):  # one-pole low-pass (fast, vectorized enough)
    a = np.exp(-2 * np.pi * f / SR); y = np.empty_like(x); acc = 0.0
    for i, v in enumerate(x): acc = acc * a + v * (1 - a); y[i] = acc
    return y
def hp(x, f): return x - lp(x, f)
def norm(x, p=0.9): return x / (np.max(np.abs(x)) + 1e-9) * p
def saw(ph): return 2 * (ph / (2 * np.pi) % 1) - 1
def sq(ph, duty=0.5): return np.where((ph / (2 * np.pi)) % 1 < duty, 1.0, -1.0)
def sweep(f0, f1, n, curve=1.0):
    t = np.linspace(0, 1, n) ** curve; f = f0 * (f1 / f0) ** t; return 2 * np.pi * np.cumsum(f) / SR
def save(name, x):
    x = norm(np.tanh(norm(x) * 1.6)); d = (x * 32767).astype(np.int16)
    with wave.open(name + '.wav', 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(d.tobytes())
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', name + '.wav', '-ac', '1', '-b:a', '80k', name + '.mp3'], check=True)
    subprocess.run(['rm', name + '.wav'])
def env(n, a=0.005, r=0.3):
    t = np.arange(n) / SR; d = n / SR
    return np.minimum(1, t / a) * np.clip((d - t) / r, 0, 1)

def boot(d=0.9):  # rising power-up with a resonant sweep and a click at the top
    n = int(SR * d); ph = sweep(70, 900, n, 1.6)
    x = saw(ph) * 0.6 + sq(ph * 0.5, 0.3) * 0.4
    x = lp(x, 2500) * env(n, 0.05, 0.15)
    click = np.zeros(n); i = int(n * 0.82); click[i:i + 400] = rng.standard_normal(400) * np.exp(-np.arange(400) / 60)
    shimmer = np.sin(sweep(1200, 3600, n, 2)) * np.linspace(0, 1, n) ** 3 * 0.3
    return x + click * 0.8 + shimmer * env(n, 0.01, 0.2)

def zap(d=0.45):  # laser: fast falling FM chirp with a bright tail
    n = int(SR * d); t = np.arange(n) / SR
    ph = sweep(3200, 180, n, 0.5); mod = np.sin(2 * np.pi * 90 * t) * 3
    x = np.sin(ph + mod) * np.exp(-t * 7) + sq(ph * 0.5) * 0.25 * np.exp(-t * 12)
    return hp(x, 120)

def lock(d=0.7):  # mechanical clamp (two clunks) and a charging hum
    n = int(SR * d); t = np.arange(n) / SR; x = np.zeros(n)
    for at, f in [(0.0, 180), (0.12, 140)]:
        i = int(at * SR); L = int(0.12 * SR); tt = np.arange(L) / SR
        k = (np.sin(2 * np.pi * f * tt) * 1.0 + rng.standard_normal(L) * 0.5 * np.exp(-tt * 80)) * np.exp(-tt * 30)
        x[i:i + L] += k
    hum = sq(sweep(55, 110, n, 1)) * 0.25 + np.sin(sweep(440, 880, n, 1)) * 0.2
    return x + lp(hum, 1500) * np.clip((t - 0.15) / 0.2, 0, 1) * np.clip((d - t) / 0.2, 0, 1)

def release(d=1.1):  # discharge: noise burst through a falling filter plus a sub drop
    n = int(SR * d); t = np.arange(n) / SR
    noise = rng.standard_normal(n)
    a = np.exp(-2 * np.pi * (4000 * np.exp(-t * 3) + 200) / SR); y = np.empty(n); acc = 0.0
    for i in range(n): acc = acc * a[i] + noise[i] * (1 - a[i]); y[i] = acc
    sub = np.sin(sweep(160, 38, n, 0.7)) * np.exp(-t * 2.5)
    zz = saw(sweep(900, 60, n, 0.8)) * 0.3 * np.exp(-t * 4)
    return norm(y) * np.exp(-t * 3) * 0.8 + sub * 0.9 + zz

def glitch(d=0.6):  # stuttering digital glitch: chopped tones and bit-crushed noise
    n = int(SR * d); x = np.zeros(n); pos = 0
    while pos < n - 200:
        L = int(rng.uniform(0.012, 0.05) * SR); tt = np.arange(min(L, n - pos)) / SR
        f = rng.choice([220, 330, 440, 880, 1760, 2637]); kind = rng.integers(3)
        seg = sq(2 * np.pi * f * tt) if kind == 0 else (np.sign(rng.standard_normal(len(tt))) * 0.6 if kind == 1 else saw(2 * np.pi * f * tt))
        x[pos:pos + len(tt)] = seg * rng.uniform(0.4, 1); pos += len(tt) + int(rng.uniform(0, 0.012) * SR)
    x = np.round(x * 6) / 6
    return x * env(n, 0.002, 0.15)

def crash(d=2.0):  # system crash: falling detuned saws, static, a low boom
    n = int(SR * d); t = np.arange(n) / SR
    fall = sum(saw(sweep(f, f * 0.12, n, 0.6)) for f in (440, 446, 660)) / 3
    static = np.sign(rng.standard_normal(n)) * (rng.random(n) < 0.3) * 0.3 * np.exp(-t * 1.2)
    boom = np.sin(sweep(90, 30, n, 0.5)) * np.exp(-t * 1.8)
    return lp(fall, 3000) * np.exp(-t * 1.1) * 0.8 + static + boom

def wire(d=0.8):  # electric whoosh up the wire: filtered noise sweep with a buzz
    n = int(SR * d); t = np.arange(n) / SR
    noise = rng.standard_normal(n); fc = 300 + 5000 * np.sin(np.pi * t / d) ** 2
    a = np.exp(-2 * np.pi * fc / SR); y = np.empty(n); acc = 0.0
    for i in range(n): acc = acc * a[i] + noise[i] * (1 - a[i]); y[i] = acc
    buzz = sq(sweep(120, 240, n, 1), 0.2) * 0.15
    return hp(norm(y) * 0.8 + lp(buzz, 2000), 150) * np.sin(np.pi * t / d) ** 0.6

for name, fn in [('boot', boot), ('zap', zap), ('lock', lock), ('release', release), ('glitch', glitch), ('crash', crash), ('wire', wire)]:
    save(name, fn()); print(name)
