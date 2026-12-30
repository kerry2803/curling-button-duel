// Procedural sound: stone rumble while sliding, granite click on impact, brush swish while sweeping.
let context = null;
let rumbleGain = null;
let enabled = true;

export function setSoundEnabled(value) {
  enabled = value;
  if (!enabled && rumbleGain) rumbleGain.gain.value = 0;
}

export function unlockAudio() {
  if (context || !enabled) return;
  try {
    context = new (window.AudioContext || window.webkitAudioContext)();
    const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) { last = last * 0.96 + (Math.random() * 2 - 1) * 0.35; data[i] = last; }
    const source = context.createBufferSource();
    source.buffer = buffer; source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = "lowpass"; filter.frequency.value = 320;
    rumbleGain = context.createGain(); rumbleGain.gain.value = 0;
    source.connect(filter).connect(rumbleGain).connect(context.destination);
    source.start();
  } catch { context = null; }
}

export function setRumbleLevel(level, sweeping) {
  if (!context || !rumbleGain) return;
  const target = enabled ? Math.min(0.16, level * 0.05) + (sweeping ? 0.05 : 0) : 0;
  rumbleGain.gain.setTargetAtTime(target, context.currentTime, 0.08);
}

export function playGraniteClick(impact) {
  if (!context || !enabled) return;
  const osc = context.createOscillator();
  const gain = context.createGain();
  osc.type = "triangle";
  osc.frequency.value = 1150 + Math.min(900, impact * 420);
  gain.gain.setValueAtTime(Math.min(0.22, 0.05 + impact * 0.09), context.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.14);
  osc.connect(gain).connect(context.destination);
  osc.start(); osc.stop(context.currentTime + 0.15);
}
