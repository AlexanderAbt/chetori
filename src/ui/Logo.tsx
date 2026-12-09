/**
 * Das Zeichen von Polly: ein P, das zugleich der Papagei ist. Es besteht aus wenigen
 * geometrischen Formen: Rechteck und Halbkreis (Körper und Kopf), Viertelkreis (Flügel und
 * Hakenschnabel), Kreis (Auge), schräger Schnitt (Schwanz).
 *
 * Raster 100 × 100. Die Grundlinie des P liegt bei y = 76, die Schwanzspitze reicht darunter.
 */
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useTheme } from './theme';

const BODY = 'M20 10H46A27 27 0 0 1 46 64H42V76L20 92Z';
const WING = 'M20 44A22 22 0 0 1 42 66V76L20 92Z';
const BEAK = 'M72.4 28H94A22 22 0 0 1 72 50Z';

type MarkColors = { body: string; wing: string; beak: string; eye: string; pupil: string };

function Mark({ k }: { k: MarkColors }) {
  return (
    <>
      <Path d={BODY} fill={k.body} />
      <Path d={WING} fill={k.wing} />
      <Circle cx={47} cy={33} r={9.5} fill={k.eye} />
      <Circle cx={49.4} cy={33} r={4.4} fill={k.pupil} />
      <Path d={BEAK} fill={k.beak} />
    </>
  );
}

function useMarkColors(onColor?: boolean): MarkColors {
  const { c } = useTheme();
  // auf farbigem Grund: weißer Körper, dunkler Flügel und Schnabel
  if (onColor) return { body: '#FFFFFF', wing: '#18181B', beak: '#18181B', eye: c.primary, pupil: '#18181B' };
  return { body: c.primary, wing: c.accent, beak: c.accent, eye: '#FFFFFF', pupil: '#18181B' };
}

/** Das Zeichen allein. `onColor` für die Darstellung auf der Markenfarbe. */
export function Logo({ size = 40, onColor }: { size?: number; onColor?: boolean }) {
  const k = useMarkColors(onColor);
  return (
    <Svg width={size} height={size} viewBox="2 0 100 100">
      <Mark k={k} />
    </Svg>
  );
}

/** Das Zeichen als Anfangsbuchstabe des Namens: „Polly“. Die Buchstaben „olly“ sind aus denselben Formen gebaut. */
export function Wordmark({ height = 36 }: { height?: number }) {
  const { c } = useTheme();
  const k = useMarkColors();
  const s = 15; // Strichstärke der Buchstaben
  const x = 98;
  const l1 = x + 48;
  const l2 = l1 + s + 8;
  const y = l2 + s + 9;
  return (
    <Svg width={(height * 262) / 104} height={height} viewBox="14 0 262 104" accessibilityLabel="Polly">
      <Mark k={k} />
      <Circle cx={x + 20} cy={56} r={20 - s / 2} fill="none" stroke={c.text} strokeWidth={s} />
      <Rect x={l1} y={10} width={s} height={66} fill={c.text} />
      <Rect x={l2} y={10} width={s} height={66} fill={c.text} />
      <Path d={`M${y} 36h${s + 1}l11 27l11 -27h${s + 1}l-25.5 60h${-s - 1}l8.3 -19.5Z`} fill={c.text} />
    </Svg>
  );
}

/** Das Zeichen mit ein paar bunten Formen drumherum: für das Ende einer Sitzung und für Meilensteine. */
export function Cheer({ size = 120 }: { size?: number }) {
  const { c } = useTheme();
  const k = useMarkColors();
  return (
    <Svg width={(size * 180) / 110} height={size} viewBox="-38 -6 180 110">
      <Circle cx={-20} cy={22} r={6} fill={c.accent} />
      <Rect x={-28} y={58} width={11} height={11} fill={c.primary} transform="rotate(20 -22 64)" />
      <Path d="M-4 4l10 4l-8 7z" fill={c.text} />
      <Path d="M112 6l12 3l-9 9z" fill={c.primary} />
      <Circle cx={124} cy={66} r={7} fill={c.accent} />
      <Rect x={106} y={84} width={10} height={10} fill={c.text} transform="rotate(-18 111 89)" />
      <Circle cx={-6} cy={90} r={4} fill={c.text} />
      <Mark k={k} />
    </Svg>
  );
}
