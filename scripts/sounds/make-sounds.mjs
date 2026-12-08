// Generates the small UI sounds in assets/sounds (44.1 kHz, mono, 16-bit PCM, same as the others).
// Run: node scripts/sounds/make-sounds.mjs
// They are synthesised (soft bell partials with fast attack and exponential decay) so they stay
// subtle, short and royalty-free. complete.wav and levelup.wav are not touched.
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RATE = 44100;
const out = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'assets', 'sounds');

/** A bell-ish note: fundamental plus a few softly decaying partials. */
function note(buf, { at, freq, dur, amp, partials = [[1, 1], [2, 0.18], [2.76, 0.08]], attack = 0.004, decay = 6 }) {
  const start = Math.round(at * RATE);
  const n = Math.round(dur * RATE);
  for (let i = 0; i < n && start + i < buf.length; i++) {
    const t = i / RATE;
    const env = Math.min(1, t / attack) * Math.exp(-decay * t);
    let v = 0;
    for (const [mult, a] of partials) v += a * Math.sin(2 * Math.PI * freq * mult * t) * Math.exp(-decay * (mult - 1) * 0.35 * t);
    buf[start + i] += amp * env * v;
  }
}

function wav(name, seconds, draw) {
  const buf = new Float32Array(Math.round(seconds * RATE));
  draw(buf);
  // Short fade-out so the tail never clicks.
  const fade = Math.round(0.03 * RATE);
  for (let i = 0; i < fade; i++) buf[buf.length - 1 - i] *= i / fade;
  const data = Buffer.alloc(buf.length * 2);
  for (let i = 0; i < buf.length; i++) data.writeInt16LE(Math.max(-1, Math.min(1, buf[i])) * 32767 | 0, i * 2);
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8);
  h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(RATE, 24); h.writeUInt32LE(RATE * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(data.length, 40);
  writeFileSync(join(out, name), Buffer.concat([h, data]));
  console.log('wrote', name, `${seconds}s`);
}

// tick: the habit check. One soft glassy pluck, over almost before you notice it.
wav('tick.wav', 0.22, (b) => note(b, { at: 0, freq: 1318.5, dur: 0.22, amp: 0.32, decay: 22, partials: [[1, 1], [2, 0.12]] }));

// unlock: a reward found (cosmetic or achievement). Two rising bell notes and a quiet octave shimmer.
wav('unlock.wav', 0.9, (b) => {
  note(b, { at: 0, freq: 783.99, dur: 0.8, amp: 0.28, decay: 5 });
  note(b, { at: 0.11, freq: 1174.66, dur: 0.78, amp: 0.3, decay: 4.5 });
  note(b, { at: 0.11, freq: 2349.32, dur: 0.6, amp: 0.06, decay: 7, partials: [[1, 1]] });
});
