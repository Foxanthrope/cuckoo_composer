#!/usr/bin/env python3
"""Makes Cuckoo Composer's sounds: raw PCM, mono, 16-bit little-endian, 44100 Hz (the BUSY Bar's .snd).

python3 tools/make_sounds.py src/sounds

- n<midi>.snd: one music-box note, C3 (48) to C6 (84). A bright tine: a few partials that are not quite harmonic
  (like a steel comb's), a quick "pling" and a soft ring.
- cuckoo.snd: the cuckoo's call, two soft wooden-flute notes falling a major third (C5 then G#4).
Equal temperament, A4 = 440 Hz.
"""
import os
import sys

import numpy as np

SR = 44100


def hz(midi: float) -> float:
    return 440.0 * 2 ** ((midi - 69) / 12)


def tine(f: float, dur: float) -> np.ndarray:
    t = np.arange(int(SR * dur)) / SR
    sig = np.zeros_like(t)
    # a steel tine's partials: ratios of a free bar, softened, each fading faster than the last
    for ratio, amp, decay in [(1.0, 1.0, 2.2), (2.0, 0.28, 3.5), (3.01, 0.12, 6.0), (5.4, 0.10, 11.0), (8.9, 0.05, 18.0)]:
        fk = f * ratio
        if fk > 14000:
            continue
        sig += amp * np.sin(2 * np.pi * fk * t) * np.exp(-t * decay * (1 + f / 2000))
    attack = np.minimum(1, t / 0.003)
    release = np.minimum(1, (dur - t) / 0.08)
    return sig * attack * release


def flute(f: float, dur: float) -> np.ndarray:
    t = np.arange(int(SR * dur)) / SR
    vib = 1 + 0.004 * np.sin(2 * np.pi * 5.5 * t)
    phase = 2 * np.pi * np.cumsum(f * vib) / SR
    sig = np.sin(phase) + 0.18 * np.sin(2 * phase) + 0.05 * np.sin(3 * phase)
    breath = np.random.default_rng(7).normal(0, 0.015, len(t))
    env = np.minimum(1, t / 0.035) * np.minimum(1, (dur - t) / 0.07)
    return (sig + breath) * env


def save(path: str, sig: np.ndarray, peak: float = 0.7) -> None:
    sig = sig / np.max(np.abs(sig)) * peak
    (np.clip(sig, -1, 1) * 32767).astype("<i2").tofile(path)


def main(out: str) -> None:
    os.makedirs(out, exist_ok=True)
    for name in os.listdir(out):
        if name.endswith(".snd"):
            os.remove(os.path.join(out, name))
    for midi in range(48, 85):
        save(f"{out}/n{midi}.snd", tine(hz(midi), 0.9))
    gap = np.zeros(int(SR * 0.05))
    call = np.concatenate([flute(hz(72), 0.27), gap, flute(hz(68), 0.42)])
    save(f"{out}/cuckoo.snd", call, 0.6)


if __name__ == "__main__":
    main(sys.argv[1])
