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

    # What the HDMI-control tool prints, taken from its own message texts (v4l-utils 1.26).
    INTRO = "Driver Info:\n\tPhysical Address           : 1.0.0.0\n\tLogical Address          : 4 (Playback Device 1)\n"
    UNPLUGGED = "Driver Info:\n\tPhysical Address           : f.f.f.f\n"
    ANSWERED = "Transmit from Playback Device 1 to TV (4 to 0):\nSTANDBY (0x36)\n\tSequence: 12 Tx Timestamp: 865.441s\n"
    IGNORED = ("Transmit from Playback Device 1 to TV (4 to 0):\nSTANDBY (0x36)\n"
               "\tSequence: 12 Tx Timestamp: 865.441s Tx, Not Acknowledged (1), Max Retries\n")

    def fake(self, sockets):
        """A stand-in for the TV: `sockets` maps a device to (introduction, answer)."""
        calls = []

        def run(command, timeout=20):
            calls.append(command)
            if command[0] == "wlr-randr":
                if len(command) == 1:
                    return 0, 'HDMI-A-1 "LG Electronics TV (HDMI-A-1)"\n  Enabled: yes\n  Modes:\n    1920x1080 px\nHDMI-A-2 "none"\n  Enabled: no\n'
                return 0, ""
            intro, answer = sockets[command[2]]
            return 0, intro if "--playback" in command else answer
        return run, calls

    def cfg(self, **tv):
        return dashboard._merge(dashboard.DEFAULTS, {"tv": tv})

    def test_tv_that_answers_counts_as_switched(self):
        run, calls = self.fake({"/dev/cec0": (self.INTRO, self.ANSWERED)})
        worked, message = dashboard.switch_tv(self.cfg(cec_device="/dev/cec0"), "off", run)
        self.assertTrue(worked)
        self.assertIn("TV switched off", message)
        self.assertEqual(calls[-1], ["cec-ctl", "-d", "/dev/cec0", "-s", "--to", "0", "--standby"])
        dashboard.switch_tv(self.cfg(cec_device="/dev/cec0"), "on", run)
        self.assertEqual(calls[-1][-1], "--image-view-on")

    def test_tv_that_ignores_the_signal_is_reported_not_called_a_success(self):
        run, _ = self.fake({"/dev/cec0": (self.INTRO, self.IGNORED)})
        worked, message = dashboard.switch_tv(self.cfg(cec_device="/dev/cec0"), "off", run)
        self.assertFalse(worked)
        self.assertIn("did not answer", message)

    def test_both_hdmi_sockets_are_tried(self):
        run, calls = self.fake({"/dev/cec0": (self.UNPLUGGED, ""), "/dev/cec1": (self.INTRO, self.ANSWERED)})
        real = dashboard.cec_devices
        dashboard.cec_devices = lambda cfg: ["/dev/cec0", "/dev/cec1"]
        try:
            worked, message = dashboard.switch_tv(self.cfg(), "off", run)
            self.assertTrue(worked)
            self.assertIn("/dev/cec1", message)
            self.assertNotIn(["cec-ctl", "-d", "/dev/cec0", "-s", "--to", "0", "--standby"], calls)

            ok, lines = dashboard.check_tv(self.cfg(), run)
            self.assertTrue(ok)
            self.assertIn("no screen is plugged into", "\n".join(lines))
            self.assertIn("The TV is listening", "\n".join(lines))

            run, _ = self.fake({"/dev/cec0": (self.INTRO, self.IGNORED), "/dev/cec1": (self.UNPLUGGED, "")})
            ok, lines = dashboard.check_tv(self.cfg(), run)
            self.assertFalse(ok)
            self.assertIn("SIMPLINK", "\n".join(lines))

            dashboard.cec_devices = lambda cfg: []
            worked, message = dashboard.switch_tv(self.cfg(), "off", run)
            self.assertFalse(worked)
            self.assertIn("no HDMI-control device", message)
        finally:
            dashboard.cec_devices = real

    def test_missing_program_and_named_device(self):
        self.assertEqual(dashboard.cec_devices(self.cfg(cec_device="/dev/cec1")), ["/dev/cec1"])
        worked, message = dashboard.switch_tv(self.cfg(cec_device="/dev/cec0"), "off",
                                              lambda c, timeout=20: (None, "the program 'cec-ctl' is not installed"))
        self.assertFalse(worked)
        self.assertIn("not installed", message)

    def test_screen_method_prefers_the_power_saving_signal(self):
        calls, pauses = [], []
        run = lambda command, timeout=20: (calls.append(command), (0, "HDMI-A-1 on\n"))[1]
        worked, message = dashboard.switch_screen(self.cfg(method="screen"), "off", run, pauses.append)
        self.assertTrue(worked)
        self.assertEqual(calls, [["wlopm", "--off", "*"]])
        self.assertIn("put to sleep", message)

        calls.clear()
        worked, message = dashboard.switch_screen(self.cfg(method="screen"), "on", run, pauses.append)
        self.assertTrue(worked)
        self.assertEqual(calls, [["wlopm", "--on", "*"], ["wlopm", "--on", "*"]])     # woken, then nudged again
        self.assertEqual(pauses, [4])

        calls.clear()
        dashboard.switch_screen(self.cfg(method="screen", screen_output="HDMI-A-2"), "off", run, pauses.append)
        self.assertEqual(calls, [["wlopm", "--off", "HDMI-A-2"]])

        ok, lines = dashboard.check_tv(self.cfg(method="screen"), run)
        self.assertTrue(ok)
        self.assertIn("HDMI-A-1 on", "\n".join(lines))

    def test_screen_method_falls_back_to_switching_the_picture(self):
        run, calls = self.fake({})
        base = run

        def without_wlopm(command, timeout=20):
            if command[0] == "wlopm":
                calls.append(command)
                return None, "the program 'wlopm' is not installed"
            return base(command, timeout)
        worked, message = dashboard.switch_tv(self.cfg(method="screen"), "off", without_wlopm)
        self.assertTrue(worked)
        self.assertIn(["wlr-randr", "--output", "HDMI-A-1", "--off"], calls)
        self.assertIn(["wlr-randr", "--output", "HDMI-A-2", "--off"], calls)
        self.assertIn("Picture switched off", message)

        nothing = lambda command, timeout=20: (None, f"the program '{command[0]}' is not installed")
        worked, message = dashboard.switch_tv(self.cfg(method="screen"), "off", nothing)
        self.assertFalse(worked)
        self.assertIn("wlopm", message)
        self.assertIn("wlr-randr", message)

    def test_own_commands_from_the_settings_file(self):
        worked, message = dashboard.switch_tv(self.cfg(off_command="true"), "off")
        self.assertTrue(worked)
        worked, message = dashboard.switch_tv(self.cfg(off_command="echo nope; false"), "off")
        self.assertFalse(worked)
        self.assertIn("nope", message)

    def test_scheduler_retries_a_failed_switch_three_times_then_waits(self):
        with tempfile.TemporaryDirectory() as tmp:
            marker = Path(tmp) / "calls.txt"
            cfg = self.cfg(off_command=f"echo off >> {marker}; false", on_command=f"echo on >> {marker}")
            tv = dashboard.TvScheduler(cfg, tmp)
            tv.last = "on"
            for second in range(0, 200, 20):
                tv.tick(datetime(2026, 12, 22, 22, 30 + second // 60, second % 60, tzinfo=NY))
            self.assertEqual(marker.read_text().split(), ["off", "off", "off"])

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
