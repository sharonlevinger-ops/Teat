# Offline sound design for Dragon & Castle (numpy only): dragon roar, chain + creak, wood thud,
# stone rumble, coin shower. Writes WAVs; ffmpeg turns them into small mono MP3s.
import numpy as np, wave, subprocess, sys
SR = 44100
rng = np.random.default_rng(7)
def biquad(x, kind, f, q=0.7):
    w = 2 * np.pi * f / SR; a = np.sin(w) / (2 * q); c = np.cos(w)
    if kind == 'lp': b = [(1 - c) / 2, 1 - c, (1 - c) / 2]
    elif kind == 'hp': b = [(1 + c) / 2, -(1 + c), (1 + c) / 2]
    else: b = [a, 0, -a]  # band
    A = [1 + a, -2 * c, 1 - a]; b = [v / A[0] for v in b]; a1, a2 = A[1] / A[0], A[2] / A[0]
    y = np.zeros_like(x); x1 = x2 = y1 = y2 = 0.0
    for i, v in enumerate(x):
        o = b[0] * v + b[1] * x1 + b[2] * x2 - a1 * y1 - a2 * y2
        x2, x1, y2, y1 = x1, v, y1, o; y[i] = o
    return y
def env(n, a, r):  # attack / release in samples
    e = np.ones(n); a = max(1, a); e[:a] = np.linspace(0, 1, a); e[-r:] *= np.linspace(1, 0, r) ** 2; return e
def norm(x, peak=0.9): return x / (np.max(np.abs(x)) + 1e-9) * peak
def save(name, x):
    x = norm(x); d = (x * 32767).astype(np.int16)
    with wave.open(name + '.wav', 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(d.tobytes())
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', name + '.wav', '-ac', '1', '-b:a', '80k', name + '.mp3'], check=True)

def roar(dur=1.7):
    n = int(SR * dur); t = np.arange(n) / SR
    # pitch: rises, holds, falls; jittery like a throat
    p = 68 + 55 * np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 0.7
    p *= 1 + 0.04 * biquad(rng.standard_normal(n), 'lp', 12)
    ph = 2 * np.pi * np.cumsum(p) / SR
    saw = sum(np.sin(k * ph) / k for k in range(1, 28))          # rich buzz
    rough = 1 + 0.9 * biquad(rng.standard_normal(n), 'lp', 60)    # growl (amplitude roughness)
    v = saw * rough
    # vocal tract: two formants that open and close
    f = biquad(v, 'band', 420, 1.6) * 1.0 + biquad(v, 'band', 900, 2.2) * 0.8 + biquad(v, 'band', 2300, 3) * 0.35
    breath = biquad(rng.standard_normal(n), 'band', 1500, 0.6) * 0.5
    e = np.minimum(1, t / 0.12) * np.clip((dur - t) / 0.7, 0, 1) ** 1.5
    return biquad((f + breath) * e, 'hp', 45)

def clink(n_total, at, f0):
    out = np.zeros(n_total); L = int(SR * 0.09); t = np.arange(L) / SR
    s = sum(np.sin(2 * np.pi * f0 * r * t + rng.random() * 6) * np.exp(-t * d) * g for r, d, g in [(1, 45, 1), (2.31, 60, .6), (3.87, 80, .4), (5.5, 110, .25)])
    i = int(at * SR); out[i:i + L] += s[:max(0, min(L, n_total - i))]; return out

def chain(dur=1.0):
    n = int(SR * dur); x = np.zeros(n); t = 0.02
    while t < dur - 0.1:
        x += clink(n, t, rng.uniform(1800, 3200)) * rng.uniform(.4, 1); t += rng.uniform(0.025, 0.07)
    # wooden creak: stick-slip pulses through a body resonance
    tt = np.arange(n) / SR; rate = 38 + 30 * np.sin(np.pi * tt / dur) + 8 * np.sin(tt * 9)
    ph = np.cumsum(rate) / SR; pulses = (np.diff(np.floor(ph), prepend=0) > 0).astype(float) * (0.6 + 0.4 * rng.random(n))
    creak = norm(biquad(biquad(pulses, 'band', 520, 4), 'band', 980, 3), 0.8)
    return (norm(x, 0.6) + creak * np.clip(1.2 - tt / dur, 0, 1)) * env(n, 200, 4000)

def thud(dur=0.6):
    n = int(SR * dur); t = np.arange(n) / SR
    body = np.tanh(2.5 * np.sin(2 * np.pi * (150 * t - 50 * t * t))) * np.exp(-t * 11) * 0.7   # saturated: audible on a phone speaker
    wood = (np.sin(2 * np.pi * 218 * t) * 1.0 + np.sin(2 * np.pi * 431 * t) * 0.35 + np.sin(2 * np.pi * 690 * t) * 0.2) * np.exp(-t * 22)
    knock = biquad(rng.standard_normal(n), 'lp', 900) * np.exp(-t * 60) * 0.8
    return body + wood + knock

def rumble(dur=1.5):
    n = int(SR * dur); t = np.arange(n) / SR
    wn = rng.standard_normal(n)
    grind = biquad(biquad(wn, 'band', 230, 0.9), 'band', 260, 0.9)          # stone grinding, phone-audible
    sub = biquad(biquad(wn, 'lp', 90), 'lp', 90)                            # felt on headphones
    swell = 0.6 + 0.4 * np.sin(2 * np.pi * 3.1 * t + 1) * np.sin(2 * np.pi * 1.3 * t)
    rocks = np.zeros(n)
    for _ in range(30):
        i = int(rng.uniform(0.05, dur - 0.15) * SR); L = int(SR * 0.06); tk = np.arange(L) / SR
        rocks[i:i + L] += biquad(rng.standard_normal(L), 'band', rng.uniform(350, 1100), 2) * np.exp(-tk * 45) * rng.uniform(.6, 1.6)
    e = np.minimum(1, t / 0.2) * np.clip((dur - t) / 0.6, 0, 1)
    return (norm(grind) * swell * 0.8 + norm(sub) * 0.5 + norm(rocks) * 0.55) * e

def coins(dur=1.4):
    n = int(SR * dur); x = np.zeros(n); t = 0.0
    while t < dur - 0.2:
        f = rng.uniform(2300, 4200); L = int(SR * 0.22); tt = np.arange(L) / SR
        s = (np.sin(2 * np.pi * f * tt) + 0.5 * np.sin(2 * np.pi * f * 2.76 * tt) + 0.25 * np.sin(2 * np.pi * f * 5.4 * tt)) * np.exp(-tt * 18)
        i = int(t * SR); x[i:i + L] += s[:max(0, min(L, n - i))] * rng.uniform(.3, 1) * (1 - t / dur)
        t += rng.uniform(0.012, 0.05) * (1 + 2 * t / dur)
    return x * env(n, 50, 8000)

for name, fn in [('roar', roar), ('chain', chain), ('thud', thud), ('rumble', rumble), ('coins', coins)]:
    save(name, fn()); print('ok', name)
