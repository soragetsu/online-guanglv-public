import type { WorldRuntimeContext } from '@guanglv/engine-core';

// 由入池操作启动，滤波噪声模拟耳边低频水声和随身体起伏的呼吸。
export function createPoolSound(audio: WorldRuntimeContext['audio']) {
  let context: AudioContext | undefined;
  let level: GainNode | undefined;
  let filter: BiquadFilterNode | undefined;
  function enter() {
    if (context || !window.AudioContext) return;
    let ac: AudioContext;
    try {
      ac = new AudioContext();
    } catch {
      // 部分移动浏览器限制同时工作的音频上下文数量，保留无声游玩。
      return;
    }
    context = ac;
    const noise = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    const source = ac.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 360;
    level = ac.createGain();
    level.gain.value = 0;
    source.connect(filter).connect(level).connect(ac.destination);
    source.start();
  }
  function update(time: number) {
    if (!level || !context) return;
    const quiet = audio.isMuted() || !audio.isUnlocked() || document.hidden;
    level.gain.setTargetAtTime(quiet ? 0 : .09 + .065 * Math.sin(time * 1.65), context.currentTime, .1);
  }
  function leave() {
    void context?.close();
    context = undefined;
    level = undefined;
    filter = undefined;
  }
  function scrape(load: number) {
    if (!context || !level || !filter) return;
    const now = context.currentTime;
    const dry = Math.min(1, load / 24);
    filter.frequency.setTargetAtTime(610 + dry * 3200, now, .02);
    const gain = level.gain;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(audio.isMuted() || !audio.isUnlocked() || document.hidden ? 0 : .045 + dry * .085, now, .012);
    gain.setTargetAtTime(0, now + .045, .035);
  }
  function collect() {
    if (!context || !level || !filter || audio.isMuted() || !audio.isUnlocked() || document.hidden) return;
    const now = context.currentTime;
    const wood = context.createOscillator();
    const tap = context.createGain();
    wood.frequency.setValueAtTime(520, now);
    wood.frequency.exponentialRampToValueAtTime(180, now + .07);
    tap.gain.setValueAtTime(.095, now);
    tap.gain.exponentialRampToValueAtTime(.001, now + .1);
    wood.connect(tap).connect(context.destination);
    wood.start(now);
    wood.stop(now + .11);
    filter.frequency.setTargetAtTime(4900, now, .035);
    level.gain.cancelScheduledValues(now);
    level.gain.setTargetAtTime(.105, now + .08, .034);
    level.gain.setTargetAtTime(0, now + .21, .075);
  }
  return { enter, update, leave, scrape, collect };
}

// 木板的低频敲击、雨链的短促滴答、金属管的非整数泛音共用一条输出。
// 仅在实际听到这些声音时启动，离开白沙湾时连同尚在衰减的尾音一并关闭。
export function createPierSound(audio: WorldRuntimeContext['audio']) {
  let context: AudioContext | undefined;
  let output: GainNode | undefined;
  let footfall = 0;
  let drop = 0;
  let chime = 0;

  function tone(hz: number, peak: number, seconds: number, delay = 0) {
    if (!context) {
      try {
        context = new AudioContext();
      } catch {
        return;
      }
      output = context.createGain();
      output.connect(context.destination);
    }
    const start = context.currentTime + delay;
    const source = context.createOscillator();
    const envelope = context.createGain();
    source.frequency.value = hz;
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(peak, start + 0.004);
    envelope.gain.exponentialRampToValueAtTime(0.00001, start + seconds);
    source.connect(envelope).connect(output!);
    source.start(start);
    source.stop(start + seconds);
  }

  function update(
    dt: number,
    room: { indoor: boolean; open: boolean; wind: boolean },
    speed: number,
    rain: number,
  ) {
    const quiet = audio.isMuted() || !audio.isUnlocked() || document.hidden;
    if (output && context) output.gain.setTargetAtTime(quiet ? 0 : 1, context.currentTime, 0.025);
    if (quiet || !window.AudioContext) return;
    footfall -= dt;
    drop -= dt;
    chime -= dt;
    if (speed > 1.5 && footfall <= 0) {
      footfall = Math.max(0.26, 4.8 / speed);
      tone(148 + Math.random() * 21, 0.033, 0.18);
      tone(365, 0.013, 0.09, 0.008);
    }
    if (room.indoor && rain > 0.04 && drop <= 0) {
      drop = (0.055 + 0.22 * Math.random()) / Math.max(0.24, rain);
      const strength = rain * (room.open ? 0.027 : 0.008);
      tone(520 + 240 * Math.random(), strength, 0.085);
      tone(1550 + 680 * Math.random(), strength * 0.46, 0.16, 0.017);
    }
    if (room.wind && chime <= 0) {
      chime = 4 + Math.random() * 5;
      const note = Math.random() < 0.5 ? 784 : 988;
      tone(note, 0.023, 2.45);
      tone(note * 2.71, 0.009, 1.3);
      tone(1175, 0.014, 1.94, 0.17);
    }
  }

  function dispose() {
    void context?.close();
    context = undefined;
    output = undefined;
  }
  return { update, dispose };
}

/**
 * 拾音台把浪、风和艇桨压成短声景，海边输入保持轻声并尊重游戏静音状态。
 */
export function createCoastalRecorder(audio: WorldRuntimeContext['audio']) {
  let context: AudioContext | undefined;
  let output: GainNode | undefined;

  function play(index: number) {
    if (audio.isMuted() || !audio.isUnlocked() || document.hidden) return;
    if (!window.AudioContext) return;
    if (!context) {
      try {
        context = new AudioContext();
        output = context.createGain();
        output.gain.value = 0.32;
        output.connect(context.destination);
      } catch {
        return;
      }
    }
    const source = context.createOscillator();
    const envelope = context.createGain();
    const now = context.currentTime;
    const base = index === 0 ? 118 : index === 1 ? 284 : 187;
    const duration = index === 1 ? 0.44 : 0.29;
    source.type = index === 1 ? 'triangle' : 'sine';
    source.frequency.setValueAtTime(base, now);
    source.frequency.exponentialRampToValueAtTime(base * (index === 0 ? 0.72 : 0.84), now + duration);
    envelope.gain.setValueAtTime(0.0001, now);
    envelope.gain.linearRampToValueAtTime(index === 1 ? 0.18 : 0.3, now + 0.025);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    source.connect(envelope).connect(output!);
    source.start(now);
    source.stop(now + duration + 0.025);
    void context.resume();
  }

  function dispose() {
    void context?.close();
    context = undefined;
    output = undefined;
  }

  return { play, dispose };
}
