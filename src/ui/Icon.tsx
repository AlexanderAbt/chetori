/**
 * Eigene Strich-Symbole (24er Raster). So sehen sie auf dem iPhone und im Browser gleich aus,
 * ohne Schriftdatei.
 */
import Svg, { Circle, Path } from 'react-native-svg';
import { useTheme, type ColorName } from './theme';

const PATHS = {
  today: 'M12 3v2M12 19v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M3 12h2M19 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4M12 8a4 4 0 100 8 4 4 0 000-8z',
  cards: 'M7 7h13v11a2 2 0 01-2 2H9a2 2 0 01-2-2V7zM4 16V6a2 2 0 012-2h10',
  book: 'M4 5a2 2 0 012-2h5v17H6a2 2 0 00-2 2V5zM20 5a2 2 0 00-2-2h-5v17h5a2 2 0 012 2V5z',
  headphones: 'M4 14v-2a8 8 0 0116 0v2M4 14h3v6H6a2 2 0 01-2-2v-4zM20 14h-3v6h1a2 2 0 002-2v-4z',
  mic: 'M12 3a3 3 0 00-3 3v6a3 3 0 006 0V6a3 3 0 00-3-3zM5 11a7 7 0 0014 0M12 18v3M9 21h6',
  back: 'M15 5l-7 7 7 7',
  forward: 'M9 5l7 7-7 7',
  close: 'M6 6l12 12M18 6L6 18',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  play: 'M7 5l12 7-12 7V5z',
  pause: 'M8 5v14M16 5v14',
  stop: 'M7 7h10v10H7z',
  speaker: 'M4 10v4h3l5 4V6l-5 4H4zM15.5 9a4 4 0 010 6M18 6.5a8 8 0 010 11',
  slow: 'M12 6v6l4 2M12 3a9 9 0 100 18 9 9 0 000-18z',
  info: 'M12 11v6M12 7.5v.01M12 3a9 9 0 100 18 9 9 0 000-18z',
  person: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0',
  people: 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2.5 20a6.5 6.5 0 0113 0M16 4.3a3.5 3.5 0 010 6.4M18 14.5a6.5 6.5 0 013.5 5.5',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
  search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-4-4',
  flame: 'M12 3c1 3 5 5 5 10a5 5 0 01-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z',
  lock: 'M7 11V8a5 5 0 0110 0v3M6 11h12v9H6z',
  star: 'M12 4l2.5 5.2 5.7.8-4.1 4 1 5.7L12 17l-5.1 2.7 1-5.7-4.1-4 5.7-.8L12 4z',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  chart: 'M5 20V10M12 20V4M19 20v-7',
  pen: 'M4 20l4-1L19 8l-3-3L5 16l-1 4zM14 7l3 3',
  chat: 'M4 5h16v11H9l-5 4V5z',
  alert: 'M12 9v4M12 16.5v.01M12 3l9 16H3l9-16z',
  refresh: 'M4 12a8 8 0 0113.7-5.7L20 8M20 4v4h-4M20 12a8 8 0 01-13.7 5.7L4 16M4 20v-4h4',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6z',
  keyboard: 'M3 6h18v12H3zM7 10h.01M11 10h.01M15 10h.01M7 14h10',
  bolt: 'M13 3L5 13h6l-1 8 8-10h-6l1-8z',
  trophy: 'M8 4h8v6a4 4 0 01-8 0V4zM8 6H5a3 3 0 003 4M16 6h3a3 3 0 01-3 4M12 14v4M8 20h8',
  target: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 8a4 4 0 100 8 4 4 0 000-8z',
  globe: 'M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
  trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
  link: 'M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1',
  moon: 'M20 14A8 8 0 019 4a8 8 0 1011 10z',
  clock: 'M12 7v5l3 2M12 3a9 9 0 100 18 9 9 0 000-18z',
  download: 'M12 4v11M7 11l5 5 5-5M5 20h14',
  upload: 'M12 16V5M7 9l5-5 5 5M5 20h14',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 22, color = 'text', strokeWidth = 1.8, fill }: { name: IconName; size?: number; color?: ColorName | (string & {}); strokeWidth?: number; fill?: boolean }) {
  const { c } = useTheme();
  const stroke = color in c ? c[color as ColorName] : color;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d={PATHS[name]} stroke={stroke} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" fill={fill ? stroke : 'none'} />
      {name === 'target' ? <Circle cx={12} cy={12} r={1} fill={stroke} /> : null}
    </Svg>
  );
}
