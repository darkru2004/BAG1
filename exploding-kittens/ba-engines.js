// 폭발 고양이 (Exploding Kittens) — 내장 BA 공용 엔진 6종 (BA S2 V1.6 독립 번들)
// 외부 SDK 런타임 의존성 0개. 모든 엔진이 HTML 내부에서 단독 실행됨.

export const BA_SessionEngine = {
  save(key, data) {
    try {
      localStorage.setItem(key, JSON.stringify({ ...data, savedAt: Date.now() }));
      return true;
    } catch { return false; }
  },
  load(key, validator) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (validator && !validator(parsed)) return null;
      return parsed;
    } catch { return null; }
  },
  clear(key) {
    try { localStorage.removeItem(key); } catch {}
  }
};

export const BA_SoundEngine = (() => {
  let enabled = true;
  let ctx = null;
  const ensure = () => {
    if (!enabled) return null;
    try {
      if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    } catch { return null; }
  };
  const tone = (freq, dur = 0.09, type = 'triangle', gainVal = 0.08, delay = 0, slideTo = null) => {
    const c = ensure(); if (!c) return;
    const t0 = c.currentTime + delay;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo != null) osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), t0 + dur);
    g.gain.setValueAtTime(gainVal, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g); g.connect(c.destination);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  };
  const noise = (dur = 0.14, gainVal = 0.08, delay = 0) => {
    const c = ensure(); if (!c) return;
    const buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const src = c.createBufferSource();
    src.buffer = buf;
    const g = c.createGain();
    const t0 = c.currentTime + delay;
    g.gain.setValueAtTime(gainVal, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(g); g.connect(c.destination);
    src.start(t0);
  };

  return {
    isEnabled: () => enabled,
    toggle() { enabled = !enabled; return enabled; },
    setEnabled(v) { enabled = !!v; },
    click() { tone(560, 0.045, 'sine', 0.05, 0, 460); },
    draw() { noise(0.07, 0.045); tone(300, 0.08, 'triangle', 0.06, 0, 420); },
    play() { tone(420, 0.07, 'triangle', 0.07, 0, 620); tone(660, 0.09, 'sine', 0.05, 0.05); },
    attack() { noise(0.09, 0.07); tone(580, 0.14, 'sawtooth', 0.07, 0, 170); tone(420, 0.1, 'square', 0.04, 0.08, 120); },
    skip() { tone(480, 0.07, 'sine', 0.06, 0, 820); tone(720, 0.09, 'sine', 0.05, 0.06, 980); },
    shuffle() { for (let i = 0; i < 5; i++) noise(0.045, 0.05, i * 0.048); },
    peek() { [523, 659, 784].forEach((f, i) => tone(f, 0.18, 'sine', 0.06, i * 0.07)); },
    nope() { tone(240, 0.14, 'sawtooth', 0.09, 0, 110); noise(0.08, 0.08, 0); },
    defuse() { [440, 554, 659, 880].forEach((f, i) => tone(f, 0.16, 'triangle', 0.07, i * 0.055)); },
    bomb() { noise(0.45, 0.16, 0); tone(150, 0.42, 'sawtooth', 0.13, 0, 42); },
    steal() { tone(680, 0.08, 'triangle', 0.06, 0, 520); tone(520, 0.1, 'triangle', 0.05, 0.06, 740); },
    win() { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.18, 'triangle', 0.09, i * 0.085)); }
  };
})();

export const BA_NumberMotion = {
  pulse(el, text) {
    if (!el) return;
    const prev = el.textContent;
    el.textContent = text;
    if (prev !== String(text)) {
      el.classList.remove('ba-num-pop');
      void el.offsetWidth;
      el.classList.add('ba-num-pop');
    }
  }
};

export const BA_CardEngine = {
  // 진짜 부채꼴(fan) 손패 각도·세로 오프셋 계산
  fanTransform(index, total, selected = false) {
    if (total <= 1) return selected ? 'translateY(-20px) scale(1.06)' : 'translateY(0px)';
    const mid = (total - 1) / 2;
    const norm = (index - mid) / Math.max(1, mid); // -1 ~ +1
    const deg = norm * Math.min(11, total * 1.6);
    const arcY = Math.abs(norm) * Math.min(12, total * 1.4);
    const lift = selected ? -22 : 0;
    const scale = selected ? 1.08 : 1;
    return `translateY(${(arcY + lift).toFixed(1)}px) rotate(${deg.toFixed(1)}deg) scale(${scale})`;
  }
};

export const BA_DialogueEngine = (() => {
  let timer = null;
  let lastShown = 0;
  return {
    say(toastEl, character, evt, force = false) {
      if (!toastEl || !character?.lines?.[evt]?.length) return;
      const now = Date.now();
      if (!force && now - lastShown < 1400) return;
      lastShown = now;
      const list = character.lines[evt];
      const msg = list[Math.floor(Math.random() * list.length)];
      toastEl.textContent = `${character.name}: "${msg}"`;
      toastEl.hidden = false;
      toastEl.classList.remove('ba-toast-in');
      void toastEl.offsetWidth;
      toastEl.classList.add('ba-toast-in');
      clearTimeout(timer);
      timer = setTimeout(() => { toastEl.hidden = true; }, 2300);
    },
    flash(toastEl, msg) {
      if (!toastEl) return;
      toastEl.textContent = msg;
      toastEl.hidden = false;
      toastEl.classList.remove('ba-toast-in');
      void toastEl.offsetWidth;
      toastEl.classList.add('ba-toast-in');
      clearTimeout(timer);
      timer = setTimeout(() => { toastEl.hidden = true; }, 2100);
    }
  };
})();

export const BA_FXEngine = (() => {
  const spawnLayer = root => {
    let layer = root.querySelector('.ba-fx-layer');
    if (!layer) {
      layer = document.createElement('div');
      layer.className = 'ba-fx-layer';
      root.appendChild(layer);
    }
    return layer;
  };
  const shake = (root, cls = 'ba-shake') => {
    root.classList.remove('ba-shake', 'ba-shake-hard');
    void root.offsetWidth;
    root.classList.add(cls);
    setTimeout(() => root.classList.remove(cls), 460);
  };
  const particles = (root, emojiList, count = 12, color = '#ffd992') => {
    const layer = spawnLayer(root);
    for (let i = 0; i < count; i++) {
      const p = document.createElement('span');
      p.className = 'ba-particle';
      p.textContent = emojiList[i % emojiList.length];
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const dist = 55 + Math.random() * 95;
      p.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
      p.style.setProperty('--dy', `${Math.sin(angle) * dist}px`);
      p.style.setProperty('--pc', color);
      layer.appendChild(p);
      setTimeout(() => p.remove(), 750);
    }
  };
  const stamp = (root, text, kind = 'nope') => {
    const layer = spawnLayer(root);
    const s = document.createElement('div');
    s.className = `ba-stamp ba-stamp-${kind}`;
    s.textContent = text;
    layer.appendChild(s);
    setTimeout(() => s.remove(), 880);
  };
  const flash = (root, color) => {
    const layer = spawnLayer(root);
    const f = document.createElement('div');
    f.className = 'ba-flash';
    f.style.background = color;
    layer.appendChild(f);
    setTimeout(() => f.remove(), 420);
  };

  return {
    bomb(root) {
      shake(root, 'ba-shake-hard');
      flash(root, 'radial-gradient(circle, rgba(255,95,60,0.65), rgba(140,18,12,0.45))');
      particles(root, ['💥', '🔥', '💣', '✨'], 16, '#ff6a4d');
      stamp(root, 'BOOM!', 'bomb');
    },
    defuse(root) {
      flash(root, 'radial-gradient(circle, rgba(110,220,130,0.45), transparent 70%)');
      particles(root, ['🧯', '✨', '🛡️', '💚'], 12, '#82e093');
      stamp(root, '해체 성공!', 'defuse');
    },
    nope(root) {
      shake(root, 'ba-shake');
      stamp(root, 'NOPE!', 'nope');
      particles(root, ['🛑', '✖️'], 8, '#ff7878');
    },
    attack(root) {
      shake(root, 'ba-shake');
      stamp(root, '공격! +2턴', 'attack');
      particles(root, ['⚔️', '🔥', '⚡'], 10, '#ffb45c');
    },
    skip(root) {
      stamp(root, 'SKIP!', 'skip');
    },
    shuffle(deckEl) {
      if (!deckEl) return;
      deckEl.classList.remove('ba-riffle');
      void deckEl.offsetWidth;
      deckEl.classList.add('ba-riffle');
      setTimeout(() => deckEl.classList.remove('ba-riffle'), 520);
    },
    peek(root) {
      particles(root, ['🔮', '✨', '⭐'], 8, '#d9a4ff');
    },
    win(root) {
      particles(root, ['🏆', '🎉', '✨', '🎊'], 18, '#ffd992');
      stamp(root, 'VICTORY!', 'win');
    }
  };
})();
