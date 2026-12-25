/* ════════════════════════════════════════════════════════════════════════
   FAMILY DASHBOARD — clock, calendar, weather and the "last updated" marker

   The page never talks to Google itself. It asks the helper program on the
   Pi (dashboard.py) for the calendar and weather, and the helper keeps the
   private calendar links to itself. Sports cards live in sports.js.
════════════════════════════════════════════════════════════════════════ */
'use strict';

// Settings the helper sends on start-up (these are only the fallbacks).
let CFG = {
  timezone: 'America/New_York',
  display:  { light_from: '07:00', dark_from: '19:00' },
  calendar: { first_hour: 7, last_hour: 22, rotate_seconds: 30 },
};

const CAL_STALE_MS = 20 * 60 * 1000;     // calendar normally refreshes every 5 minutes
const WX_STALE_MS  = 60 * 60 * 1000;     // weather normally refreshes every 15 minutes
const MIN_EVENT_MINUTES = 30;            // shortest block that still fits a line of text
const DAY_MS = 86400000;

const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const DAYS3  = ['SUN','MON','TUE','WED','THU','FRI','SAT'];
const WEEKDAYS = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const $ = id => document.getElementById(id);
const pad = n => String(n).padStart(2, '0');

// Optional "?time=20:05" on the address pretends it is that time of day (handy for previews).
// "?date=2026-12-26" does the same for the day.
const FAKE_TIME = (new URLSearchParams(location.search).get('time') || '').match(/^(\d{1,2}):(\d{2})$/);
const FAKE_DATE = (new URLSearchParams(location.search).get('date') || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);


/* ════════════════════════════════════════════════════════════════════════
   TIME (always in the dashboard's timezone, whatever the browser thinks)
════════════════════════════════════════════════════════════════════════ */
const _formatters = {};
function zoneParts(date) {
  const tz = CFG.timezone;
  const f = _formatters[tz] || (_formatters[tz] = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hourCycle: 'h23', weekday: 'long',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }));
  const o = {};
  for (const part of f.formatToParts(date)) o[part.type] = part.value;
  return { y: +o.year, mo: +o.month, d: +o.day, h: +o.hour % 24, min: +o.minute, weekday: o.weekday };
}
function toNY(date) { return zoneParts(date); }          // name kept for sports.js

function nowParts() {
  const p = zoneParts(new Date());
  if (FAKE_TIME) { p.h = +FAKE_TIME[1] % 24; p.min = +FAKE_TIME[2] % 60; }
  if (FAKE_DATE) {
    p.y = +FAKE_DATE[1]; p.mo = +FAKE_DATE[2]; p.d = +FAKE_DATE[3];
    p.weekday = WEEKDAYS[new Date(Date.UTC(p.y, p.mo - 1, p.d)).getUTCDay()];
  }
  return p;
}
function hhmm(text) { const [h, m] = String(text).split(':').map(Number); return h * 60 + m; }
function inWindow(minute, from, to) {
  if (from === to) return true;
  return from < to ? (minute >= from && minute < to) : (minute >= from || minute < to);
}
function clock12(h, min) { return `${h % 12 || 12}:${pad(min)} ${h >= 12 ? 'PM' : 'AM'}`; }


/* ════════════════════════════════════════════════════════════════════════
   CLOCK AND DAY / EVENING LOOK
════════════════════════════════════════════════════════════════════════ */
let _lastMinute = -1, _lastDay = '';
function tick() {
  const p = nowParts();
  $('clock').textContent = clock12(p.h, p.min);
  $('clock-day').textContent = p.weekday;
  $('clock-date').textContent = `${MONTHS[p.mo - 1]} ${p.d}, ${p.y}`;

  const minute = p.h * 60 + p.min;
  const daytime = inWindow(minute, hhmm(CFG.display.light_from), hhmm(CFG.display.dark_from));
  document.documentElement.classList.toggle('dark-mode', !daytime);

  if (minute !== _lastMinute) {
    _lastMinute = minute;
    const day = `${p.y}-${p.mo}-${p.d}`;
    if (day !== _lastDay) { _lastDay = day; _weekOffset = 0; renderCalendar(); renderWeather(); }
    else positionNowLine();
    renderShabbat();
    updateStatus();
  }
}


/* ════════════════════════════════════════════════════════════════════════
   TALKING TO THE HELPER PROGRAM
════════════════════════════════════════════════════════════════════════ */
let _helperOK = true, _version = null, _calData = null, _wxData = null;

async function getJSON(path) {
  const res = await fetch(path, { cache: 'no-store' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function loadStatus() {
  try {
    const s = await getJSON('/api/status');
    // A new version of the page was installed: reload to pick it up.
    if (_version && s.version !== _version) { location.reload(); return; }
    _version = s.version;
    const rotateBefore = CFG.calendar.rotate_seconds;
    CFG = { timezone: s.timezone, display: s.display, calendar: s.calendar };
    if (rotateBefore !== CFG.calendar.rotate_seconds || !_rotateTimer) startRotation();
    _helperOK = true;
  } catch (e) {
    _helperOK = false;
  }
  updateStatus();
}

let _calRetry = null;
async function loadCalendar() {
  try { _calData = await getJSON('/api/calendar'); _helperOK = true; }
  catch (e) { _helperOK = false; }
  renderCalendar();
  renderShabbat();
  updateStatus();
  // Just after the Pi starts, the helper may still be fetching: look again soon rather than in a minute.
  const waiting = !_calData || (_calData.configured > 0 && !_calData.updated);
  clearTimeout(_calRetry);
  if (waiting) _calRetry = setTimeout(loadCalendar, 10 * 1000);
}

async function loadWeather() {
  try { _wxData = await getJSON('/api/weather'); _helperOK = true; }
  catch (e) { _helperOK = false; }
  renderWeather();
  updateStatus();
}


/* ════════════════════════════════════════════════════════════════════════
   "LAST UPDATED" MARKER
════════════════════════════════════════════════════════════════════════ */
function stampText(ms) {
  const p = zoneParts(new Date(ms)), today = zoneParts(new Date());
  const sameDay = p.y === today.y && p.mo === today.mo && p.d === today.d;
  return (sameDay ? '' : p.weekday.slice(0, 3) + ' ') + clock12(p.h, p.min);
}

function updateStatus() {
  const now = Date.now();
  let state = 'ok', text;
  if (!_helperOK) {
    state = 'warn'; text = 'Helper program not responding';
  } else if (!_calData) {
    state = ''; text = 'Starting up…';
  } else if (_calData.configured === 0) {
    state = 'warn'; text = 'No calendars set up yet';
  } else {
    const neverLoaded = _calData.sources.find(s => !s.ok && s.error !== 'not set up yet' && !s.updated);
    if (neverLoaded) {
      state = 'warn'; text = `Can’t load the “${neverLoaded.name}” calendar`;
    } else if (!_calData.updated) {
      state = ''; text = 'Loading calendars…';
    } else if (now - _calData.updated > CAL_STALE_MS) {
      state = 'warn'; text = `Calendar last updated ${stampText(_calData.updated)}`;
    } else if (_wxData && _wxData.updated && now - _wxData.updated > WX_STALE_MS) {
      state = 'warn'; text = `Weather last updated ${stampText(_wxData.updated)}`;
    } else {
      text = `Updated ${stampText(_calData.updated)}`;
    }
  }
  $('status').className = 'status' + (state ? ' ' + state : '');
  $('status-text').textContent = text;
}


/* ════════════════════════════════════════════════════════════════════════
   CALENDAR
   Events arrive as plain local times ("2026-12-22T16:00"), already converted
   by the helper, so everything here is simple arithmetic on days and minutes.
════════════════════════════════════════════════════════════════════════ */
let _weekOffset = 0;           // 0 = this week, 1 = next week
let _rotateTimer = null;
let _shown = null;             // what is on screen now: { weekStart, first, last }

const dayNumber = (y, m, d) => Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
function parseDay(text) { const [y, m, d] = text.slice(0, 10).split('-').map(Number); return dayNumber(y, m, d); }
function parseMinutes(text) { return parseDay(text) * 1440 + (+text.slice(11, 13)) * 60 + (+text.slice(14, 16)); }
function shortTime(minute) {
  const h = Math.floor(minute / 60) % 24, m = minute % 60;
  return `${h % 12 || 12}${m ? ':' + pad(m) : ''}${h >= 12 ? 'p' : 'a'}`;
}
function safeColor(c) { return /^#[0-9a-f]{3,8}$/i.test(c || '') ? c : '#3949AB'; }

// Sort one week's events into all-day bars and per-day timed pieces.
function buildWeek(events, weekStart) {
  const bars = [], days = [[], [], [], [], [], [], []];
  for (const ev of events) {
    let first, end, isBar = false;
    if (ev.allDay) {
      first = parseDay(ev.start); end = Math.max(parseDay(ev.end), first + 1); isBar = true;
    } else {
      const s = parseMinutes(ev.start), e = Math.max(parseMinutes(ev.end), s);
      if (e - s >= 1440) {                       // a timed event a day or longer reads better as a bar
        first = Math.floor(s / 1440); end = Math.ceil(e / 1440); isBar = true;
      } else {
        // An event that runs past midnight is drawn as one piece on each day it touches.
        const firstDay = Math.floor(s / 1440), lastDay = Math.floor(Math.max(e - 1, s) / 1440);
        for (let d = firstDay; d <= lastDay; d++) {
          const i = d - weekStart;
          if (i < 0 || i > 6) continue;
          days[i].push({
            ev, s: Math.max(s, d * 1440) - d * 1440, e: Math.min(e, (d + 1) * 1440) - d * 1440,
            isStart: d === firstDay, isEnd: d === lastDay, startMinute: s % 1440,
          });
        }
      }
    }
    if (isBar) {
      const c0 = Math.max(first, weekStart) - weekStart, c1 = Math.min(end, weekStart + 7) - weekStart;
      if (c1 > c0) bars.push({ ev, c0, c1, fromBefore: first < weekStart, runsOn: end > weekStart + 7 });
    }
  }
  return { bars, days };
}

// Events that overlap are placed side by side instead of on top of each other.
function layoutDay(pieces) {
  pieces.sort((a, b) => a.vs - b.vs || b.ve - a.ve);
  let group = [], groupEnd = -1, columnEnds = [];
  const close = () => { for (const p of group) p.cols = columnEnds.length; group = []; columnEnds = []; groupEnd = -1; };
  for (const p of pieces) {
    if (group.length && p.vs >= groupEnd) close();
    let c = columnEnds.findIndex(end => end <= p.vs);
    if (c < 0) { c = columnEnds.length; columnEnds.push(0); }
    columnEnds[c] = p.ve; p.col = c;
    group.push(p); groupEnd = Math.max(groupEnd, p.ve);
  }
  close();
}

function renderCalendar() {
  const today = nowParts();
  const todayNum = dayNumber(today.y, today.mo, today.d);
  const weekStart = todayNum - new Date(todayNum * DAY_MS).getUTCDay() + _weekOffset * 7;
  const events = (_calData && _calData.events) || [];
  const { bars, days } = buildWeek(events, weekStart);

  // Hours shown: normally 7 AM to 10 PM, stretched only when an event starts earlier or ends later.
  let first = CFG.calendar.first_hour * 60, last = CFG.calendar.last_hour * 60;
  for (const list of days) for (const p of list) {
    if (!p.isStart) continue;
    first = Math.min(first, Math.floor(p.s / 60) * 60);
    last = Math.max(last, Math.min(1440, Math.ceil(Math.max(p.e, p.s + MIN_EVENT_MINUTES) / 60) * 60));
  }
  const span = last - first, pct = minutes => (minutes / span * 100) + '%';
  _shown = { weekStart, first, last };

  // Day headers
  $('cal-week-label').innerHTML = _weekOffset === 0 ? 'THIS<br>WEEK' : 'NEXT<br>WEEK';
  const head = $('cal-days'); head.textContent = '';
  for (let i = 0; i < 7; i++) {
    const dt = new Date((weekStart + i) * DAY_MS), isToday = weekStart + i === todayNum;
    const cell = document.createElement('div');
    cell.className = 'cal-day' + (isToday ? ' today' : '');
    const name = document.createElement('div'); name.className = 'cal-day-name';
    name.textContent = DAYS3[dt.getUTCDay()] + (isToday ? ' · TODAY' : '');
    const num = document.createElement('div'); num.className = 'cal-day-num'; num.textContent = dt.getUTCDate();
    cell.append(name, num); head.appendChild(cell);
  }

  // All-day strip: an event lasting several days is one long bar
  bars.sort((a, b) => a.c0 - b.c0 || (b.c1 - b.c0) - (a.c1 - a.c0) || a.ev.title.localeCompare(b.ev.title));
  const rowEnds = [];
  const strip = $('cal-allday'); strip.textContent = '';
  for (const bar of bars) {
    let row = rowEnds.findIndex(end => end <= bar.c0);
    if (row < 0) { row = rowEnds.length; rowEnds.push(0); }
    rowEnds[row] = bar.c1;
    const el = document.createElement('div');
    el.className = 'cal-bar' + (bar.fromBefore ? ' from-before' : '') + (bar.runsOn ? ' runs-on' : '');
    el.style.gridColumn = `${bar.c0 + 1} / ${bar.c1 + 1}`;
    el.style.gridRow = String(row + 1);
    el.style.background = safeColor(bar.ev.color);
    el.textContent = bar.ev.title;
    strip.appendChild(el);
  }

  // Hour labels down the side
  const hours = $('cal-hours'); hours.textContent = '';
  for (let m = first; m < last; m += 60) {
    const h = m / 60, label = document.createElement('div');
    label.className = 'cal-hour'; label.style.top = pct(m - first);
    label.textContent = `${h % 12 || 12}${h >= 12 ? 'p' : 'a'}`;
    hours.appendChild(label);
  }

  // Timed events
  const grid = $('cal-grid'); grid.textContent = '';
  grid.style.setProperty('--hours', span / 60);
  for (let i = 0; i < 7; i++) {
    const col = document.createElement('div');
    col.className = 'cal-col' + (weekStart + i === todayNum ? ' today' : '');
    const visible = [];
    for (const p of days[i]) {
      let vs = Math.max(p.s, first), ve = Math.min(Math.max(p.e, p.s + MIN_EVENT_MINUTES), last);
      if (ve - vs < MIN_EVENT_MINUTES) vs = Math.max(first, ve - MIN_EVENT_MINUTES);
      if (p.e <= first || p.s >= last || ve <= vs) continue;      // outside the hours shown
      visible.push({ ...p, vs, ve });
    }
    layoutDay(visible);
    for (const p of visible) {
      const el = document.createElement('div');
      el.className = 'cal-event' + (p.ve - p.vs <= MIN_EVENT_MINUTES ? ' short' : '')
                   + (p.isStart ? '' : ' from-before') + (p.isEnd ? '' : ' runs-on');
      el.style.top = pct(p.vs - first);
      el.style.height = pct(p.ve - p.vs);
      el.style.left = `calc(${p.col / p.cols * 100}% + 0.125rem)`;
      el.style.width = `calc(${100 / p.cols}% - 0.25rem)`;
      el.style.background = safeColor(p.ev.color);
      const time = document.createElement('b');
      time.textContent = p.isStart ? shortTime(p.startMinute) : 'until ' + shortTime(p.e);
      const text = document.createElement('div');
      text.className = 'cal-event-text';
      text.append(time, ' ' + p.ev.title);       // plain text: a title can never break the page
      el.appendChild(text);
      col.appendChild(el);
    }
    grid.appendChild(col);
  }
  fitEventText();
  positionNowLine();

  // Message in place of the grid when there is nothing to show yet
  const msg = $('cal-message');
  let text = '';
  if (!_calData && !_helperOK) text = 'The dashboard’s helper program is not responding. It normally restarts itself within a minute.';
  else if (_calData && _calData.configured === 0) text = 'No calendars are set up yet. Add each calendar’s private link to the settings file (config.json) on the Pi.';
  msg.hidden = !text; msg.textContent = text;
}

// Show as many whole lines of each event's title as its block has room for.
function fitEventText() {
  for (const el of document.querySelectorAll('.cal-event:not(.short)')) {
    const text = el.firstElementChild, style = getComputedStyle(el);
    const lineHeight = parseFloat(getComputedStyle(text).lineHeight);
    const room = el.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    if (lineHeight > 0) text.style.webkitLineClamp = Math.max(1, Math.floor((room + 1) / lineHeight));
  }
}

function positionNowLine() {
  const old = document.querySelector('.cal-now'); if (old) old.remove();
  if (!_shown) return;
  const p = nowParts(), minute = p.h * 60 + p.min;
  const i = dayNumber(p.y, p.mo, p.d) - _shown.weekStart;
  if (i < 0 || i > 6 || minute < _shown.first || minute > _shown.last) return;
  const line = document.createElement('div');
  line.className = 'cal-now';
  line.style.top = ((minute - _shown.first) / (_shown.last - _shown.first) * 100) + '%';
  $('cal-grid').children[i].appendChild(line);
}

function startRotation() {
  if (_rotateTimer) clearInterval(_rotateTimer);
  _rotateTimer = null;
  const seconds = Number(CFG.calendar.rotate_seconds) || 0;
  if (seconds <= 0) { _weekOffset = 0; return; }
  _rotateTimer = setInterval(() => { _weekOffset = _weekOffset ? 0 : 1; renderCalendar(); }, seconds * 1000);
}


/* ════════════════════════════════════════════════════════════════════════
   WEATHER
════════════════════════════════════════════════════════════════════════ */
// Weather service codes -> [description, picture]
const WEATHER_CODES = {
  0: ['Clear', 'clear'], 1: ['Mostly clear', 'clear'], 2: ['Partly cloudy', 'partly'], 3: ['Overcast', 'cloud'],
  45: ['Fog', 'fog'], 48: ['Icy fog', 'fog'],
  51: ['Light drizzle', 'rain'], 53: ['Drizzle', 'rain'], 55: ['Heavy drizzle', 'rain'],
  56: ['Freezing drizzle', 'rain'], 57: ['Freezing drizzle', 'rain'],
  61: ['Light rain', 'rain'], 63: ['Rain', 'rain'], 65: ['Heavy rain', 'rain'],
  66: ['Freezing rain', 'rain'], 67: ['Freezing rain', 'rain'],
  71: ['Light snow', 'snow'], 73: ['Snow', 'snow'], 75: ['Heavy snow', 'snow'], 77: ['Snow grains', 'snow'],
  80: ['Light showers', 'rain'], 81: ['Showers', 'rain'], 82: ['Heavy showers', 'rain'],
  85: ['Snow showers', 'snow'], 86: ['Heavy snow showers', 'snow'],
  95: ['Thunderstorms', 'storm'], 96: ['Thunderstorms with hail', 'storm'], 99: ['Thunderstorms with hail', 'storm'],
};
const CLOUD = 'M7 15h10a4 4 0 0 0 0-8 5.5 5.5 0 0 0-10.6-1.2A4.5 4.5 0 0 0 7 15z';
const LOW_CLOUD = '<path d="M9 20h9a3.5 3.5 0 0 0 0-7 5 5 0 0 0-9.6-1A4 4 0 0 0 9 20z" style="fill:var(--surface)"/>';
const ICONS = {
  sun:   '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4l1.4-1.4M17 7l1.4-1.4"/>',
  moon:  '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  cloud: '<path d="M7 18h10a4 4 0 0 0 0-8 5.5 5.5 0 0 0-10.6-1.2A4.5 4.5 0 0 0 7 18z"/>',
  partlyDay:   '<circle cx="8" cy="8" r="3"/><path d="M8 2.5v1M2.5 8h1M4.1 4.1l.7.7M11.9 4.1l-.7.7"/>' + LOW_CLOUD,
  partlyNight: '<path d="M12.5 8.5A5 5 0 1 1 7 3a4 4 0 0 0 5.5 5.5z"/>' + LOW_CLOUD,
  fog:   '<path d="M4 8h16M4 12h16M6 16h12M8 20h8"/>',
  rain:  `<path d="${CLOUD}"/><path d="M8.5 18l-1 3M12.5 18l-1 3M16.5 18l-1 3"/>`,
  snow:  `<path d="${CLOUD}"/><path d="M8 19.5v.01M12 21v.01M16 19.5v.01" stroke-width="2.4"/>`,
  storm: `<path d="${CLOUD}"/><path d="M12.5 16.5l-2 3h3l-2 3"/>`,
};
function weatherInfo(code, isDay) {
  const [label, kind] = WEATHER_CODES[code] || ['', 'cloud'];
  const icon = kind === 'clear' ? (isDay ? 'sun' : 'moon') : kind === 'partly' ? (isDay ? 'partlyDay' : 'partlyNight') : kind;
  return {
    label,
    svg: `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${ICONS[icon]}</svg>`,
  };
}
const whole = n => (n == null || isNaN(n)) ? '–' : String(Math.round(n));

function weatherSlot(name, info, temp, rain, low) {
  const chance = Math.round(rain || 0);
  return `<div class="wx-slot"><div class="wx-slot-name">${name}</div>${info.svg}`
       + `<div class="wx-slot-temp">${whole(temp)}&deg;</div>`
       + (low === undefined ? '' : `<div class="wx-slot-low">${whole(low)}&deg;</div>`)
       + `<div class="wx-slot-rain${chance >= 30 ? ' likely' : ''}">${chance}%</div></div>`;
}

function renderWeather() {
  const box = $('wx'), d = _wxData && _wxData.data;
  if (!_wxData && _helperOK) return;                 // still loading: leave the "Loading" note up
  if (!d || !d.current || !d.hourly || !d.daily) {
    box.innerHTML = '<div class="wx-note">Weather unavailable</div>';
    return;
  }
  const p = nowParts();
  const todayKey = `${p.y}-${pad(p.mo)}-${pad(p.d)}`, hourKey = `${todayKey}T${pad(p.h)}:00`;
  const cur = d.current, nowInfo = weatherInfo(cur.weather_code, cur.is_day !== 0);

  // The next six hours, starting with the next full hour
  let hoursHTML = '', shown = 0;
  d.hourly.time.forEach((t, i) => {
    if (t <= hourKey || shown >= 6) return;
    const h = +t.slice(11, 13);
    hoursHTML += weatherSlot(`${h % 12 || 12} ${h >= 12 ? 'PM' : 'AM'}`,
      weatherInfo(d.hourly.weather_code[i], (d.hourly.is_day || [])[i] !== 0),
      d.hourly.temperature_2m[i], (d.hourly.precipitation_probability || [])[i]);
    shown++;
  });

  // The next four days
  let daysHTML = ''; shown = 0;
  d.daily.time.forEach((t, i) => {
    if (t <= todayKey || shown >= 4) return;
    const [y, m, day] = t.split('-').map(Number);
    daysHTML += weatherSlot(DAYS3[new Date(Date.UTC(y, m - 1, day)).getUTCDay()],
      weatherInfo(d.daily.weather_code[i], true),
      d.daily.temperature_2m_max[i], (d.daily.precipitation_probability_max || [])[i], d.daily.temperature_2m_min[i]);
    shown++;
  });

  box.innerHTML =
      `<div class="wx-head"><h2 class="card-title">WEATHER</h2><div class="wx-place"></div></div>`
    + `<div class="wx-now">${nowInfo.svg}<div class="wx-temp">${whole(cur.temperature_2m)}&deg;</div>`
    + `<div><div class="wx-desc">${nowInfo.label}</div><div class="wx-feels">Feels like ${whole(cur.apparent_temperature)}&deg;</div></div></div>`
    + `<div class="wx-rule"></div>`
    + `<div class="wx-view" data-view="0"><div class="wx-view-name">NEXT 6 HOURS</div><div class="wx-strip hours">${hoursHTML}</div></div>`
    + `<div class="wx-view" data-view="1"><div class="wx-view-name">NEXT 4 DAYS</div><div class="wx-strip days">${daysHTML}</div></div>`;
  box.querySelector('.wx-place').textContent = _wxData.label || '';
  showWeatherView();
}

// The forecast area takes turns: the next few hours, then the next few days.
const WX_VIEW_SECONDS = 15;
let _wxView = 0;
function showWeatherView() {
  for (const view of document.querySelectorAll('.wx-view')) view.hidden = Number(view.dataset.view) !== _wxView;
}
setInterval(() => { _wxView = _wxView ? 0 : 1; showWeatherView(); }, WX_VIEW_SECONDS * 1000);


/* ════════════════════════════════════════════════════════════════════════
   SHABBAT BOX
   Reads the coming Shabbat from events already on the calendar: the weekly
   portion (an all-day "Parashat ..." entry on Saturday), "Candle lighting"
   on Friday and "Havdalah" on Saturday. The box hides itself if the
   calendars contain none of these.
════════════════════════════════════════════════════════════════════════ */
const PARSHA = /^\s*(parashat|parashas|parshat|parshas|parashah|parsha)\b/i;
const CANDLES = /candle\s*lighting/i;
const HAVDALAH = /havdalah/i;

function findShabbat(events, now) {
  const todayNum = dayNumber(now.y, now.mo, now.d), nowMinute = now.h * 60 + now.min;
  const weekday = new Date(todayNum * DAY_MS).getUTCDay();
  const timedOn = (day, pattern) => events.find(ev => !ev.allDay && pattern.test(ev.title) && parseDay(ev.start) === day);
  const minuteOf = ev => (+ev.start.slice(11, 13)) * 60 + (+ev.start.slice(14, 16));

  let saturday = todayNum + (6 - weekday);
  // On Saturday, once havdalah has passed, look ahead to next week's Shabbat.
  if (weekday === 6) {
    const tonight = timedOn(saturday, HAVDALAH);
    if (tonight && nowMinute >= minuteOf(tonight)) saturday += 7;
  }
  const friday = saturday - 1;
  const candles = timedOn(friday, CANDLES), havdalah = timedOn(saturday, HAVDALAH);
  const allDay = events.filter(ev => ev.allDay && parseDay(ev.start) <= saturday && parseDay(ev.end) > saturday);
  const parsha = allDay.find(ev => PARSHA.test(ev.title));
  if (!candles && !havdalah && !parsha) return null;

  // Anything else that same calendar lists for the day (a holiday, Shabbat Mevarchim and so on).
  const source = (parsha || candles || havdalah).calendar;
  const others = allDay.filter(ev => ev !== parsha && ev.calendar === source).map(ev => ev.title);
  const label = (day, evening) => day === todayNum ? evening : WEEKDAYS[new Date(day * DAY_MS).getUTCDay()];
  const dayText = day => { const d = new Date(day * DAY_MS); return `${MONTHS[d.getUTCMonth()].slice(0, 3)} ${d.getUTCDate()}`; };
  const timeText = ev => ev ? clock12(Math.floor(minuteOf(ev) / 60), minuteOf(ev) % 60) : '–';
  return {
    title: parsha ? parsha.title.trim() : (others.shift() || 'Shabbat'),
    also: others.slice(0, 2).join(' · '),
    dates: `${dayText(friday)} – ${dayText(saturday)}`,
    candles: timeText(candles), candlesDay: label(friday, 'Tonight'),
    havdalah: timeText(havdalah), havdalahDay: label(saturday, 'Tonight'),
  };
}

function renderShabbat() {
  const box = $('shabbat');
  const found = findShabbat((_calData && _calData.events) || [], nowParts());
  box.hidden = !found;
  if (!found) return;
  $('shabbat-dates').textContent = found.dates;
  $('shabbat-title').textContent = found.title;
  $('shabbat-also').textContent = found.also;
  $('shabbat-also').hidden = !found.also;
  $('shabbat-candles').textContent = found.candles;
  $('shabbat-candles-day').textContent = found.candlesDay;
  $('shabbat-havdalah').textContent = found.havdalah;
  $('shabbat-havdalah-day').textContent = found.havdalahDay;
}


/* ════════════════════════════════════════════════════════════════════════
   START-UP
════════════════════════════════════════════════════════════════════════ */
// The carried-over sports cards are sized in pixels. Enlarge each one as far as it
// will go without anything being cut off: up to 1.4 times the original size, less
// for a card that needs the width or height (a baseball inning-by-inning table,
// for example), and never below the original size.
const SPORTS_BIGGEST = 1.4, SPORTS_SMALLEST = 1;
function fitSportsCard() {
  const wrap = $('scores-wrap'), screenScale = window.innerWidth / 1920;
  for (let size = SPORTS_BIGGEST; ; size -= 0.05) {
    wrap.style.zoom = screenScale * size;
    const tooWide = [...wrap.querySelectorAll('.sc-linescore')].some(t => t.scrollWidth > t.clientWidth + 1);
    const tooTall = wrap.scrollHeight > wrap.clientHeight + 1;
    if ((!tooWide && !tooTall) || size - 0.05 < SPORTS_SMALLEST - 0.001) break;
  }
}
window.addEventListener('resize', () => { fitSportsCard(); fitEventText(); });
// Refit whenever the card on show changes (a new team's turn, or fresh scores).
new MutationObserver(fitSportsCard).observe($('scores-wrap'), { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
fitSportsCard();

tick();
setInterval(tick, 1000);

(async function start() {
  await loadStatus();
  loadCalendar();
  loadWeather();
  setInterval(loadStatus, 60 * 1000);
  setInterval(loadCalendar, 60 * 1000);
  setInterval(loadWeather, 5 * 60 * 1000);
})();
