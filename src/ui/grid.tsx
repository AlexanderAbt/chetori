/**
 * Bausteine für Übersichtsseiten, die am Laptop mehrere Spalten zeigen und am Handy
 * untereinander stehen.
 */
import { Children, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { useLayout } from './layout';
import { T } from './Text';
import { space } from './theme';

/** Große Überschrift einer Übersichtsseite, rechts Platz für einen Knopf. */
export function PageTitle({ title, sub, right }: { title: string; sub?: string; right?: ReactNode }) {
  const { phone } = useLayout();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
      <View style={{ flex: 1 }}>
        <T v={phone ? 'title' : 'display'}>{title}</T>
        {sub ? (
          <T v={phone ? 'small' : 'body'} c="muted">
            {sub}
          </T>
        ) : null}
      </View>
      {right}
    </View>
  );
}

/**
 * Hauptspalte und Randspalte. Am Laptop nebeneinander (die Randspalte ist schmaler), sonst
 * untereinander.
 */
export function Split({ main, aside, asideWidth = 360, stretch }: { main: ReactNode; aside: ReactNode; asideWidth?: number; /** beide Spalten gleich hoch */ stretch?: boolean }) {
  const { desktop } = useLayout();
  if (!desktop) {
    return (
      <View style={{ gap: space.l }}>
        {main}
        {aside}
      </View>
    );
  }
  return (
    <View style={{ flexDirection: 'row', alignItems: stretch ? 'stretch' : 'flex-start', gap: space.l }}>
      <View style={{ flex: 1, gap: space.l }}>{main}</View>
      <View style={{ width: asideWidth, gap: space.l }}>{aside}</View>
    </View>
  );
}

/**
 * Kacheln in einem Raster aus gleich breiten Spalten. Die Spaltenzahl ergibt sich aus der
 * Mindestbreite. Eine einzelne Kachel in der letzten Reihe bleibt so breit wie die anderen.
 * Mit `fill` teilen sich wenige Kacheln die ganze Zeile (für feste Gruppen wie die zwei Stapel).
 */
export function Tiles({ children, min = 220, max, fill }: { children: ReactNode; /** Mindestbreite einer Kachel */ min?: number; /** höchstens so viele Spalten */ max?: number; fill?: boolean }) {
  const { phone } = useLayout();
  const [width, setWidth] = useState(0);
  const list = Children.toArray(children);
  // am Handy untereinander in natürlicher Höhe
  if (phone) return <View style={{ gap: space.m }}>{list}</View>;
  const gap = space.m;
  const fit = width ? Math.max(1, Math.floor((width + gap) / (min + gap))) : 0;
  const cols = Math.min(fit, max ?? fit, fill ? Math.max(1, list.length) : fit);
  // ein halber Punkt Luft, damit Rundung keine Kachel in die nächste Reihe schiebt
  const each = cols ? Math.floor((width - gap * (cols - 1)) / cols - 0.5) : 0;
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ flexDirection: 'row', flexWrap: 'wrap', gap, alignItems: 'stretch' }}>
      {list.map((child, i) => (
        <View key={i} style={each ? { width: each } : { flexGrow: 1, flexShrink: 1, flexBasis: min, minWidth: min }}>
          {child}
        </View>
      ))}
    </View>
  );
}
