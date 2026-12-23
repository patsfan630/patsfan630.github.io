"""Checks for the helper program. Run from the dashboard folder:

    python3 -m unittest discover -s tests -v
"""

import json
import sys
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from datetime import date, datetime
from pathlib import Path
from zoneinfo import ZoneInfo

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import dashboard  # noqa: E402

NY = ZoneInfo("America/New_York")
START, END = date(2026, 12, 20), date(2027, 1, 3)      # Sun Dec 20 .. Sat Jan 2

SAMPLE = b"""BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//test//EN
BEGIN:VEVENT
UID:dentist
DTSTART;TZID=America/New_York:20261222T090000
DTEND;TZID=America/New_York:20261222T100000
SUMMARY:Dentist
END:VEVENT
BEGIN:VEVENT
UID:utc-call
DTSTART:20261223T190000Z
DTEND:20261223T200000Z
SUMMARY:Call in UTC
END:VEVENT
BEGIN:VEVENT
UID:west-coast
DTSTART;TZID=America/Los_Angeles:20261221T170000
DTEND;TZID=America/Los_Angeles:20261221T180000
SUMMARY:West coast meeting
END:VEVENT
BEGIN:VEVENT
UID:piano
DTSTART;TZID=America/New_York:20261201T160000
DTEND;TZID=America/New_York:20261201T170000
RRULE:FREQ=WEEKLY;BYDAY=TU
EXDATE;TZID=America/New_York:20261229T160000
SUMMARY:Piano
END:VEVENT
BEGIN:VEVENT
UID:swim
DTSTART;TZID=America/New_York:20261203T163000
DTEND;TZID=America/New_York:20261203T180000
RRULE:FREQ=WEEKLY;BYDAY=TH
SUMMARY:Swim practice
END:VEVENT
BEGIN:VEVENT
UID:swim
RECURRENCE-ID;TZID=America/New_York:20261224T163000
DTSTART;TZID=America/New_York:20261224T100000
DTEND;TZID=America/New_York:20261224T113000
SUMMARY:Swim practice (moved)
END:VEVENT
BEGIN:VEVENT
UID:xmas
DTSTART;VALUE=DATE:20261225
DTEND;VALUE=DATE:20261226
SUMMARY:Christmas Day
END:VEVENT
BEGIN:VEVENT
UID:break
DTSTART;VALUE=DATE:20261223
DTEND;VALUE=DATE:20270104
SUMMARY:Winter break
END:VEVENT
BEGIN:VEVENT
UID:party
DTSTART;TZID=America/New_York:20261231T210000
DTEND;TZID=America/New_York:20270101T010000
SUMMARY:New Year party
END:VEVENT
BEGIN:VEVENT
UID:cancelled
STATUS:CANCELLED
DTSTART;TZID=America/New_York:20261222T120000
DTEND;TZID=America/New_York:20261222T130000
SUMMARY:Cancelled lunch
END:VEVENT
BEGIN:VEVENT
UID:floating
DTSTART:20261226T130000
DTEND:20261226T150000
SUMMARY:Sledding
END:VEVENT
BEGIN:VEVENT
UID:no-end
DTSTART;TZID=America/New_York:20261222T183000
SUMMARY:<b>Reminder</b> & pickup
END:VEVENT
BEGIN:VEVENT
UID:outside
DTSTART;TZID=America/New_York:20270210T090000
DTEND;TZID=America/New_York:20270210T100000
SUMMARY:Far future
END:VEVENT
END:VCALENDAR
"""


def by_title(events):
    out = {}
    for event in events:
        out.setdefault(event["title"], []).append(event)
    return out


class CalendarReading(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.events = dashboard.expand_calendar(SAMPLE, NY, START, END, "Family", "#123456")
        cls.t = by_title(cls.events)

    def test_plain_event_keeps_its_local_time(self):
        (event,) = self.t["Dentist"]
        self.assertEqual((event["start"], event["end"]), ("2026-12-22T09:00", "2026-12-22T10:00"))
        self.assertFalse(event["allDay"])
        self.assertEqual((event["calendar"], event["color"]), ("Family", "#123456"))

    def test_other_timezones_are_converted_to_new_york(self):
        self.assertEqual(self.t["Call in UTC"][0]["start"], "2026-12-23T14:00")
        self.assertEqual(self.t["West coast meeting"][0]["start"], "2026-12-21T20:00")

    def test_repeating_event_skips_the_excluded_date(self):
        starts = [e["start"] for e in self.t["Piano"]]
        self.assertEqual(starts, ["2026-12-22T16:00"])          # Dec 29 was excluded

    def test_moved_occurrence_replaces_the_original(self):
        self.assertEqual([e["start"] for e in self.t["Swim practice"]], ["2026-12-31T16:30"])
        self.assertEqual(self.t["Swim practice (moved)"][0]["start"], "2026-12-24T10:00")

    def test_all_day_events(self):
        (xmas,) = self.t["Christmas Day"]
        self.assertTrue(xmas["allDay"])
        self.assertEqual((xmas["start"], xmas["end"]), ("2026-12-25", "2026-12-26"))
        (brk,) = self.t["Winter break"]
        self.assertEqual((brk["start"], brk["end"]), ("2026-12-23", "2027-01-04"))

    def test_event_running_past_midnight_keeps_its_real_end(self):
        (party,) = self.t["New Year party"]
        self.assertEqual((party["start"], party["end"]), ("2026-12-31T21:00", "2027-01-01T01:00"))

    def test_cancelled_and_out_of_range_events_are_left_out(self):
        self.assertNotIn("Cancelled lunch", self.t)
        self.assertNotIn("Far future", self.t)

    def test_floating_time_and_missing_end(self):
        self.assertEqual(self.t["Sledding"][0]["start"], "2026-12-26T13:00")
        (reminder,) = self.t["<b>Reminder</b> & pickup"]        # title is passed through as plain text
        self.assertEqual(reminder["start"], reminder["end"])

    def test_events_are_sorted(self):
        starts = [e["start"] for e in self.events]
        self.assertEqual(starts, sorted(starts))

    def test_rubbish_is_rejected(self):
        with self.assertRaises(Exception):
            dashboard.expand_calendar(b"<html>Sign in</html>", NY, START, END)


class Dates(unittest.TestCase):
    def test_week_window_starts_on_sunday(self):
        for today in (date(2026, 12, 20), date(2026, 12, 22), date(2026, 12, 26)):
            self.assertEqual(dashboard.week_window(today), (date(2026, 12, 20), date(2027, 1, 3)))
        self.assertEqual(dashboard.week_window(date(2026, 12, 27))[0], date(2026, 12, 27))

    def test_parse_hhmm(self):
        self.assertEqual(dashboard.parse_hhmm("22:30"), 1350)
        self.assertEqual(dashboard.parse_hhmm("07:00"), 420)
        for bad in ("7pm", "25:00", "", None, "12:75"):
            with self.assertRaises(dashboard.ConfigError):
                dashboard.parse_hhmm(bad)


class TvSchedule(unittest.TestCase):
    def test_on_during_the_day_off_at_night(self):
        on, off = 7 * 60, 22 * 60 + 30
        self.assertFalse(dashboard.tv_should_be_on(6 * 60 + 59, on, off))
        self.assertTrue(dashboard.tv_should_be_on(7 * 60, on, off))
        self.assertTrue(dashboard.tv_should_be_on(22 * 60 + 29, on, off))
        self.assertFalse(dashboard.tv_should_be_on(22 * 60 + 30, on, off))
        self.assertFalse(dashboard.tv_should_be_on(0, on, off))

    def test_schedule_that_wraps_past_midnight(self):
        on, off = 18 * 60, 2 * 60
        self.assertTrue(dashboard.tv_should_be_on(23 * 60, on, off))
        self.assertTrue(dashboard.tv_should_be_on(60, on, off))
        self.assertFalse(dashboard.tv_should_be_on(12 * 60, on, off))

    def test_commands(self):
        cfg = dashboard._merge(dashboard.DEFAULTS, {})
        self.assertEqual(dashboard.tv_commands(cfg, "off")[-1],
                         ["cec-ctl", "-d", "/dev/cec0", "--to", "0", "--standby"])
        self.assertEqual(dashboard.tv_commands(cfg, "on")[-1][-1], "--image-view-on")
        cfg["tv"]["method"] = "screen"
        self.assertEqual(dashboard.tv_commands(cfg, "off"), [["wlr-randr", "--output", "HDMI-A-1", "--off"]])
        cfg["tv"]["off_command"] = "echo off"
        self.assertEqual(dashboard.tv_commands(cfg, "off"), [["sh", "-c", "echo off"]])

    def test_scheduler_only_acts_when_the_schedule_changes(self):
        with tempfile.TemporaryDirectory() as tmp:
            marker = Path(tmp) / "calls.txt"
            cfg = dashboard._merge(dashboard.DEFAULTS, {"tv": {
                "on_command": f"echo on >> {marker}", "off_command": f"echo off >> {marker}"}})
            tv = dashboard.TvScheduler(cfg, tmp)
            tv.last = None
            for hour, minute in ((21, 0), (21, 30), (22, 30), (23, 0), (6, 59), (7, 0), (8, 0)):
                tv.tick(datetime(2026, 12, 22, hour, minute, tzinfo=NY))
            self.assertEqual(marker.read_text().split(), ["on", "off", "on"])
            # a restart of the helper (not a reboot) must not switch the TV again
            again = dashboard.TvScheduler(cfg, tmp)
            if (dashboard._uptime_seconds() or 999) >= 300:
                self.assertEqual(again.last, "on")


class Refreshing(unittest.TestCase):
    def test_failures_are_retried_soon_then_back_to_normal(self):
        waits, failures = [], 0
        for outcome in (False, False, False, False, False, False, True, True, False):
            wait, failures = dashboard.next_wait(outcome, failures, 300)
            waits.append(wait)
        self.assertEqual(waits, [15, 30, 60, 120, 240, 300, 300, 300, 15])

    def test_calendar_files_are_read_once_not_on_every_request(self):
        with tempfile.TemporaryDirectory() as tmp:
            ics = Path(tmp) / "family.ics"
            ics.write_bytes(SAMPLE)
            cfg = dashboard._merge(dashboard.DEFAULTS, {"tv": {"enabled": False}})
            cfg["calendars"] = [{"name": "Family", "url": ics.as_uri(), "color": "#7B1FA2"}]
            store = dashboard.CalendarStore(cfg, Path(tmp) / "cache")
            calls, real = [], dashboard.expand_calendar
            dashboard.expand_calendar = lambda *a, **k: (calls.append(1), real(*a, **k))[1]
            try:
                self.assertEqual(store.snapshot()["events"], [])       # nothing fetched yet
                self.assertTrue(store.refresh())
                first = store.snapshot()
                for _ in range(5):
                    self.assertEqual(store.snapshot()["events"], first["events"])
                self.assertEqual(len(calls), 1)
                self.assertGreater(len(first["events"]), 0)
                self.assertEqual(first["events"][0]["calendar"], "Family")

                ics.unlink()                                             # link breaks
                self.assertFalse(store.refresh())
                self.assertEqual(store.snapshot()["events"], first["events"])

                restarted = dashboard.CalendarStore(cfg, Path(tmp) / "cache")   # saved copy, read once
                calls.clear()
                for _ in range(3):
                    self.assertEqual(restarted.snapshot()["events"], first["events"])
                self.assertEqual(len(calls), 1)
            finally:
                dashboard.expand_calendar = real


class Settings(unittest.TestCase):
    def write(self, tmp, payload):
        path = Path(tmp) / "config.json"
        path.write_text(payload if isinstance(payload, str) else json.dumps(payload))
        return path

    def test_defaults_fill_in_missing_settings(self):
        with tempfile.TemporaryDirectory() as tmp:
            cfg = dashboard.load_config(self.write(tmp, {"calendars": [{"url": "https://x/y.ics"}]}))
        self.assertEqual(cfg["tv"]["off_at"], "22:30")
        self.assertEqual(cfg["calendar"]["first_hour"], 7)
        self.assertEqual(cfg["calendars"][0]["name"], "Calendar 1")
        self.assertTrue(cfg["calendars"][0]["color"].startswith("#"))

    def test_helpful_messages_for_mistakes(self):
        with tempfile.TemporaryDirectory() as tmp:
            for payload, expect in (
                ('{"calendars": [,]}', "typo"),
                ({"timezone": "Mars/Olympus"}, "timezone"),
                ({"tv": {"off_at": "10pm"}}, "not a time"),
                ({"tv": {"method": "magic"}}, "tv.method"),
                ({"calendar": {"first_hour": 22, "last_hour": 7}}, "first_hour"),
            ):
                with self.assertRaises(dashboard.ConfigError) as caught:
                    dashboard.load_config(self.write(tmp, payload))
                self.assertIn(expect, str(caught.exception))
            with self.assertRaises(dashboard.ConfigError):
                dashboard.load_config(Path(tmp) / "missing.json")

    def test_typo_message_points_at_the_line_above_and_hides_links(self):
        broken = ('{\n  "calendars": [\n'
                  '    { "name": "Family", "url": "https://calendar.example/private-SECRET123/basic.ics" }\n'
                  '  ],\n\n  "weather": {\n    "latitude": 40.88\n    "longitude": -73.91\n  }\n}\n')
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaises(dashboard.ConfigError) as caught:
                dashboard.load_config(self.write(tmp, broken))
            message = str(caught.exception)
            self.assertIn("line 7 is missing a comma", message)
            self.assertIn('line 7:  "latitude": 40.88', message)
            self.assertIn('line 8:  "longitude": -73.91', message)

            missing_bracket = broken.replace("  ],\n", "  \n").replace("40.88\n", "40.88,\n")
            with self.assertRaises(dashboard.ConfigError) as caught:
                dashboard.load_config(self.write(tmp, missing_bracket))
            message = str(caught.exception)
            self.assertIn("(link hidden)", message)
            self.assertNotIn("SECRET123", message)

    def test_placeholder_links(self):
        self.assertTrue(dashboard.is_placeholder("PASTE-PRIVATE-LINK-HERE"))
        self.assertTrue(dashboard.is_placeholder(""))
        self.assertFalse(dashboard.is_placeholder("https://calendar.google.com/calendar/ical/x/private-abc/basic.ics"))

    def test_error_messages_never_show_the_private_link(self):
        secret = "https://calendar.example/private-SECRET123/basic.ics"
        for exc in (urllib.error.HTTPError(secret, 404, "Not Found", None, None),
                    urllib.error.URLError(f"cannot reach {secret}"), ValueError(secret), RuntimeError(secret)):
            self.assertNotIn("SECRET123", dashboard.describe_error(exc))


class WholeProgram(unittest.TestCase):
    """Starts the real web server with a calendar file on disk and asks it for data."""

    def test_page_and_data_are_served_and_survive_a_broken_link(self):
        with tempfile.TemporaryDirectory() as tmp:
            ics = Path(tmp) / "family.ics"
            ics.write_bytes(SAMPLE)
            cfg = dashboard._merge(dashboard.DEFAULTS, {"port": 0, "tv": {"enabled": False}})
            cfg["calendars"] = [
                {"name": "Family", "url": ics.as_uri(), "color": "#7B1FA2"},
                {"name": "Not yet", "url": "PASTE-PRIVATE-LINK-HERE", "color": "#3949AB"},
            ]
            app = dashboard.App(cfg, Path(tmp) / "cache")
            app.calendars.refresh()
            server = dashboard.make_server(app)
            threading.Thread(target=server.serve_forever, daemon=True).start()
            base = f"http://127.0.0.1:{server.server_address[1]}"
            try:
                def get(path):
                    with urllib.request.urlopen(base + path, timeout=5) as response:
                        return response.status, response.headers, response.read()

                status, headers, body = get("/")
                self.assertEqual(status, 200)
                self.assertIn(b"Family Dashboard", body)
                self.assertEqual(headers["Cache-Control"], "no-store")

                data = json.loads(get("/api/calendar")[2])
                self.assertEqual(data["configured"], 1)
                self.assertEqual([s["ok"] for s in data["sources"]], [True, False])
                self.assertEqual(data["sources"][1]["error"], "not set up yet")
                self.assertIsNotNone(data["updated"])
                self.assertNotIn(tmp, json.dumps(data))               # no file paths or links leak out

                info = json.loads(get("/api/status")[2])
                self.assertEqual(info["timezone"], "America/New_York")
                self.assertEqual(len(info["version"]), 12)
                self.assertIn("data", json.loads(get("/api/weather")[2]))
                with self.assertRaises(urllib.error.HTTPError):
                    get("/api/nope")
                with self.assertRaises(urllib.error.HTTPError):
                    get("/../config.json")

                # the link breaks: the last good copy keeps being shown, with the reason noted
                first_stamp = data["updated"]
                ics.unlink()
                app.calendars.refresh()
                later = json.loads(get("/api/calendar")[2])
                self.assertEqual(later["sources"][0]["ok"], False)
                self.assertEqual(later["updated"], first_stamp)
                self.assertEqual(later["sources"][0]["events"], data["sources"][0]["events"])

                # after a restart the saved copy is picked up from disk
                reborn = dashboard.App(cfg, Path(tmp) / "cache")
                self.assertEqual(reborn.calendars.snapshot()["sources"][0]["events"],
                                 data["sources"][0]["events"])
            finally:
                server.shutdown()
                server.server_close()


if __name__ == "__main__":
    unittest.main()
