/**
 * Startseite: Persisch oder Französisch. Je Sprache eine Karte mit dem Stand (was ansteht, Serie,
 * Fortschritt) und einem Knopf. Die zuletzt gewählte Sprache trägt die Hauptaktion.
 */
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { WORDS } from '@/src/content/pack';
import { LESSONS, lessonNo } from '@/src/persisch/course';
import { dueCards, isDone, streak as faStreak, usePersian } from '@/src/persisch/store';
import { useDue, useKnown, useStreak } from '@/src/state/hooks';
import { getDeviceValue, useApp } from '@/src/state/store';
import { Button, Card, Icon, ProgressBar, Screen, T, Tiles, Wordmark, radius, space, useLayout, useTheme } from '@/src/ui';
import { openLanguage, type Lang } from './language';

export function StartScreen() {
  const { c } = useTheme();
  const { phone } = useLayout();
  const name = useApp((s) => s.profile?.name ?? '');
  const last = getDeviceValue<Lang>('lang:last') ?? 'fa';

  // Persisch
  const progress = usePersian((s) => s.progress);
  const faNext = LESSONS.find((l) => !isDone(progress, l.id)) ?? null;
  const faDone = LESSONS.filter((l) => isDone(progress, l.id)).length;
  const faDue = dueCards(progress).length;
  const faDays = faStreak(progress);

  // Französisch
  const due = useDue();
  const known = useKnown();
  const frStreak = useStreak();

  return (
    <Screen width="wide">
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: phone ? 0 : space.m }}>
        <Wordmark height={phone ? 36 : 44} />
        <Pressable
          testID="start-profile"
          accessibilityRole="button"
          accessibilityLabel="Profil"
          onPress={() => router.push('/profil')}
          style={({ pressed }) => ({ width: 42, height: 42, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface, opacity: pressed ? 0.6 : 1 })}>
          <T w="600">{name.slice(0, 1).toUpperCase() || '?'}</T>
        </Pressable>
      </View>
      <View style={{ gap: 2, paddingTop: phone ? space.m : space.xl, paddingBottom: space.s }}>
        <T v={phone ? 'title' : 'display'}>{name ? `Hallo ${name}` : 'Hallo'}</T>
        <T c="muted">Welche Sprache lernst du heute?</T>
      </View>
      <Tiles min={340} fill>
        <LanguageCard
          lang="fa"
          title="Persisch"
          sub="Gesprochenes Teheraner Alltagspersisch · A1 bis A2"
          primary={last === 'fa'}
          action={faDone ? 'Persisch weiterlernen' : 'Mit Persisch beginnen'}
          days={faDays}
          figures={[
            { value: faDue, label: faDue === 1 ? 'Karte fällig' : 'Karten fällig' },
            { value: faDone, label: faDone === 1 ? 'Lektion geschafft' : 'Lektionen geschafft' },
          ]}>
          <View style={{ gap: space.s }}>
            <ProgressBar value={faDone / LESSONS.length} />
            <T v="small" c="muted" numberOfLines={1}>
              {faNext ? `Als Nächstes: Lektion ${lessonNo(faNext)} · ${faNext.title} – ${faNext.subtitle}` : 'Alle Lektionen geschafft'}
            </T>
          </View>
        </LanguageCard>
        <LanguageCard
          lang="fr"
          title="Französisch"
          sub="Vokabeln, Lektionen, Hören, Sprechen · A1 bis B2"
          primary={last === 'fr'}
          action={known.size ? 'Französisch weiterlernen' : 'Mit Französisch beginnen'}
          days={frStreak.count}
          figures={[
            { value: due.count, label: due.count === 1 ? 'Karte fällig' : 'Karten fällig' },
            { value: due.newLeft, label: due.newLeft === 1 ? 'neues Wort heute' : 'neue Wörter heute' },
          ]}>
          <View style={{ gap: space.s }}>
            <ProgressBar value={known.size / WORDS.length} />
            <T v="small" c="muted" numberOfLines={1}>
              {known.size} von {WORDS.length} Wörtern bekannt
            </T>
          </View>
        </LanguageCard>
      </Tiles>
    </Screen>
  );
}

function LanguageCard({ lang, title, sub, primary, action, days, figures, children }: { lang: Lang; title: string; sub: string; primary: boolean; action: string; days: number; figures: { value: number; label: string }[]; children?: ReactNode }) {
  const { c } = useTheme();
  const { phone } = useLayout();
  return (
    <Card pad={phone ? space.l : space.xxl} style={{ gap: phone ? space.l : space.xl, flexGrow: 1 }} testID={`start-${lang}`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
        <View style={{ width: 48, height: 48, borderRadius: radius.m, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surfaceAlt }}>
          <T v="heading" w="700">
            {lang.toUpperCase()}
          </T>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <T v="title">{title}</T>
          <T v="small" c="muted">
            {sub}
          </T>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: space.l }}>
        {figures.map((f) => (
          <View key={f.label} style={{ flex: 1, gap: 2 }}>
            <T v="display" c={f.value > 0 ? 'text' : 'faint'}>
              {f.value}
            </T>
            <T v="small" c="muted">
              {f.label}
            </T>
          </View>
        ))}
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Icon name="flame" size={26} color={days ? 'primary' : 'faint'} fill={days > 0} />
            <T v="display" c={days > 0 ? 'text' : 'faint'}>
              {days}
            </T>
          </View>
          <T v="small" c="muted">
            {days === 1 ? 'Tag in Folge' : 'Tage in Folge'}
          </T>
        </View>
      </View>
      {children}
      <Button label={action} variant={primary ? 'primary' : 'outline'} size="l" wide onPress={() => openLanguage(lang)} testID={`start-${lang}-go`} />
    </Card>
  );
}
