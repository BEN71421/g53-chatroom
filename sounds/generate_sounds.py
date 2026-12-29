"""生成 G5-3 聊天室的候选“收到消息”提示音（WAV）并生成试听页面。"""
import base64
import os
import wave

import numpy as np

SR = 44100
HERE = os.path.dirname(os.path.abspath(__file__))


def envelope(n, attack=0.006, decay=10.0, release=0.02):
    t = np.arange(n) / SR
    env = np.exp(-t * decay)
    a = max(1, int(attack * SR))
    env[:a] *= np.linspace(0, 1, a)
    r = max(1, int(release * SR))
    env[-r:] *= np.linspace(1, 0, r)
    return env


def tone(freq, dur, amp=0.35, decay=8.0, attack=0.006, release=0.025,
         harmonics=((1, 1.0),), slide_to=None, vibrato=0.0, vibrato_rate=5.0):
    n = int(SR * dur)
    t = np.arange(n) / SR
    if slide_to is None:
        f = np.full(n, float(freq))
    else:
        f = np.linspace(float(freq), float(slide_to), n)
    if vibrato:
        f = f * (1.0 + vibrato * np.sin(2 * np.pi * vibrato_rate * t))
    phase = 2 * np.pi * np.cumsum(f) / SR
    sig = np.zeros(n)
    for mult, rel in harmonics:
        sig += rel * np.sin(phase * mult)
    return sig * envelope(n, attack, decay, release) * amp


def place(total_dur, parts):
    out = np.zeros(int(SR * total_dur))
    for start, sig, gain in parts:
        i = int(start * SR)
        j = min(len(out), i + len(sig))
        if j > i:
            out[i:j] += sig[:j - i] * gain
    return out


def echo(signal, delay=0.13, gain=0.16, repeats=1):
    total = len(signal) + int(SR * delay * repeats)
    buf = np.zeros(total)
    buf[:len(signal)] = signal
    for k in range(1, repeats + 1):
        i = int(SR * delay * k)
        end = min(len(buf), i + len(signal))
        buf[i:end] += signal[:end - i] * (gain ** k)
    return buf


def save_wav(name, signal, peak=0.86):
    signal = np.asarray(signal, dtype=np.float64)
    m = np.max(np.abs(signal))
    if m > 0:
        signal = signal / m * peak
    pcm = np.int16(np.clip(signal * 32767, -32768, 32767))
    path = os.path.join(HERE, name)
    with wave.open(path, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    return path


# A. 清泉叮咚：两个音，像轻轻的水滴 / 铃声
a = place(0.8, [
    (0.00, tone(987.77, 0.5, amp=0.45, decay=7.5, harmonics=((1, 1), (2, 0.28), (3, 0.10))), 1.0),
    (0.14, tone(1318.51, 0.58, amp=0.40, decay=7.0, harmonics=((1, 1), (2, 0.25), (3, 0.08))), 1.0),
])
a = echo(a, delay=0.13, gain=0.16, repeats=1)

# B. 小铃铛：带一点金属泛音的清脆铃声
b = place(0.9, [
    (0.00, tone(1046.5, 0.85, amp=0.42, decay=6.0, harmonics=((1, 1), (2.0, 0.45), (2.99, 0.22), (4.16, 0.10))), 1.0),
    (0.05, tone(1568.0, 0.55, amp=0.12, decay=8.0, harmonics=((1, 1), (2, 0.20))), 1.0),
])

# C. 气泡啵啵：两个向上滑的短音，轻快可爱
c = place(0.5, [
    (0.00, tone(520, 0.16, amp=0.45, decay=10, attack=0.008, release=0.03, harmonics=((1, 1), (2, 0.15)), slide_to=900), 1.0),
    (0.12, tone(700, 0.20, amp=0.42, decay=9, attack=0.008, release=0.03, harmonics=((1, 1), (2, 0.15)), slide_to=1180), 1.0),
])

# D. 温柔木琴：像木琴轻轻敲两下
d = place(0.85, [
    (0.00, tone(659.25, 0.42, amp=0.50, decay=11, harmonics=((1, 1), (4, 0.28), (10, 0.06))), 1.0),
    (0.13, tone(783.99, 0.58, amp=0.46, decay=10, harmonics=((1, 1), (4, 0.25), (10, 0.05))), 1.0),
])
d = echo(d, delay=0.11, gain=0.13, repeats=1)

# E. 电子叮咚：一高一低，像门铃但更柔和
e = place(0.75, [
    (0.00, tone(1046.5, 0.30, amp=0.38, decay=6.5, harmonics=((1, 1), (3, 0.22), (5, 0.08))), 1.0),
    (0.16, tone(783.99, 0.56, amp=0.42, decay=6.0, harmonics=((1, 1), (3, 0.20), (5, 0.06))), 1.0),
])

# F. 三音小和弦：三个音快速向上，带一点小闪光
f = place(0.95, [
    (0.00, tone(1046.5, 0.40, amp=0.32, decay=8, harmonics=((1, 1), (2, 0.20))), 1.0),
    (0.075, tone(1318.51, 0.45, amp=0.32, decay=8, harmonics=((1, 1), (2, 0.20))), 1.0),
    (0.15, tone(1567.98, 0.75, amp=0.36, decay=6.5, harmonics=((1, 1), (2, 0.25), (3, 0.08))), 1.0),
])
f = echo(f, delay=0.14, gain=0.14, repeats=1)

OPTIONS = [
    ('A', '清泉叮咚', '两个轻轻向上的音，像水滴落在安静的教室里，温柔不吵。', a),
    ('B', '小铃铛', '清脆的铃铛声，带一点点金属泛音，最容易注意到。', b),
    ('C', '气泡啵啵', '两个向上滑的短音，轻快俏皮，很有“新消息来了”的感觉。', c),
    ('D', '温柔木琴', '像木琴敲了两下，暖暖的、不刺耳，适合经常听。', d),
    ('E', '电子叮咚', '一高一低的电子门铃，简单清楚，比较经典。', e),
    ('F', '三音小和弦', '三个音快速向上，带一点闪光感，有活力。', f),
]

wav_files = {}
for letter, name, desc, signal in OPTIONS:
    wav_files[letter] = save_wav(f'option-{letter}.wav', signal)

cards = []
for letter, name, desc, _ in OPTIONS:
    with open(wav_files[letter], 'rb') as fh:
        b64 = base64.b64encode(fh.read()).decode('ascii')
    cards.append(f'''
      <article class="sound-card" data-letter="{letter}">
        <div class="sound-letter">{letter}</div>
        <div class="sound-info">
          <h2>{name}</h2>
          <p>{desc}</p>
        </div>
        <button class="play-btn" type="button" data-letter="{letter}" aria-label="播放 {letter} {name}">▶ 播放</button>
        <audio class="audio-{letter}" preload="none" src="data:audio/wav;base64,{b64}"></audio>
      </article>''')

html = '''<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>G5-3 聊天室 · 收到消息提示音试听</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    min-height: 100vh;
    padding: 34px 18px 46px;
    font-family: "Microsoft YaHei", "PingFang SC", system-ui, sans-serif;
    color: #241c44;
    background: linear-gradient(135deg, #eef1ff 0%, #f6efff 48%, #ecf7ff 100%);
  }
  .wrap { width: min(760px, 100%); margin: 0 auto; }
  header { text-align: center; margin-bottom: 26px; }
  .logo { display: inline-grid; place-items: center; width: 58px; height: 58px; margin-bottom: 12px; border-radius: 20px; font-size: 30px; background: #fff; box-shadow: 0 12px 30px rgba(75,55,150,.14); }
  h1 { font-size: 25px; font-weight: 800; margin-bottom: 8px; }
  .sub { color: #6f6790; font-size: 14px; line-height: 1.8; }
  .sub b { color: #6c5ce7; }
  .list { display: flex; flex-direction: column; gap: 12px; }
  .sound-card {
    display: flex; align-items: center; gap: 14px;
    padding: 16px 18px; border-radius: 22px; background: rgba(255,255,255,.9);
    border: 1px solid rgba(255,255,255,.95);
    box-shadow: 0 10px 30px rgba(75,55,150,.09);
    transition: transform .18s ease, box-shadow .18s ease, border-color .18s ease;
  }
  .sound-card:hover { transform: translateY(-2px); box-shadow: 0 14px 36px rgba(75,55,150,.14); }
  .sound-card.playing { border-color: rgba(108,92,231,.55); box-shadow: 0 0 0 4px rgba(108,92,231,.12), 0 14px 36px rgba(75,55,150,.12); }
  .sound-letter {
    flex: none; width: 44px; height: 44px; display: grid; place-items: center;
    border-radius: 15px; color: #fff; font-size: 20px; font-weight: 800;
    background: linear-gradient(135deg, #6c5ce7, #a66bff);
    box-shadow: 0 8px 18px rgba(108,92,231,.32);
  }
  .sound-info { flex: 1; min-width: 0; }
  .sound-info h2 { font-size: 16px; margin-bottom: 4px; }
  .sound-info p { font-size: 12.5px; line-height: 1.65; color: #7d7696; }
  .play-btn {
    flex: none; padding: 10px 18px; border: none; border-radius: 14px;
    background: linear-gradient(135deg, #6c5ce7, #9b6bff); color: #fff;
    font: inherit; font-size: 14px; font-weight: 700; cursor: pointer;
    box-shadow: 0 8px 18px rgba(108,92,231,.3);
    transition: transform .15s ease, opacity .15s ease, background .15s ease;
  }
  .play-btn:hover { transform: translateY(-1px); }
  .play-btn:active { transform: scale(.97); }
  .play-btn.playing { background: linear-gradient(135deg, #12a56f, #1ec98a); box-shadow: 0 8px 18px rgba(18,165,111,.3); }
  footer { margin-top: 22px; text-align: center; color: #7d7696; font-size: 13px; line-height: 1.8; }
  footer b { color: #6c5ce7; }
  @media (max-width: 520px) {
    body { padding: 22px 12px 34px; }
    .sound-card { flex-wrap: wrap; padding: 14px; }
    .sound-info { flex-basis: calc(100% - 60px); }
    .play-btn { width: 100%; }
    h1 { font-size: 21px; }
  }
</style>
</head>
<body>
  <div class="wrap">
    <header>
      <div class="logo">🔔</div>
      <h1>G5-3 聊天室 · 收到消息提示音</h1>
      <p class="sub">这里有 6 个候选提示音，点击 <b>▶ 播放</b> 听一听。<br>喜欢哪一个，告诉我是几号（<b>A–F</b>），我就把它设为聊天室收到新消息的提示音。</p>
    </header>
    <main class="list">
''' + ''.join(cards) + '''
    </main>
    <footer>提示：可以反复播放、对比着听；选好后直接说“我选 C”就可以。</footer>
  </div>
  <script>
    const audios = {};
    const buttons = document.querySelectorAll('.play-btn');
    const cards = document.querySelectorAll('.sound-card');
    let current = null;

    function reset(letter) {
      const btn = document.querySelector('.play-btn[data-letter="' + letter + '"]');
      const card = document.querySelector('.sound-card[data-letter="' + letter + '"]');
      if (btn) { btn.textContent = '▶ 播放'; btn.classList.remove('playing'); }
      if (card) card.classList.remove('playing');
      if (current && current.letter === letter) current = null;
    }

    document.querySelectorAll('audio').forEach((audio) => {
      const letter = audio.className.replace('audio-', '');
      audios[letter] = audio;
      audio.addEventListener('ended', () => reset(letter));
      audio.addEventListener('pause', () => { if (current && current.letter === letter && audio.currentTime > 0 && !audio.ended) { /* 暂停也算停止 */ } });
    });

    buttons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const letter = btn.dataset.letter;
        const audio = audios[letter];
        if (current) {
          const prev = current;
          prev.audio.pause();
          prev.audio.currentTime = 0;
          reset(prev.letter);
        }
        if (btn.classList.contains('playing')) {
          audio.pause();
          audio.currentTime = 0;
          reset(letter);
          return;
        }
        audio.currentTime = 0;
        const card = document.querySelector('.sound-card[data-letter="' + letter + '"]');
        btn.textContent = '■ 停止';
        btn.classList.add('playing');
        card.classList.add('playing');
        current = { letter, audio };
        audio.play().catch(() => {
          btn.textContent = '▶ 播放';
          btn.classList.remove('playing');
          card.classList.remove('playing');
          current = null;
          alert('浏览器没能播放声音，请点一下页面后再试，或者换一个浏览器（Edge / Chrome）。');
        });
      });
    });
  </script>
</body>
</html>
'''

with open(os.path.join(HERE, '提示音试听.html'), 'w', encoding='utf-8') as fh:
    fh.write(html)

print('generated:')
for letter, name, _, _ in OPTIONS:
    path = wav_files[letter]
    print(f'  {letter} {name}: {os.path.basename(path)} ({os.path.getsize(path)} bytes)')
print('preview:', os.path.join(HERE, '提示音试听.html'))
