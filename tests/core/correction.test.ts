import { describe, expect, it } from 'vitest';
import { clozeOf } from '@/src/core/correction';

describe('Lücke für eine Satzkarte aus einem Fehler', () => {
  it('findet das geänderte Wort', () => {
    expect(clozeOf('je suis allé à le cinéma', 'je suis allé au cinéma')).toBe('au');
  });

  it('findet mehrere geänderte Wörter in der Mitte', () => {
    expect(clozeOf('Hier je vais au cinéma.', 'Hier je suis allé au cinéma.')).toBe('suis allé');
  });

  it('erkennt Akzentfehler als Änderung', () => {
    expect(clozeOf('Je suis alle au marché', 'Je suis allé au marché')).toBe('allé');
  });

  it('lässt Satzzeichen am Rand der Lücke weg', () => {
    expect(clozeOf('Je suis content.', 'Je suis contente.')).toBe('contente');
  });

  it('keine Lücke, wenn sich nichts geändert hat (Groß/Klein zählt nicht)', () => {
    expect(clozeOf('je viens', 'Je viens')).toBeUndefined();
  });

  it('keine Lücke, wenn nur etwas gestrichen wurde', () => {
    expect(clozeOf('je ne sais pas pas', 'je ne sais pas')).toBeUndefined();
  });

  it('keine Lücke bei einer ganz neuen langen Formulierung', () => {
    expect(clozeOf('moi aller plage', 'Hier, je suis allée à la plage avec mes amis')).toBeUndefined();
  });

  it('kurze Verbesserung ohne Gemeinsamkeit wird ganz zur Lücke', () => {
    expect(clozeOf('à le', 'au')).toBe('au');
  });

  it('keine Lücke, wenn sie im Satz nicht eindeutig an der richtigen Stelle stünde', () => {
    expect(clozeOf('la fille et le femme', 'la fille et la femme')).toBeUndefined();
  });

  it('die Lücke ist ein Teilstück der Verbesserung', () => {
    const fix = 'Nous   sommes allés au restaurant';
    const cloze = clozeOf('Nous avons allé au restaurant', fix);
    expect(cloze).toBe('sommes allés');
    expect(fix.replace(/\s+/g, ' ').includes(cloze!)).toBe(true);
  });
});
