/**
 * Gemeinsame Bausteine für Hören & Lesen: Abdeckung je Text, Kennzeichen eines Texts,
 * „Dir fehlen noch n Wörter“, Auswahl eines Texts für Diktat und Nachsprechen.
 */
import { router } from 'expo-router';
import { forwardRef, useMemo, type ReactNode } from 'react';
import { ScrollView, View, type ScrollViewInstance } from 'react-native';
import { TEXTS, WORDS } from '@/src/content/pack';
import type { PackedText } from '@/src/content/types';
import { textCoverage, type Coverage } from '@/src/core/reading';
import { useKnown, useToday } from '@/src/state/hooks';
import { useApp } from '@/src/state/store';
import { Button, Card, Chip, Empty, Icon, MAX_WIDTH, Row, Screen, Section, T, goBack, space } from '@/src/ui';
import { KIND_LABEL, exampleSentences, learnRoute, lengthLabel, percent, unlockPlan } from './logic';

/** Abdeckung aller Texte mit dem aktuellen Wortschatz. */
export function useCoverages(): Map<string, Coverage> {
  const known = useKnown();
  return useMemo(() => new Map(TEXTS.map((t) => [t.id, textCoverage(t, known)])), [known]);
}

/** Inhalt einer Seite, der sich selbst scrollt (damit die Seite an eine Stelle springen kann). */
export const ScrollBody = forwardRef<ScrollViewInstance, { children?: ReactNode; top?: boolean }>(function ScrollBody({ children, top }, ref) {
  return (
    <ScrollView ref={ref} style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1 }}>
      <View style={{ width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center', paddingHorizontal: space.l, paddingTop: top ? space.l : space.s, paddingBottom: space.xl, gap: space.l }}>{children}</View>
    </ScrollView>
  );
});

/** contentStyle für Screen, wenn ScrollBody das Scrollen übernimmt. */
export const SCROLL_BODY_SCREEN = { maxWidth: '100%', paddingHorizontal: 0, paddingTop: 0, paddingBottom: 0 } as const;

export function CoverageChip({ cov }: { cov: Coverage }) {
  if (cov.status === 'ideal') return <Chip label={`${percent(cov.share)} · ideal`} tone="success" />;
  if (cov.status === 'ok') return <Chip label={`${percent(cov.share)} · passt`} tone="info" />;
  return <Chip label={percent(cov.share)} tone="muted" icon="lock" />;
}

/** Niveau, Art, Länge und Abdeckung als Marken. */
export function TextMeta({ text, cov }: { text: PackedText; cov?: Coverage }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }}>
      <Chip label={text.level} tone="primary" />
      <Chip label={text.long ? 'Lange Geschichte' : KIND_LABEL[text.kind]} />
      <Chip label={lengthLabel(text)} />
      {cov ? <CoverageChip cov={cov} /> : null}
    </View>
  );
}

/** „Dir fehlen noch n Wörter“ mit Knopf zu genau diesen Wörtern. */
export function UnlockHint({ cov, testID, compact }: { cov: Coverage; testID: string; compact?: boolean }) {
  const cards = useApp((s) => s.cards);
  const plan = unlockPlan(cov, cards);
  if (plan.need === 0) return null;
  const more = plan.need - plan.learning > plan.learn.length;
  return (
    <View style={{ gap: space.s }}>
      <T v={compact ? 'small' : 'body'} c="muted" testID={`${testID}-need`}>
        Dir fehlen noch {plan.need} {plan.need === 1 ? 'Wort' : 'Wörter'}.
        {plan.learning ? ` ${plan.learning} davon ${plan.learning === 1 ? 'ist' : 'sind'} schon in deiner Lernphase.` : ''}
      </T>
      {plan.learn.length ? (
        <Button
          label={more ? `Die ersten ${plan.learn.length} lernen` : plan.learn.length === 1 ? 'Dieses Wort lernen' : `Diese ${plan.learn.length} Wörter lernen`}
          icon="cards"
          variant="soft"
          size={compact ? 's' : 'm'}
          onPress={() => router.push(learnRoute(plan.learn) as never)}
          testID={testID}
        />
      ) : null}
    </View>
  );
}

/** Auswahl für Diktat und Nachsprechen: Beispielsätze bekannter Wörter und offene Texte, gehörte zuerst. */
export function TextPicker({ route, title, intro }: { route: '/diktat' | '/nachsprechen'; title: string; intro: string }) {
  const covs = useCoverages();
  const progress = useApp((s) => s.texts);
  const known = useKnown();
  const day = useToday();
  const examples = useMemo(() => exampleSentences(WORDS, known, day), [known, day]);
  const open = TEXTS.filter((t) => covs.get(t.id)?.status !== 'gesperrt');
  const heard = open.filter((t) => progress.get(t.id)?.days.length).sort((a, b) => Math.max(...progress.get(b.id)!.days) - Math.max(...progress.get(a.id)!.days));
  const rest = open.filter((t) => !progress.get(t.id)?.days.length);
  const name = route === '/diktat' ? 'dictation' : 'shadow';
  const row = (t: PackedText, i: number, all: PackedText[]) => (
    <Row
      key={t.id}
      icon={progress.get(t.id)?.days.length ? 'check' : t.kind === 'dialog' ? 'people' : 'book'}
      tone={progress.get(t.id)?.days.length ? 'success' : undefined}
      title={t.title}
      sub={`${t.level} · ${t.long ? 'Lange Geschichte' : KIND_LABEL[t.kind]} · ${t.titleDe}`}
      onPress={() => router.push(`${route}?id=${t.id}` as never)}
      last={i === all.length - 1}
      testID={`${name}-text-${t.id}`}
    />
  );
  return (
    <Screen back title={title} onBack={() => goBack('/hoeren')}>
      <T c="muted">{intro}</T>
      {examples.length < 4 && open.length === 0 ? (
        <Empty icon="book" title="Noch nichts Passendes" text="Lerne zuerst ein paar Wörter. Dann gibt es hier Sätze und Texte, die du verstehst." />
      ) : null}
      {examples.length >= 4 ? (
        <Card onPress={() => router.push(`${route}?mode=woerter` as never)} testID={`${name}-words`}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
            <Icon name="cards" color="primary" />
            <View style={{ flex: 1, gap: 2 }}>
              <T w="600">Beispielsätze deiner Wörter</T>
              <T v="small" c="muted">
                {examples.length} kurze Sätze mit Wörtern, die du schon kennst
              </T>
            </View>
            <Icon name="forward" size={18} color="faint" />
          </View>
        </Card>
      ) : null}
      {heard.length ? (
        <Section title="Schon gehört">
          <Card pad={0} style={{ paddingHorizontal: space.l, gap: 0 }}>
            {heard.map(row)}
          </Card>
        </Section>
      ) : null}
      {rest.length ? (
        <Section title={heard.length ? 'Weitere Texte' : 'Texte'}>
          <Card pad={0} style={{ paddingHorizontal: space.l, gap: 0 }}>
            {rest.map(row)}
          </Card>
        </Section>
      ) : null}
    </Screen>
  );
}

/** Seite für eine unbekannte ID. */
export function NotFound({ title, fallback }: { title: string; fallback: string }) {
  return (
    <Screen back title={title} onBack={() => router.replace(fallback as never)}>
      <Empty icon="alert" title="Nicht gefunden" text="Diesen Inhalt gibt es nicht (mehr)." />
      <Button label="Zur Übersicht" wide onPress={() => router.replace(fallback as never)} testID="notfound-back" />
    </Screen>
  );
}
