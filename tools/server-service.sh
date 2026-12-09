#!/bin/zsh
# Polly-Server als Dienst dieses Macs: startet beim Anmelden und nach einem Absturz von selbst.
#
#   tools/server-service.sh install   einrichten und starten
#   tools/server-service.sh status    läuft er?
#   tools/server-service.sh remove    anhalten und entfernen (Daten in data/server/ bleiben)
set -e
LABEL=de.polly.server
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
DIR="${0:A:h:h}"
PORT="${POLLY_PORT:-8787}"
[[ -f "$DIR/data/server/polly.env" ]] && PORT="$(sed -n 's/^POLLY_PORT=//p' "$DIR/data/server/polly.env" | tail -1)" && PORT="${PORT:-8787}"

case "$1" in
  install)
    NODE="$(command -v node)"
    [[ -x "$NODE" ]] || { echo "node nicht gefunden"; exit 1; }
    mkdir -p "$HOME/Library/LaunchAgents" "$DIR/data/server"
    cat > "$PLIST" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>WorkingDirectory</key><string>$DIR</string>
  <key>ProgramArguments</key>
  <array>
    <string>$NODE</string>
    <string>$DIR/node_modules/tsx/dist/cli.mjs</string>
    <string>server/index.ts</string>
  </array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>10</integer>
  <key>StandardOutPath</key><string>$DIR/data/server/server.log</string>
  <key>StandardErrorPath</key><string>$DIR/data/server/server.log</string>
</dict>
</plist>
PLIST
    launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
    launchctl bootstrap "gui/$(id -u)" "$PLIST"
    sleep 2
    "$0" status
    ;;
  status)
    if launchctl print "gui/$(id -u)/$LABEL" >/dev/null 2>&1; then
      echo "Dienst eingerichtet."
      if curl -s -o /dev/null --max-time 3 "http://localhost:$PORT/"; then echo "Server antwortet auf Port $PORT."; else echo "Server antwortet nicht auf Port $PORT (siehe data/server/server.log)."; fi
    else
      echo "Dienst nicht eingerichtet."
    fi
    ;;
  remove)
    launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
    rm -f "$PLIST"
    echo "Dienst entfernt. Der Lernstand in data/server/ bleibt erhalten."
    ;;
  *)
    echo "Aufruf: tools/server-service.sh install | status | remove"
    exit 1
    ;;
esac
