#!/bin/zsh
# Bildschirmfotos der iPhone-App im Simulator, ohne Fenster, ohne Tippen und ohne Ton.
#
#   tools/test/ios-shots.sh <Polly.app> <Ordner> [Simulator-Name]
#
# Baut vorher z. B. mit:
#   npx expo prebuild -p ios
#   xcodebuild -workspace ios/Polly.xcworkspace -scheme Polly -configuration Release \
#     -sdk iphonesimulator -derivedDataPath /tmp/polly-dd CODE_SIGNING_ALLOWED=NO build
#
# Die Sprachausgabe der App wird über den Gerätespeicher stumm geschaltet (`dev:mute`), damit
# auch die Lernkarte ohne Ton aufs Foto kommt. Die Startseite je Foto wird ebenfalls dort
# vorgegeben (`dev:start`), weil iOS bei Direktlinks erst nachfragt.
set -e
APP="$1"; OUT="$2"; NAME="${3:-iPhone 18 Pro}"
[[ -d "$APP" && -n "$OUT" ]] || { echo "Aufruf: tools/test/ios-shots.sh <Polly.app> <Ordner> [Simulator-Name]"; exit 1; }
DIR="${0:A:h:h:h}"
ID=de.alexanderabt.polly
U=$(xcrun simctl list devices available | grep -F "$NAME (" | head -1 | sed -E 's/.*\(([0-9A-F-]{36})\).*/\1/')
[[ -n "$U" ]] || { echo "Simulator „$NAME“ nicht gefunden"; exit 1; }
mkdir -p "$OUT"
xcrun simctl boot "$U" 2>/dev/null || true
xcrun simctl bootstatus "$U" -b >/dev/null
xcrun simctl terminate "$U" $ID 2>/dev/null || true
xcrun simctl install "$U" "$APP"
# einmal starten, damit die Datenbank angelegt wird
xcrun simctl launch "$U" $ID >/dev/null; sleep 5; xcrun simctl terminate "$U" $ID
DB="$(xcrun simctl get_app_container "$U" $ID data)/Documents/SQLite/polly.db"
(cd "$DIR" && npx tsx --tsconfig ./tsconfig.json tools/test/ios-seed.mts "$DB" Alex 45)
sqlite3 "$DB" "INSERT OR REPLACE INTO docs (profile, coll, id, data, updated, dirty, deleted) VALUES ('_','kv','dev:mute','{\"id\":\"dev:mute\",\"value\":true}', 1, 0, 0)"
shot() {
  xcrun simctl terminate "$U" $ID 2>/dev/null || true
  [[ -n "$2" ]] && sqlite3 "$DB" "INSERT OR REPLACE INTO docs (profile, coll, id, data, updated, dirty, deleted) VALUES ('_','kv','dev:start','{\"id\":\"dev:start\",\"value\":\"$2\"}', 1, 0, 0)"
  xcrun simctl launch "$U" $ID >/dev/null
  sleep 5
  xcrun simctl io "$U" screenshot "$OUT/$1.png" >/dev/null 2>&1
  echo "$1"
}
shot 00-start ""
shot 01-heute /heute
shot 02-vokabeln /vokabeln
shot 03-lektionen /lektionen
shot 04-hoeren /hoeren
shot 05-sprechen /sprechen
shot 06-woerter /woerter
shot 07-einheit "/einheit?id=a1-05"
shot 08-fortschritt /fortschritt
shot 09-profil /profil
shot 10-pruefungen /pruefungen
shot 11-karteikarte "/lernen?mode=heute&stapel=karten"
shot 12-eintippen "/lernen?mode=heute&stapel=tippen"
shot 20-persisch /persisch
shot 21-persisch-lektion "/persisch/lektion?id=l01"
shot 22-persisch-wiederholen /persisch/wiederholen
shot 23-persisch-aussprache /persisch/aussprache
xcrun simctl terminate "$U" $ID
xcrun simctl shutdown "$U"
echo "Bildschirmfotos in $OUT"
