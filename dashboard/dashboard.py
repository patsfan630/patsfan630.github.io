#!/usr/bin/env python3
"""Family dashboard helper program.

Runs on the Raspberry Pi next to the TV. It does four jobs:

  1. Serves the dashboard page to the browser on the Pi.
  2. Reads the family calendars from their private links, so the calendars
     never have to be made public.
  3. Keeps the last good copy of the calendar and weather on disk, so the
     screen still shows something sensible when the Wi-Fi drops.
  4. Switches the TV off at night and back on in the morning.

Usage:
    python3 dashboard.py            start the helper (what the Pi runs all day)
    python3 dashboard.py check      test the settings file and each calendar link
    python3 dashboard.py tv check   find out whether the Pi can control the TV
    python3 dashboard.py tv off     switch the TV off now
    python3 dashboard.py tv on      switch the TV on now

Settings live in config.json next to this file (see config.example.json).
"""

import argparse
import copy
import functools
import hashlib
import json
import logging
import logging.handlers
import os
import re
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta
from datetime import time as dtime
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from zoneinfo import ZoneInfo

HERE = Path(__file__).resolve().parent
WEB_DIR = HERE / "web"
DEFAULT_CONFIG = HERE / "config.json"
DEFAULT_CACHE = HERE / "cache"

log = logging.getLogger("dashboard")

DEFAULTS = {
    "timezone": "America/New_York",
    "listen": "127.0.0.1",
    "port": 8080,
    "calendars": [],
    "calendar": {
        "first_hour": 7,          # the grid normally starts at 7 AM ...
        "last_hour": 22,          # ... and ends at 10 PM
        "refresh_minutes": 5,
        "rotate_seconds": 30,     # flip between this week and next week; 0 = never
    },
    "weather": {
        "latitude": 40.88,
        "longitude": -73.91,
        "label": "Bronx, NY",
        "refresh_minutes": 15,
    },
    "display": {
        "light_from": "07:00",    # daytime look starts
        "dark_from": "19:00",     # evening look starts
    },
    "tv": {
        "enabled": True,
        "on_at": "07:00",
        "off_at": "22:30",
        "method": "cec",          # "cec" (HDMI control, TVs) or "screen" (power-saving signal, monitors)
        "cec_device": "auto",     # "auto" tries each HDMI socket; or name one, e.g. "/dev/cec1"
        "screen_output": "auto",  # "auto" finds the screen; or name one, e.g. "HDMI-A-1"
        "on_command": None,       # optional: replace the built-in commands
        "off_command": None,
    },
}

# Colours used when a calendar in config.json does not name one.
PALETTE = ["#7B1FA2", "#3949AB", "#1A5FB4", "#2E7D32", "#AD1457", "#00695C", "#B3261E"]


# ───────────────────────────── settings ──────────────────────────────

class ConfigError(Exception):
    """A problem with config.json, worded for the person setting up the Pi."""


def _merge(base, extra):
    out = copy.deepcopy(base)
    for key, value in (extra or {}).items():
        if isinstance(value, dict) and isinstance(out.get(key), dict):
            out[key] = _merge(out[key], value)
        else:
            out[key] = value
    return out


def parse_hhmm(text):
    """'22:30' -> minutes after midnight (1350)."""
    try:
        hours, minutes = str(text).strip().split(":")
        hours, minutes = int(hours), int(minutes)
    except (ValueError, AttributeError):
        raise ConfigError(f"'{text}' is not a time. Write times like 07:00 or 22:30.")
    if not (0 <= hours <= 23 and 0 <= minutes <= 59):
        raise ConfigError(f"'{text}' is not a time. Write times like 07:00 or 22:30.")
    return hours * 60 + minutes


def is_placeholder(url):
    """True for a calendar link that has not been filled in yet."""
    url = (url or "").strip()
    return not url or "PASTE" in url.upper() or url.startswith("<")


def _explain_typo(text, exc):
    """Point at the two lines where a typo in config.json most likely is.

    The file reader only notices a missing comma when it reaches the *next*
    line, so the line it names is often fine and the one above needs fixing.
    Calendar links are hidden so the message is safe to share.
    """
    lines = text.splitlines()

    def show(number):
        line = re.sub(r'(https?|webcal)://[^"\s]*', "(link hidden)", lines[number - 1]).rstrip()
        return f"  line {number}:  {line[:110].strip()}"

    named = min(max(exc.lineno, 1), max(len(lines), 1))
    above = named - 1
    while above >= 1 and not lines[above - 1].strip():
        above -= 1
    message = f"The settings file has a typo at or just above line {named}: {exc.msg}.\n"
    if "delimiter" in exc.msg and above >= 1:
        message += (f"Most likely line {above} is missing a comma at its end "
                    "(every line in a group ends with a comma except the last one).\n")
    else:
        message += "Check for a missing or extra comma, quote mark or bracket.\n"
    if lines:
        message += "\n".join(show(n) for n in ([above] if above >= 1 else []) + [named])
    return message


def load_config(path=DEFAULT_CONFIG):
    path = Path(path)
    if not path.exists():
        raise ConfigError(
            f"Settings file not found: {path}\n"
            "Copy config.example.json to config.json and fill in your calendar links."
        )
    text = path.read_text(encoding="utf-8")
    try:
        user = json.loads(text)
    except json.JSONDecodeError as exc:
        raise ConfigError(_explain_typo(text, exc))
    if not isinstance(user, dict):
        raise ConfigError("The settings file should start with { and end with }.")
    cfg = _merge(DEFAULTS, user)

    try:
        ZoneInfo(cfg["timezone"])
    except Exception:
        raise ConfigError(f"Unknown timezone '{cfg['timezone']}'. Example: America/New_York")

    for key in ("light_from", "dark_from"):
        parse_hhmm(cfg["display"][key])
    for key in ("on_at", "off_at"):
        parse_hhmm(cfg["tv"][key])
    if cfg["tv"]["method"] not in ("cec", "screen"):
        raise ConfigError("tv.method must be \"cec\" or \"screen\".")

    first, last = cfg["calendar"]["first_hour"], cfg["calendar"]["last_hour"]
    if not (isinstance(first, int) and isinstance(last, int) and 0 <= first < last <= 24):
        raise ConfigError("calendar.first_hour and calendar.last_hour must be whole hours, e.g. 7 and 22.")

    if not isinstance(cfg["calendars"], list):
        raise ConfigError("\"calendars\" must be a list inside [ ].")
    calendars = []
    for index, cal in enumerate(cfg["calendars"]):
        if not isinstance(cal, dict):
            raise ConfigError(f"Calendar number {index + 1} must be inside {{ }}.")
        calendars.append({
            "name": str(cal.get("name") or f"Calendar {index + 1}"),
            "url": str(cal.get("url") or "").strip(),
            "color": str(cal.get("color") or PALETTE[index % len(PALETTE)]),
        })
    cfg["calendars"] = calendars
    return cfg


# ───────────────────────────── calendars ─────────────────────────────

def week_window(today):
    """The two weeks the screen shows: Sunday of this week up to (not including)
    the Sunday two weeks later."""
    sunday = today - timedelta(days=(today.weekday() + 1) % 7)
    return sunday, sunday + timedelta(days=14)


def expand_calendar(ics_bytes, tz, start, end, name="", color="#3949AB"):
    """Turn one calendar file into a plain list of events between two dates.

    Repeating events are expanded into their individual occurrences. Times are
    converted to the dashboard's timezone and returned as plain local times,
    so the page never has to do timezone maths.
    """
    import icalendar
    import recurring_ical_events

    calendar = icalendar.Calendar.from_ical(ics_bytes)
    window_start = datetime.combine(start, dtime.min, tzinfo=tz)
    window_end = datetime.combine(end, dtime.min, tzinfo=tz)

    events = []
    for item in recurring_ical_events.of(calendar).between(window_start, window_end):
        if str(item.get("STATUS", "")).upper() == "CANCELLED":
            continue
        if item.get("DTSTART") is None:
            continue
        begins = item["DTSTART"].dt
        ends = item["DTEND"].dt if item.get("DTEND") is not None else None
        if ends is None and item.get("DURATION") is not None:
            ends = begins + item["DURATION"].dt
        title = str(item.get("SUMMARY") or "").strip() or "(no title)"

        if not isinstance(begins, datetime):                 # an all-day event
            if isinstance(ends, datetime):
                ends = ends.date()
            if ends is None or ends <= begins:
                ends = begins + timedelta(days=1)
            if ends <= start or begins >= end:
                continue
            events.append({
                "title": title, "allDay": True,
                "start": begins.isoformat(), "end": ends.isoformat(),   # end is the day after the last day
                "calendar": name, "color": color,
            })
            continue

        begins = _to_local(begins, tz)
        if ends is None:
            ends = begins
        elif not isinstance(ends, datetime):
            ends = datetime.combine(ends, dtime.min)
        else:
            ends = _to_local(ends, tz)
        if ends < begins:
            ends = begins
        events.append({
            "title": title, "allDay": False,
            "start": begins.strftime("%Y-%m-%dT%H:%M"), "end": ends.strftime("%Y-%m-%dT%H:%M"),
            "calendar": name, "color": color,
        })

    events.sort(key=lambda e: (e["start"], e["title"]))
    return events


def _to_local(moment, tz):
    """Any datetime -> a plain (timezone-free) datetime in the dashboard's timezone."""
    if moment.tzinfo is None:           # "floating" time: already meant as local
        return moment
    return moment.astimezone(tz).replace(tzinfo=None)


def fetch_url(url, timeout=20, limit=20 * 1024 * 1024):
    if url.startswith("webcal://"):
        url = "https://" + url[len("webcal://"):]
    request = urllib.request.Request(url, headers={"User-Agent": "family-dashboard/1.0"})
    with urllib.request.urlopen(request, timeout=timeout) as response:
        data = response.read(limit + 1)
    if len(data) > limit:
        raise ValueError("file too large")
    return data


def describe_error(exc):
    """A short reason that never includes the (private) calendar link."""
    if isinstance(exc, urllib.error.HTTPError):
        if exc.code in (401, 403, 404):
            return f"the link was refused (error {exc.code}); it may have been reset or mistyped"
        if exc.code == 429:
            return "the service is busy and asked us to try again later (error 429)"
        return f"the service answered with error {exc.code}"
    if isinstance(exc, (urllib.error.URLError, TimeoutError, ConnectionError, OSError)):
        return "could not connect (is the internet down?)"
    if isinstance(exc, ValueError):
        return "the answer was not in the expected format"
    return f"unexpected problem ({type(exc).__name__})"


class CalendarStore:
    """Fetches every calendar on a timer and remembers the last good copy."""

    def __init__(self, cfg, cache_dir):
        self.cfg = cfg
        self.tz = ZoneInfo(cfg["timezone"])
        self.cache_dir = Path(cache_dir)
        self.lock = threading.Lock()
        self.state = []     # one entry per calendar: raw file, when it was fetched, last error
        for index, cal in enumerate(cfg["calendars"]):
            entry = {"cal": cal, "raw": None, "fetched": None, "error": None, "events": None, "window": None,
                     "path": self.cache_dir / f"calendar-{index}-{_short_hash(cal['url'])}.ics"}
            if is_placeholder(cal["url"]):
                entry["error"] = "not set up yet"
            elif entry["path"].exists():        # last good copy from before a restart
                entry["raw"] = entry["path"].read_bytes()
                entry["fetched"] = entry["path"].stat().st_mtime
            self.state.append(entry)

    def refresh(self):
        """Fetch every calendar. Returns True when all of them loaded."""
        window = week_window(datetime.now(self.tz).date())
        all_ok = True
        for entry in self.state:
            cal = entry["cal"]
            if is_placeholder(cal["url"]):
                continue
            try:
                raw = fetch_url(cal["url"])
                # Reading the file here also proves it really is a calendar.
                events = expand_calendar(raw, self.tz, *window, cal["name"], cal["color"])
            except Exception as exc:                            # keep showing the last good copy
                reason = describe_error(exc)
                log.warning("Calendar '%s': %s", cal["name"], reason)
                with self.lock:
                    entry["error"] = reason
                all_ok = False
                continue
            with self.lock:
                entry["raw"], entry["fetched"], entry["error"] = raw, time.time(), None
                entry["events"], entry["window"] = events, window
            _write_private(entry["path"], raw)
        return all_ok

    def _events(self, entry, window):
        """This calendar's events for the two weeks on screen.

        Reading a large calendar file takes a moment, so the result is kept and
        only worked out again when the file or the week changes.
        """
        with self.lock:
            if entry.get("window") == window and entry.get("events") is not None:
                return entry["events"]
            raw = entry["raw"]
        if raw is None:
            return []
        cal = entry["cal"]
        events = expand_calendar(raw, self.tz, *window, cal["name"], cal["color"])
        with self.lock:
            if entry["raw"] is raw:
                entry["events"], entry["window"] = events, window
        return events

    def snapshot(self):
        """What the page asks for: every event in this week and next week."""
        today = datetime.now(self.tz).date()
        start, end = week_window(today)
        events, sources = [], []
        for live in self.state:
            cal = live["cal"]
            count = 0
            with self.lock:
                entry = {"error": live["error"], "fetched": live["fetched"]}
            try:
                found = self._events(live, (start, end))
                events.extend(found)
                count = len(found)
            except Exception as exc:
                entry["error"] = entry["error"] or describe_error(exc)
            sources.append({
                "name": cal["name"],
                "ok": entry["error"] is None,
                "error": entry["error"],
                "updated": int(entry["fetched"] * 1000) if entry["fetched"] else None,
                "events": count,
            })
        events.sort(key=lambda e: (e["start"], e["title"]))
        configured = [s for s in sources if s["error"] != "not set up yet"]
        stamps = [s["updated"] for s in configured]
        return {
            "today": today.isoformat(),
            "range": {"start": start.isoformat(), "end": end.isoformat()},
            "events": events,
            "sources": sources,
            "configured": len(configured),
            # the oldest calendar decides how fresh the whole picture is
            "updated": min(stamps) if stamps and all(stamps) else None,
        }


# ────────────────────────────── weather ──────────────────────────────

def weather_url(cfg):
    w = cfg["weather"]
    params = {
        "latitude": w["latitude"], "longitude": w["longitude"],
        "current": "temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,"
                   "wind_speed_10m,wind_direction_10m,is_day",
        "hourly": "temperature_2m,weather_code,precipitation_probability,is_day",
        "daily": "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
        "temperature_unit": "fahrenheit", "wind_speed_unit": "mph",
        "timezone": cfg["timezone"], "forecast_days": 6,
    }
    return "https://api.open-meteo.com/v1/forecast?" + urllib.parse.urlencode(params)


class WeatherStore:
    """Fetches the forecast on a timer and remembers the last good copy."""

    def __init__(self, cfg, cache_dir):
        self.cfg = cfg
        self.path = Path(cache_dir) / "weather.json"
        self.lock = threading.Lock()
        self.data, self.fetched, self.error = None, None, None
        if self.path.exists():
            try:
                self.data = json.loads(self.path.read_text(encoding="utf-8"))
                self.fetched = self.path.stat().st_mtime
            except (OSError, ValueError):
                pass

    def refresh(self):
        try:
            raw = fetch_url(weather_url(self.cfg))
            data = json.loads(raw)
            if "current" not in data or "daily" not in data:
                raise ValueError("unexpected weather answer")
        except Exception as exc:
            reason = describe_error(exc)
            log.warning("Weather: %s", reason)
            with self.lock:
                self.error = reason
            return False
        with self.lock:
            self.data, self.fetched, self.error = data, time.time(), None
        _write_private(self.path, raw)
        return True

    def snapshot(self):
        with self.lock:
            return {
                "label": self.cfg["weather"]["label"],
                "data": self.data,
                "ok": self.error is None and self.data is not None,
                "error": self.error,
                "updated": int(self.fetched * 1000) if self.fetched else None,
            }


# ───────────────────────────── TV on / off ───────────────────────────

def tv_should_be_on(now_minutes, on_at, off_at):
    """Is this minute of the day inside the hours the TV should be on?"""
    if on_at == off_at:
        return True
    if on_at < off_at:
        return on_at <= now_minutes < off_at
    return now_minutes >= on_at or now_minutes < off_at      # e.g. on at 18:00, off at 02:00


# Words the HDMI-control tool prints when a signal was sent but the TV did not take it.
CEC_FAILURES = ("Not Acknowledged", "Arbitration Lost", "Low Drive", "Timeout", "Aborted", ", Error")


def _run(command, timeout=20):
    """Run one command. Returns (exit code, everything it printed); exit code None = could not run."""
    env = dict(os.environ)
    env.setdefault("XDG_RUNTIME_DIR", f"/run/user/{os.getuid()}")
    env.setdefault("WAYLAND_DISPLAY", "wayland-0")
    try:
        done = subprocess.run(command, env=env, capture_output=True, text=True, timeout=timeout)
    except FileNotFoundError:
        return None, f"the program '{command[0]}' is not installed"
    except subprocess.TimeoutExpired:
        return None, f"'{command[0]}' did not answer in time"
    return done.returncode, (done.stdout or "") + (done.stderr or "")


def _last_line(text):
    lines = [line.strip() for line in text.strip().splitlines() if line.strip()]
    return lines[-1] if lines else "no details"


def cec_devices(cfg):
    """The HDMI-control devices to try: the one named in the settings, or every socket the Pi has."""
    named = str(cfg["tv"].get("cec_device") or "auto")
    if named != "auto":
        return [named]
    return sorted(str(p) for p in Path("/dev").glob("cec[0-9]*"))


def cec_send(device, action, run=_run):
    """Send one HDMI-control signal to the TV through one socket.

    `action` is "--standby", "--image-view-on" or "--poll" (just "are you there?").
    Returns (worked, plain-language reason). "Worked" means the TV acknowledged
    the signal, not merely that it was sent.
    """
    code, out = run(["cec-ctl", "-d", device, "--playback"])        # introduce the Pi to the TV
    if code is None:
        return False, out
    if code != 0:
        return False, f"could not use {device}: {_last_line(out)}"
    address = re.search(r"Physical Address\s*:\s*([0-9a-fA-F.]+)", out)
    if address and address.group(1).lower() == "f.f.f.f":
        return False, f"no screen is plugged into the HDMI socket behind {device}"
    code, out = run(["cec-ctl", "-d", device, "-s", "--to", "0", action])   # device 0 is always the TV
    if code is None:
        return False, out
    if code != 0:
        return False, f"sending through {device} failed: {_last_line(out)}"
    if any(word in out for word in CEC_FAILURES):
        return False, (f"the signal was sent through {device} but the TV did not answer. "
                       "HDMI control is probably switched off in the TV's own menu")
    return True, f"the TV answered through {device}"


def screen_outputs(cfg, run=_run):
    """Names of the screens to blank: the one in the settings, or every one the Pi reports."""
    named = str(cfg["tv"].get("screen_output") or "auto")
    if named != "auto":
        return [named], None
    code, out = run(["wlr-randr"])
    if code is None:
        return [], out
    if code != 0:
        return [], f"could not list the screens: {_last_line(out)}"
    names = [line.split()[0] for line in out.splitlines() if line and not line[0].isspace()]
    return names, (None if names else "no screen was found")


def switch_screen(cfg, state, run=_run, pause=time.sleep):
    """The "screen" method: put the monitor to sleep, or wake it, from the Pi.

    First choice is the screen's power-saving signal (the `wlopm` tool, the same
    one Raspberry Pi's own screen-saver setting uses): the monitor sleeps but
    stays connected, which wakes more reliably. If that tool is missing or
    refuses, fall back to switching the picture output off and on.
    """
    named = str(cfg["tv"].get("screen_output") or "auto")
    target = "*" if named == "auto" else named          # "*" means every screen
    code, out = run(["wlopm", f"--{state}", target])
    if code == 0:
        if state == "on":           # a second nudge a few seconds later, for monitors slow to wake
            pause(4)
            run(["wlopm", "--on", target])
        return True, ("Screen put to sleep" if state == "off" else "Screen woken") + " (power-saving signal)"
    first_problem = out if code is None else _last_line(out)

    outputs, problem = screen_outputs(cfg, run)
    if problem:
        return False, f"{first_problem}; and {problem}"
    for output in outputs:
        code, out = run(["wlr-randr", "--output", output, f"--{state}"])
        if code is None:
            return False, f"{first_problem}; and {out}"
        if code != 0:
            return False, f"could not switch {output} {state}: {_last_line(out)}"
    return True, f"Picture switched {state} ({', '.join(outputs)})"


def switch_tv(cfg, state, run=_run):
    """Switch the TV on or off. Returns (worked, message)."""
    tv = cfg["tv"]
    custom = tv.get(f"{state}_command")
    if custom:
        command = custom if isinstance(custom, list) else ["sh", "-c", str(custom)]
        code, out = run(command)
        if code is None:
            return False, out
        if code != 0:
            return False, f"'{' '.join(command)}' failed: {_last_line(out)}"
        return True, f"Ran the {state} command from the settings file"

    if tv["method"] == "screen":
        return switch_screen(cfg, state, run)

    devices = cec_devices(cfg)
    if not devices:
        return False, "this Pi has no HDMI-control device (nothing like /dev/cec0 exists)"
    action = "--image-view-on" if state == "on" else "--standby"
    reasons = []
    for device in devices:
        worked, reason = cec_send(device, action, run)
        if worked:
            return True, f"TV switched {state} ({reason})"
        reasons.append(reason)
        if "not installed" in reason:
            break
    return False, "; ".join(reasons)


def check_tv(cfg, run=_run):
    """Plain-language report on whether the Pi can control the TV. Returns (worked, lines)."""
    tv = cfg["tv"]
    lines = [f"Method in the settings file: {tv['method']}"]
    if tv.get("on_command") or tv.get("off_command"):
        lines.append("The settings file has its own on/off commands, so there is nothing to check here.")
        return True, lines
    if tv["method"] == "screen":
        code, out = run(["wlopm"])                      # with no instruction it just lists the screens
        if code == 0 and out.strip():
            lines.append("Power-saving signal available. Screens: " + "; ".join(l.strip() for l in out.strip().splitlines()))
            return True, lines
        lines.append(f"Power-saving signal not available ({out if code is None else _last_line(out)}).")
        outputs, problem = screen_outputs(cfg, run)
        lines.append(f"Will switch the picture off and on instead. Screens found: {', '.join(outputs)}"
                     if outputs else f"Problem: {problem}")
        return bool(outputs), lines
    devices = cec_devices(cfg)
    if not devices:
        lines.append("Problem: this Pi has no HDMI-control device (nothing like /dev/cec0 exists).")
        return False, lines
    answered = False
    for device in devices:
        worked, reason = cec_send(device, "--poll", run)
        lines.append(f"  {'[ OK ]' if worked else '[ .. ]'} {device}: {reason}")
        answered = answered or worked
    if answered:
        lines.append("The TV is listening. 'tv off' and 'tv on' should work.")
    elif any("did not answer" in line for line in lines):
        lines += ["The TV is connected but ignoring the Pi. Turn on HDMI control in the TV's menu",
                  "(LG calls it SIMPLINK), then run this check again. If the TV has no such setting,",
                  'change "method" to "screen" in the tv section of config.json.']
    return answered, lines


def _uptime_seconds():
    try:
        return float(Path("/proc/uptime").read_text().split()[0])
    except (OSError, ValueError, IndexError):
        return None


class TvScheduler:
    """Switches the TV at the two set times each day.

    It acts only when the schedule crosses one of those times (and once after
    the Pi boots), so if someone turns the TV on with the remote at night it
    stays on until the next scheduled switch-off.
    """

    def __init__(self, cfg, cache_dir):
        self.cfg = cfg
        self.tz = ZoneInfo(cfg["timezone"])
        self.path = Path(cache_dir) / "tv-state.json"
        self.on_at = parse_hhmm(cfg["tv"]["on_at"])
        self.off_at = parse_hhmm(cfg["tv"]["off_at"])
        self.last = None
        self.failures = 0
        try:
            self.last = json.loads(self.path.read_text())["state"]
        except (OSError, ValueError, KeyError):
            pass
        uptime = _uptime_seconds()
        if uptime is not None and uptime < 300:     # the Pi has just booted: set the TV afresh
            self.last = None

    def wanted(self, now=None):
        now = now or datetime.now(self.tz)
        return "on" if tv_should_be_on(now.hour * 60 + now.minute, self.on_at, self.off_at) else "off"

    def tick(self, now=None):
        wanted = self.wanted(now)
        if wanted == self.last:
            return None
        worked, message = switch_tv(self.cfg, wanted)
        (log.info if worked else log.warning)("TV schedule (%s): %s", wanted, message)
        if not worked:
            self.failures += 1
            if self.failures < 3:     # try again on the next two ticks, then leave it until the next switch time
                return False
        self.failures = 0
        self.last = wanted
        try:
            _write_private(self.path, json.dumps({"state": wanted}).encode())
        except OSError:
            pass
        return worked


# ───────────────────────────── web server ────────────────────────────

def site_version():
    """Changes whenever the page's files change, so the browser knows to reload."""
    digest = hashlib.sha1()
    for path in sorted(WEB_DIR.rglob("*")) + [Path(__file__).resolve()]:
        if path.is_file():
            stat = path.stat()
            digest.update(f"{path.name}:{stat.st_size}:{int(stat.st_mtime)}".encode())
    return digest.hexdigest()[:12]


class App:
    def __init__(self, cfg, cache_dir=DEFAULT_CACHE):
        self.cfg = cfg
        self.cache_dir = Path(cache_dir)
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        self.calendars = CalendarStore(cfg, self.cache_dir)
        self.weather = WeatherStore(cfg, self.cache_dir)
        self.tv = TvScheduler(cfg, self.cache_dir) if cfg["tv"]["enabled"] else None

    def status(self):
        cfg = self.cfg
        return {
            "version": site_version(),
            "timezone": cfg["timezone"],
            "display": cfg["display"],
            "calendar": {k: cfg["calendar"][k] for k in ("first_hour", "last_hour", "rotate_seconds")},
            "tv": {k: cfg["tv"][k] for k in ("enabled", "on_at", "off_at")},
            "server_time": int(time.time() * 1000),
        }

    def start_background_jobs(self):
        _repeat("calendars", self.calendars.refresh, self.cfg["calendar"]["refresh_minutes"] * 60, retry=True)
        _repeat("weather", self.weather.refresh, self.cfg["weather"]["refresh_minutes"] * 60, retry=True)
        if self.tv:
            _repeat("tv", self.tv.tick, 20)


def next_wait(succeeded, failures, every_seconds, first_retry=15):
    """How long to wait before the next fetch, and the new count of failures in a row.

    After a failure (typically the Pi starting up before the Wi-Fi is connected)
    try again soon: after 15 seconds, then 30, then 60 and so on, never slower
    than the normal schedule. One success puts things back on the normal schedule.
    """
    if succeeded:
        return max(5, every_seconds), 0
    wait = min(first_retry * (2 ** min(failures, 10)), max(5, every_seconds))
    return wait, failures + 1


def _repeat(name, job, every_seconds, retry=False):
    def loop():
        failures = 0
        while True:
            succeeded = True
            try:
                succeeded = job() is not False or not retry
            except Exception:
                log.exception("Background job '%s' hit a problem; it will try again", name)
                succeeded = not retry
            wait, failures = next_wait(succeeded, failures, every_seconds)
            time.sleep(wait)
    threading.Thread(target=loop, name=name, daemon=True).start()


class Handler(SimpleHTTPRequestHandler):
    app = None
    server_version = "FamilyDashboard/1"

    def do_GET(self):
        route = urllib.parse.urlsplit(self.path).path
        if route == "/api/calendar":
            return self._json(self.app.calendars.snapshot())
        if route == "/api/weather":
            return self._json(self.app.weather.snapshot())
        if route == "/api/status":
            return self._json(self.app.status())
        if route.startswith("/api/"):
            return self.send_error(404)
        return super().do_GET()

    def _json(self, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")     # always show the newest page
        super().end_headers()

    def log_message(self, fmt, *args):
        log.debug("%s %s", self.address_string(), fmt % args)


def make_server(app):
    handler = functools.partial(Handler, directory=str(WEB_DIR))
    Handler.app = app
    return ThreadingHTTPServer((app.cfg["listen"], int(app.cfg["port"])), handler)


# ────────────────────────────── helpers ──────────────────────────────

def _short_hash(text):
    return hashlib.sha1(text.encode("utf-8")).hexdigest()[:10]


def _write_private(path, data):
    """Save a file only the Pi's own user can read (the calendar copies are private)."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_suffix(path.suffix + ".tmp")
    fd = os.open(temp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "wb") as handle:
        handle.write(data)
    os.replace(temp, path)


def _keep_a_log_file(path):
    """Also write what the helper does to a small file, so it can be read back later.

    README: tail -n 50 cache/helper.log
    """
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        handler = logging.handlers.RotatingFileHandler(path, maxBytes=500_000, backupCount=1, encoding="utf-8")
    except OSError:
        return
    handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(message)s", "%Y-%m-%d %H:%M:%S"))
    logging.getLogger().addHandler(handler)


def _require_calendar_tools():
    try:
        import icalendar            # noqa: F401
        import recurring_ical_events  # noqa: F401
    except ImportError:
        sys.exit("The calendar tools are not installed yet. Run install.sh first "
                 "(or: pip install icalendar recurring-ical-events).")


# ───────────────────────────── commands ──────────────────────────────

def cmd_serve(args):
    _require_calendar_tools()
    cfg = load_config(args.config)
    _keep_a_log_file(Path(args.cache) / "helper.log")
    app = App(cfg, args.cache)
    server = make_server(app)
    app.start_background_jobs()
    waiting = [c["name"] for c in cfg["calendars"] if is_placeholder(c["url"])]
    if waiting:
        log.warning("These calendars still need their private link in config.json: %s", ", ".join(waiting))
    log.info("Dashboard ready at http://%s:%s", cfg["listen"], cfg["port"])
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


def cmd_check(args):
    _require_calendar_tools()
    cfg = load_config(args.config)
    tz = ZoneInfo(cfg["timezone"])
    start, end = week_window(datetime.now(tz).date())
    print(f"Settings file: OK ({args.config})")
    print(f"Showing {start:%b %d} to {end - timedelta(days=1):%b %d}, timezone {cfg['timezone']}\n")
    problems = 0
    if not cfg["calendars"]:
        print("Calendars: none listed yet.")
        problems += 1
    for cal in cfg["calendars"]:
        if is_placeholder(cal["url"]):
            print(f"  [ .. ] {cal['name']}: private link not pasted in yet")
            problems += 1
            continue
        try:
            found = expand_calendar(fetch_url(cal["url"]), tz, start, end, cal["name"], cal["color"])
            print(f"  [ OK ] {cal['name']}: {len(found)} events in these two weeks")
        except Exception as exc:
            print(f"  [FAIL] {cal['name']}: {describe_error(exc)}")
            problems += 1
    try:
        json.loads(fetch_url(weather_url(cfg)))["current"]
        print(f"  [ OK ] Weather for {cfg['weather']['label']}")
    except Exception as exc:
        print(f"  [FAIL] Weather: {describe_error(exc)}")
        problems += 1
    tv = cfg["tv"]
    if tv["enabled"]:
        print(f"\nTV: off at {tv['off_at']}, on at {tv['on_at']} (method: {tv['method']}). "
              "Test it with:  dashboard.py tv check")
    else:
        print("\nTV schedule: switched off in the settings.")
    print("\nAll good." if not problems else f"\n{problems} thing(s) need attention (see above).")
    return 1 if problems else 0


def cmd_tv(args):
    cfg = load_config(args.config)
    if args.state == "check":
        worked, lines = check_tv(cfg)
        print("\n".join(lines))
        return 0 if worked else 1
    worked, message = switch_tv(cfg, args.state)
    print(message if worked else f"Could not switch the TV {args.state}: {message}")
    return 0 if worked else 1


def main(argv=None):
    parser = argparse.ArgumentParser(description="Family dashboard helper program")
    parser.add_argument("--config", default=str(DEFAULT_CONFIG), help="path to config.json")
    parser.add_argument("--cache", default=str(DEFAULT_CACHE), help="folder for the saved copies")
    parser.add_argument("--verbose", action="store_true")
    sub = parser.add_subparsers(dest="command")
    sub.add_parser("serve", help="start the helper (default)")
    sub.add_parser("check", help="test the settings and each calendar link")
    tv = sub.add_parser("tv", help="switch the TV on or off now, or check that the Pi can control it")
    tv.add_argument("state", choices=["on", "off", "check"])
    args = parser.parse_args(argv)

    logging.basicConfig(level=logging.DEBUG if args.verbose else logging.INFO,
                        format="%(asctime)s %(levelname)s %(message)s", datefmt="%Y-%m-%d %H:%M:%S")
    try:
        if args.command == "check":
            return cmd_check(args)
        if args.command == "tv":
            return cmd_tv(args)
        return cmd_serve(args)
    except ConfigError as exc:
        print(f"Settings problem: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
