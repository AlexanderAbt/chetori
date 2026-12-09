/**
 * Konten verwalten:
 *
 *   npm run server:user -- add Alex      Konto anlegen, zeigt Schlüssel und Verbindungscode
 *   npm run server:user -- list          Konten anzeigen
 *   npm run server:user -- renew Alex    neuen Schlüssel ausstellen (der alte gilt nicht mehr)
 *   npm run server:user -- remove Alex   Konto samt Lernstand auf dem Server löschen
 */
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { connectCode, loadConfig } from './config';
import { openStore } from './store';

const [command, name] = process.argv.slice(2);
const config = loadConfig();
mkdirSync(dirname(config.db), { recursive: true });
const store = openStore(config.db);
const find = () => store.users().find((u) => u.name.toLowerCase() === (name ?? '').toLowerCase());

const show = (who: string, token: string) => {
  console.log(`Konto: ${who}`);
  console.log(`Adresse: ${config.publicUrl}`);
  console.log(`Schlüssel: ${token}`);
  console.log(`Verbindungscode (in der App unter Profil → Abgleich einfügen):\n${connectCode(config.publicUrl, token)}`);
  console.log('Der Schlüssel wird nur jetzt angezeigt.');
};

if (command === 'add' && name) {
  if (find()) console.error(`Es gibt schon ein Konto „${name}“.`);
  else show(name, store.addUser(name).token);
} else if (command === 'list') {
  const users = store.users();
  if (users.length === 0) console.log('Noch keine Konten.');
  for (const u of users) console.log(`${u.name}\t${store.docCount(u.id)} Dokumente`);
} else if (command === 'renew' && name) {
  const user = find();
  const token = user && store.renewToken(user.id);
  if (user && token) show(user.name, token);
  else console.error(`Kein Konto „${name}“.`);
} else if (command === 'remove' && name) {
  const user = find();
  console.log(user && store.removeUser(user.id) ? `Konto „${user.name}“ gelöscht.` : `Kein Konto „${name}“.`);
} else {
  console.log('Aufruf: npm run server:user -- add <Name> | list | renew <Name> | remove <Name>');
}
store.close();
