import React,{useEffect,useState} from 'react';
import {CalendarDays,ChevronLeft,ChevronRight,Download,Link2,RotateCcw,Copy} from 'lucide-react';
type User={id:string,name:string,email:string,role:string};
type Trainer={id:string,name:string,email:string};
type Event={id:string,kind:string,trainer_id:string,trainer_name:string,starts_at:string,ends_at:string,title:string};
function csrf(){return document.cookie.split('; ').find(s=>s.startsWith('phcrm_csrf='))?.split('=')[1]||''}
async function api(path:string,method='GET'){const r=await fetch('/api'+path,{method,credentials:'include',headers:method==='GET'?{}:{'X-CSRF-Token':csrf()}});const d=await r.json();if(!r.ok)throw new Error(typeof d.detail==='string'?d.detail:'Request failed');return d}
const fmt=(d:Date)=>d.toLocaleDateString('en-US',{month:'short',day:'numeric'});
const local=(value:string)=>new Date(value).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/New_York'});
const daykey=(d:Date)=>d.toLocaleDateString('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
function monday(d:Date){const v=new Date(d);v.setHours(12,0,0,0);v.setDate(v.getDate()-((v.getDay()+6)%7));return v}
// v0.3.3 calendar refinement: groups adjacent booked and free portions for one trainer.
type PHSegment = Event & {startMs:number;endMs:number};
type PHGroup = {trainer_id:string; trainer_name:string; startMs:number;endMs:number;segments:PHSegment[]};
const phMs=(x:string)=>new Date(x).getTime();
const phMins=(ms:number)=>Math.round(ms/60000);
function phClock(ms:number){return local(new Date(ms).toISOString())}
function phCalDayGroups(events:Event[]):{groups:PHGroup[],other:Event[]}{
 const byTrainer=new Map<string,PHSegment[]>();
 const other:Event[]=[];
 for(const e of events){
  const startMs=phMs(e.starts_at),endMs=phMs(e.ends_at);
  if(!Number.isFinite(startMs)||!Number.isFinite(endMs)||endMs<=startMs)continue;
  if(e.kind==='free'||e.kind==='confirmed'){
   const a=byTrainer.get(e.trainer_id)||[];
   a.push({...e,startMs,endMs});byTrainer.set(e.trainer_id,a);
  }else other.push(e);
 }
 const groups:PHGroup[]=[];
 for(const [id,segments] of byTrainer){
  segments.sort((a,b)=>a.startMs-b.startMs||a.endMs-b.endMs);
  let current:PHGroup|undefined;
  for(const seg of segments){
   // Adjacent intervals form one working window, including a booking at its start.
   if(!current||seg.startMs>current.endMs){
    current={trainer_id:id,trainer_name:seg.trainer_name,startMs:seg.startMs,endMs:seg.endMs,segments:[seg]};
    groups.push(current);
   }else{
    current.endMs=Math.max(current.endMs,seg.endMs);
    current.segments.push(seg);
   }
  }
 }
 groups.sort((a,b)=>a.startMs-b.startMs||a.trainer_name.localeCompare(b.trainer_name));
 return {groups,other:other.sort((a,b)=>phMs(a.starts_at)-phMs(b.starts_at))};
}
function phCalUtil(events:Event[]){
 // Visible capacity estimate only: busy and free time are de-duplicated within a trainer.
 const byTrainer=new Map<string,Event[]>();
 for(const e of events){if(e.kind!=='free'&&e.kind!=='confirmed')continue;
  const a=byTrainer.get(e.trainer_id)||[];a.push(e);byTrainer.set(e.trainer_id,a)}
 return Array.from(byTrainer.entries()).map(([id,events])=>{
  const name=events[0]?.trainer_name||id;
  const boundaries=Array.from(new Set(events.flatMap(e=>[phMs(e.starts_at),phMs(e.ends_at)]))).filter(Number.isFinite).sort((a,b)=>a-b);
  let booked=0,free=0;
  for(let i=1;i<boundaries.length;i++){
   const a=boundaries[i-1],b=boundaries[i],cover=events.filter(e=>phMs(e.starts_at)<b&&phMs(e.ends_at)>a);
   if(cover.some(e=>e.kind==='confirmed'))booked+=b-a;
   else if(cover.some(e=>e.kind==='free'))free+=b-a;
  }
  return {id,name,booked:phMins(booked),free:phMins(free),percent:booked+free>0?Math.round(100*booked/(booked+free)):0};
 }).sort((a,b)=>a.name.localeCompare(b.name));
}
function PHCalendarDay({events,showTrainer}:{events:Event[];showTrainer:boolean}){
 const {groups,other}=phCalDayGroups(events);
 if(!groups.length&&!other.length)return <span className="cal-empty">No entries</span>;
 return <>{groups.map((g,i)=>{
  const booked=g.segments.filter(e=>e.kind==='confirmed').reduce((n,e)=>n+e.endMs-e.startMs,0);
  const free=g.segments.filter(e=>e.kind==='free').reduce((n,e)=>n+e.endMs-e.startMs,0);
  return <div className="cal-window" key={g.trainer_id+'-'+g.startMs+'-'+i}>
   <div className="cal-window-head"><strong>{phClock(g.startMs)} - {phClock(g.endMs)}</strong>{showTrainer&&<small>{g.trainer_name}</small>}
    <small>{phMins(booked)}m booked / {phMins(free)}m free</small></div>
   <div className="cal-window-parts">{g.segments.map((e,j)=><div className={'cal-window-part '+(e.kind==='free'?'cal-part-free':'cal-part-booked')} key={e.id+'-'+j} title={e.title}>
    <b>{phClock(e.startMs)} - {phClock(e.endMs)}</b><span>{e.kind==='free'?'Open for booking':e.title||'Confirmed session'}</span></div>)}</div>
  </div>})}
  {other.map(e=><div className={'cal-event event-'+e.kind} key={e.id+'-'+e.trainer_id}><b>{local(e.starts_at)} - {local(e.ends_at)}</b><span>{e.title}</span>{showTrainer&&<small>{e.trainer_name}</small>}</div>)}
 </>;
}

export default function Calendar({me,trainers}:{me:User,trainers:Trainer[]}){
 const owner=me.role!=='trainer';const [scope,setScope]=useState(owner?'all':me.id),[mode,setMode]=useState<'day'|'week'|'month'>('week');
 const [cursor,setCursor]=useState(new Date()),[events,setEvents]=useState<Event[]>([]),[error,setError]=useState(''),[loading,setLoading]=useState(false);
 const [phCalendarViewFilter,setPhCalendarViewFilter]=useState<'all'|'free'|'booked'|'unavailable'>(owner?'free':'all');
 const [subscriptions,setSubscriptions]=useState<{id:string,created_at:string}[]>([]),[newUrl,setNewUrl]=useState('');
 const range=(()=>{let start:Date,end:Date;if(mode==='day'){start=new Date(cursor);start.setHours(0,0,0,0);end=new Date(start);end.setDate(end.getDate()+1)}else if(mode==='week'){start=monday(cursor);start.setHours(0,0,0,0);end=new Date(start);end.setDate(end.getDate()+7)}else{start=new Date(cursor.getFullYear(),cursor.getMonth(),1);end=new Date(cursor.getFullYear(),cursor.getMonth()+1,1)}return {start,end}})();
 const key=range.start.toISOString()+'-'+range.end.toISOString()+'-'+scope;
 async function refresh(){setLoading(true);setError('');try{const q=new URLSearchParams({starts_at:range.start.toISOString(),ends_at:range.end.toISOString()});if(scope!=='all')q.set('trainer_id',scope);setEvents(await api('/calendar/events?'+q.toString()))}catch(e){setError(String(e))}finally{setLoading(false)}}
 useEffect(()=>{refresh()},[key]);
 useEffect(()=>{api('/calendar/subscriptions').then(setSubscriptions).catch(()=>{})},[]);
 function move(n:number){const d=new Date(cursor);if(mode==='day')d.setDate(d.getDate()+n);else if(mode==='week')d.setDate(d.getDate()+n*7);else d.setMonth(d.getMonth()+n);setCursor(d)}
 async function subscribe(){try{const r=await api('/calendar/subscription','POST');setNewUrl(window.location.origin+r.path);setSubscriptions(await api('/calendar/subscriptions'))}catch(e){setError(String(e))}}
 async function revoke(id:string){if(!confirm('Revoke this calendar link? Google Calendar will stop receiving updates from it.'))return;try{await api('/calendar/subscriptions/'+id+'/revoke','POST');setSubscriptions(await api('/calendar/subscriptions'));setNewUrl('')}catch(e){setError(String(e))}}
 const days:Date[]=[];for(let d=new Date(range.start);d<range.end;d.setDate(d.getDate()+1))days.push(new Date(d));
 // Filter is display-only; all returned events stay in memory for utilization and refresh.
 const visibleEvents=events.filter(e=>phCalendarViewFilter==='all'||
  (phCalendarViewFilter==='free'&&e.kind==='free')||
  (phCalendarViewFilter==='booked'&&e.kind==='confirmed')||
  (phCalendarViewFilter==='unavailable'&&e.kind==='unavailable'));
 const scheduleForDay=(date:Date)=>visibleEvents.filter(e=>daykey(new Date(e.starts_at))===daykey(date));
 const openWindows=visibleEvents.filter(e=>e.kind==='free');
 const openMinutes=Math.round(openWindows.reduce((sum,e)=>sum+Math.max(0,new Date(e.ends_at).getTime()-new Date(e.starts_at).getTime()),0)/60000);
 const distinctTrainers=new Set(openWindows.map(e=>e.trainer_id)).size;

 const title=(mode==='month'?cursor.toLocaleDateString('en-US',{month:'long',year:'numeric'}):fmt(range.start)+' – '+fmt(new Date(range.end.getTime()-86400000)));
 return <div className="cal-page"><header><div><p className="kicker">COMMAND CENTER / {owner?'MASTER CALENDAR':'PERSONAL CALENDAR'}</p><h1>{owner?'Master calendar':'My calendar'}<span className="accent">.</span></h1><p className="muted">Availability, pending requests and confirmed training sessions · Eastern Time</p></div></header>
 <div className="cal-toolbar"><div className="cal-controls"><button className="secondary" onClick={()=>move(-1)} aria-label="Previous"><ChevronLeft size={18}/></button><button className="secondary" onClick={()=>setCursor(new Date())}>TODAY</button><button className="secondary" onClick={()=>move(1)} aria-label="Next"><ChevronRight size={18}/></button><strong>{title}</strong></div><div className="cal-controls">{owner&&<select aria-label="Trainer filter" value={scope} onChange={e=>setScope(e.target.value)}><option value="all">All trainers</option>{trainers.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select>}<select aria-label="Calendar view" value={mode} onChange={e=>setMode(e.target.value as 'day'|'week'|'month')}><option value="day">Day</option><option value="week">Week</option><option value="month">Month</option></select><label className="cal-filter-label">Show <select aria-label="Calendar event filter" value={phCalendarViewFilter} onChange={e=>setPhCalendarViewFilter(e.target.value as typeof phCalendarViewFilter)}><option value="all">Everything</option><option value="free">Available only</option><option value="booked">Booked only</option><option value="unavailable">Unavailable only</option></select></label><button className="secondary" onClick={refresh} aria-label="Refresh"><RotateCcw size={16}/></button></div></div>
 {owner&&<details className="cal-util-panel"><summary>Trainer utilization - visible schedule estimate</summary><p className="muted">Confirmed time / (confirmed + open time) in this calendar range. Includes confirmed classes; excludes pending requests. An estimate, not a payroll or billing metric.</p><div className="cal-util-list">{phCalUtil(events).map(u=><div className="cal-util-row" key={u.id}><strong>{u.name}</strong><span>{(u.booked/60).toFixed(1)}h booked / {((u.booked+u.free)/60).toFixed(1)}h visible</span><b>{u.percent}%</b><div className="cal-util-track"><div style={{width:u.percent+'%'}}/></div></div>)}</div></details>}
 {owner&&<div className="cal-open-summary" role="status"><strong>{phCalendarViewFilter==='free'?'Available booking windows':'Calendar overview'}</strong><span>{scope==='all'?'All trainers':trainers.find(t=>t.id===scope)?.name||'Selected trainer'}</span>{phCalendarViewFilter==='free'&&<><span>{distinctTrainers} trainer{distinctTrainers===1?'':'s'} with openings</span><span>{openWindows.length} open window{openWindows.length===1?'':'s'}</span><span>{(openMinutes/60).toFixed(1)} hours open</span></>}<button className="secondary" onClick={()=>{setScope('all');setPhCalendarViewFilter('all')}}>Reset filters</button></div>}
 <div className="cal-legend"><span><i className="legend-free"/> Available</span><span><i className="legend-confirmed"/> Confirmed</span><span><i className="legend-pending"/> Pending / proposed</span><span><i className="legend-unavailable"/> Unavailable</span></div>
 {error&&<p className="error-banner">{error}</p>}{loading&&<p className="muted">Updating calendar…</p>}
 <div className={'cal-grid '+(mode==='day'?'cal-one':mode==='month'?'cal-month':'')}>
 {days.map(d=><div className="cal-day" key={d.toISOString()}><div className="cal-day-head"><strong>{d.toLocaleDateString('en-US',{weekday:'short',timeZone:'America/New_York'})}</strong><span>{fmt(d)}</span></div><div className="cal-day-body"><PHCalendarDay events={scheduleForDay(d)} showTrainer={owner}/></div></div>)}
 </div>
 <div className="panel cal-export"><div className="panel-title"><div><h2>Calendar exports</h2><p>Your own read-only calendar (including owners who coach). Confirmed times only; no client identities.</p></div><CalendarDays size={22}/></div><div className="cal-export-actions"><a className="secondary cal-link" href="/api/calendar/export.ics"><Download size={16}/> DOWNLOAD .ICS</a><button className="secondary" onClick={subscribe}><Link2 size={16}/> CREATE PRIVATE SUBSCRIPTION</button></div>
 {newUrl&&<div className="cal-secret"><p><b>New private subscription URL — copy it now.</b> This URL is a credential; anyone possessing it can see your session times.</p><code>{newUrl}</code><button className="secondary" onClick={()=>navigator.clipboard.writeText(newUrl)}><Copy size={15}/> COPY LINK</button></div>}
 {!!subscriptions.length&&<div className="cal-subs"><b>Active subscriptions</b>{subscriptions.map(s=><div key={s.id} className="cal-sub"><span>Created {new Date(s.created_at).toLocaleDateString()}</span><button className="secondary" onClick={()=>revoke(s.id)}>REVOKE</button></div>)}</div>}
 <p className="fine">Google Calendar (on a computer): Other calendars → + → From URL. Apple Calendar on Mac: File → New Calendar Subscription; on iPhone: Calendars → Add Calendar → Add Subscription Calendar. Use the private link above. Subscriptions require a public HTTPS address after deployment: localhost will not work from Google or Apple servers. Refresh timing is controlled by each provider; revoked links may remain cached.</p></div>
 </div>
}
