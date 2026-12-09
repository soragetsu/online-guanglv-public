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
      { name: 'kind', defaultValue: 1, minValue: 0, maxValue: 4, automationRate: 'k-rate' },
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
        const intensity = Math.min(1.2, Math.max(0.25, msg.intensity ?? 0.8));
        const bursts = intensity > 0.7 ? 4 : 2;
        for (let b = 0; b < bursts; b++) {
          const delaySamples = Math.floor((b * (0.048 + this.rand01() * 0.045)) * sampleRate);
          this.backfireTimers.push({
            remain: delaySamples,
            amp: intensity * (1 - b * 0.16) * (0.78 + this.rand01() * 0.35),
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
        // 0. E-SCOOTER: Smooth FOC/PWM Inverter + Stator Torque Hum
        //    (Zero harsh pure sine wave!)
        // ============================================================
        const spdNorm = Math.min(1.3, speedKmh / 60);
        const torque = Math.min(1.0, thr * 0.85 + boostVal * 0.35);

        // Stator electromagnetic drive hum (115 - 310 Hz soft triangle-ish harmonics)
        const statorHz = 95 + spdNorm * 195 + torque * 42;
        this.subPhase += statorHz * invSr;
        if (this.subPhase >= 1) this.subPhase -= 1;
        const tri = 1 - 4 * Math.abs(this.subPhase - 0.5);
        const stator = Math.tanh(tri * (1.2 + torque * 0.9)) * (0.18 + torque * 0.24);

        // Inverter PWM carrier sideband shimmer (460 - 1480 Hz + soft micro-jitter, never piercing)
        const pwmHz = 440 + spdNorm * 760 + torque * 190 + boostVal * 180;
        this.pwmPhase += (pwmHz * (1 + pink * 0.008)) * invSr;
        if (this.pwmPhase >= 1) this.pwmPhase -= 1;
        // Softened asymmetric pulse modulated by torque
        const duty = 0.28 + torque * 0.22;
        const rawPwm = this.pwmPhase < duty ? 0.65 : -0.65;
        const pwmMod = 0.55 + 0.45 * Math.sin(this.subPhase * Math.PI * 4);

        // Secondary high-frequency switching silk (2.1 - 3.6 kHz very gentle filtered noise+carrier)
        const hiHz = 1850 + spdNorm * 1150 + boostVal * 320;
        this.pwmSubPhase += hiHz * invSr;
        if (this.pwmSubPhase >= 1) this.pwmSubPhase -= 1;
        const silk = (Math.sin(this.pwmSubPhase * Math.PI * 2) * 0.22 + white * 0.35) * (0.08 + torque * 0.14);

        const pwmFiltered = this.fPwm.process(rawPwm * pwmMod + silk, 680 + spdNorm * 1150 + torque * 350, 1.35, sr);
        const wheelWhirr = this.fIntake.process(pink, 360 + spdNorm * 780, 0.9, sr).bp * (0.14 + spdNorm * 0.42);

        const idleFloor = 0.06;
        const moveScale = idleFloor + Math.min(1.0, spdNorm * 0.95 + torque * 0.65);
        sample = (stator * 0.82 + pwmFiltered.bp * (0.34 + torque * 0.28) + wheelWhirr * 0.65) * moveScale;
        sample = this.fBody.process(sample, 2400 + spdNorm * 1600, 0.72, sr).lp * 1.15;
      } else {
        // ============================================================
        // 1..4 COMBUSTION ENGINES: Physical Firing Pulse + Formants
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
          // CONVERTIBLE: High-revving V6/V8 sports exhaust (barky mid-high + turbo)
          cyls = 6;
          exhaustF1 = 250 + (rpm / 8000) * 320;
          exhaustQ1 = 2.3;
          exhaustF2 = 640 + (rpm / 8000) * 680 + thr * 240;
          exhaustQ2 = 2.1;
          intakeF = 520 + (rpm / 8000) * 700;
          intakeQ = 1.25;
          bodyLp = 1450 + thr * 1950 + boostVal * 950;
          drive = 2.15 + thr * 1.25;
          pulseDecaySec = 0.0058;
          subWeight = 0.34;
          airWeight = 0.34;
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
          airWeight = 0.58;
        } else if (kind === 3) {
          // TAXI: Light, smooth inline-4 commuter cabin (focused in 260-700 Hz, lean sub-bass)
          cyls = 4;
          exhaustF1 = 245 + (rpm / 5800) * 230;
          exhaustQ1 = 1.85;
          exhaustF2 = 560 + (rpm / 5800) * 520;
          exhaustQ2 = 1.45;
          intakeF = 480 + (rpm / 5800) * 540;
          intakeQ = 1.05;
          bodyLp = 1280 + thr * 1150;
          drive = 1.2 + thr * 0.5;
          pulseDecaySec = 0.0072;
          subWeight = 0.09;
          airWeight = 0.28;
        } else {
          // BUS: Low-RPM heavy inline-6 diesel pulse + clatter knock
          cyls = 6;
          exhaustF1 = 62 + (rpm / 2700) * 46;
          exhaustQ1 = 2.25;
          exhaustF2 = 148 + (rpm / 2700) * 110;
          exhaustQ2 = 1.5;
          intakeF = 180 + (rpm / 2700) * 170;
          intakeQ = 0.95;
          bodyLp = 580 + thr * 520;
          drive = 1.65 + thr * 0.85;
          pulseDecaySec = 0.0145;
          subWeight = 0.72;
          airWeight = 0.36;
          knockWeight = 0.42;
        }

        // Firing frequency (4-stroke: cyls / 2 firings per revolution)
        const fireHz = Math.max(12, (rpm / 60) * (cyls * 0.5) * this.cycleJitter);
        this.crankPhase += fireHz * invSr;
        if (this.crankPhase >= 1) {
          this.crankPhase -= 1;
          this.cylIndex = (this.cylIndex + 1) % cyls;
          // Uneven firing bank signature (V6/V8 sports & SUV slightly rougher; taxi smoother)
          const bankMod = kind === 1 ? (this.cylIndex % 2 === 0 ? 1.12 : 0.88)
            : kind === 2 ? (this.cylIndex % 3 === 0 ? 1.16 : 0.92)
            : kind === 4 ? (this.cylIndex % 2 === 0 ? 1.14 : 0.86)
            : 1.0;
          this.cycleJitter = 1 + this.randSigned() * (kind === 3 ? 0.012 : 0.026);
          this.cycleAmp = bankMod * (0.91 + this.rand01() * 0.18);
          this.pulseEnv = Math.min(1.35, this.pulseEnv * 0.25 + this.cycleAmp);
          if (knockWeight > 0) {
            this.knockEnv = 0.85 + this.rand01() * 0.35;
          }
        }

        // Sub-crankshaft harmonic (half-order rumble for deep mechanical body)
        const crankHz = Math.max(8, rpm / 60);
        this.subPhase += crankHz * invSr;
        if (this.subPhase >= 1) this.subPhase -= 1;

        const decayCoeff = Math.exp(-invSr / pulseDecaySec);
        this.pulseEnv *= decayCoeff;
        this.knockEnv *= Math.exp(-invSr / 0.0024);

        // Asymmetric combustion wave + sub-order rumble
        const p = this.crankPhase;
        const asymPulse = (Math.sin(p * Math.PI * 2) + 0.45 * Math.sin(p * Math.PI * 4) + 0.2 * Math.sin(p * Math.PI * 6)) * this.pulseEnv;
        const subRumble = Math.sin(this.subPhase * Math.PI * 2) * subWeight * (0.65 + thr * 0.55);

        // Modulated exhaust & intake gas flow noise (eliminates pure-oscillator flatness!)
        const gasTurbulence = pink * (0.28 + this.pulseEnv * 0.72) * (0.45 + thr * 0.85) * airWeight;
        const rawCombustion = Math.tanh((asymPulse * (0.65 + thr * 0.55) + subRumble + gasTurbulence) * drive);

        // Dual exhaust resonant formants + intake roar
        const ex1 = this.fExhaust1.process(rawCombustion, exhaustF1, exhaustQ1, sr).bp;
        const ex2 = this.fExhaust2.process(rawCombustion, exhaustF2, exhaustQ2, sr).bp;
        const intake = this.fIntake.process(pink * (0.35 + thr * 0.95) * (0.55 + this.pulseEnv * 0.45), intakeF, intakeQ, sr).bp;

        // Diesel mechanical injection knock transient (Bus)
        let dieselKnock = 0;
        if (knockWeight > 0) {
          const knockExc = (white * 0.65 + Math.sin(p * Math.PI * 12) * 0.35) * this.knockEnv;
          dieselKnock = this.fKnock.process(knockExc, 1280 + (rpm / 2700) * 420, 2.2, sr).bp * knockWeight * (0.82 - thr * 0.15);
        }

        const formantMix = kind === 1
          ? ex1 * 0.58 + ex2 * 0.56 + rawCombustion * 0.34 + intake * 0.32
          : kind === 2
            ? ex1 * 1.05 + ex2 * 0.52 + subRumble * 0.58 + intake * 0.66
            : kind === 3
              ? ex1 * 0.66 + ex2 * 0.54 + intake * 0.38
              : ex1 * 0.88 + ex2 * 0.44 + rawCombustion * 0.38 + intake * 0.32 + dieselKnock;

        sample = this.fBody.process(formantMix, bodyLp, 0.75, sr).lp;

        // Turbo spool whine (strong on convertible boost; subtle diesel turbo whistle on bus)
        const targetTurbo = kind === 1
          ? Math.min(1, boostVal * 0.95 + Math.max(0, thr - 0.55) * (rpm / 7500) * 0.7)
          : kind === 4
            ? Math.min(0.42, thr * (rpm / 2600) * 0.45)
            : 0;
        this.turboPressure += (targetTurbo - this.turboPressure) * (targetTurbo > this.turboPressure ? 0.0007 : 0.0014);

        if (this.turboPressure > 0.03) {
          const turboHz = kind === 1
            ? 2100 + this.turboPressure * 3400 + (rpm / 8000) * 900
            : 1450 + this.turboPressure * 1350;
          this.turboPhase += turboHz * invSr;
          if (this.turboPhase >= 1) this.turboPhase -= 1;
          const whistleRaw = Math.sin(this.turboPhase * Math.PI * 2) * 0.55 + white * 0.45;
          const whistle = this.fTurbo.process(whistleRaw, turboHz, 5.5, sr).bp;
          sample += whistle * this.turboPressure * (kind === 1 ? 0.24 : 0.10);
        }

        // Exhaust Backfire Crackle & Pop (Convertible)
        if (this.backfireTimers.length > 0) {
          for (let t = this.backfireTimers.length - 1; t >= 0; t--) {
            const item = this.backfireTimers[t];
            item.remain--;
            if (item.remain <= 0) {
              this.backfireEnv = Math.min(1.4, this.backfireEnv + item.amp);
              this.backfireSubEnv = Math.min(1.2, this.backfireSubEnv + item.amp * 0.9);
              this.backfireTimers.splice(t, 1);
            }
          }
        }
        if (this.backfireEnv > 0.001 || this.backfireSubEnv > 0.001) {
          const crack = this.fBackfire.process(white, 820 + this.backfireEnv * 650, 1.4, sr).bp * this.backfireEnv;
          const thump = Math.sin(this.subPhase * Math.PI * 4) * this.backfireSubEnv * 0.55;
          sample += Math.tanh((crack * 1.6 + thump) * 1.4) * 0.58;
          this.backfireEnv *= Math.exp(-invSr / 0.022);
          this.backfireSubEnv *= Math.exp(-invSr / 0.048);
        }

        // Blow-Off Valve (BOV) "Psssh-tu-tu" whoosh on throttle lift after boost
        if (this.bovEnv > 0.001) {
          this.bovFlutterPhase += 28 * invSr;
          if (this.bovFlutterPhase >= 1) this.bovFlutterPhase -= 1;
          const flutter = 0.62 + 0.38 * Math.sin(this.bovFlutterPhase * Math.PI * 2);
          const bovFreq = 1900 + this.bovEnv * 2600;
          const bovSig = this.fBov.process(white * 0.75 + pink * 0.25, bovFreq, 2.4, sr).bp;
          sample += bovSig * this.bovEnv * flutter * 0.52;
          this.bovEnv *= Math.exp(-invSr / 0.145);
        }

        // Starter motor cranking overlay (during ignition envelope)
        if (this.crankEnv > 0) {
          const crankRate = this.crankKind === 4 ? 5.2 : this.crankKind === 1 ? 8.8 : 7.0;
          this.crankPhaseOsc += crankRate * invSr;
          if (this.crankPhaseOsc >= 1) this.crankPhaseOsc -= 1;
          const compressPulse = Math.pow(Math.max(0, Math.sin(this.crankPhaseOsc * Math.PI * 2)), 2);
          const gearWhir = Math.sin(this.crankPhaseOsc * Math.PI * 2 * 14) * 0.35 + pink * 0.4;
          const crankSig = (compressPulse * 0.55 + gearWhir * compressPulse) * Math.min(1, this.crankEnv * 4);
          sample = sample * (1 - Math.min(0.55, this.crankEnv)) + crankSig * 0.45;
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
