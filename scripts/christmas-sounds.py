"""Sizzle's Christmas sounds (public/christmas/), synthesised from scratch: no samples.

Run from the repo root:  python3 scripts/christmas-sounds.py
Needs numpy and ffmpeg (with libmp3lame). Writes the four mp3s the app plays from
24 to 26 December, under the same names as the everyday set in public/.

Chosen with the owner (2026-12): clean, icy instruments only. Glockenspiel and
handbells, in D major like the everyday sounds, all in one shared room. Synthesised
sleigh bells were tried and dropped: they clattered. Every note rings out fully (a
note cut short sounds like its reverb being chopped off), and each sound is matched to
the loudness of the everyday sound it stands in for. Jingle Bells was tried for the
finish; We Wish You a Merry Christmas (public domain) won, ending on the twinkle alone.
"""

import os
import subprocess
import sys
import tempfile
import wave

import numpy as np

SR = 48000
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'christmas')
rng = np.random.default_rng()  # reseeded per sound (see render), so each is reproducible on its own


def hz(note: str) -> float:
    names = {'C': 0, 'C#': 1, 'D': 2, 'D#': 3, 'E': 4, 'F': 5, 'F#': 6, 'G': 7, 'G#': 8, 'A': 9, 'A#': 10, 'B': 11}
    name, octave = note[:-1], int(note[-1])
    return 440.0 * 2 ** ((names[name] + 12 * (octave + 1) - 69) / 12)


def partials(f0: float, spec, attack=0.002) -> np.ndarray:
    """spec: (ratio, amplitude, decay seconds) per partial. Rings until the slowest is at -60 dB."""
    x = np.arange(int(max(d for _, _, d in spec) * 6.9 * SR)) / SR
    out = np.zeros_like(x)
    for ratio, amp, decay in spec:
        f = f0 * ratio
        if f > SR / 2 - 1000:
            continue
        out += amp * np.sin(2 * np.pi * f * x + rng.uniform(0, 2 * np.pi)) * np.exp(-x / decay)
    return out * np.minimum(1, x / attack)  # no click


def glock(note: str, bright=1.0, ring=0.55) -> np.ndarray:
    """A glockenspiel bar: the free bar's inharmonic overtones, which die away fast."""
    return partials(hz(note), [(1, 1.0, ring), (2.76, 0.35 * bright, 0.12), (5.40, 0.15 * bright, 0.05), (8.93, 0.06 * bright, 0.03)])


def handbell(note: str) -> np.ndarray:
    """An English handbell: tuned with a strong twelfth (3x), a little hum below."""
    return partials(hz(note), [(0.5, 0.08, 0.9), (1, 1.0, 0.9), (2.0, 0.18, 0.4), (3.0, 0.45, 0.35), (4.2, 0.1, 0.12), (5.4, 0.06, 0.08)], attack=0.003)


def place(track: np.ndarray, clip: np.ndarray, at: float, gain=1.0) -> np.ndarray:
    start = int(at * SR)
    if start + len(clip) > len(track):
        track = np.pad(track, (0, start + len(clip) - len(track)))
    track[start : start + len(clip)] += gain * clip
    return track


def twinkle(notes=('D7', 'F#7', 'A7'), gap=0.045, level=0.25) -> np.ndarray:
    """A quick, quiet, icy run of tiny high glockenspiel notes, ringing as long as a handbell."""
    x = np.zeros(1)
    for i, n in enumerate(notes):
        x = place(x, glock(n, bright=0.4, ring=0.9), i * gap, level * (0.7 + 0.3 * i / max(1, len(notes) - 1)))
    return x


def room(mono: np.ndarray, wet=0.2, length=1.4) -> np.ndarray:
    """The one room every sound plays in: a different decaying-noise impulse per ear."""
    n = int(length * SR)
    decay = np.exp(-np.arange(n) / SR / (length / 5))
    ears = []
    for _ in range(2):
        ir = rng.normal(0, 1, n) * decay
        ir[: int(0.012 * SR)] = 0  # a little pre-delay
        ir /= np.sqrt(np.sum(ir**2))
        size = len(mono) + n
        wet_signal = np.fft.irfft(np.fft.rfft(mono, size) * np.fft.rfft(ir, size), size)
        ears.append(np.pad(mono, (0, n)) + wet * wet_signal)
    return np.stack(ears, axis=1)


# --- The sounds: each is a dry track, then the room ------------------------------------------


def beep() -> np.ndarray:
    # Button feedback: a single soft glockenspiel hit, fading quicker since it's heard on every tap.
    return glock('D6', bright=0.6, ring=0.25)


def start() -> np.ndarray:
    # Something began: a quick rising D-major sparkle, a twinkle above the top note.
    x = np.zeros(1)
    for i, n in enumerate(['D5', 'F#5', 'A5', 'D6']):
        x = place(x, glock(n, bright=0.8), i * 0.075, 0.8 if i < 3 else 1.0)
    return place(x, twinkle(), 0.3)


def complete() -> np.ndarray:
    # Once per finish: "We wish you a merry Christmas" on glockenspiel; its last note is the twinkle alone.
    beat = 0.24
    tune = [('A4', 1), ('D5', 1), ('D5', 0.5), ('E5', 0.5), ('D5', 0.5), ('C#5', 0.5), ('B4', 1), ('B4', 1)]
    x = np.zeros(1)
    at = 0.0
    for note, beats in tune:
        x = place(x, glock(note), at, 0.8)
        at += beats * beat
    return place(x, twinkle(('D7', 'F#7', 'A7', 'D8')), at, 2.4)


def notify() -> np.ndarray:
    # A flip or a dish due, then every 15 s while anything waits: two handbell strokes, A up to D.
    x = handbell('A5') * 0.9
    return place(x, handbell('D6'), 0.3, 1.0)


# file name, sound, (mean loudness in dB of the everyday sound, over the seconds it lasts)
SOUNDS = [
    ('Beep', beep, (-20.3, 0.79)),
    ('Timer Start', start, (-21.4, 2.16)),
    ('Timer Complete', complete, (-17.6, 2.18)),
    ('Notify', notify, (-21.8, 2.06)),
]


def render(seed: int, sound, loudness) -> np.ndarray:
    global rng
    rng = np.random.default_rng(seed)
    x = room(sound())
    # trim true silence, fade the very end, peak at -3 dB like the everyday set...
    level = np.max(np.abs(x), axis=1)
    x = x[: np.nonzero(level > 1e-3 * np.max(level))[0][-1] + 1].copy()
    fade = min(len(x), int(0.15 * SR))
    x[-fade:] *= np.linspace(1, 0, fade)[:, None]
    x = x / np.max(np.abs(x)) * 10 ** (-3 / 20)
    # ...then no louder than the sound it replaces, measured over the same span (a long quiet ring-out mustn't count)
    db, span = loudness
    mean_db = 10 * np.log10(np.mean(x[: int(span * SR)] ** 2))
    return x * 10 ** (min(0, db - mean_db) / 20)


def save_mp3(stereo: np.ndarray, path: str) -> None:
    with tempfile.NamedTemporaryFile(suffix='.wav') as tmp:
        with wave.open(tmp.name, 'wb') as w:
            w.setnchannels(2)
            w.setsampwidth(2)
            w.setframerate(SR)
            w.writeframes((np.clip(stereo, -1, 1) * 32767).astype('<i2').tobytes())
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', tmp.name, '-c:a', 'libmp3lame', '-b:a', '128k', path], check=True)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for seed, (name, sound, loudness) in enumerate(SOUNDS, start=1):
        save_mp3(render(seed, sound, loudness), os.path.join(OUT, f'{name}.mp3'))
        print(f'public/christmas/{name}.mp3', file=sys.stderr)
