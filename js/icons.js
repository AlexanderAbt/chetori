// Inline-SVG-Icons (stroke = currentColor), 24er Raster
const P = {
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  speaker: '<path d="M4 9.5v5h3.6l4.9 4V5.5l-4.9 4H4z" fill="currentColor" stroke-linejoin="round"/><path class="w1" d="M16 9.2a4 4 0 010 5.6"/><path class="w2" d="M18.6 6.6a7.6 7.6 0 010 10.8"/>',
  snail: '<path d="M2.5 18.5h13.5a4.5 4.5 0 004.5-4.5v-2"/><circle cx="10.5" cy="12.5" r="5"/><path d="M10.5 12.5a1.6 1.6 0 113.2 0 3.3 3.3 0 01-6.6 0"/><path d="M20.5 12l.8-3.2M18.6 12.4l-.4-3.2"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0013 0M12 17.5V21"/>',
  ear: '<path d="M6.5 9a5.5 5.5 0 1111 0c0 2.8-1.8 3.8-2.8 5.2S13.5 18.5 11 18.5a2.8 2.8 0 01-2.8-2.8"/>',
  bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 00-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0012 3z"/>',
  book: '<path d="M4 5.5A1.5 1.5 0 015.5 4H19v14H5.5A1.5 1.5 0 004 19.5v-14z"/><path d="M4 19.5A1.5 1.5 0 005.5 21H19v-3"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  home: '<path d="M4 10.5L12 4l8 6.5V20a1 1 0 01-1 1h-4.5v-6h-5v6H5a1 1 0 01-1-1v-9.5z"/>',
  cards: '<rect x="3" y="6" width="14" height="14" rx="2.5"/><path d="M7 3h11.5A2.5 2.5 0 0121 5.5V17"/>',
  wave: '<path d="M3 12h2M7 8v8M11 5v14M15 9v6M19 7v10"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/>',
  flame: '<path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 01-10 0c0-2 1-3.5 2-4.5.3 1.7 1.2 2.7 2 3 0-3 0-5.5 1-8.5z"/>',
  cloud: '<path d="M7 18a4.5 4.5 0 01-.6-9A6 6 0 0118 9.5a4 4 0 01-.5 8.5H7z"/>',
  chevron: '<path d="M9 5l7 7-7 7"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  refresh: '<path d="M4 12a8 8 0 0113.7-5.6L20 9M20 4v5h-5"/><path d="M20 12a8 8 0 01-13.7 5.6L4 15M4 20v-5h5"/>',
};

export function icon(name, cls = '') {
  return `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`;
}

// Bildmarke: Sprechblase
export const logo = `<svg class="logo" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="9" fill="var(--brand)"/><path d="M8 9.5h16a2.5 2.5 0 012.5 2.5v6.5a2.5 2.5 0 01-2.5 2.5h-8.5L11 24.5V21H8a2.5 2.5 0 01-2.5-2.5V12A2.5 2.5 0 018 9.5z" fill="#fff"/><circle cx="11.5" cy="15.2" r="1.5" fill="var(--brand)"/><circle cx="16" cy="15.2" r="1.5" fill="var(--brand)"/><circle cx="20.5" cy="15.2" r="1.5" fill="var(--accent)"/></svg>`;

// Lautsprecher-Knopf direkt neben einem persischen Text
export const spk = (attrs = '', size = '') => `<button class="spk ${size}" ${attrs} aria-label="Anhören">${icon('speaker')}</button>`;
