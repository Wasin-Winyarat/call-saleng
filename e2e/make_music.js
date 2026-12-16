// เพลงประกอบวิดีโอสาธิต — สังเคราะห์เองทั้งหมดด้วยโค้ด (ไม่ใช้เพลง/ตัวอย่างเสียงของใคร ไม่มีปัญหาลิขสิทธิ์)
// แนว corporate/upbeat เบาๆ สำหรับ present: 104 BPM, C major, คอร์ด C–G–Am–F วนทุก 4 ห้อง
// โครงตามวิดีโอ: 0–9 intro (pad + arpeggio) → 9–56 groove เต็ม (จอจริง) → 56–60 build → 60–66 outro จางหายพร้อมฉากดำ
//
// รัน: cd e2e; node make_music.js   → pitch/video/music.wav (build_video.js เรียกให้เองถ้ายังไม่มีไฟล์)

const fs = require('fs');
const path = require('path');

const SR = 44100;
const BPM = 104;
const BEAT = 60 / BPM;
const BAR = BEAT * 4;

// คอร์ด (MIDI) — ราก + โน้ตในคอร์ด
const CHORDS = [
  { root: 48, notes: [60, 64, 67] }, // C
  { root: 43, notes: [59, 62, 67] }, // G
  { root: 45, notes: [57, 60, 64] }, // Am
  { root: 41, notes: [57, 60, 65] }, // F
];
const hz = (m) => 440 * 2 ** ((m - 69) / 12);

// ระดับความเข้มของแต่ละชั้นเสียงตามเวลาในวิดีโอ (0–1)
function env(t, total) {
  const ramp = (a, b) => Math.max(0, Math.min(1, (t - a) / (b - a)));
  const intro = t < 9;
  const outro = t >= 60;
  return {
    pad: 1,
    arp: ramp(0.5, 3),
    bass: intro ? ramp(6, 9) * 0.6 : outro ? 1 - ramp(60, 63) : 1,
    drums: intro ? ramp(7.5, 9) * 0.5 : outro ? 1 - ramp(60, 61.5) : t >= 56 ? 1.15 : 1,
    hats: intro ? 0 : outro ? 0 : 1,
    master: Math.min(ramp(0, 1.2), 1 - ramp(total - 2.2, total - 0.05)),
  };
}

function render(total) {
  const n = Math.ceil(total * SR);
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  let seed = 12345;
  const noise = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x3fffffff - 1; };

  const add = (buf, i, v) => { if (i >= 0 && i < n) buf[i] += v; };

  // โน้ต 1 ตัว: เสียงพื้นฐาน + ฮาร์มอนิก, attack/decay แบบ exponential
  function note(start, dur, freq, { gain = 0.1, attack = 0.005, decay = 0.3, harm = [1, 0.3, 0.1], pan = 0, vibrato = 0 } = {}) {
    const s0 = Math.floor(start * SR);
    const len = Math.floor((dur + decay * 4) * SR);
    const gl = gain * Math.SQRT2 * Math.cos((pan + 1) * Math.PI / 4); // equal-power pan
    const gr = gain * Math.SQRT2 * Math.sin((pan + 1) * Math.PI / 4);
    for (let k = 0; k < len; k += 1) {
      const t = k / SR;
      const a = t < attack ? t / attack : t < dur ? Math.exp(-(t - attack) / (decay * 3)) : Math.exp(-(dur - attack) / (decay * 3)) * Math.exp(-(t - dur) / decay);
      if (a < 1e-4 && t > dur) break;
      const ph = 2 * Math.PI * freq * t + (vibrato ? vibrato * Math.sin(2 * Math.PI * 5 * t) : 0);
      let v = 0;
      for (let h = 0; h < harm.length; h += 1) v += harm[h] * Math.sin(ph * (h + 1));
      add(L, s0 + k, v * a * gl);
      add(R, s0 + k, v * a * gr);
    }
  }

  const bars = Math.ceil(total / BAR);
  for (let b = 0; b < bars; b += 1) {
    const t0 = b * BAR;
    const chord = CHORDS[b % 4];
    const e = env(t0, total);

    // pad — คอร์ดยาวทั้งห้อง นุ่ม
    chord.notes.forEach((m, i) => note(t0, BAR, hz(m), {
      gain: 0.05 * e.pad, attack: 0.6, decay: 0.5, harm: [1, 0.18, 0.05], pan: (i - 1) * 0.5, vibrato: 0.002,
    }));

    for (let s = 0; s < 8; s += 1) {
      const t = t0 + s * BEAT / 2;
      if (t >= total) break;
      const es = env(t, total);
      // arpeggio — 8th note ขึ้นลงในคอร์ด สูงขึ้น 1 อ็อกเทฟ
      const order = [0, 1, 2, 1, 0, 2, 1, 2];
      const m = chord.notes[order[s]] + 12;
      note(t, 0.12, hz(m), { gain: 0.06 * es.arp, attack: 0.003, decay: 0.12, harm: [1, 0.45, 0.2, 0.08], pan: s % 2 ? 0.35 : -0.35 });
      // echo เบาๆ ของ arpeggio (ฝั่งตรงข้าม)
      note(t + BEAT * 0.75, 0.1, hz(m), { gain: 0.016 * es.arp, attack: 0.003, decay: 0.12, harm: [1, 0.3], pan: s % 2 ? -0.6 : 0.6 });
    }

    for (let q = 0; q < 4; q += 1) {
      const t = t0 + q * BEAT;
      if (t >= total) break;
      const eq = env(t, total);
      // bass — ราก 1/4 โน้ต (จังหวะที่ 4 ขึ้นอ็อกเทฟ)
      note(t, BEAT * 0.8, hz(chord.root + (q === 3 ? 12 : 0)), { gain: 0.11 * eq.bass, attack: 0.008, decay: 0.18, harm: [1, 0.35, 0.1] });

      // kick ทุกจังหวะ (เบาลงในจังหวะ 2, 4)
      if (eq.drums > 0) {
        const s0 = Math.floor(t * SR);
        const kg = (q % 2 === 0 ? 0.2 : 0.11) * eq.drums;
        let ph = 0;
        for (let k = 0; k < 0.28 * SR; k += 1) {
          const tt = k / SR;
          ph += 2 * Math.PI * (48 + 110 * Math.exp(-tt * 28)) / SR;
          const v = Math.sin(ph) * Math.exp(-tt * 11) * kg;
          add(L, s0 + k, v); add(R, s0 + k, v);
        }
        // clap จังหวะ 2, 4 — noise สั้นๆ
        if (q % 2 === 1) {
          let lp = 0;
          for (let k = 0; k < 0.18 * SR; k += 1) {
            const tt = k / SR;
            const x = noise();
            lp += 0.35 * (x - lp);
            const v = (x - lp) * Math.exp(-tt * 22) * 0.06 * eq.drums;
            add(L, s0 + k, v * 0.9); add(R, s0 + k, v);
          }
        }
      }
      // hi-hat บน off-beat
      if (eq.hats > 0) {
        const s0 = Math.floor((t + BEAT / 2) * SR);
        let prev = 0;
        for (let k = 0; k < 0.05 * SR; k += 1) {
          const x = noise();
          const v = (x - prev) * Math.exp(-(k / SR) * 70) * 0.018 * eq.hats;
          prev = x;
          add(L, s0 + k, v * 0.7); add(R, s0 + k, v);
        }
      }
    }
  }

  // ระดับรวม + soft clip + fade
  let peak = 0;
  for (let i = 0; i < n; i += 1) {
    const m = env(i / SR, total).master;
    L[i] = Math.tanh(L[i] * 1.1) * m;
    R[i] = Math.tanh(R[i] * 1.1) * m;
    peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  }
  const norm = 0.85 / (peak || 1);
  return { L, R, n, norm };
}

function writeWav(file, { L, R, n, norm }) {
  const buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i += 1) {
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i] * norm)) * 32767), 44 + i * 4);
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i] * norm)) * 32767), 46 + i * 4);
  }
  fs.writeFileSync(file, buf);
}

function makeMusic(total = 66, out = path.join(__dirname, '..', 'pitch', 'video', 'music.wav')) {
  writeWav(out, render(total));
  return out;
}

module.exports = { makeMusic };

if (require.main === module) {
  const out = makeMusic(Number(process.argv[2]) || 66);
  console.log(`🎵 ${path.relative(path.join(__dirname, '..'), out)}`);
}
