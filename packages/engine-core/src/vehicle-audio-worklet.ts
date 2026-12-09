import type { VehicleKind } from '@guanglv/shared-protocol';

export const VEHICLE_AUDIO_WORKLET_NAME = 'guanglv-vehicle-engine-processor';

export const VEHICLE_KIND_TO_INDEX: Record<VehicleKind, number> = {
  escooter: 0,
  convertible: 1,
  suv: 2,
  taxi: 3,
  bus: 4,
};

export interface WorkletEventMessage {
  type: 'backfire' | 'bov' | 'crank' | 'reset';
  intensity?: number;
  kindIndex?: number;
}

/**
 * Inline AudioWorkletProcessor source string loaded via Blob URL.
 * Zero external file fetch (0 network 404 risk) and deterministic DSP synthesis inspired by
 * MIT Engine_Sim / js-motor-sound-generation combustion pulse + resonant exhaust modeling.
 *
 * Synthesizes 5 unmistakably distinct propulsion timbres at sample rate:
 *  - 0 (escooter):  Smooth FOC/PWM inverter sideband whine + magnetic stator torque hum + gentle wheel air
 *  - 1 (convertible): High-revving V6/V8 combustion pulse train + dual exhaust formants + turbo spool + crackle/pop + BOV
 *  - 2 (suv):       Deep 60-180 Hz chest-resonance off-road V6/V8 + broad modulated intake roar
 *  - 3 (taxi):      Refined smooth inline-4 commuter cabin timbre with clean 2x/4x firing harmonics
 *  - 4 (bus):       Low-RPM heavy inline-6 diesel pulse with metallic knock transient + deep rumble
 */
export const VEHICLE_AUDIO_WORKLET_CODE = /* js */ `
class SvFilter {
  constructor() {
    this.ic1eq = 0;
    this.ic2eq = 0;
  }
  reset() {
    this.ic1eq = 0;
    this.ic2eq = 0;
  }
  process(v0, freq, q, sr) {
    const f = Math.min(Math.max(freq, 22), sr * 0.42);
    const g = Math.tan((Math.PI * f) / sr);
    const k = 1 / Math.max(q, 0.35);
    const a1 = 1 / (1 + g * (g + k));
    const a2 = g * a1;
    const a3 = g * a2;
    const v3 = v0 - this.ic2eq;
    const v1 = a1 * this.ic1eq + a2 * v3;
    const v2 = this.ic2eq + a2 * this.ic1eq + a3 * v3;
    this.ic1eq = 2 * v1 - this.ic1eq;
    this.ic2eq = 2 * v2 - this.ic2eq;
    return { lp: v2, bp: v1, hp: v0 - k * v1 - v2 };
  }
}

class GuanglvVehicleEngineProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'kind', defaultValue: 1, minValue: 0, maxValue: 16, automationRate: 'k-rate' },
      { name: 'rpm', defaultValue: 900, minValue: 0, maxValue: 9500, automationRate: 'a-rate' },
      { name: 'throttle', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'a-rate' },
      { name: 'boost', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'speedKmh', defaultValue: 0, minValue: 0, maxValue: 240, automationRate: 'k-rate' },
      { name: 'active', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
    ];
  }

  constructor() {
    super();
    this.crankPhase = 0;
    this.cylIndex = 0;
    this.subPhase = 0;
    this.pwmPhase = 0;
    this.pwmSubPhase = 0;
    this.turboPhase = 0;
    this.turboPressure = 0;
    this.pulseEnv = 0;
    this.knockEnv = 0;
    this.smoothRpm = 900;
    this.smoothThrottle = 0;
    this.smoothActive = 0;
    this.cycleJitter = 1.0;
    this.cycleAmp = 1.0;

    // Fast deterministic PRNG (xorshift32) + pink noise state
    this.rng = 0x51a7f3c9;
    this.p0 = 0;
    this.p1 = 0;
    this.p2 = 0;

    // Resonant chambers (exhaust formants, intake box, cabin lowpass, turbo/BOV, diesel knock)
    this.fExhaust1 = new SvFilter();
    this.fExhaust2 = new SvFilter();
    this.fIntake = new SvFilter();
    this.fBody = new SvFilter();
    this.fKnock = new SvFilter();
    this.fTurbo = new SvFilter();
    this.fBov = new SvFilter();
    this.fBackfire = new SvFilter();
    this.fPwm = new SvFilter();
    this.dcPrevIn = 0;
    this.dcPrevOut = 0;

    // Event envelopes: backfire queue, BOV whoosh, starter cranking
    this.backfireTimers = [];
    this.backfireEnv = 0;
    this.backfireSubEnv = 0;
    this.bovEnv = 0;
    this.bovFlutterPhase = 0;
    this.crankEnv = 0;
    this.crankPhaseOsc = 0;
    this.crankKind = 1;

    this.port.onmessage = (ev) => {
      const msg = ev.data;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'backfire') {
        const intensity = Math.min(1.0, Math.max(0.25, msg.intensity ?? 0.7));
        const bursts = intensity > 0.75 ? 2 : 1;
        for (let b = 0; b < bursts; b++) {
          const delaySamples = Math.floor((b * (0.07 + this.rand01() * 0.04)) * sampleRate);
          this.backfireTimers.push({
            remain: delaySamples,
            amp: intensity * (1 - b * 0.25) * (0.8 + this.rand01() * 0.25),
          });
        }
      } else if (msg.type === 'bov') {
        this.bovEnv = Math.max(this.bovEnv, Math.min(1.0, msg.intensity ?? 0.85));
        this.bovFlutterPhase = 0;
      } else if (msg.type === 'crank') {
        this.crankKind = msg.kindIndex ?? 1;
        this.crankEnv = this.crankKind === 4 ? 0.56 : this.crankKind === 1 ? 0.28 : 0.36;
        this.crankPhaseOsc = 0;
      } else if (msg.type === 'reset') {
        this.backfireTimers = [];
        this.backfireEnv = 0;
        this.backfireSubEnv = 0;
        this.bovEnv = 0;
        this.crankEnv = 0;
        this.turboPressure = 0;
        this.fExhaust1.reset();
        this.fExhaust2.reset();
        this.fIntake.reset();
        this.fBody.reset();
        this.fKnock.reset();
        this.fTurbo.reset();
        this.fBov.reset();
        this.fBackfire.reset();
        this.fPwm.reset();
      }
    };
  }

  randSigned() {
    let x = this.rng;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.rng = x >>> 0;
    return (this.rng / 2147483648) - 1.0;
  }

  rand01() {
    return (this.randSigned() + 1) * 0.5;
  }

  nextPink(white) {
    this.p0 = 0.997 * this.p0 + white * 0.099;
    this.p1 = 0.963 * this.p1 + white * 0.296;
    this.p2 = 0.570 * this.p2 + white * 1.052;
    return (this.p0 + this.p1 + this.p2 + white * 0.184) * 0.24;
  }

  process(_inputs, outputs, parameters) {
    const out = outputs[0]?.[0];
    if (!out) return true;

    const sr = sampleRate;
    const invSr = 1 / sr;
    const kind = Math.round(parameters.kind[0] ?? 1);
    const rpmArr = parameters.rpm;
    const thrArr = parameters.throttle;
    const boostVal = parameters.boost[0] ?? 0;
    const speedKmh = parameters.speedKmh[0] ?? 0;
    const activeTarget = parameters.active[0] ?? 0;

    // Smooth per-block parameters to avoid clicks
    const rpmConst = rpmArr.length === 1;
    const thrConst = thrArr.length === 1;

    for (let i = 0; i < out.length; i++) {
      const targetRpm = rpmConst ? rpmArr[0] : rpmArr[i];
      const targetThr = thrConst ? thrArr[0] : thrArr[i];
      this.smoothRpm += (targetRpm - this.smoothRpm) * 0.0045;
      this.smoothThrottle += (targetThr - this.smoothThrottle) * 0.008;
      this.smoothActive += (activeTarget - this.smoothActive) * 0.0025;

      if (this.smoothActive < 0.0004 && this.backfireEnv < 0.001 && this.bovEnv < 0.001 && this.crankEnv <= 0) {
        out[i] = 0;
        continue;
      }

      const white = this.randSigned();
      const pink = this.nextPink(white);
      const rpm = Math.max(0, this.smoothRpm);
      const thr = Math.max(0, Math.min(1, this.smoothThrottle));

      let sample = 0;

      if (kind === 0) {
        // ============================================================
        // 0. E-SCOOTER: Whisper-Quiet Sine-FOC Brushless Hub Motor
        //    Zero square waves, zero >1.1 kHz whine, completely silent at stop
        // ============================================================
        const spdNorm = Math.min(1.2, speedKmh / 62);
        const torque = Math.min(1.0, thr * 0.9 + boostVal * 0.25);

        // Soft magnetic hub-motor purr (88 -> 215 Hz) — gentle, warm, tactile under torque
        const hubHz = 88 + spdNorm * 115 + torque * 16;
        this.subPhase += hubHz * invSr;
        if (this.subPhase >= 1) this.subPhase -= 1;
        this.pwmPhase += (hubHz * 1.003) * invSr;
        if (this.pwmPhase >= 1) this.pwmPhase -= 1;

        const hubHum =
          (Math.sin(this.subPhase * Math.PI * 2) * 0.56 +
            Math.sin(this.pwmPhase * Math.PI * 2) * 0.44 +
            Math.sin(this.subPhase * Math.PI * 4) * 0.12) *
          (0.08 + torque * 0.34 + spdNorm * 0.12);

        // Subtle sine-FOC inverter glide (280 -> 510 Hz), primarily audible while accelerating
        const focHz = 280 + spdNorm * 185 + torque * 55;
        this.pwmSubPhase += focHz * invSr;
        if (this.pwmSubPhase >= 1) this.pwmSubPhase -= 1;
        const focGlide =
          Math.sin(this.pwmSubPhase * Math.PI * 2) *
          (0.015 + torque * 0.085) *
          Math.min(1, spdNorm * 1.6 + torque * 0.4);

        // Natural lightweight two-wheeler tire & bearing air texture on pavement
        const wheelAir =
          this.fIntake.process(pink, 230 + spdNorm * 310, 0.72, sr).bp *
          (0.04 + spdNorm * 0.28);

        // 100% silent at complete standstill with zero throttle
        const moveGate = Math.min(1.0, spdNorm * 1.35 + torque * 0.45);
        sample = (hubHum * 0.62 + focGlide * 0.36 + wheelAir * 0.58) * moveGate;
        // Strict warm low-pass ceiling <= 1120 Hz -> silky & calm, never mosquito/buzz
        sample = this.fBody.process(sample, 760 + spdNorm * 300, 0.72, sr).lp * 0.78;
      } else {
        // ============================================================
        // 1..4 COMBUSTION ENGINES: Unified Physical Firing-Pulse + Formant Model
        //  - 1 (convertible): Throaty, warm GT Flat-6 / V8 sports exhaust (lush low-mid body, smooth upper growl)
        //  - 2 (suv):         Deep 60-180 Hz chest-resonance off-road V6/V8 + wide intake roar
        //  - 3 (taxi):        Light, smooth inline-4 commuter cabin
        //  - 4 (bus):         Low-RPM heavy inline-6 diesel pulse + clatter knock
        // ============================================================
        let cyls = 4;
        let exhaustF1 = 220;
        let exhaustQ1 = 2.0;
        let exhaustF2 = 580;
        let exhaustQ2 = 1.8;
        let intakeF = 380;
        let intakeQ = 1.0;
        let bodyLp = 1200;
        let drive = 1.6;
        let pulseDecaySec = 0.008;
        let subWeight = 0.35;
        let airWeight = 0.28;
        let knockWeight = 0;

        if (kind === 1) {
          // CONVERTIBLE: Lush, throaty GT V6/V8 sports car — rich chest bass + musical exhaust bark,
          // strictly warm-capped (never chainsaw fizz or dental-drill screech!)
          const rpmNorm = Math.min(1, Math.max(0, (rpm - 920) / 5900));
          cyls = 6;
          exhaustF1 = 125 + rpmNorm * 125;
          exhaustQ1 = 2.05;
          exhaustF2 = 315 + rpmNorm * 310 + thr * 65;
          exhaustQ2 = 1.65;
          intakeF = 360 + rpmNorm * 360 + thr * 110;
          intakeQ = 0.95;
          bodyLp = 820 + rpmNorm * 560 + thr * 310 + boostVal * 160;
          drive = 1.32 + thr * 0.42 + boostVal * 0.1;
          pulseDecaySec = 0.0098;
          subWeight = 0.56;
          airWeight = 0.24;
        } else if (kind === 2) {
          // SUV: Deep 60-180 Hz chest resonance + burly wide-band intake roar
          cyls = 6;
          exhaustF1 = 76 + (rpm / 5600) * 64;
          exhaustQ1 = 2.8;
          exhaustF2 = 148 + (rpm / 5600) * 118;
          exhaustQ2 = 1.9;
          intakeF = 310 + (rpm / 5600) * 420 + thr * 240;
          intakeQ = 0.95;
          bodyLp = 780 + thr * 820 + boostVal * 380;
          drive = 1.85 + thr * 0.95;
          pulseDecaySec = 0.0125;
          subWeight = 0.88;
          airWeight = 0.52;
        } else if (kind === 3) {
          // TAXI: Light, smooth inline-4 commuter cabin (focused in 260-700 Hz, lean sub-bass)
          cyls = 4;
          exhaustF1 = 245 + (rpm / 5800) * 230;
          exhaustQ1 = 1.85;
          exhaustF2 = 560 + (rpm / 5800) * 520;
          exhaustQ2 = 1.45;
          intakeF = 480 + (rpm / 5800) * 540;
          intakeQ = 1.05;
          bodyLp = 1220 + thr * 980;
          drive = 1.2 + thr * 0.45;
          pulseDecaySec = 0.0072;
          subWeight = 0.09;
          airWeight = 0.24;
        } else {
          // BUS: Low-RPM heavy inline-6 diesel pulse + clatter knock
          cyls = 6;
          exhaustF1 = 62 + (rpm / 2700) * 46;
          exhaustQ1 = 2.25;
          exhaustF2 = 148 + (rpm / 2700) * 110;
          exhaustQ2 = 1.5;
          intakeF = 180 + (rpm / 2700) * 170;
          intakeQ = 0.95;
          bodyLp = 560 + thr * 480;
          drive = 1.65 + thr * 0.8;
          pulseDecaySec = 0.0145;
          subWeight = 0.72;
          airWeight = 0.32;
          knockWeight = 0.34;
        }

        // Firing frequency (4-stroke: cyls / 2 firings per revolution)
        const fireHz = Math.max(12, (rpm / 60) * (cyls * 0.5) * this.cycleJitter);
        this.crankPhase += fireHz * invSr;
        if (this.crankPhase >= 1) {
          this.crankPhase -= 1;
          this.cylIndex = (this.cylIndex + 1) % cyls;
          const bankMod = kind === 1 ? (this.cylIndex % 2 === 0 ? 1.07 : 0.93)
            : kind === 2 ? (this.cylIndex % 3 === 0 ? 1.16 : 0.92)
            : kind === 4 ? (this.cylIndex % 2 === 0 ? 1.14 : 0.86)
            : 1.0;
          this.cycleJitter = 1 + this.randSigned() * (kind === 1 || kind === 3 ? 0.011 : 0.024);
          this.cycleAmp = bankMod * (0.93 + this.rand01() * 0.14);
          this.pulseEnv = Math.min(1.3, this.pulseEnv * 0.25 + this.cycleAmp);
          if (knockWeight > 0) {
            this.knockEnv = 0.85 + this.rand01() * 0.35;
          }
        }

        const crankHz = Math.max(8, rpm / 60);
        this.subPhase += crankHz * invSr;
        if (this.subPhase >= 1) this.subPhase -= 1;

        const decayCoeff = Math.exp(-invSr / pulseDecaySec);
        this.pulseEnv *= decayCoeff;
        this.knockEnv *= Math.exp(-invSr / 0.0024);

        const p = this.crankPhase;
        const asymPulse = kind === 1
          ? (Math.sin(p * Math.PI * 2) + 0.36 * Math.sin(p * Math.PI * 4) + 0.11 * Math.sin(p * Math.PI * 6)) * this.pulseEnv
          : (Math.sin(p * Math.PI * 2) + 0.45 * Math.sin(p * Math.PI * 4) + 0.2 * Math.sin(p * Math.PI * 6)) * this.pulseEnv;
        const subRumble = Math.sin(this.subPhase * Math.PI * 2) * subWeight * (0.65 + thr * 0.55);

        const gasTurbulence = pink * (0.28 + this.pulseEnv * 0.72) * (0.45 + thr * 0.85) * airWeight;
        const rawCombustion = Math.tanh((asymPulse * (0.65 + thr * 0.55) + subRumble + gasTurbulence) * drive);

        const ex1 = this.fExhaust1.process(rawCombustion, exhaustF1, exhaustQ1, sr).bp;
        const ex2 = this.fExhaust2.process(rawCombustion, exhaustF2, exhaustQ2, sr).bp;
        const intake = this.fIntake.process(pink * (0.35 + thr * 0.95) * (0.55 + this.pulseEnv * 0.45), intakeF, intakeQ, sr).bp;

        let dieselKnock = 0;
        if (knockWeight > 0) {
          const knockExc = (white * 0.65 + Math.sin(p * Math.PI * 12) * 0.35) * this.knockEnv;
          dieselKnock = this.fKnock.process(knockExc, 1220 + (rpm / 2700) * 360, 2.2, sr).bp * knockWeight * (0.8 - thr * 0.15);
        }

        const formantMix = kind === 1
          ? ex1 * 0.84 + ex2 * 0.52 + subRumble * 0.34 + rawCombustion * 0.22 + intake * 0.24
          : kind === 2
            ? ex1 * 1.05 + ex2 * 0.52 + subRumble * 0.58 + intake * 0.62
            : kind === 3
              ? ex1 * 0.66 + ex2 * 0.54 + intake * 0.34
              : ex1 * 0.88 + ex2 * 0.44 + rawCombustion * 0.38 + intake * 0.3 + dieselKnock;

        sample = this.fBody.process(formantMix, bodyLp, 0.75, sr).lp;

        // Subtle, warm turbine air spool (Convertible ONLY under Shift Boost; Bus under heavy load)
        const targetTurbo = kind === 1
          ? boostVal * 0.75
          : kind === 4
            ? Math.min(0.28, thr * (rpm / 2600) * 0.32)
            : 0;
        this.turboPressure += (targetTurbo - this.turboPressure) * (targetTurbo > this.turboPressure ? 0.0007 : 0.0014);
        if (this.turboPressure > 0.04) {
          const turboHz = kind === 1
            ? 1150 + this.turboPressure * 720 + Math.min(1, rpm / 6800) * 220
            : 1280 + this.turboPressure * 780;
          this.turboPhase += turboHz * invSr;
          if (this.turboPhase >= 1) this.turboPhase -= 1;
          const whistle = this.fTurbo.process(Math.sin(this.turboPhase * Math.PI * 2) * 0.55 + pink * 0.45, turboHz, 3.8, sr).bp;
          sample += whistle * this.turboPressure * (kind === 1 ? 0.024 : 0.036);
        }

        // Convertible: Warm, deep muffled exhaust lift-off burble ("噗-咚", strictly low-passed)
        if (kind === 1) {
          if (this.backfireTimers.length > 0) {
            for (let t = this.backfireTimers.length - 1; t >= 0; t--) {
              const item = this.backfireTimers[t];
              item.remain--;
              if (item.remain <= 0) {
                this.backfireEnv = Math.min(0.7, this.backfireEnv + item.amp * 0.5);
                this.backfireSubEnv = Math.min(0.75, this.backfireSubEnv + item.amp * 0.6);
                this.backfireTimers.splice(t, 1);
              }
            }
          }
          if (this.backfireEnv > 0.001 || this.backfireSubEnv > 0.001) {
            const popBody = this.fBackfire.process(pink, 230 + this.backfireEnv * 140, 1.15, sr).bp * this.backfireEnv;
            const thump = Math.sin(this.subPhase * Math.PI * 4) * this.backfireSubEnv * 0.32;
            sample += Math.tanh((popBody * 1.1 + thump) * 1.1) * 0.17;
            this.backfireEnv *= Math.exp(-invSr / 0.03);
            this.backfireSubEnv *= Math.exp(-invSr / 0.058);
          }

          // Gentle low-passed BOV sigh ONLY when lifting off Shift Boost
          if (this.bovEnv > 0.001) {
            this.bovFlutterPhase += 18 * invSr;
            if (this.bovFlutterPhase >= 1) this.bovFlutterPhase -= 1;
            const flutter = 0.72 + 0.28 * Math.sin(this.bovFlutterPhase * Math.PI * 2);
            const bovFreq = 1050 + this.bovEnv * 620;
            const bovSig = this.fBov.process(pink * 0.8 + white * 0.2, bovFreq, 1.8, sr).bp;
            sample += bovSig * this.bovEnv * flutter * 0.11;
            this.bovEnv *= Math.exp(-invSr / 0.13);
          }
        }

        // Starter motor cranking overlay (during ignition envelope)
        if (this.crankEnv > 0) {
          const crankRate = this.crankKind === 4 ? 5.2 : this.crankKind === 1 ? 8.2 : 7.0;
          this.crankPhaseOsc += crankRate * invSr;
          if (this.crankPhaseOsc >= 1) this.crankPhaseOsc -= 1;
          const compressPulse = Math.pow(Math.max(0, Math.sin(this.crankPhaseOsc * Math.PI * 2)), 2);
          const gearWhir = Math.sin(this.crankPhaseOsc * Math.PI * 2 * 14) * 0.22 + pink * 0.26;
          const crankSig = (compressPulse * 0.42 + gearWhir * compressPulse) * Math.min(1, this.crankEnv * 4);
          sample = sample * (1 - Math.min(0.42, this.crankEnv)) + crankSig * 0.3;
          this.crankEnv = Math.max(0, this.crankEnv - invSr);
        }
      }

      // DC blocker + gentle master saturation safety
      const dcOut = sample - this.dcPrevIn + 0.995 * this.dcPrevOut;
      this.dcPrevIn = sample;
      this.dcPrevOut = dcOut;
      out[i] = Math.tanh(dcOut * 1.15) * this.smoothActive;
    }

    return true;
  }
}

registerProcessor('${VEHICLE_AUDIO_WORKLET_NAME}', GuanglvVehicleEngineProcessor);
`;
