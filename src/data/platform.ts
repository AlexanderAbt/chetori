/**
 * Treiber für Umgebungen ohne Gerätespeicher (Tests, Werkzeuge). Metro nimmt auf dem Handy
 * platform.native.ts und im Browser platform.web.ts.
 */
import { memoryDriver, type Driver } from './driver';

export async function openDriver(): Promise<Driver> {
  return memoryDriver();
}
