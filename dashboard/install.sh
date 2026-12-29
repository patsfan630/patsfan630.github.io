#!/usr/bin/env bash
# One-time setup of the family dashboard on a Raspberry Pi.
#
#   ./install.sh           set up the helper program and automatic updates
#   ./install.sh --kiosk   the same, and also open the dashboard full-screen
#                          every time the Pi starts
#
# It is safe to run again at any time.
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
KIOSK=0
[[ "${1:-}" == "--kiosk" ]] && KIOSK=1

if [[ $EUID -eq 0 ]]; then
  echo "Please run this as your normal user (without sudo). It asks for the password when it needs to."
  exit 1
fi

echo "Step 1 of 5: installing system packages (you may be asked for your password)"
sudo apt-get update -qq
sudo apt-get install -y python3-venv git
# Used to switch the TV on and off. Not fatal if one is missing on this system.
for pkg in v4l-utils wlr-randr wlopm; do
  sudo apt-get install -y "$pkg" >/dev/null 2>&1 || echo "  (could not install $pkg; the TV on/off feature may need it)"
done

echo "Step 2 of 5: installing the calendar tools"
python3 -m venv "$DIR/.venv"
"$DIR/.venv/bin/pip" install --quiet --upgrade pip
"$DIR/.venv/bin/pip" install --quiet -r "$DIR/requirements.txt"

echo "Step 3 of 5: settings file"
if [[ ! -f "$DIR/config.json" ]]; then
  cp "$DIR/config.example.json" "$DIR/config.json"
  echo "  Created $DIR/config.json (your calendar links go in here)"
else
  echo "  Keeping your existing $DIR/config.json"
fi
chmod 600 "$DIR/config.json"      # only you can read it: it will hold private links

echo "Step 4 of 5: start automatically, and update automatically"
UNITS="$HOME/.config/systemd/user"
mkdir -p "$UNITS"
cat > "$UNITS/family-dashboard.service" <<UNIT
[Unit]
Description=Family dashboard helper program

[Service]
WorkingDirectory=$DIR
ExecStart=$DIR/.venv/bin/python $DIR/dashboard.py
Restart=always
RestartSec=10

[Install]
WantedBy=default.target
UNIT
cat > "$UNITS/family-dashboard-update.service" <<UNIT
[Unit]
Description=Check for a new version of the family dashboard

[Service]
Type=oneshot
ExecStart=$DIR/update.sh
UNIT
cat > "$UNITS/family-dashboard-update.timer" <<UNIT
[Unit]
Description=Check for a new version of the family dashboard every 30 minutes

[Timer]
OnBootSec=3min
OnUnitActiveSec=30min

[Install]
WantedBy=timers.target
UNIT
chmod +x "$DIR/update.sh"
systemctl --user daemon-reload
systemctl --user enable --now family-dashboard.service family-dashboard-update.timer
systemctl --user restart family-dashboard.service
sudo loginctl enable-linger "$USER"     # keep the helper running even before anyone logs in

echo "Step 5 of 5: full-screen browser"
if [[ $KIOSK -eq 1 ]]; then
  BROWSER="$(command -v chromium-browser || command -v chromium || true)"
  if [[ -z "$BROWSER" ]]; then
    echo "  Could not find the Chromium browser, so this step was skipped."
  else
    mkdir -p "$HOME/.config/autostart"
    cat > "$HOME/.config/autostart/family-dashboard.desktop" <<DESKTOP
[Desktop Entry]
Type=Application
Name=Family Dashboard
Comment=Opens the family dashboard full-screen when the Pi starts
Exec=sh -c 'sleep 10; exec $BROWSER --kiosk --noerrdialogs --disable-infobars --disable-session-crashed-bubble --password-store=basic http://localhost:8080'
DESKTOP
    echo "  The dashboard will open full-screen the next time the Pi starts."
  fi
else
  echo "  Skipped. Run this again with --kiosk at the end if you want the Pi to open the dashboard by itself,"
  echo "  or point your existing start-up browser at http://localhost:8080"
fi

cat <<DONE

Done. Next:
  1. Put your calendar links into:  $DIR/config.json
  2. Check them with:               $DIR/.venv/bin/python $DIR/dashboard.py check
  3. Apply the changes with:        systemctl --user restart family-dashboard
  4. Open the dashboard at:         http://localhost:8080
DONE
