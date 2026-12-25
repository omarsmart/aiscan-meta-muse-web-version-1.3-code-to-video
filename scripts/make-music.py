import json, os, subprocess, wave
import numpy as np

DUR = 163.0
SCENE_FRAMES = [0, 120, 270, 390, 630, 750, 900, 1050, 1170, 1290, 1410, 1560,
                1710, 1830, 2010, 2130, 2250, 2370, 2490, 2610, 2730, 2850,
                2970, 3090, 3210, 3390, 3510, 3630, 3750, 3960, 4080, 4290,
                4410, 4560, 4710]

def synth(path):
    sr = 44100; n = int(sr * DUR); x = np.zeros(n, dtype=np.float64)
    chords = [[110.0, 164.81, 261.63, 329.63],
              [87.31, 174.61, 261.63, 349.23],
              [130.81, 196.0, 329.63, 392.0],
              [98.0, 196.0, 293.66, 392.0]]
    beat = 60 / 112.0; bar = beat * 4
    tt = np.arange(n) / sr
    for b in range(int(DUR / bar) + 1):
        ch = chords[b % 4]; t0 = b * bar
        i0, i1 = int(t0 * sr), min(n, int((t0 + bar) * sr))
        if i0 >= n: break
        seg_t = tt[i0:i1] - t0
        env = np.minimum(1, seg_t / .4) * np.exp(-seg_t / 3.2)
        for f in ch:
            x[i0:i1] += .045 * env * (np.sin(2 * np.pi * f * seg_t) +
                                      .35 * np.sin(2 * np.pi * f * 2 * seg_t))
        for e in range(8):
            s0 = int((t0 + e * beat / 2) * sr); s1 = min(n, s0 + int(beat * .42 * sr))
            if s0 >= n: break
            st = np.arange(s1 - s0) / sr
            x[s0:s1] += .16 * np.exp(-st * 7) * np.sin(2 * np.pi * ch[0] * st)
        scale = [ch[1] * 2, ch[2] * 2, ch[3] * 2, ch[2] * 4]
        for e in range(16):
            s0 = int((t0 + e * beat / 4) * sr); s1 = min(n, s0 + int(beat * .22 * sr))
            if s0 >= n: break
            st = np.arange(s1 - s0) / sr; f = scale[(e + b) % 4]
            x[s0:s1] += .05 * np.exp(-st * 16) * (np.sin(2 * np.pi * f * st) +
                                                  .3 * np.sin(2 * np.pi * f * 3 * st))
    rng = np.random.default_rng(7)
    for k in range(int(DUR / beat) + 1):
        s0 = int(k * beat * sr); s1 = min(n, s0 + int(.16 * sr))
        st = np.arange(s1 - s0) / sr
        x[s0:s1] += .5 * np.exp(-st * 22) * np.sin(2 * np.pi * (52 + 70 * np.exp(-st * 30)) * st)
        h0 = int((k * beat + beat / 2) * sr); h1 = min(n, h0 + int(.05 * sr))
        if h0 < n:
            noise = rng.standard_normal(h1 - h0)
            x[h0:h1] += .06 * np.exp(-np.arange(h1 - h0) / sr * 90) * np.diff(
                np.concatenate(([0], noise)))
    for frame in SCENE_FRAMES[1:]:
        start = frame / 30.0
        s0 = int(start * sr); s1 = min(n, s0 + int(.45 * sr))
        noise = rng.standard_normal(s1 - s0)
        env = np.sin(np.pi * np.arange(s1 - s0) / max(1, s1 - s0)) ** 2
        x[s0:s1] += .035 * env * np.convolve(noise, np.ones(24) / 24, mode="same")
    for t0, f in [(146.6, 880), (146.85, 1174.66), (156.6, 659.25), (156.9, 987.77)]:
        s0 = int(t0 * sr); s1 = min(n, s0 + int(.9 * sr)); st = tt[s0:s1] - t0
        x[s0:s1] += .09 * np.exp(-st * 4) * np.sin(2 * np.pi * f * st)
    x *= np.minimum(1, tt / .5) * np.minimum(1, np.maximum(0, (DUR - tt) / 1.6))
    x = np.tanh(x * 1.15); x /= max(.001, np.max(np.abs(x))); x *= .88
    with open("public/voice/segments.json") as fh:
        segs = json.load(fh)
    gain = np.ones(n)
    for s in segs:
        gain[int(s["from"] / 30 * sr):int(s["endFrame"] / 30 * sr)] = .32
    kernel = np.ones(int(.3 * sr)); kernel /= kernel.sum()
    pad = int(.15 * sr)
    gain = np.convolve(np.pad(gain, pad, mode="edge"), kernel, mode="valid")[:n]
    x *= gain * .32
    print("peak", round(float(np.max(np.abs(x))), 3),
          "rms", round(float(np.sqrt(np.mean(x ** 2))), 4))
    pcm = (x * 32767).astype("<i2")
    with wave.open(path, "wb") as wf:
        wf.setnchannels(1); wf.setsampwidth(2); wf.setframerate(sr)
        wf.writeframes(pcm.tobytes())

os.makedirs("out", exist_ok=True)
synth("out/music-bed.wav")
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", "out/music-bed.wav",
                "-codec:a", "libmp3lame", "-b:a", "192k", "public/music-bed.mp3"],
               check=True)
print("music bed done")
