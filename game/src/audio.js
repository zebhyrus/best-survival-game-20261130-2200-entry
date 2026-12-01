// Sound, all synthesised with WebAudio from code: no audio files, no
// network. The context starts only after the first gesture, and every call
// is guarded so a missing audio device never breaks the game.

/** Create the sound board. Call unlock() from the first user gesture. */
export function createAudio() {
  const audio = {
    ctx: null,
    master: null,
    noiseBuf: null,
    rainGain: null,
    rainSrc: null,
    muted: false,
  };

  /** Start the AudioContext (safe to call repeatedly). */
  audio.unlock = function unlock() {
    if (audio.ctx || audio.muted) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      audio.ctx = new Ctx();
      audio.master = audio.ctx.createGain();
      audio.master.gain.value = 0.14;
      audio.master.connect(audio.ctx.destination);
      const len = audio.ctx.sampleRate;
      audio.noiseBuf = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
      const data = audio.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    } catch (err) {
      audio.muted = true;
    }
  };

  /** One oscillator note with a pitch slide and an exponential fade. */
  function tone(freq, freqEnd, dur, type, gain) {
    if (!audio.ctx || audio.muted) return;
    try {
      const now = audio.ctx.currentTime;
      const osc = audio.ctx.createOscillator();
      const g = audio.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (freqEnd !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), now + dur);
      g.gain.setValueAtTime(gain, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(g);
      g.connect(audio.master);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch (err) {
      /* sound is decoration; never fail the game */
    }
  }

  /** A burst of filtered noise, for chops, thuds and fire crackle. */
  function noise(dur, filterFreq, gain, type) {
    if (!audio.ctx || audio.muted || !audio.noiseBuf) return;
    try {
      const now = audio.ctx.currentTime;
      const src = audio.ctx.createBufferSource();
      src.buffer = audio.noiseBuf;
      src.loop = true;
      const filter = audio.ctx.createBiquadFilter();
      filter.type = type || 'bandpass';
      filter.frequency.value = filterFreq;
      filter.Q.value = 0.8;
      const g = audio.ctx.createGain();
      g.gain.setValueAtTime(gain, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      src.connect(filter);
      filter.connect(g);
      g.connect(audio.master);
      src.start(now);
      src.stop(now + dur + 0.02);
    } catch (err) {
      /* sound is decoration; never fail the game */
    }
  }

  audio.chop = function chop() {
    noise(0.09, 900, 0.5);
    tone(140, 70, 0.08, 'triangle', 0.4);
  };
  audio.pickup = function pickup() {
    tone(520, 520, 0.07, 'sine', 0.35);
    setTimeout(() => tone(780, 780, 0.09, 'sine', 0.3), 60);
  };
  audio.craft = function craft() {
    tone(392, 392, 0.1, 'triangle', 0.35);
    setTimeout(() => tone(523, 523, 0.1, 'triangle', 0.35), 90);
    setTimeout(() => tone(659, 659, 0.16, 'triangle', 0.35), 180);
  };
  audio.ignite = function ignite() {
    noise(0.5, 400, 0.4, 'lowpass');
    tone(90, 180, 0.4, 'sawtooth', 0.12);
  };
  audio.growl = function growl() {
    tone(70, 55, 0.7, 'sawtooth', 0.3);
    tone(93, 70, 0.7, 'sawtooth', 0.18);
  };
  audio.hurt = function hurt() {
    tone(220, 90, 0.25, 'square', 0.3);
    noise(0.15, 300, 0.3, 'lowpass');
  };
  audio.eat = function eat() {
    tone(300, 420, 0.08, 'sine', 0.3);
    setTimeout(() => tone(360, 480, 0.08, 'sine', 0.25), 90);
  };
  audio.wolfDie = function wolfDie() {
    tone(320, 60, 0.5, 'sawtooth', 0.25);
  };
  audio.wallHit = function wallHit() {
    noise(0.12, 500, 0.4);
    tone(110, 80, 0.1, 'triangle', 0.3);
  };

  /** Fade the looping rain noise in or out. */
  audio.setRain = function setRain(on) {
    if (!audio.ctx || audio.muted || !audio.noiseBuf) return;
    try {
      if (on && !audio.rainSrc) {
        const src = audio.ctx.createBufferSource();
        src.buffer = audio.noiseBuf;
        src.loop = true;
        const filter = audio.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 1200;
        const g = audio.ctx.createGain();
        g.gain.value = 0;
        g.gain.linearRampToValueAtTime(0.25, audio.ctx.currentTime + 1.5);
        src.connect(filter);
        filter.connect(g);
        g.connect(audio.master);
        src.start();
        audio.rainSrc = src;
        audio.rainGain = g;
      } else if (!on && audio.rainSrc) {
        const src = audio.rainSrc;
        const g = audio.rainGain;
        g.gain.linearRampToValueAtTime(0, audio.ctx.currentTime + 1);
        setTimeout(() => {
          try {
            src.stop();
          } catch (err) {
            /* already stopped */
          }
        }, 1100);
        audio.rainSrc = null;
        audio.rainGain = null;
      }
    } catch (err) {
      /* sound is decoration; never fail the game */
    }
  };

  return audio;
}
