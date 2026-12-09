/**
 * „Aussprache“ im Persisch-Kurs: die Laute der Umschrift, die anders klingen als im Deutschen,
 * mit hörbaren Beispielen aus dem Kurs, und die Regeln „gesprochen statt geschrieben“.
 */
import { View } from 'react-native';
import { SOUNDS, findWord } from '@/src/persisch/course';
import { Card, PageTitle, Screen, Section, T, radius, space, useLayout, useTheme } from '@/src/ui';
import { LanguageButton } from '../start/LanguageButton';
import { Speaker } from './parts';

const RULES: [string, string][] = [
  ['ân → un', 'Tehrân → Tehrun, nân → nun, khiyâbân → khiyâbun'],
  ['ast → -e', 'gerân ast → gerun-e („ist teuer“)'],
  ['-id → -in', 'dârid → dârin, beravid → berin'],
  ['Kürzer', 'mikhâham → mikhâm, beravam → beram, yek → ye'],
  ['va → -o', 'khâhar va barâdar → khâhar-o barâdar'],
  ['dar → tu', 'dar Tehrân → tu Tehrun'],
];

export function SoundsScreen() {
  const { c } = useTheme();
  const { sidebar } = useLayout();
  return (
    <Screen tab>
      <PageTitle
        title="Aussprache"
        sub="Persisch steht hier in lateinischer Umschrift. Die meisten Buchstaben sprichst du wie im Deutschen – hier sind die Ausnahmen. Tippe auf den Lautsprecher neben einem Wort, um es zu hören."
        right={sidebar ? null : <LanguageButton />}
      />
      <Card pad={0} style={{ gap: 0 }}>
        {SOUNDS.map((s, i) => (
          <View key={s.sym} testID={`fa-sound-${i}`} style={{ flexDirection: 'row', gap: space.m, padding: space.l, borderTopWidth: i ? 1 : 0, borderTopColor: c.border }}>
            <View style={{ width: 52, height: 52, borderRadius: radius.m, alignItems: 'center', justifyContent: 'center', backgroundColor: c.primarySoft }}>
              <T v="title" c="primary">
                {s.sym}
              </T>
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: space.s }}>
              <T c="muted">{s.de}</T>
              {s.ex.map((t) => {
                const w = findWord(t);
                if (!w) return null;
                return (
                  <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
                    <Speaker item={w} size="s" />
                    <T w="700">{t}</T>
                    <T v="small" c="faint" style={{ flexShrink: 1 }}>
                      {w.de}
                    </T>
                  </View>
                );
              })}
            </View>
          </View>
        ))}
      </Card>
      <Section title="Gesprochen statt geschrieben">
        <Card style={{ gap: 0 }}>
          <T v="small" c="muted" style={{ paddingBottom: space.s }}>
            Gesprochenes Persisch klingt deutlich anders als geschriebenes. Du lernst hier nur die gesprochene Teheraner Form. Wo es einen Unterschied gibt, zeigt die Lektion die förmliche Variante zum Wiedererkennen.
          </T>
          {RULES.map(([rule, ex], i) => (
            <View key={rule} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: c.border }}>
              <T w="700">{rule}</T>
              <T c="muted" style={{ flexShrink: 1 }}>
                {ex}
              </T>
            </View>
          ))}
        </Card>
      </Section>
    </Screen>
  );
}
