/**
 * Erzeugt die dezenten Töne für richtig, falsch und fertig als kleine WAV-Dateien.
 *
 *   tsx tools/make-sounds.ts      schreibt assets/sounds/{ok,wrong,done}.wav
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const RATE = 22050;
type Note = { freq: number; start: number; length: number; gain?: number };

function render(notes: Note[], total: number): Buffer {
  const samples = new Float32Array(Math.ceil(total * RATE));
  for (const n of notes) {
    const from = Math.floor(n.start * RATE);
    const count = Math.floor(n.length * RATE);
    for (let i = 0; i < count && from + i < samples.length; i++) {
      const t = i / RATE;
      // weicher Anschlag, ausklingend; etwas Oberton für einen warmen Klang
      const envelope = Math.min(1, t / 0.008) * Math.exp(-t * (5 / n.length));
      const wave = Math.sin(2 * Math.PI * n.freq * t) + 0.25 * Math.sin(4 * Math.PI * n.freq * t);
      samples[from + i] += wave * envelope * (n.gain ?? 0.28);
    }
  }
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((v, i) => data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), i * 2));
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(RATE, 24);
  header.writeUInt32LE(RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

const out = join(__dirname, '..', 'assets', 'sounds');
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'ok.wav'), render([{ freq: 659.25, start: 0, length: 0.14 }, { freq: 880, start: 0.09, length: 0.22 }], 0.34));
writeFileSync(join(out, 'wrong.wav'), render([{ freq: 220, start: 0, length: 0.22, gain: 0.3 }, { freq: 196, start: 0.1, length: 0.24, gain: 0.26 }], 0.36));
writeFileSync(join(out, 'done.wav'), render([{ freq: 523.25, start: 0, length: 0.2 }, { freq: 659.25, start: 0.12, length: 0.2 }, { freq: 783.99, start: 0.24, length: 0.2 }, { freq: 1046.5, start: 0.36, length: 0.4 }], 0.8));
console.log('Töne geschrieben nach', out);
