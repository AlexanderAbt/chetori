// Schreibt src/persisch/audioFiles.ts: zu jeder Aufnahme in audio/index.json ein `require`,
// damit die MP3-Dateien in die iPhone-App und die Web-App gebündelt werden (offline nutzbar).
// Läuft automatisch am Ende von generate-audio.mjs und split-batch.mjs; von Hand:
//   node tools/persisch/audio-map.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

export function writeAudioMap() {
  const idxPath = join(ROOT, 'audio/index.json');
  const idx = existsSync(idxPath) ? JSON.parse(readFileSync(idxPath, 'utf8')) : { items: {} };
  const files = [...new Set(Object.values(idx.items || {}))].sort();
  const missing = files.filter((f) => !existsSync(join(ROOT, 'audio', f)));
  if (missing.length) throw new Error(`In audio/index.json, aber nicht in audio/: ${missing.slice(0, 5).join(', ')}${missing.length > 5 ? ' …' : ''}`);
  const body = files.map((f) => `  '${f}': require('../../audio/${f}'),`).join('\n');
  const out = `// Automatisch erzeugt von tools/persisch/audio-map.mjs – nicht von Hand ändern.
// Zu jeder Aufnahme aus audio/index.json die gebündelte Datei.
/* eslint-disable @typescript-eslint/no-require-imports */
export const AUDIO_FILES: Record<string, number> = {
${body}
};
`;
  writeFileSync(join(ROOT, 'src/persisch/audioFiles.ts'), out);
  return files.length;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  console.log(`src/persisch/audioFiles.ts: ${writeAudioMap()} Aufnahmen`);
}
