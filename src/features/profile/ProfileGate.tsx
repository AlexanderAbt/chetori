import { useState } from 'react';
import { View } from 'react-native';
import { createProfile, selectProfile, useApp } from '@/src/state/store';
import { Button, Card, Field, Icon, Screen, T, Wordmark, space } from '@/src/ui';

/** Start ohne geöffnetes Profil: Profil wählen oder anlegen. Jedes Profil hat seinen eigenen Lernstand. */
export function ProfileGate() {
  const profiles = useApp((s) => s.profiles);
  const [name, setName] = useState('');
  const [adding, setAdding] = useState(profiles.length === 0);
  const suggestions = ['Alex', 'Leon'].filter((n) => !profiles.some((p) => p.name === n));

  return (
    <Screen contentStyle={{ maxWidth: 520 + 2 * space.xxl }}>
      <View style={{ alignItems: 'center', gap: space.m, paddingTop: space.xxl, paddingBottom: space.m }}>
        <Wordmark height={72} />
        <T c="muted" center>
          Persisch und Französisch
        </T>
      </View>
      {profiles.length > 0 ? (
        <View style={{ gap: space.m }}>
          <T v="heading">Wer lernt?</T>
          {profiles.map((p) => (
            <Card key={p.id} onPress={() => void selectProfile(p.id)} testID={`profile-${p.name}`}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
                <Icon name="person" color="muted" />
                <T v="heading" style={{ flex: 1 }}>
                  {p.name}
                </T>
                <Icon name="forward" color="faint" size={18} />
              </View>
            </Card>
          ))}
        </View>
      ) : null}
      {adding ? (
        <View style={{ gap: space.m }}>
          <T v="heading">{profiles.length === 0 ? 'Wie heißt du?' : 'Neues Profil'}</T>
          <Field value={name} onChangeText={setName} placeholder="Name" autoCapitalize="words" testID="profile-name" returnKeyType="done" onSubmitEditing={() => name.trim() && void createProfile(name)} />
          {suggestions.length > 0 ? (
            <View style={{ flexDirection: 'row', gap: space.s }}>
              {suggestions.map((n) => (
                <Button key={n} label={n} variant="outline" flex onPress={() => void createProfile(n)} testID={`profile-new-${n}`} />
              ))}
            </View>
          ) : null}
          <Button label="Los geht’s" wide size="l" disabled={!name.trim()} onPress={() => void createProfile(name)} testID="profile-create" />
          <T v="small" c="muted">
            Jedes Profil hat seinen eigenen Lernstand. Der Abgleich zwischen Geräten lässt sich später im Profil einrichten.
          </T>
        </View>
      ) : (
        <Button label="Weiteres Profil anlegen" variant="ghost" icon="plus" onPress={() => setAdding(true)} testID="profile-add" />
      )}
    </Screen>
  );
}
