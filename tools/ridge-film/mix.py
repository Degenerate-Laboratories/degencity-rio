"""Mix the authoring takes against the 30 fps Alto da Coruja cut."""
import argparse
import json
import subprocess
import wave
from pathlib import Path

import numpy as np

RATE = 48000
SECONDS = 24.8
ROOT = Path(__file__).resolve().parents[2]
VOICE_BANK = ROOT / "public/sound/campaign"
rng = np.random.default_rng(54381)


def clock(seconds):
    return np.arange(round(seconds * RATE)) / RATE


def noise(seconds, low, high):
    t = clock(seconds)
    f = np.fft.rfftfreq(t.size, 1 / RATE)
    spectrum = np.fft.rfft(rng.normal(0, 1, t.size))
    spectrum *= (1 - np.exp(-((f / low) ** 2))) * np.exp(-((f / high) ** 2))
    samples = np.fft.irfft(spectrum, n=t.size)
    return samples / max(0.001, samples.std())


def envelope(t, attack, release):
    return np.minimum(1, t / attack) * np.exp(-t / release)


def read(path):
    return np.frombuffer(subprocess.check_output([
        "ffmpeg", "-v", "error", "-i", str(path), "-ac", "1", "-ar", str(RATE),
        "-f", "f32le", "pipe:1",
    ]), dtype="<f4").astype(float)


def normalized(samples, peak):
    return samples * peak / max(.001, np.max(np.abs(samples)))


def trim(samples, start=0, stop=None):
    part = samples[round(start * RATE):None if stop is None else round(stop * RATE)].copy()
    fade = min(len(part) // 2, round(.018 * RATE))
    part[:fade] *= np.linspace(0, 1, fade)
    part[-fade:] *= np.linspace(1, 0, fade)
    return part


def record(work):
    mix = np.zeros((round(SECONDS * RATE), 2))
    mouth = {}

    def place(at, samples, pan=0):
        sample = round(at * RATE)
        samples = samples[:len(mix)-sample]
        gains = np.sqrt([(1 - pan) / 2, (1 + pan) / 2])
        mix[sample:sample+len(samples)] += samples[:, None] * gains[None, :]

    def reflect(at, samples, pan=0, room=1):
        place(at, samples, pan)
        for delay, gain, spread in [(.044, .21, -.20), (.081, .12, .24), (.147, .074, -.28), (.214, .039, .28)]:
            place(at + delay, samples * gain * room, min(.9, max(-.9, pan + spread)))

    def bed(start, duration, low, high, gain, fade_in=.30, fade_out=.43):
        t = clock(duration)
        drift = (.90 + .08 * np.sin(t*3.3) + .02 * np.cos(t*11)) * gain
        fades = np.minimum(1, t / fade_in) * np.minimum(1, (duration - t) / fade_out)
        for pan in [-.61, .61]:
            place(start, noise(duration, low, high) * drift * fades, pan)

    def dialogue(name, at, samples, gain, room, pan=0):
        samples = normalized(samples, gain)
        reflect(at, samples, pan, room)
        times = clock(len(samples) / RATE)
        frame = RATE // 30
        levels = [float(np.sqrt(np.mean(samples[i:i+frame]**2))) for i in range(0, len(times), frame)]
        reference = float(np.percentile(levels, 93)) or .01
        lip = [round(min(.85, max(0, value / reference - .07) * .64), 3) for value in levels]
        mouth.setdefault(name, []).append({"at": at, "levels": lip})

    bed(0, 4.76, 65, 465, .024, .08, .5)
    bed(4.77, 14.42, 92, 310, .013)
    bed(19.25, 5.55, 140, 905, .010, .25, .31)
    t = clock(14.36)
    fan = (.0055*np.sin(t*60*2*np.pi)+.004*np.sin(t*120*2*np.pi)) * np.minimum(1,t/.3) * np.minimum(1,(14.36-t)/.53)
    place(4.80, fan, -.16)

    # Staggered concrete steps, the gate hinge and a low clothing drag.
    at = [.26,.53,1.39,1.64,1.88,2.12,2.39,2.65,2.91,3.16,3.44,3.70,3.95,4.21,4.49]
    for i, step in enumerate(at):
        t = clock(.22)
        foot = noise(.22, 70, 920)*.46 + np.sin(2*np.pi*(108-i%3*8)*t)*.56
        reflect(step, foot * envelope(t,.013,.055)*(.143 if i<2 else .104), -.31 if i%2 else .28, .43)
    t = clock(3.66)
    scrape = noise(3.66, 185, 2070) * (.016+.035*np.sin(t*7.3)**2)
    place(1.18, scrape*np.minimum(1,t/.39)*np.minimum(1,(3.66-t)/.51), .09)
    t = clock(.57)
    reflect(3.24, np.sin(2*np.pi*(130*t-19*t*t)) * envelope(t,.1,.14)*.023, -.38, .65)
    t = clock(.33)
    bump = np.sin(2*np.pi*(97*t-71*t*t))*.47+noise(.33,65,930)*.38
    reflect(.74, bump * envelope(t,.006,.068)*.36, .16, .44)

    dialogue("tome",6.15,read(VOICE_BANK/"a5cf1d5a13f3e8fd.ogg"),.48,.65,.055)
    dialogue("tome",15.05,read(VOICE_BANK/"58b449bd86a611cc.ogg"),.47,.68,.055)
    dialogue("leo",21.10,trim(read(work/"hospital.mp3"),.068,2.21),.47,.24,-.10)

    foley = trim(read(work/"workbench.mp3"),0,.16)
    reaction = read(work/"reaction.mp3")
    dialogue("leo",12.19,trim(reaction,0,1.21),.52,.74,-.13)
    dialogue("leo",13.68,trim(reaction,2.18,3.51),.48,.8,-.10)
    for i, impact in enumerate([12.12,13.61]):
        t = clock(.42)
        lower = np.sin(2*np.pi*((118-i*13)*t-45*t*t))*.55 + np.sin(2*np.pi*214*t)*.19
        sharp = noise(.42,240,2800)*.21 + np.sin(2*np.pi*785*t)*.12
        body = lower*envelope(t,.003,.081) + sharp*envelope(t,.002,.027)
        sample = normalized(foley,.45 if i==0 else .33)
        body[:len(sample)] += sample
        reflect(impact,body*.92,.095 if i==0 else -.04)
    t = clock(.13)
    place(11.25,noise(.13,880,2500)*envelope(t,.006,.027)*.038,.17)

    for at in [19.9,21.26,22.62,23.98]:
        t = clock(.10)
        place(at,np.sin(2*np.pi*640*t)*envelope(t,.009,.025)*.027,.50)
    peak = float(np.max(np.abs(mix)))
    mix *= min(1,.89/max(.001,peak))
    print(f"24.8 s stereo mix, sample peak {20*np.log10(np.max(np.abs(mix))):.1f} dBFS")
    with wave.open(str(work/"mix.wav"),"wb") as audio:
        audio.setnchannels(2)
        audio.setsampwidth(2)
        audio.setframerate(RATE)
        audio.writeframes((mix*32767).astype("<i2").tobytes())
    (work/"mouth.json").write_text(json.dumps(mouth))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("work", type=Path)
    parser.add_argument("--audio-only", action="store_true")
    args = parser.parse_args()
    work = args.work
    record(work)
    if not args.audio_only:
        subprocess.run([
            "ffmpeg", "-v", "error", "-y", "-i", work/"picture.mp4", "-i", work/"mix.wav",
            "-c:v", "libx264", "-preset", "slow", "-crf", "23", "-maxrate", "2350k", "-bufsize", "4200k",
            "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart",
            ROOT/"public/film/cutscenes/coruja-capture.mp4",
        ], check=True)


if __name__ == "__main__":
    main()
