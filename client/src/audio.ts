type Tone = {
  ctx: AudioContext;
  master: GainNode;
  enabled: boolean;
  started: boolean;
  tempo: number;
  nextNoteAt: number;
  step: number;
  chord: number[];
  lead: OscillatorNode | null;
  pad: OscillatorNode | null;
  pad2: OscillatorNode | null;
  filter: BiquadFilterNode | null;
};

function now(ctx: AudioContext) {
  return ctx.currentTime;
}

function midiToHz(m: number) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

export function createTone(): Tone {
  const ctx = new AudioContext();
  const master = ctx.createGain();
  master.gain.value = 0.0;
  master.connect(ctx.destination);

  return {
    ctx,
    master,
    enabled: false,
    started: false,
    tempo: 108,
    nextNoteAt: 0,
    step: 0,
    chord: [50, 57, 62],
    lead: null,
    pad: null,
    pad2: null,
    filter: null
  };
}

export async function toggleTone(t: Tone, enabled: boolean) {
  t.enabled = enabled;
  if (!t.started) {
    await t.ctx.resume();
    startSynth(t);
    t.started = true;
  }

  const target = enabled ? 0.28 : 0.0;
  t.master.gain.cancelScheduledValues(now(t.ctx));
  t.master.gain.setTargetAtTime(target, now(t.ctx), 0.02);
}

function startSynth(t: Tone) {
  const filter = t.ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 900;
  filter.Q.value = 0.8;
  filter.connect(t.master);
  t.filter = filter;

  const pad = t.ctx.createOscillator();
  pad.type = "sawtooth";
  const padGain = t.ctx.createGain();
  padGain.gain.value = 0.0;
  pad.connect(padGain);
  padGain.connect(filter);

  const pad2 = t.ctx.createOscillator();
  pad2.type = "triangle";
  const pad2Gain = t.ctx.createGain();
  pad2Gain.gain.value = 0.0;
  pad2.connect(pad2Gain);
  pad2Gain.connect(filter);

  const lead = t.ctx.createOscillator();
  lead.type = "square";
  const leadGain = t.ctx.createGain();
  leadGain.gain.value = 0.0;
  lead.connect(leadGain);
  leadGain.connect(filter);

  pad.start();
  pad2.start();
  lead.start();

  t.pad = pad;
  t.pad2 = pad2;
  t.lead = lead;

  const tick = () => {
    schedule(t);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);

  function setOsc(g: GainNode, v: number, at: number, tc = 0.02) {
    g.gain.setTargetAtTime(v, at, tc);
  }

  function schedule(tn: Tone) {
    const ctx = tn.ctx;
    const beat = 60 / tn.tempo;
    const stepDur = beat / 2;
    const lookahead = 0.15;
    const cur = now(ctx);

    if (tn.nextNoteAt === 0) tn.nextNoteAt = cur + 0.05;

    while (tn.nextNoteAt < cur + lookahead) {
      const barStep = tn.step % 8;
      const root = [50, 48, 45, 47][Math.floor(tn.step / 8) % 4];
      tn.chord = [root, root + 7, root + 12];

      const padM = tn.chord[barStep % 3];
      const padHz = midiToHz(padM);
      const pad2Hz = midiToHz(padM + 12);

      const padGainNode = padGain;
      const pad2GainNode = pad2Gain;
      const leadGainNode = leadGain;

      tn.pad.frequency.setValueAtTime(padHz, tn.nextNoteAt);
      tn.pad2.frequency.setValueAtTime(pad2Hz, tn.nextNoteAt);

      const pulse = barStep === 0 ? 0.11 : 0.06;
      setOsc(padGainNode, pulse, tn.nextNoteAt, 0.03);
      setOsc(padGainNode, 0.01, tn.nextNoteAt + stepDur * 0.95, 0.06);
      setOsc(pad2GainNode, pulse * 0.6, tn.nextNoteAt, 0.03);
      setOsc(pad2GainNode, 0.008, tn.nextNoteAt + stepDur * 0.95, 0.06);

      const leadNote = tn.chord[(tn.step + 1) % 3] + (barStep % 2 === 0 ? 12 : 0);
      tn.lead.frequency.setValueAtTime(midiToHz(leadNote), tn.nextNoteAt);
      setOsc(leadGainNode, barStep % 2 === 0 ? 0.05 : 0.0, tn.nextNoteAt, 0.01);
      setOsc(leadGainNode, 0.0, tn.nextNoteAt + stepDur * 0.45, 0.02);

      const sweep = 700 + 380 * Math.sin(tn.step * 0.25);
      filter.frequency.setValueAtTime(sweep, tn.nextNoteAt);

      tn.nextNoteAt += stepDur;
      tn.step++;
    }
  }
}

export function oneShot(t: Tone, type: "orb" | "hit" | "boost") {
  if (!t.enabled) return;
  if (!t.started) return;

  const ctx = t.ctx;
  const at = now(ctx);

  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.connect(g);
  g.connect(t.master);

  if (type === "orb") {
    osc.type = "triangle";
    osc.frequency.setValueAtTime(880, at);
    osc.frequency.exponentialRampToValueAtTime(1320, at + 0.08);
    g.gain.setValueAtTime(0.08, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.12);
  } else if (type === "boost") {
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(140, at);
    osc.frequency.exponentialRampToValueAtTime(60, at + 0.14);
    g.gain.setValueAtTime(0.11, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.2);
  } else {
    osc.type = "square";
    osc.frequency.setValueAtTime(90, at);
    osc.frequency.exponentialRampToValueAtTime(40, at + 0.18);
    g.gain.setValueAtTime(0.14, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.22);
  }

  osc.start(at);
  osc.stop(at + 0.25);
}

