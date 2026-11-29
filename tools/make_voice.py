#!/usr/bin/env python3
"""Генерирует «бла-бла» голос президента: короткие фразы-бормотания без слов.

Нужны mbrola + голос us2 (apt install mbrola mbrola-us2), sox и ffmpeg.
Результат: audio/*.mp3 и audio/voice.json (длительность и окна слогов для
синхронизации рта). Запуск: python3 tools/make_voice.py
"""
import json
import os
import random
import subprocess
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'audio')
VOICE = os.environ.get('MBROLA_VOICE', '/usr/share/mbrola/us2/us2')
SPEED = 1.06  # чуть быстрее и выше: карикатурнее, но голос остаётся мужским

ONSETS = [('b l', 7), ('b', 3), ('m', 2), ('w', 1), ('b r', 1), ('d', 1), ('n', 1)]
VOWELS = [('A', 6), ('V', 4), ('O', 3), ('{', 1), ('u', 1), ('aU', 1), ('@U', 1)]
CODAS = [('', 10), ('b', 1), ('m', 1), ('h', 1)]

MOODS = {
    # f0 — опорный тон, rng — размах мелодии, syl — длина слога, мс
    'calm':    dict(f0=104, rng=.22, syl=(165, 205), contour='orator'),
    'pleased': dict(f0=116, rng=.30, syl=(145, 175), contour='bouncy'),
    'uneasy':  dict(f0=114, rng=.16, syl=(150, 180), contour='wobble'),
    'nervous': dict(f0=132, rng=.24, syl=(118, 140), contour='rise'),
    'shock':   dict(f0=158, rng=.34, syl=(98, 122), contour='peaks'),
    'joy':     dict(f0=126, rng=.40, syl=(125, 150), contour='bouncy'),
}
LENGTHS = [4, 6, 8, 11, 14]


def pick(rng, items):
    tot = sum(w for _, w in items)
    x = rng.uniform(0, tot)
    for v, w in items:
        x -= w
        if x <= 0:
            return v
    return items[-1][0]


def contour(kind, u, k, rng):
    if kind == 'orator':      # торжественно: вверх на первых слогах, потом вниз
        return 1.12 - 0.3 * u + (0.1 if k % 3 == 0 else 0)
    if kind == 'bouncy':
        return 1.0 + (0.16 if k % 2 == 0 else -0.08) - 0.1 * u
    if kind == 'wobble':
        return 1.0 + rng.uniform(-0.12, 0.12) - 0.08 * u
    if kind == 'rise':
        return 0.94 + 0.26 * u + rng.uniform(-0.05, 0.05)
    return 1.0 + (0.32 if rng.random() < 0.35 else rng.uniform(-0.1, 0.12))   # peaks


def phrase(mood, n, seed):
    p = MOODS[mood]
    rng = random.Random(seed)
    lines, syl, t = ['_ 60'], [], 60
    groups, left = [], n
    while left > 0:
        g = min(left, rng.choice([2, 2, 3, 3, 4]))
        groups.append(g)
        left -= g
    k = 0
    for gi, g in enumerate(groups):
        for j in range(g):
            u = k / max(1, n - 1)
            dur = rng.uniform(*p['syl'])
            stress = j == 0
            onset = pick(rng, ONSETS).split()
            vowel = pick(rng, VOWELS)
            coda = pick(rng, CODAS) if j == g - 1 else ''
            cons = 48 if mood not in ('nervous', 'shock') else 38
            for c in onset:
                lines.append(f'{c} {cons}')
                t += cons
            vdur = max(60, dur - cons * len(onset) - (40 if coda else 0))
            if stress:
                vdur *= 1.18
            f = p['f0'] * contour(p['contour'], u, k, rng) * (1.06 if stress else 1.0)
            f *= 1 + rng.uniform(-0.03, 0.03)
            fa, fb = f * (1 + p['rng'] * 0.25), f * (1 - p['rng'] * 0.35)
            if p['contour'] == 'rise' and gi == len(groups) - 1 and j == g - 1:
                fb = f * (1 + p['rng'])           # вопросительно-панически вверх
            lines.append(f'{vowel} {int(vdur)} 0 {fa:.0f} 45 {f:.0f} 100 {fb:.0f}')
            syl.append([t / 1000, (t + vdur) / 1000])
            t += vdur
            if coda:
                lines.append(f'{coda} 40')
                t += 40
            k += 1
        if gi < len(groups) - 1:
            gap = rng.randint(70, 150) if mood in ('calm', 'pleased', 'uneasy') else rng.randint(35, 80)
            lines.append(f'_ {gap}')
            t += gap
    lines.append('_ 120')
    return '\n'.join(lines) + '\n', syl


def render(pho, path):
    with tempfile.TemporaryDirectory() as d:
        src, raw = os.path.join(d, 'a.pho'), os.path.join(d, 'a.wav')
        mix = os.path.join(d, 'b.wav')
        open(src, 'w').write(pho)
        subprocess.run(['mbrola', '-e', VOICE, src, raw], check=True, capture_output=True)
        subprocess.run(['sox', raw, mix, 'speed', str(SPEED), 'highpass', '70', 'lowpass', '7200',
                        'bass', '+3', '120', 'treble', '-2', '4500',
                        'compand', '0.01,0.18', '-60,-60,-36,-20,-12,-9,0,-5', '-4', '-90', '0.05',
                        'reverb', '14', '50', '35', '100', '0', '0',
                        'gain', '-n', '-1.5'], check=True, capture_output=True)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', mix, '-ac', '1', '-ar', '22050',
                        '-b:a', '48k', path], check=True)
        out = subprocess.run(['soxi', '-D', mix], capture_output=True, text=True, check=True)
        return float(out.stdout)


def laugh(n, seed):
    rng = random.Random(seed)
    lines, syl, t = ['_ 40'], [], 40
    for k in range(n):
        f = 190 - 70 * k / max(1, n - 1) + rng.uniform(-8, 8)
        h = rng.randint(45, 60)
        lines.append(f'h {h}')
        t += h
        v = rng.randint(95, 125) if k < n - 1 else 190
        lines.append(f'A {v} 0 {f * 1.08:.0f} 100 {f * 0.9:.0f}')
        syl.append([t / 1000, (t + v) / 1000])
        t += v
        if k % 3 == 2:
            lines.append('_ 60')
            t += 60
    lines.append('_ 140')
    return '\n'.join(lines) + '\n', syl


def main():
    os.makedirs(OUT, exist_ok=True)
    clips = []
    for i, n in enumerate((4, 6, 8)):
        pho, syl = laugh(n, 100 + i)
        name = f'laugh-{n}.mp3'
        dur = render(pho, os.path.join(OUT, name))
        clips.append({'mood': 'laugh', 'n': n, 'file': 'audio/' + name, 'dur': round(dur, 3),
                      'syl': [[round(a / SPEED, 3), round(b / SPEED, 3)] for a, b in syl]})
        print(name, round(dur, 2), 's')
    seed = 7
    for mood in MOODS:
        for n in LENGTHS:
            seed += 1
            pho, syl = phrase(mood, n, seed)
            name = f'{mood}-{n}.mp3'
            dur = render(pho, os.path.join(OUT, name))
            clips.append({'mood': mood, 'n': n, 'file': 'audio/' + name, 'dur': round(dur, 3),
                          'syl': [[round(a / SPEED, 3), round(b / SPEED, 3)] for a, b in syl]})
            print(name, round(dur, 2), 's')
    with open(os.path.join(OUT, 'voice.json'), 'w') as f:
        json.dump({'clips': clips}, f, separators=(',', ':'))


if __name__ == '__main__':
    main()
