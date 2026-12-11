# Offline sound design for Music Stage (numpy + ffmpeg): guitar riff, crowd cheer, amp lock,
# wah-wah, drum roll, crash cymbal. All synthesized (no recordings). Writes small mono MP3s here.
import numpy as np, wave, subprocess
SR = 44100
rng = np.random.default_rng(23)
def lp(x, f):
    f = np.broadcast_to(np.asarray(f, float), x.shape); a = np.exp(-2 * np.pi * f / SR); y = np.empty_like(x); acc = 0.0
    for i in range(len(x)): acc = acc * a[i] + x[i] * (1 - a[i]); y[i] = acc
    return y
def hp(x, f): return x - lp(x, f)
def bp(x, f, q=1.0): return hp(lp(x, f * (1 + 0.5 / q)), f / (1 + 0.5 / q))
def norm(x, p=0.9): return x / (np.max(np.abs(x)) + 1e-9) * p
def saw(ph): return 2 * (ph / (2 * np.pi) % 1) - 1
def save(name, x, drive=1.6):
    x = norm(np.tanh(norm(x) * drive)); d = (x * 32767).astype(np.int16)
    with wave.open(name + '.wav', 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(d.tobytes())
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', name + '.wav', '-ac', '1', '-b:a', '80k', name + '.mp3'], check=True)
    subprocess.run(['rm', name + '.wav'])

def pluck(f, d, bright=3000, dist=4.0):
    """Karplus-Strong string through a little overdrive (electric guitar)."""
    n = int(SR * d); P = max(2, int(SR / f)); buf = rng.uniform(-1, 1, P); out = np.empty(n)
    for i in range(n):
        out[i] = buf[i % P]; buf[i % P] = 0.5 * (buf[i % P] + buf[(i + 1) % P]) * 0.996
    return np.tanh(lp(out, bright) * dist)

def riff():  # power-chord riff: E5 - G5 - A5 (palm-muted chugs, then a ringing chord)
    seq = [(82.4, 0.12), (82.4, 0.12), (98.0, 0.16), (110.0, 0.5)]
    parts = []
    for f, d in seq:
        x = pluck(f, d, 2200) + pluck(f * 1.5, d, 2200) * 0.8 + pluck(f * 2, d, 2600) * 0.5
        t = np.arange(len(x)) / SR; x *= np.exp(-t * (2 if d > 0.3 else 14))
        parts.append(x)
    return np.concatenate(parts)

def crowd(d=2.2):  # crowd cheer: many voices (formant-filtered noise) swelling, with claps and whistles
    n = int(SR * d); t = np.arange(n) / SR
    x = np.zeros(n)
    for f in [500, 900, 1400, 2400]:
        x += bp(rng.standard_normal(n), f * (1 + 0.04 * np.sin(2 * np.pi * rng.uniform(2, 5) * t)), 2) * rng.uniform(0.6, 1)
    swell = np.clip(t / 0.35, 0, 1) * np.clip((d - t) / 0.9, 0, 1)
    claps = np.zeros(n)
    for _ in range(90):
        i = int(rng.uniform(0.1, d - 0.2) * SR); L = 900
        claps[i:i + L] += bp(rng.standard_normal(L), 1800, 1.5) * np.exp(-np.arange(L) / 120)
    wh = np.zeros(n)
    for at in [0.3, 0.9]:
        i = int(at * SR); L = int(0.45 * SR); tt = np.arange(L) / SR
        f = 1800 + 900 * np.sin(np.pi * tt / 0.45)
        wh[i:i + L] += np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * tt / 0.45) * 0.25
    return (norm(x) * 0.8 + norm(claps) * 0.5 + wh) * swell

def lock(d=0.8):  # an amp switching on: a click, the hum, and a low E power chord swelling in
    n = int(SR * d); t = np.arange(n) / SR
    click = np.zeros(n); click[:600] = rng.standard_normal(600) * np.exp(-np.arange(600) / 50)
    hum = (np.sin(2 * np.pi * 60 * t) + 0.5 * np.sin(2 * np.pi * 120 * t)) * 0.25 * np.clip(t / 0.1, 0, 1)
    ch = pluck(82.4, d - 0.15, 1800) + pluck(123.5, d - 0.15, 1800) * 0.7
    ch = np.concatenate([np.zeros(int(0.15 * SR)), ch])[:n] * np.clip((t - 0.15) / 0.15, 0, 1)
    return click * 0.9 + hum + ch * 0.8

def wah(d=0.9):  # wah-wah: a guitar note through a sweeping band-pass (two "wah"s)
    n = int(SR * d); t = np.arange(n) / SR
    x = pluck(146.8, d, 5000, 6) + pluck(220, d, 5000, 6) * 0.6
    sweep = 450 + 1700 * (0.5 - 0.5 * np.cos(2 * np.pi * t / 0.45))
    y = np.zeros(n)
    # time-varying band-pass via a resonant two-pole filter
    y1 = y2 = 0.0
    for i in range(n):
        w = 2 * np.pi * sweep[i] / SR; r = 0.97
        y0 = x[i] * (1 - r) + 2 * r * np.cos(w) * y1 - r * r * y2
        y[i] = y0; y2 = y1; y1 = y0
    return y * np.clip((d - t) / 0.2, 0, 1)

def drumroll(d=0.9):  # snare roll into a kick + crash
    n = int(SR * d); x = np.zeros(n); k = 0
    for i in range(0, int((d - 0.25) * SR), int(SR * 0.035)):
        L = 2200; v = 0.35 + 0.65 * i / (d * SR)
        x[i:i + L] += bp(rng.standard_normal(L), 2000, 0.8)[:len(x[i:i + L])] * np.exp(-np.arange(L) / 300)[:len(x[i:i + L])] * v
    i = int((d - 0.25) * SR); L = n - i; tt = np.arange(L) / SR
    x[i:] += np.sin(2 * np.pi * np.cumsum(150 * np.exp(-tt * 18) + 45) / SR) * np.exp(-tt * 9) * 1.4
    x[i:] += hp(rng.standard_normal(L), 5000) * np.exp(-tt * 5) * 0.5
    return x

def cymbal(d=1.2):  # crash cymbal: metallic noise (inharmonic partials + high-passed noise)
    n = int(SR * d); t = np.arange(n) / SR
    m = sum(np.sign(np.sin(2 * np.pi * f * t)) for f in [205.3, 304.4, 369.6, 522.7, 540.0, 800.0])
    x = hp(m * 0.3 + rng.standard_normal(n), 3000) * np.exp(-t * 3.2)
    return x * np.clip(t / 0.002, 0, 1)

save('riff', riff()); save('crowd', crowd(), 1.2); save('lock', lock()); save('wah', wah())
save('drumroll', drumroll()); save('cymbal', cymbal(), 1.2)
