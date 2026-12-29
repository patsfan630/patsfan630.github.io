# Family dashboard (replacement for the original page)

A calendar, weather and sports screen for the TV, run by a Raspberry Pi.
This folder is the replacement for the original page (`index.html` in the
repository root), which is untouched and keeps working until you switch over.

## What is in step 1

- **Private calendars.** A small helper program on the Pi reads each calendar
  from its private link. The calendars no longer need to be public, and the
  links never leave the Pi.
- **Rebuilt week view.** Overlapping events sit side by side, events that run
  past midnight show their real length, and the grid shows 7 AM to 10 PM
  (it stretches by itself if an event starts earlier or ends later).
  This week and next week take turns every 30 seconds, as before.
- **"Last updated" marker.** Top right. It turns orange and says what is out of
  date if the calendar or weather stops refreshing.
- **Keeps working through Wi-Fi drops.** The Pi keeps the last good copy of the
  calendar and weather and shows that until the connection returns.
- **Weather card** whose forecast alternates every 15 seconds between the next
  six hours and the next four days.
- **Shabbat box** showing the coming Shabbat's parsha, Friday's candle lighting
  time and Saturday's havdalah time. It reads these from events already on the
  calendar (an all-day "Parashat ..." entry, "Candle lighting" and "Havdalah"),
  so it needs no setup, and it hides itself if the calendars have none.
- **Sports cards** carried over unchanged from the original page: one card at a
  time, rotating every 30 seconds, each team shown only while in season
  (Red Sox, Patriots, Celtics, Bruins).
- **Day and evening look.** Light from 7 AM, dark from 7 PM.
- **TV off at night.** Off at 10:30 PM, on at 7 AM.
- **Looks after itself.** Starts when the Pi starts, restarts if it crashes,
  and picks up new versions from GitHub every 30 minutes.

Not included yet (step 2): the dinner strip and the shopping list.

## Setting it up on the Pi

You need the Pi connected to the internet, and a keyboard (or remote access)
for this one-time setup. Open the **Terminal** on the Pi. Each grey box below
is one single line: paste it, press **Enter**, and wait for it to finish before
pasting the next one.

1. Download the project:

   ```
   git clone https://github.com/patsfan630/patsfan630.github.io.git ~/patsfan630.github.io
   ```

2. Run the setup. It asks for the Pi's password once.

   ```
   ~/patsfan630.github.io/dashboard/install.sh --kiosk
   ```

   `--kiosk` makes the Pi open the dashboard full-screen every time it starts.
   Leave it off (`./install.sh`) if your Pi already opens a browser by itself,
   and change that browser's address to `http://localhost:8080` instead.

3. Open the settings file and add your calendar links (see the next section):

   ```
   nano ~/patsfan630.github.io/dashboard/config.json
   ```

   In `nano`, save with **Ctrl+O** then **Enter**, and leave with **Ctrl+X**.

4. Check the links. This prints one line per calendar saying whether it loaded:

   ```
   ~/patsfan630.github.io/dashboard/.venv/bin/python ~/patsfan630.github.io/dashboard/dashboard.py check
   ```

5. Restart the Pi so everything starts fresh:

   ```
   sudo reboot
   ```

### Getting each calendar's private link

In Google Calendar on a computer:

1. Click the gear icon, then **Settings**.
2. In the left-hand list, click the calendar's name.
3. Scroll to **Integrate calendar**.
4. Copy **Secret address in iCal format**.
5. Paste it into `config.json` in place of `PASTE-PRIVATE-LINK-HERE`, keeping
   the quote marks around it.

Treat these links like passwords: anyone who has one can read that calendar.
If one ever leaks, Google Calendar's **Reset** button next to the link issues a
new one.

The original page showed five calendars. This is how they map to the entries in
`config.json`:

| Entry in `config.json` | Calendar on the original page (its ID starts with) | Colour |
| --- | --- | --- |
| Calendar 1 | `3lmel4i9s4986sor…` | purple |
| Family | `family0607176898…` | indigo |
| Imported | `gqvubh330psg63oh…` (a calendar added from a web address) | dark indigo |
| Calendar 5 | `c_faf9900f7afdcf…` | pink |
| US Holidays | already filled in; it is a public calendar | green |

Rename them and change the colours as you like. For the imported calendar, use
the web address it was originally added from if Google does not offer a secret
address for it. Delete an entry you do not want, and add more by copying a line.

Once the private links are working you can switch the calendars back to
**not public** in Google Calendar's sharing settings.

### Checking the TV switches off and on

First ask the helper whether the TV is listening:

```
~/patsfan630.github.io/dashboard/.venv/bin/python ~/patsfan630.github.io/dashboard/dashboard.py tv check
```

It tries each of the Pi's HDMI sockets and says, in plain words, whether the TV
answered. Then switch the TV off:

```
~/patsfan630.github.io/dashboard/.venv/bin/python ~/patsfan630.github.io/dashboard/dashboard.py tv off
```

And back on:

```
~/patsfan630.github.io/dashboard/.venv/bin/python ~/patsfan630.github.io/dashboard/dashboard.py tv on
```

- **"The TV did not answer":** turn on HDMI control in the TV's own settings
  menu, then run the check again. TV makers each have their own name for it:
  SIMPLINK (LG), Anynet+ (Samsung), Bravia Sync (Sony), VIERA Link (Panasonic).
- **The TV has no such setting, still ignores the Pi, or the screen is a
  computer monitor:** set `"method": "screen"` in the `tv` section of
  `config.json`. The Pi then sends the screen its power-saving signal at night,
  which puts a monitor to sleep, and wakes it in the morning. A TV may show
  "No signal" and stay lit instead.
- Anyone can still turn the TV on with the remote at night. It stays on until
  the next scheduled switch-off.

## Settings (`config.json`)

| Setting | What it does | Default |
| --- | --- | --- |
| `calendars` | One entry per calendar: `name`, `color`, `url` (the private link) | none |
| `calendar.first_hour`, `calendar.last_hour` | Hours the grid normally shows | 7 and 22 (7 AM to 10 PM) |
| `calendar.rotate_seconds` | How often this week and next week swap; 0 shows this week only | 30 |
| `weather.latitude`, `weather.longitude`, `weather.label` | Where the forecast is for | Bronx, NY |
| `display.light_from`, `display.dark_from` | When the daytime and evening looks start | 07:00 and 19:00 |
| `tv.on_at`, `tv.off_at` | When the TV switches on and off | 07:00 and 22:30 |
| `tv.enabled` | Set to `false` to leave the TV alone | `true` |
| `tv.method` | `cec` (HDMI control, for TVs) or `screen` (power-saving signal, for monitors) | `cec` |
| `tv.cec_device` | Which HDMI socket to signal through, e.g. `/dev/cec1` | `auto` (tries each) |
| `timezone` | Timezone used for everything on screen | America/New_York |

After changing a setting, run `systemctl --user restart family-dashboard`.

## Day to day

- **Updates** arrive by themselves within 30 minutes of being merged on
  GitHub, and the screen reloads on its own.
- **To see what the helper has been doing** (calendar fetches, TV switching):
  `tail -n 50 ~/patsfan630.github.io/dashboard/cache/helper.log`
- **The marker says "Helper program not responding":** it restarts itself within
  a few seconds. If it stays that way, run the `check` command from step 4; it
  explains what is wrong with the settings file.
- **The marker says a calendar can't load:** its link was probably reset or
  mistyped. Copy it again from Google Calendar.

## What was and was not tested

Tested on a Linux machine with the same browser engine the Pi uses: the helper
program, reading of real and sample calendar files, the page in both looks, the
warning states, the sports cards with live scores, and the update script.

Not yet tested, because they need the real Pi and TV: `install.sh`, starting
at boot, the full-screen browser start-up, and switching the TV off and on.
The live weather service could not be reached from the test machine, so the
weather card was checked with sample data in the weather service's format.

## For developers

```
dashboard.py            helper program: web server, calendar and weather fetching, TV schedule
config.example.json     template for config.json (which is never committed)
install.sh, update.sh   one-time setup, and the 30-minute update check
requirements.txt        Python packages (icalendar, recurring-ical-events)
web/index.html          page structure
web/style.css           look and layout; all sizes scale with the screen width
web/app.js              clock, calendar layout, weather card, "last updated" marker
web/sports.js, .css     sports cards, copied unchanged from the original index.html
tests/                  python3 -m unittest discover -s tests
```

- The helper listens on `127.0.0.1:8080` only, so nothing outside the Pi can
  reach it. `GET /api/calendar`, `/api/weather` and `/api/status` return JSON.
- Calendar times are converted to the configured timezone by the helper and
  sent as plain local times, so the page does no timezone arithmetic.
- Private links and saved copies live in `config.json` and `cache/`, both
  git-ignored and readable only by the Pi's user. Error messages never include
  a calendar link.
- Add `?time=20:05` to the address to preview the page at another time of day,
  and `&date=2026-12-26` for another day.
