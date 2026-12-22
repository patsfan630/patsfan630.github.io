/* ════════════════════════════════════════════════════════════════════════
   SPORTS CARDS (Red Sox, Patriots, Celtics, Bruins)

   Carried over unchanged from the original page (index.html in the
   repository root), so the cards look and behave exactly as before:
   one card at a time, rotating every 30 seconds, each team shown only
   while it is in season. The only additions are the small start-up
   section at the very bottom and the weather-icon helpers at the top,
   which the Patriots pre-game card uses for its game-day forecast.

   Relies on toNY() from app.js.
════════════════════════════════════════════════════════════════════════ */

/* ── weather-icon helpers used by the Patriots pre-game card ───────────── */
const WMO = {
  0:{l:'Clear',svg:'sun'},1:{l:'Mostly Clear',svg:'sun'},2:{l:'Partly Cloudy',svg:'partly'},
  3:{l:'Overcast',svg:'cloud'},45:{l:'Foggy',svg:'fog'},48:{l:'Icy Fog',svg:'fog'},
  51:{l:'Light Drizzle',svg:'drizzle'},53:{l:'Drizzle',svg:'drizzle'},55:{l:'Heavy Drizzle',svg:'drizzle'},
  61:{l:'Light Rain',svg:'rain'},63:{l:'Rain',svg:'rain'},65:{l:'Heavy Rain',svg:'rain'},
  71:{l:'Light Snow',svg:'snow'},73:{l:'Snow',svg:'snow'},75:{l:'Heavy Snow',svg:'snow'},
  77:{l:'Snow Grains',svg:'snow'},80:{l:'Light Showers',svg:'showers'},81:{l:'Showers',svg:'showers'},
  82:{l:'Heavy Showers',svg:'showers'},85:{l:'Snow Showers',svg:'snow'},86:{l:'Heavy Snow Showers',svg:'snow'},
  95:{l:'Thunderstorms',svg:'thunder'},96:{l:'Hail Storm',svg:'thunder'},99:{l:'Heavy Hail Storm',svg:'thunder'}
};
function wmo(c){return WMO[c]||{l:'Unknown',svg:'cloud'};}
function wxSVG(id,size=28){const s=size,icons={sun:`<svg width="${s}" height="${s}" viewBox="0 0 32 32" fill="none"><circle cx="16" cy="16" r="6.5" fill="rgba(255,210,60,0.95)"/>${[0,45,90,135,180,225,270,315].map(a=>{const r=a*Math.PI/180,x1=16+9*Math.cos(r),y1=16+9*Math.sin(r),x2=16+11.5*Math.cos(r),y2=16+11.5*Math.sin(r);return`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="rgba(255,210,60,0.85)" stroke-width="1.8" stroke-linecap="round"/>`;}).join('')}</svg>`,partly:`<svg width="${s}" height="${s}" viewBox="0 0 32 32" fill="none"><circle cx="13" cy="13" r="5.5" fill="rgba(255,210,60,0.9)"/>${[0,60,120,180,240,300].map(a=>{const r=a*Math.PI/180,x1=13+8*Math.cos(r),y1=13+8*Math.sin(r),x2=13+10*Math.cos(r),y2=13+10*Math.sin(r);return`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="rgba(255,210,60,0.8)" stroke-width="1.5" stroke-linecap="round"/>`;}).join('')}<path d="M10 21 Q10 17 14 17 Q14 14 18 14 Q22 14 22 18 Q24 18 24 21 Z" fill="rgba(255,255,255,0.92)"/></svg>`,cloud:`<svg width="${s}" height="${s}" viewBox="0 0 32 32" fill="none"><path d="M6 22 Q6 17 11 17 Q11 13 16 13 Q21 13 21 17 Q24 17 24 20 Q24 22 22 22 Z" fill="rgba(255,255,255,0.88)"/></svg>`,fog:`<svg width="${s}" height="${s}" viewBox="0 0 32 32" fill="none"><path d="M5 14 Q10 12 16 14 Q22 16 27 14" stroke="rgba(255,255,255,0.7)" stroke-width="1.8" stroke-linecap="round"/><path d="M7 18 Q12 16 18 18 Q23 20 26 18" stroke="rgba(255,255,255,0.5)" stroke-width="1.8" stroke-linecap="round"/><path d="M5 22 Q11 20 17 22 Q22 24 27 22" stroke="rgba(255,255,255,0.35)" stroke-width="1.8" stroke-linecap="round"/></svg>`,drizzle:`<svg width="${s}" height="${s}" viewBox="0 0 32 32" fill="none"><path d="M7 16 Q7 11 12 11 Q12 8 17 8 Q22 8 22 12 Q25 12 25 16 Q25 18 23 18 H9 Q7 18 7 16Z" fill="rgba(255,255,255,0.85)"/><line x1="13" y1="21" x2="11" y2="25" stroke="rgba(130,200,255,0.9)" stroke-width="1.5" stroke-linecap="round"/><line x1="18" y1="21" x2="16" y2="25" stroke="rgba(130,200,255,0.9)" stroke-width="1.5" stroke-linecap="round"/></svg>`,rain:`<svg width="${s}" height="${s}" viewBox="0 0 32 32" fill="none"><path d="M6 15 Q6 10 11 10 Q11 7 16 7 Q21 7 21 11 Q24 11 24 15 Q24 17 22 17 H8 Q6 17 6 15Z" fill="rgba(255,255,255,0.82)"/><line x1="11" y1="21" x2="9" y2="26" stroke="rgba(130,200,255,0.95)" stroke-width="1.8" stroke-linecap="round"/><line x1="16" y1="21" x2="14" y2="26" stroke="rgba(130,200,255,0.95)" stroke-width="1.8" stroke-linecap="round"/><line x1="21" y1="21" x2="19" y2="26" stroke="rgba(130,200,255,0.95)" stroke-width="1.8" stroke-linecap="round"/></svg>`,snow:`<svg width="${s}" height="${s}" viewBox="0 0 32 32" fill="none"><path d="M7 15 Q7 10 12 10 Q12 7 16 7 Q21 7 21 11 Q24 11 24 15 Q24 17 22 17 H9 Q7 17 7 15Z" fill="rgba(255,255,255,0.8)"/><text x="11" y="27" font-size="11" fill="rgba(200,230,255,0.95)" font-family="sans-serif" letter-spacing="3">&#10052;</text></svg>`,showers:`<svg width="${s}" height="${s}" viewBox="0 0 32 32" fill="none"><circle cx="10" cy="11" r="4" fill="rgba(255,210,60,0.75)"/><path d="M13 16 Q13 13 17 13 Q17 10 21 10 Q25 10 25 14 Q27 14 27 17 Q27 19 25 19 H15 Q13 19 13 17Z" fill="rgba(255,255,255,0.82)"/><line x1="17" y1="22" x2="15" y2="27" stroke="rgba(130,200,255,0.9)" stroke-width="1.8" stroke-linecap="round"/><line x1="22" y1="22" x2="20" y2="27" stroke="rgba(130,200,255,0.9)" stroke-width="1.8" stroke-linecap="round"/></svg>`,thunder:`<svg width="${s}" height="${s}" viewBox="0 0 32 32" fill="none"><path d="M5 15 Q5 10 10 10 Q10 7 15 7 Q20 7 20 11 Q23 11 23 15 Q23 17 21 17 H7 Q5 17 5 15Z" fill="rgba(255,255,255,0.82)"/><path d="M15 18 L12 24 L15 24 L13 30 L19 22 L16 22 Z" fill="rgba(255,220,50,0.95)"/></svg>`};return icons[id]||icons['cloud'];}

/* ════════════════════════════════════════════════════════════════════════
   MLB SCORES
════════════════════════════════════════════════════════════════════════ */
const MLB_BASE    = 'https://statsapi.mlb.com';
const BOS_TEAM_ID = 111;

function ordinal(n){return n===1?'1st':n===2?'2nd':n===3?'3rd':`${n}th`;}
function inningLabel(half,num){if(!half||!num)return'';const sym=/top/i.test(half)?'▲':/bot/i.test(half)?'▼':'—';return`${sym} ${ordinal(num)}`;}
function parsePitcherStats(pitcher){if(!pitcher)return{record:'',era:''};const stats=pitcher.stats||[];let stat=null;for(const s of stats){const dn=s.type?.displayName||'';if(dn==='statsSingleSeason'||dn==='season'){stat=s.stat;break;}if(!stat&&s.stat?.era!==undefined)stat=s.stat;}if(!stat)return{record:'',era:''};const w=stat.wins??'',l=stat.losses??'',era=stat.era!=null?parseFloat(stat.era).toFixed(2):'',record=(w!==''&&l!=='')?`${w}-${l}`:'';return{record,era};}

async function buildEmptyCard(label){
  const card=document.createElement('div');card.className='score-card mlb';
  let nextLine='';try{nextLine=await espnNextGameLineFromSchedule('mlb',Date.now(),c=>c.team&&c.team.abbreviation==='BOS');}catch(e){}
  card.innerHTML=`<div class="sc-header"><span class="sc-league-label">${label}</span></div><div class="sc-body"><div style="padding:14px 12px;text-align:center;font-size:12px;color:var(--muted)">No game today</div>${nextLine}</div>`;
  return card;
}

async function buildMLBCard(game){
  const gamePk=game.gamePk,statusCode=game.status?.abstractGameState,isLive=statusCode==='Live',isFinal=statusCode==='Final',isPreview=statusCode==='Preview',showScore=isLive||isFinal;
  const awayData=game.teams?.away||{},homeData=game.teams?.home||{},awayTeam=awayData.team||{},homeTeam=homeData.team||{};
  const awayAbbr=awayTeam.abbreviation||'—',homeAbbr=homeTeam.abbreviation||'—';
  const awayLR=awayData.leagueRecord,homeLR=homeData.leagueRecord;
  const awayRecStr=awayLR?`${awayLR.wins}-${awayLR.losses}`:'',homeRecStr=homeLR?`${homeLR.wins}-${homeLR.losses}`:'';
  let awayRuns=awayData.score??null,homeRuns=homeData.score??null;
  let statusLabel='';
  if(isFinal)statusLabel='Final';
  else if(isLive)statusLabel='Live';
  else{const d=new Date(game.gameDate);statusLabel=d.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/New_York'});}
  let probablesHTML='';
  {const rows=[];for(const[side,abbr]of[['away',awayAbbr],['home',homeAbbr]]){const pp=game.teams?.[side]?.probablePitcher;if(!pp)continue;const name=pp.fullName||'—';const{record,era}=parsePitcherStats(pp);rows.push({abbr,name,record,era});}if(rows.length&&isPreview){probablesHTML=`<div class="sc-probables"><div class="sc-probables-label">Probable Pitchers</div>${rows.map(r=>`<div class="sc-probable-row"><span class="sc-probable-team">${r.abbr}</span><span class="sc-probable-name">${r.name}</span>${r.era?`<span class="sc-probable-stat">${r.era} ERA</span>`:''} ${r.record?`<span class="sc-probable-record">${r.record}</span>`:''}</div>`).join('')}</div>`;}}
  let lineScoreHTML='',liveHTML='',decisionsHTML='';
  try{
    const liveRes=await fetch(`${MLB_BASE}/api/v1.1/game/${gamePk}/feed/live`);
    const liveData=await liveRes.json();
    const ld=liveData.liveData||{},gd=liveData.gameData||{},ls=ld.linescore||{};
    const lsTeams=ls.teams||{};awayRuns=lsTeams.away?.runs??awayRuns;homeRuns=lsTeams.home?.runs??homeRuns;
    if(isLive||isFinal){
      const innings=ls.innings||[],totalInnings=Math.max(innings.length,9),curInning=isLive?(ls.currentInning??0):-1;
      const awayHits=lsTeams.away?.hits??'—',homeHits=lsTeams.home?.hits??'—',awayErrors=lsTeams.away?.errors??'—',homeErrors=lsTeams.home?.errors??'—';
      const renderCells=(side,total)=>{let cells='';for(let i=0;i<total;i++){const inn=innings[i],runs=inn?.[side]?.runs,disp=(runs!==undefined&&runs!==null)?runs:(isLive&&i>=innings.length?'':'—'),isCur=isLive&&(i+1)===curInning;cells+=`<td class="${isCur?'sc-ls-cur':''}">${disp}</td>`;}return cells;};
      lineScoreHTML=`<div class="sc-linescore"><table><thead><tr><th class="sc-ls-team"></th>${Array.from({length:totalInnings},(_,i)=>`<th>${i+1}</th>`).join('')}<th class="sc-ls-total">R</th><th class="sc-ls-total">H</th><th class="sc-ls-total">E</th></tr></thead><tbody><tr><td class="sc-ls-team">${awayAbbr}</td>${renderCells('away',totalInnings)}<td class="sc-ls-total ${isFinal&&awayRuns>homeRuns?'sc-ls-winner':''}">${showScore?awayRuns:'—'}</td><td class="sc-ls-total">${awayHits}</td><td class="sc-ls-total">${awayErrors}</td></tr><tr><td class="sc-ls-team">${homeAbbr}</td>${renderCells('home',totalInnings)}<td class="sc-ls-total ${isFinal&&homeRuns>awayRuns?'sc-ls-winner':''}">${showScore?homeRuns:'—'}</td><td class="sc-ls-total">${homeHits}</td><td class="sc-ls-total">${homeErrors}</td></tr></tbody></table></div>`;
      if(isLive){const offense=ls.offense||{},defense=ls.defense||{},balls=ls.balls??'—',strikes=ls.strikes??'—',outs=ls.outs??'—',curHalf=ls.inningHalf||'',curInn=ls.currentInning||'',inningStr=inningLabel(curHalf,curInn),players=gd.players||{},getName=id=>{if(!id)return'—';return players[`ID${id}`]?.fullName||'—';},batter=getName(offense.batter?.id),pitcher=getName(defense.pitcher?.id),base=occ=>occ?'var(--blue)':'var(--surface2)';liveHTML=`<div class="sc-live"><div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:5px"><span class="sc-inning-label">${inningStr}</span><span style="font-size:11px;color:var(--muted);font-family:'DM Mono',monospace">B${balls} S${strikes} O${outs}</span><div style="position:relative;width:26px;height:26px;flex-shrink:0"><div style="position:absolute;top:0;left:50%;transform:translateX(-50%) rotate(45deg);width:8px;height:8px;background:${base(offense.second)};border:1.5px solid var(--blue);border-radius:1px"></div><div style="position:absolute;top:50%;right:0;transform:translateY(-50%) rotate(45deg);width:8px;height:8px;background:${base(offense.first)};border:1.5px solid var(--blue);border-radius:1px"></div><div style="position:absolute;top:50%;left:0;transform:translateY(-50%) rotate(45deg);width:8px;height:8px;background:${base(offense.third)};border:1.5px solid var(--blue);border-radius:1px"></div></div></div><div style="display:flex;align-items:center;gap:5px;font-size:11px;color:var(--text)"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="color:var(--muted);flex-shrink:0"><path d="M3 21 L19 5"/><path d="M3 21 Q1 19 3 17 L17 3 Q19 1 21 3 Q23 5 21 7 L7 21 Q5 23 3 21Z"/></svg>${batter}</div><div style="display:flex;align-items:center;gap:5px;font-size:11px;color:var(--text);margin-top:3px"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="color:var(--muted);flex-shrink:0"><circle cx="12" cy="12" r="9"/><path d="M6.5 12 Q8.5 7.5 12 12 Q15.5 16.5 17.5 12"/><path d="M6.5 12 Q8.5 16.5 12 12 Q15.5 7.5 17.5 12"/></svg>${pitcher}</div></div>`;}
      if(isFinal){const dec=ld.decisions||{},players=gd.players||{},getDecPitcher=entry=>{if(!entry?.id)return null;const p=players[`ID${entry.id}`]||{},name=p.fullName||entry.fullName||'—',pStat=p.stats?.pitching?.stat||p.seasonStats?.pitching||{},wins=pStat.wins??entry.stats?.pitching?.wins??'',losses=pStat.losses??entry.stats?.pitching?.losses??'',saves=pStat.saves??entry.stats?.pitching?.saves??'',eraRaw=pStat.era??entry.stats?.pitching?.era??'',record=(wins!==''&&losses!=='')?`${wins}-${losses}`:'',era=eraRaw!==''?parseFloat(eraRaw).toFixed(2):'';return{name,record,saves,era};},winner=getDecPitcher(dec.winner),loser=getDecPitcher(dec.loser),save=getDecPitcher(dec.save),decRow=(badge,color,bg,p,isSave)=>`<div style="display:flex;align-items:center;gap:6px;font-size:11px;padding:3px 0;border-bottom:0.5px solid var(--border)"><span style="font-size:10px;font-weight:700;color:${color};background:${bg};padding:1px 5px;border-radius:3px;flex-shrink:0;min-width:18px;text-align:center">${badge}</span><span style="color:var(--text);font-weight:500;flex:1">${p.name}</span><span style="color:var(--muted);font-family:'DM Mono',monospace;font-size:10px">${isSave&&p.saves?`${p.saves} SV`:p.record}${p.era?` · ${p.era} ERA`:''}</span></div>`;if(winner||loser||save){decisionsHTML=`<div class="sc-decisions">${winner?decRow('W','#16a34a','rgba(22,163,74,0.1)',winner,false):''}${loser?decRow('L','#dc2626','rgba(220,38,38,0.1)',loser,false):''}${save?decRow('S','#2563eb','rgba(37,99,235,0.1)',save,true):''}</div>`;}}
    }
  }catch(e){}
  const teamRow=(abbr,recStr,runs,isWinner)=>`<div class="sc-team"><div style="display:flex;flex-direction:column;gap:1px;"><span class="sc-abbr">${abbr}</span>${recStr?`<span style="font-size:10px;color:var(--dim)">${recStr}</span>`:''}</div><span class="sc-score ${isWinner?'winner':''}">${showScore?(runs??'—'):'—'}</span></div>`;
  // Once the game is Final, show the next Red Sox game beneath the card.
  let nextGameHTML='';
  if(isFinal){try{nextGameHTML=await espnNextGameLineFromSchedule('mlb',Date.parse(game.gameDate),c=>c.team&&c.team.abbreviation==='BOS');}catch(e){}}
  // When the game is Final we have both the pitcher decisions and the next-game
  // line. Rather than stack them, alternate the two every 15s (see applyScAlt).
  let finalExtras=decisionsHTML+nextGameHTML;
  if(decisionsHTML&&nextGameHTML){
    finalExtras=`<div class="sc-alt"><div class="sc-alt-pane" data-alt="0">${decisionsHTML}</div><div class="sc-alt-pane" data-alt="1" hidden>${nextGameHTML}</div></div>`;
  }
  const card=document.createElement('div');
  card.className='score-card mlb';
  card.innerHTML=`<div class="sc-header"><span class="sc-league-label">Red Sox</span><span class="sc-status">${statusLabel}</span></div><div class="sc-body">${teamRow(awayAbbr,awayRecStr,awayRuns,isFinal&&awayRuns>homeRuns)}${teamRow(homeAbbr,homeRecStr,homeRuns,isFinal&&homeRuns>awayRuns)}${lineScoreHTML}${probablesHTML}${liveHTML}${finalExtras}</div>`;
  return card;
}

/* ════════════════════════════════════════════════════════════════════════
   NFL SCORES (Patriots) — ESPN public API
════════════════════════════════════════════════════════════════════════ */
const ESPN_NFL = 'https://site.api.espn.com/apis/site/v2/sports/football/nfl';
const _geoCache = {};
const _svgCal = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>`;
const _svgPin = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>`;
const _svgTv  = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M17 2l-5 5-5-5"/></svg>`;
function nflBall(size=13){return `<svg width="${size}" height="${(size*0.68).toFixed(1)}" viewBox="0 0 25 17" fill="none" style="flex-shrink:0"><ellipse cx="12.5" cy="8.5" rx="11" ry="6.5" fill="#7a4a2b"/><path d="M2.5 8.5 h3.5 M19 8.5 h3.5" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/><path d="M12.5 5.5 v6 M10.5 6.5 h4 M10.5 8.5 h4 M10.5 10.5 h4" stroke="#fff" stroke-width="1" stroke-linecap="round"/></svg>`;}

function nflFmt(dateISO){
  const d=new Date(dateISO),ET={timeZone:'America/New_York'};
  const dateLabel=d.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',...ET});
  const timeLabel=d.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',...ET})+' ET';
  const shortDayTime=d.toLocaleDateString('en-US',{weekday:'short',...ET})+' '+d.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',...ET});
  return {dateLabel,timeLabel,shortDayTime};
}

/* ── NEXT-GAME LINE ────────────────────────────────────────────────────────
   Once a game is Final, surface the next scheduled game beneath the card:
   date & time, opponent, and location. Built off ESPN schedule feeds, which
   all expose the event date, both competitors (teams), and the venue. */
function espnNextGameLine(ev,comp,isOurTeam){
  const cs=comp.competitors||[];
  const us=cs.find(isOurTeam)||{};
  const opp=cs.find(c=>c!==us)||{};
  const oppTeam=opp.team||{};
  const oppName=oppTeam.abbreviation||oppTeam.shortDisplayName||oppTeam.displayName||'TBD';
  const atVs=us.homeAway==='away'?'@':'vs';   // home (or unknown) shows "vs", away shows "@"
  const f=nflFmt(ev.date);
  const venue=(comp.venue&&comp.venue.fullName)||'';
  const addr=(comp.venue&&comp.venue.address)?`${comp.venue.address.city||''}${comp.venue.address.state?', '+comp.venue.address.state:''}`:'';
  const loc=[venue,addr].filter(Boolean).join(' · ');
  return `<div class="sc-next-game"><div class="sc-next-game-label">Next Game</div><div class="sc-next-game-row">${_svgCal}<span>${f.dateLabel} &middot; ${f.timeLabel} <span class="sub">&middot; ${atVs} ${oppName}</span></span></div>${loc?`<div class="sc-next-game-row">${_svgPin}<span>${loc}</span></div>`:''}</div>`;
}
// Fetch a team's full schedule (regular season + postseason), sorted by kickoff.
async function espnScheduleEvents(kind){
  const byId=new Map();
  await Promise.all([2,3].map(async t=>{try{const d=await(await fetch(`${SCHED_BASE[kind]}?seasontype=${t}`)).json();(d.events||[]).forEach(ev=>{if(ev.competitions&&ev.competitions[0]&&!byId.has(ev.id))byId.set(ev.id,{ev,c:ev.competitions[0],ts:Date.parse(ev.date),state:ev.competitions[0].status&&ev.competitions[0].status.type&&ev.competitions[0].status.type.state});});}catch(e){}}));
  return [...byId.values()].filter(o=>!isNaN(o.ts)).sort((a,b)=>a.ts-b.ts);
}
// Next not-yet-finished game after `afterTs`, as a rendered line ('' if none).
async function espnNextGameLineFromSchedule(kind,afterTs,isOurTeam){
  const evs=await espnScheduleEvents(kind);
  const next=evs.find(o=>o.ts>afterTs&&o.state!=='post');
  return next?espnNextGameLine(next.ev,next.c,isOurTeam):'';
}

// ET-naive Date (a local Date carrying ET wall-clock values) so week math compares consistently.
function nflETNaive(dateISO){const p=toNY(new Date(dateISO));return new Date(p.y,p.mo-1,p.d,p.h,p.min).getTime();}
// Current NFL week: Wednesday 00:00 ET through the following Tuesday 23:59 ET (end exclusive at next Wed 00:00).
function nflWeekWindow(){const n=toNY(new Date());const dsw=(new Date(n.y,n.mo-1,n.d).getDay()-3+7)%7;return {start:new Date(n.y,n.mo-1,n.d-dsw).getTime(),end:new Date(n.y,n.mo-1,n.d-dsw+7).getTime()};}
function nflScoreVal(c){const s=c&&c.score;if(s==null)return null;return typeof s==='object'?(s.displayValue??s.value):s;}
function nflBroadcast(comp){
  const b=comp.broadcasts||comp.geoBroadcasts||[],names=[];
  b.forEach(x=>{if(Array.isArray(x.names))names.push(...x.names);else if(x.media&&x.media.shortName)names.push(x.media.shortName);else if(x.shortName)names.push(x.shortName);});
  return [...new Set(names.filter(Boolean))].join(', ');
}
async function nflGameWeather(city,state,dateISO){
  try{
    const key=(city+','+(state||'')).toLowerCase();
    let geo=_geoCache[key];
    if(!geo){
      const gr=await(await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=5&language=en&format=json`)).json();
      const hit=(gr.results||[]).find(r=>r.country_code==='US')||(gr.results||[])[0];
      if(!hit)return null;
      geo={lat:hit.latitude,lon:hit.longitude};_geoCache[key]=geo;
    }
    const day=new Date(dateISO).toISOString().slice(0,10);   // UTC date of kickoff
    const url=`https://api.open-meteo.com/v1/forecast?latitude=${geo.lat}&longitude=${geo.lon}&hourly=temperature_2m,weather_code,precipitation_probability&temperature_unit=fahrenheit&timezone=GMT&start_date=${day}&end_date=${day}`;
    const wd=await(await fetch(url)).json(),hrs=wd.hourly||{},target=dateISO.slice(0,13);
    let idx=(hrs.time||[]).findIndex(t=>t.slice(0,13)===target);
    if(idx<0)idx=Math.min(12,(hrs.time||[]).length-1);
    if(idx<0||!hrs.temperature_2m)return null;
    return {temp:Math.round(hrs.temperature_2m[idx]),code:hrs.weather_code[idx],precip:hrs.precipitation_probability?.[idx]||0};
  }catch(e){return null;}
}
function nflSides(comp){const cs=comp.competitors||[];return {away:cs.find(c=>c.homeAway==='away')||cs[0]||{},home:cs.find(c=>c.homeAway==='home')||cs[1]||{}};}
function nflTeamRow(t,o){
  o=o||{};const abbr=(t.team&&t.team.abbreviation)||'—',rec=(t.records&&t.records[0]&&t.records[0].summary)||'';
  const ball=o.hasBall?`<span style="display:inline-flex">${nflBall(13)}</span>`:'';
  return `<div class="sc-team${o.hasBall?' has-ball':''}"><div style="display:flex;flex-direction:column;gap:1px;"><span class="sc-abbr">${abbr}${ball}</span>${rec?`<span style="font-size:10px;color:var(--dim)">${rec}</span>`:''}</div><span class="sc-score ${o.isWinner?'winner':''}">${o.showScore?(o.score??'—'):'—'}</span></div>`;
}
// Card chrome (CSS class + header label) differs per football team; defaults to the Patriots.
const NFL_META = { cls:'nfl', label:'Patriots' };
function nflCardEl(statusLabel,bodyInner,meta){meta=meta||NFL_META;const card=document.createElement('div');card.className='score-card '+meta.cls;card.innerHTML=`<div class="sc-header"><span class="sc-league-label">${meta.label}</span><span class="sc-status">${statusLabel}</span></div><div class="sc-body">${bodyInner}</div>`;return card;}

function nflLiveCard(comp,meta){
  const st=comp.status||{},period=st.period||0,clock=st.displayClock||'';
  const q=period<=4?`Q${period}`:(period===5?'OT':`OT${period-4}`);
  const {away,home}=nflSides(comp),sit=comp.situation||{},possId=sit.possession;
  const awayBall=possId!=null&&away.team&&String(away.team.id)===String(possId);
  const homeBall=possId!=null&&home.team&&String(home.team.id)===String(possId);
  const dd=sit.downDistanceText||sit.shortDownDistanceText||'';
  const possAbbr=awayBall?(away.team.abbreviation):homeBall?(home.team.abbreviation):'';
  const sitHTML=(dd||possAbbr)?`<div class="sc-nfl-situation"><span class="sc-nfl-dd">${dd||'&nbsp;'}</span>${possAbbr?`<span class="sc-nfl-poss">${nflBall(12)} ${possAbbr} ball</span>`:''}</div>`:'';
  return nflCardEl(`${q} ${clock}`.trim(),
    nflTeamRow(away,{showScore:true,score:nflScoreVal(away),hasBall:awayBall})+
    nflTeamRow(home,{showScore:true,score:nflScoreVal(home),hasBall:homeBall})+sitHTML,meta);
}
async function nflPreCard(ev,comp,meta){
  const {away,home}=nflSides(comp),fmt=nflFmt(ev.date);
  const venue=(comp.venue&&comp.venue.fullName)||'',addr=(comp.venue&&comp.venue.address)?`${comp.venue.address.city}, ${comp.venue.address.state}`:'';
  const bcast=nflBroadcast(comp);
  let wxHTML='';
  if(comp.venue&&comp.venue.address&&comp.venue.address.city){
    const w=await nflGameWeather(comp.venue.address.city,comp.venue.address.state,ev.date);
    if(w){const wi=wmo(w.code);wxHTML=`<div class="sc-nfl-row">${wxSVG(wi.svg,18)}<span>${w.temp}&deg; ${wi.l}${w.precip>15?` <span class="sub">&middot; ${w.precip}% precip</span>`:''}</span></div>`;}
  }
  const info=`<div class="sc-nfl-info"><div class="sc-nfl-row">${_svgCal}<span>${fmt.dateLabel} &middot; ${fmt.timeLabel}</span></div><div class="sc-nfl-row">${_svgPin}<span>${venue}${addr?` <span class="sub">&middot; ${addr}</span>`:''}</span></div>${bcast?`<div class="sc-nfl-row">${_svgTv}<span>${bcast}</span></div>`:''}${wxHTML}</div>`;
  return nflCardEl(fmt.shortDayTime,nflTeamRow(away,{showScore:false})+nflTeamRow(home,{showScore:false})+info,meta);
}
function nflByeCard(meta,nextLine){
  return nflCardEl('Bye Week',`<div style="padding:20px 12px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:8px"><span style="opacity:0.85">${nflBall(30)}</span><div style="font-size:13px;color:var(--muted)">No game scheduled this week</div></div>${nextLine||''}`,meta);
}
function nflPostCard(ev,comp,meta,nextLine){
  const {away,home}=nflSides(comp),as=nflScoreVal(away),hs=nflScoreVal(home);
  const aw=Number(as)>Number(hs),hw=Number(hs)>Number(as);
  const det=(comp.status&&comp.status.type&&comp.status.type.shortDetail)||'';
  return nflCardEl(/OT/i.test(det)?'Final/OT':'Final',
    nflTeamRow(away,{showScore:true,score:as,isWinner:aw})+nflTeamRow(home,{showScore:true,score:hs,isWinner:hw})+
    `<div class="sc-nfl-info"><div class="sc-nfl-row">${_svgCal}<span class="sub">${nflFmt(ev.date).dateLabel}</span></div></div>`+(nextLine||''),meta);
}
// Next not-yet-finished game after `afterTs` from an already-built candidate list.
function nflNextGameLine(cands,afterTs,isOurTeam){
  const next=cands.filter(o=>o.ts>afterTs&&o.state!=='post').sort((a,b)=>a.ts-b.ts)[0];
  return next?espnNextGameLine(next.ev,next.c,isOurTeam):'';
}
async function buildNFLSlide(){
  // Scoreboard reflects the current week and is the only feed with live possession/down/clock. Ignore preseason (season.type 1).
  let sb=null;try{sb=await(await fetch(`${ESPN_NFL}/scoreboard`)).json();}catch(e){}
  const sbNE=(sb&&sb.events||[]).find(e=>e.season&&e.season.type!==1&&(e.competitions[0].competitors||[]).some(c=>c.team&&c.team.abbreviation==='NE'));
  const sbState=sbNE&&sbNE.competitions[0].status&&sbNE.competitions[0].status.type&&sbNE.competitions[0].status.type.state;
  if(sbNE&&sbState==='in')return nflLiveCard(sbNE.competitions[0]);
  // Regular season + playoffs only (no preseason); the default feed omits most of these.
  const byId=new Map();
  await Promise.all([2,3].map(async t=>{try{const d=await(await fetch(`${ESPN_NFL}/teams/ne/schedule?seasontype=${t}`)).json();(d.events||[]).forEach(ev=>{if(ev.competitions&&ev.competitions[0]&&!byId.has(ev.id))byId.set(ev.id,{ev,c:ev.competitions[0]});});}catch(e){}}));
  if(sbNE&&!byId.has(sbNE.id))byId.set(sbNE.id,{ev:sbNE,c:sbNE.competitions[0]}); // covers a current game not in the schedule feeds
  const cands=[...byId.values()].map(o=>({...o,state:o.c.status&&o.c.status.type&&o.c.status.type.state,ts:nflETNaive(o.ev.date)}));
  // Game in the current NFL week (Wed 00:00 ET -> Tue 23:59 ET). Result stays until Tue; flips to next game at 12am Wed.
  const {start,end}=nflWeekWindow();
  const g=cands.filter(o=>o.ts>=start&&o.ts<end).sort((a,b)=>a.ts-b.ts);
  const game=g.find(o=>o.state==='in')||g[0];
  if(game){
    if(game.state==='in')return nflLiveCard(game.c);            // live: score, quarter, clock, possession
    if(game.state==='post')return nflPostCard(game.ev,game.c,NFL_META,nflNextGameLine(cands,game.ts,c=>c.team&&c.team.abbreviation==='NE'));  // finished earlier this week: keep the result up + next game
    return await nflPreCard(game.ev,game.c);                    // scheduled this week: date/time/location/network/weather
  }
  // No game in the current week.
  const upcoming=cands.filter(o=>o.state==='pre').sort((a,b)=>a.ts-b.ts)[0];
  const played=cands.some(o=>o.state==='post');
  if(upcoming&&!played)return await nflPreCard(upcoming.ev,upcoming.c); // season not started yet: show the opener now
  if(upcoming)return nflByeCard(NFL_META,espnNextGameLine(upcoming.ev,upcoming.c,c=>c.team&&c.team.abbreviation==='NE')); // mid-season bye: show the next game
  const lastDone=cands.filter(o=>o.state==='post').sort((a,b)=>b.ts-a.ts)[0];
  return lastDone?nflPostCard(lastDone.ev,lastDone.c):nflByeCard();     // season over: keep the last result up
}

/* ════════════════════════════════════════════════════════════════════════
   NBA SCORES (Celtics) — ESPN public API
════════════════════════════════════════════════════════════════════════ */
const ESPN_NBA = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba';
const CELTICS_ABBR = 'BOS';
function nbaSides(comp){const cs=comp.competitors||[];return {away:cs.find(c=>c.homeAway==='away')||cs[0]||{},home:cs.find(c=>c.homeAway==='home')||cs[1]||{}};}
function nbaScoreVal(c){const s=c&&c.score;if(s==null)return null;return typeof s==='object'?(s.displayValue??s.value):s;}
function nbaBroadcast(comp){
  const b=comp.broadcasts||comp.geoBroadcasts||[],names=[];
  b.forEach(x=>{if(Array.isArray(x.names))names.push(...x.names);else if(x.media&&x.media.shortName)names.push(x.media.shortName);else if(x.shortName)names.push(x.shortName);});
  return [...new Set(names.filter(Boolean))].join(', ');
}
// Card chrome (CSS class + header label) differs per basketball team; defaults to the Celtics.
const NBA_META  = { cls:'nba',  label:'Celtics' };
function nbaCardEl(statusLabel,bodyInner,meta){meta=meta||NBA_META;const card=document.createElement('div');card.className='score-card '+meta.cls;card.innerHTML=`<div class="sc-header"><span class="sc-league-label">${meta.label}</span><span class="sc-status">${statusLabel}</span></div><div class="sc-body">${bodyInner}</div>`;return card;}
function nbaTeamRow(t,o){
  o=o||{};const abbr=(t.team&&t.team.abbreviation)||'—',rec=(t.records&&t.records[0]&&t.records[0].summary)||'';
  return `<div class="sc-team"><div style="display:flex;flex-direction:column;gap:1px;"><span class="sc-abbr">${abbr}</span>${rec?`<span style="font-size:10px;color:var(--dim)">${rec}</span>`:''}</div><span class="sc-score ${o.isWinner?'winner':''}">${o.showScore?(o.score??'—'):'—'}</span></div>`;
}
// Score by period: NBA = Q1–Q4, college = H1–H2 (reg=2), plus OT columns + total.
function nbaLinescore(away,home,period,reg){
  reg=reg||4;const pre=reg===2?'H':'Q';
  const aLs=away.linescores||[],hLs=home.linescores||[];
  const nPer=Math.max(reg,aLs.length,hLs.length,period||0);
  const head=[];for(let i=0;i<nPer;i++)head.push(i<reg?`${pre}${i+1}`:(i===reg?'OT':`OT${i-reg+1}`));
  const cell=(ls,i)=>{const v=ls[i];if(!v)return'—';const d=(v.displayValue??v.value);return (d===undefined||d===null||d==='')?'—':d;};
  const aTot=nbaScoreVal(away),hTot=nbaScoreVal(home),aw=Number(aTot)>Number(hTot),hw=Number(hTot)>Number(aTot);
  const row=(t,ls,tot,win)=>`<tr><td class="sc-ls-team">${(t.team&&t.team.abbreviation)||'—'}</td>${head.map((_,i)=>`<td>${cell(ls,i)}</td>`).join('')}<td class="sc-ls-total ${win?'sc-ls-winner':''}">${tot??'—'}</td></tr>`;
  return `<div class="sc-linescore"><table><thead><tr><th class="sc-ls-team"></th>${head.map(h=>`<th>${h}</th>`).join('')}<th class="sc-ls-total">T</th></tr></thead><tbody>${row(away,aLs,aTot,aw)}${row(home,hLs,hTot,hw)}</tbody></table></div>`;
}
function nbaInfoRows(ev,comp,opt){
  opt=opt||{};const rows=[];
  if(opt.dateTime){const f=nflFmt(ev.date);rows.push(`<div class="sc-nfl-row">${_svgCal}<span>${f.dateLabel} &middot; ${f.timeLabel}</span></div>`);}
  const bcast=nbaBroadcast(comp);
  if(bcast)rows.push(`<div class="sc-nfl-row">${_svgTv}<span>${bcast}</span></div>`);
  return rows.length?`<div class="sc-nfl-info">${rows.join('')}</div>`:'';
}
function nbaNoGameCard(meta,nextLine){
  return nbaCardEl('No Game',`<div style="padding:20px 12px;text-align:center;font-size:13px;color:var(--muted)">No game today</div>${nextLine||''}`,meta);
}
async function buildNBASlide(ymd){
  // Query the Celtics' game for the effective date (ymd already applies the 11am-ET carryover).
  const dateParam=ymd.replace(/-/g,'');
  let sb=null;try{sb=await(await fetch(`${ESPN_NBA}/scoreboard?dates=${dateParam}`)).json();}catch(e){}
  const ev=(sb&&sb.events||[]).find(e=>e.competitions&&e.competitions[0]&&(e.competitions[0].competitors||[]).some(c=>c.team&&c.team.abbreviation===CELTICS_ABBR));
  if(!ev){
    let nextLine='';try{nextLine=await espnNextGameLineFromSchedule('nba',Date.now(),c=>c.team&&c.team.abbreviation===CELTICS_ABBR);}catch(e){}
    return nbaNoGameCard(undefined,nextLine);
  }
  const comp=ev.competitions[0],st=comp.status||{},type=st.type||{},state=type.state,{away,home}=nbaSides(comp);
  if(state==='pre'){
    // Scheduled: opponent, game time, broadcast network.
    return nbaCardEl(nflFmt(ev.date).shortDayTime,
      nbaTeamRow(away,{showScore:false})+nbaTeamRow(home,{showScore:false})+nbaInfoRows(ev,comp,{dateTime:true}));
  }
  const as=nbaScoreVal(away),hs=nbaScoreVal(home);
  if(state==='in'){
    // Live: score, quarter + time remaining, score by quarter, broadcast.
    const p=st.period||0,clock=st.displayClock||'',q=p<=4?`Q${p}`:(p===5?'OT':`OT${p-4}`);
    return nbaCardEl(`${q} ${clock}`.trim(),
      nbaTeamRow(away,{showScore:true,score:as})+nbaTeamRow(home,{showScore:true,score:hs})+
      nbaLinescore(away,home,p)+nbaInfoRows(ev,comp,{}));
  }
  // Final: score, winner, score by quarter, and the next game (no date/broadcast).
  const aw=Number(as)>Number(hs),hw=Number(hs)>Number(as);
  const label=/OT/i.test(type.shortDetail||'')?'Final/OT':'Final';
  const nextLine=await espnNextGameLineFromSchedule('nba',Date.parse(ev.date),c=>c.team&&c.team.abbreviation===CELTICS_ABBR);
  return nbaCardEl(label,
    nbaTeamRow(away,{showScore:true,score:as,isWinner:aw})+nbaTeamRow(home,{showScore:true,score:hs,isWinner:hw})+
    nbaLinescore(away,home,st.period)+nextLine);
}

/* ════════════════════════════════════════════════════════════════════════
   NHL SCORES (Bruins) — ESPN public API
════════════════════════════════════════════════════════════════════════ */
const ESPN_NHL = 'https://site.api.espn.com/apis/site/v2/sports/hockey/nhl';
const BRUINS_ABBR = 'BOS';
function nhlSides(comp){const cs=comp.competitors||[];return {away:cs.find(c=>c.homeAway==='away')||cs[0]||{},home:cs.find(c=>c.homeAway==='home')||cs[1]||{}};}
function nhlScoreVal(c){const s=c&&c.score;if(s==null)return null;return typeof s==='object'?(s.displayValue??s.value):s;}
function nhlBroadcast(comp){
  const b=comp.broadcasts||comp.geoBroadcasts||[],names=[];
  b.forEach(x=>{if(Array.isArray(x.names))names.push(...x.names);else if(x.media&&x.media.shortName)names.push(x.media.shortName);else if(x.shortName)names.push(x.shortName);});
  return [...new Set(names.filter(Boolean))].join(', ');
}
const NHL_META = { cls:'nhl', label:'Bruins' };
function nhlCardEl(statusLabel,bodyInner,meta){meta=meta||NHL_META;const card=document.createElement('div');card.className='score-card '+meta.cls;card.innerHTML=`<div class="sc-header"><span class="sc-league-label">${meta.label}</span><span class="sc-status">${statusLabel}</span></div><div class="sc-body">${bodyInner}</div>`;return card;}
function nhlTeamRow(t,o){
  o=o||{};const abbr=(t.team&&t.team.abbreviation)||'—',rec=(t.records&&t.records[0]&&t.records[0].summary)||'';
  return `<div class="sc-team"><div style="display:flex;flex-direction:column;gap:1px;"><span class="sc-abbr">${abbr}</span>${rec?`<span style="font-size:10px;color:var(--dim)">${rec}</span>`:''}</div><span class="sc-score ${o.isWinner?'winner':''}">${o.showScore?(o.score??'—'):'—'}</span></div>`;
}
// Score by period: NHL = P1–P3, plus OT/SO columns + total.
function nhlLinescore(away,home,period){
  const aLs=away.linescores||[],hLs=home.linescores||[];
  const nPer=Math.max(3,aLs.length,hLs.length,period||0);
  const head=[];for(let i=0;i<nPer;i++)head.push(i<3?`P${i+1}`:(i===3?'OT':'SO'));
  const cell=(ls,i)=>{const v=ls[i];if(!v)return'—';const d=(v.displayValue??v.value);return (d===undefined||d===null||d==='')?'—':d;};
  const aTot=nhlScoreVal(away),hTot=nhlScoreVal(home),aw=Number(aTot)>Number(hTot),hw=Number(hTot)>Number(aTot);
  const row=(t,ls,tot,win)=>`<tr><td class="sc-ls-team">${(t.team&&t.team.abbreviation)||'—'}</td>${head.map((_,i)=>`<td>${cell(ls,i)}</td>`).join('')}<td class="sc-ls-total ${win?'sc-ls-winner':''}">${tot??'—'}</td></tr>`;
  return `<div class="sc-linescore"><table><thead><tr><th class="sc-ls-team"></th>${head.map(h=>`<th>${h}</th>`).join('')}<th class="sc-ls-total">T</th></tr></thead><tbody>${row(away,aLs,aTot,aw)}${row(home,hLs,hTot,hw)}</tbody></table></div>`;
}
function nhlInfoRows(ev,comp,opt){
  opt=opt||{};const rows=[];
  if(opt.dateTime){const f=nflFmt(ev.date);rows.push(`<div class="sc-nfl-row">${_svgCal}<span>${f.dateLabel} &middot; ${f.timeLabel}</span></div>`);}
  const bcast=nhlBroadcast(comp);
  if(bcast)rows.push(`<div class="sc-nfl-row">${_svgTv}<span>${bcast}</span></div>`);
  return rows.length?`<div class="sc-nfl-info">${rows.join('')}</div>`:'';
}
function nhlNoGameCard(meta,nextLine){
  return nhlCardEl('No Game',`<div style="padding:20px 12px;text-align:center;font-size:13px;color:var(--muted)">No game today</div>${nextLine||''}`,meta);
}
async function buildNHLSlide(ymd){
  // Query the Bruins' game for the effective date (ymd already applies the 11am-ET carryover).
  const dateParam=ymd.replace(/-/g,'');
  let sb=null;try{sb=await(await fetch(`${ESPN_NHL}/scoreboard?dates=${dateParam}`)).json();}catch(e){}
  const ev=(sb&&sb.events||[]).find(e=>e.competitions&&e.competitions[0]&&(e.competitions[0].competitors||[]).some(c=>c.team&&c.team.abbreviation===BRUINS_ABBR));
  if(!ev){
    let nextLine='';try{nextLine=await espnNextGameLineFromSchedule('nhl',Date.now(),c=>c.team&&c.team.abbreviation===BRUINS_ABBR);}catch(e){}
    return nhlNoGameCard(undefined,nextLine);
  }
  const comp=ev.competitions[0],st=comp.status||{},type=st.type||{},state=type.state,{away,home}=nhlSides(comp);
  if(state==='pre'){
    // Scheduled: opponent, game time, broadcast network.
    return nhlCardEl(nflFmt(ev.date).shortDayTime,
      nhlTeamRow(away,{showScore:false})+nhlTeamRow(home,{showScore:false})+nhlInfoRows(ev,comp,{dateTime:true}));
  }
  const as=nhlScoreVal(away),hs=nhlScoreVal(home);
  if(state==='in'){
    // Live: score, period + time remaining, score by period, broadcast.
    const p=st.period||0,clock=st.displayClock||'',q=p<=3?`P${p}`:(p===4?'OT':'SO');
    return nhlCardEl(`${q} ${clock}`.trim(),
      nhlTeamRow(away,{showScore:true,score:as})+nhlTeamRow(home,{showScore:true,score:hs})+
      nhlLinescore(away,home,p)+nhlInfoRows(ev,comp,{}));
  }
  // Final: score, winner, score by period, and the next game (no date/broadcast).
  const aw=Number(as)>Number(hs),hw=Number(hs)>Number(as);
  const label=/SO/i.test(type.shortDetail||'')?'Final/SO':(/OT/i.test(type.shortDetail||'')?'Final/OT':'Final');
  const nextLine=await espnNextGameLineFromSchedule('nhl',Date.parse(ev.date),c=>c.team&&c.team.abbreviation===BRUINS_ABBR);
  return nhlCardEl(label,
    nhlTeamRow(away,{showScore:true,score:as,isWinner:aw})+nhlTeamRow(home,{showScore:true,score:hs,isWinner:hw})+
    nhlLinescore(away,home,st.period)+nextLine);
}

/* ════════════════════════════════════════════════════════════════════════
   SEASON WINDOWS — each card shows only from 2 days before its season's
   first game through 2 days after its last game (ESPN schedule feeds).
════════════════════════════════════════════════════════════════════════ */
const DAY = 24*3600*1000;
const SEASON_EDGE = 2*DAY;   // reveal 2 days before opener; hide 2 days after finale
// Effective ET calendar date (YYYY-MM-DD) of an ESPN event's kickoff/tip time.
function espnETymd(dateISO){const p=toNY(new Date(dateISO));return `${p.y}-${String(p.mo).padStart(2,'0')}-${String(p.d).padStart(2,'0')}`;}
const SCHED_BASE = {
  mlb:  'https://site.api.espn.com/apis/site/v2/sports/baseball/mlb/teams/bos/schedule',
  nfl:  `${ESPN_NFL}/teams/ne/schedule`,
  nba:  `${ESPN_NBA}/teams/bos/schedule`,
  nhl:  `${ESPN_NHL}/teams/bos/schedule`,
};
const _seasonCache = {};  // kind -> { ts, start, end } (start/end are ms, or null if unknown)
async function seasonWindow(kind){
  const now = Date.now(), cached = _seasonCache[kind];
  if(cached && now-cached.ts < 6*3600*1000) return cached;   // reuse a recent lookup
  try{
    const all = [];
    // seasontype 2 = regular season, 3 = postseason
    await Promise.all([2,3].map(async t=>{
      const d = await(await fetch(`${SCHED_BASE[kind]}?seasontype=${t}`)).json();
      (d.events||[]).forEach(e=>{const ts=Date.parse(e.date);if(!isNaN(ts))all.push(ts);});
    }));
    const win = { ts:now, start: all.length?Math.min(...all):null, end: all.length?Math.max(...all):null };
    _seasonCache[kind] = win;
    return win;
  }catch(e){
    return cached || { ts:0, start:null, end:null };  // network failure: fall back, don't cache
  }
}
// true = in season, false = out of season, null = window unknown (feed unreachable / empty)
async function inSeason(kind){
  const w = await seasonWindow(kind);
  if(w.start==null || w.end==null) return null;
  const now = Date.now();
  return now >= w.start-SEASON_EDGE && now <= w.end+SEASON_EDGE;
}

const TEAM_CONFIGS = [
  { label:'MLB · Red Sox',        kind:'mlb', teamId: BOS_TEAM_ID },
  { label:'NFL · Patriots',       kind:'nfl' },
  { label:'NBA · Celtics',        kind:'nba' },
  { label:'NHL · Bruins',         kind:'nhl' },
];
// Cards actually in the carousel right now (each team's card is added only in-season).
let activeConfigs = TEAM_CONFIGS.slice();
let carouselIndex=0,carouselCards=[],carouselAutoTimer=null;
function renderDots(){const el=document.getElementById('carousel-dots');el.innerHTML='';activeConfigs.forEach((_,i)=>{const dot=document.createElement('div');dot.className='carousel-dot'+(i===carouselIndex?' active':'');dot.onclick=()=>goToSlide(i);el.appendChild(dot);});}
function showSlide(idx){const n=activeConfigs.length||1;carouselIndex=((idx%n)+n)%n;renderDots();const wrap=document.getElementById('scores-wrap');wrap.innerHTML='';if(carouselCards[carouselIndex])wrap.appendChild(carouselCards[carouselIndex]);else wrap.innerHTML='<div class="score-loading"><span class="spinner"></span></div>';applyScAlt();}
// Final Red Sox card shows the pitcher decisions and the next-game line in two
// panes; flip which one is visible every 15s. Re-applied on each render so a
// card rebuilt by the scores refresh keeps the current phase instead of resetting.
let scAltPhase=0;
function applyScAlt(){const wrap=document.getElementById('scores-wrap');if(!wrap)return;wrap.querySelectorAll('.sc-alt-pane').forEach(p=>{p.hidden=(Number(p.dataset.alt)!==scAltPhase);});}
setInterval(()=>{scAltPhase^=1;applyScAlt();},15000);
function goToSlide(idx){showSlide(idx);resetAutoAdvance();}
function carouselNext(){goToSlide(carouselIndex+1);}
function carouselPrev(){goToSlide(carouselIndex-1);}
function resetAutoAdvance(){if(carouselAutoTimer)clearInterval(carouselAutoTimer);carouselAutoTimer=setInterval(()=>showSlide(carouselIndex+1),30000);}
async function fetchScores(){
  const etStr=new Date().toLocaleString('en-US',{timeZone:'America/New_York'}),etNow=new Date(etStr);
  // Keep last night's game up until 11am ET the next day: before 11am, use yesterday's date.
  if(etNow.getHours()<11)etNow.setDate(etNow.getDate()-1);
  const ymd=`${etNow.getFullYear()}-${String(etNow.getMonth()+1).padStart(2,'0')}-${String(etNow.getDate()).padStart(2,'0')}`;
  // Each card is shown only during its own season (2 days before first game .. 2 days after last).
  const flags=await Promise.all(TEAM_CONFIGS.map(cfg=>inSeason(cfg.kind)));
  activeConfigs=TEAM_CONFIGS.filter((_,i)=>flags[i]===true);
  if(!activeConfigs.length){
    // Fail-safe: never blank the whole panel — show any whose window is unknown, else all.
    const unknown=TEAM_CONFIGS.filter((_,i)=>flags[i]===null);
    activeConfigs=unknown.length?unknown:TEAM_CONFIGS.slice();
  }
  if(carouselIndex>=activeConfigs.length)carouselIndex=0;
  const cards=[];
  await Promise.all(activeConfigs.map(async(cfg,idx)=>{try{if(cfg.kind==='nfl'){cards[idx]=await buildNFLSlide();return;}if(cfg.kind==='nba'){cards[idx]=await buildNBASlide(ymd);return;}if(cfg.kind==='nhl'){cards[idx]=await buildNHLSlide(ymd);return;}const url=`${MLB_BASE}/api/v1/schedule?teamId=${cfg.teamId}&sportId=1&date=${ymd}&hydrate=probablePitcher(stats),linescore,decisions,seriesStatus,team`,res=await fetch(url),data=await res.json(),games=data.dates?.[0]?.games||[],game=games.find(g=>g.status?.detailedState!=='Postponed')||games[0]||null;cards[idx]=game?await buildMLBCard(game):await buildEmptyCard(cfg.label.split(' · ')[1]||cfg.label);}catch(e){const el=document.createElement('div');el.className='score-loading';el.textContent='Unable to load';cards[idx]=el;}}));
  carouselCards=cards;
  showSlide(carouselIndex);
}


/* ════════════════════════════════════════════════════════════════════════
   START-UP
════════════════════════════════════════════════════════════════════════ */
function sportsSyncDots(){
  // No need for position dots when only one team is in season.
  document.getElementById('carousel-dots').style.display = activeConfigs.length === 1 ? 'none' : 'flex';
}
function sportsRefresh(){ return fetchScores().then(sportsSyncDots).catch(() => {}); }
resetAutoAdvance();
sportsRefresh();
setInterval(sportsRefresh, 15*1000);   // scores refresh every 15 sec, as before
