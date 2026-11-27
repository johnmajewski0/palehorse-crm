import React, {useEffect, useState} from 'react';
import {ClipboardList, CheckCircle2, Plus, Phone, Mail, RefreshCw, House, Menu, LogOut, Monitor, UserPlus, RotateCcw, ChevronRight} from 'lucide-react';
import OwnerOperations from './OwnerOperations';

type Owner = {id:string; name:string; role:string};
type Task = {id:string; title:string; business:string; kind:string; contact_name:string; contact_phone:string; contact_email:string; due_at:string|null; status:'open'|'done'; archived:boolean};
type View = 'today'|'tasks'|'more';
const TIME_ZONE = 'America/New_York';
const dateKey = (s:string|Date) => new Intl.DateTimeFormat('en-CA',{timeZone:TIME_ZONE,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(s));
const formatDue = (s:string) => new Intl.DateTimeFormat('en-US',{timeZone:TIME_ZONE,month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}).format(new Date(s));
const businessLabel = (v:string) => v==='crucible_wellness'?'Crucible Wellness':'Pale Horse Barbell';
function csrf(){return decodeURIComponent(document.cookie.split('; ').find(s=>s.startsWith('phcrm_csrf='))?.split('=')[1]||'')}
async function api(path:string,method='GET',body?:unknown):Promise<any>{
 const r=await fetch('/api'+path,{method,credentials:'include',headers:{'Content-Type':'application/json',...(method!=='GET'?{'X-CSRF-Token':csrf()}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 const data=await r.json();if(!r.ok)throw Error(data.detail||'Request failed');return data;
}
export default function MobileOwner({me,logout,openFull,newProspect}:{me:Owner;logout:()=>Promise<void>;openFull:()=>void;newProspect:()=>void}){
 const [view,setView]=useState<View>('today');const [tasks,setTasks]=useState<Task[]>([]);
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [showAdd,setShowAdd]=useState(false),[refreshKey,setRefreshKey]=useState(0);
 const [title,setTitle]=useState(''),[business,setBusiness]=useState('pale_horse'),[kind,setKind]=useState('callback'),[due,setDue]=useState('');
 const [contactName,setContactName]=useState(''),[phone,setPhone]=useState(''),[email,setEmail]=useState('');
 useEffect(()=>{let active=true;setLoading(true);api('/owner/tasks').then((data:Task[])=>{if(active){setTasks(data);setError('')}}).catch(e=>{if(active)setError(String(e))}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[refreshKey,view]);
 const today=dateKey(new Date());
 const open=tasks.filter(t=>t.status==='open').sort((a,b)=>(a.due_at||'9999').localeCompare(b.due_at||'9999'));
 const dueTasks=open.filter(t=>t.due_at&&dateKey(t.due_at)<=today);
 const overdue=dueTasks.filter(t=>t.due_at&&dateKey(t.due_at)<today);
 const upcoming=open.filter(t=>!t.due_at||dateKey(t.due_at)>today);
 async function action(callback:()=>Promise<unknown>){setBusy(true);setError('');try{await callback();setRefreshKey(v=>v+1)}catch(e){setError(String(e))}finally{setBusy(false)}}
 function switchView(next:View){setView(next);window.scrollTo({top:0,behavior:'auto'})}
 async function createTask(e:React.FormEvent){e.preventDefault();await action(async()=>{
  await api('/owner/tasks','POST',{title:title.trim(),business,kind,contact_name:contactName.trim(),contact_phone:phone.trim(),contact_email:email.trim(),notes:'',due_at:due?new Date(due).toISOString():null});
  setShowAdd(false);setTitle('');setDue('');setContactName('');setPhone('');setEmail('');
 })}
 const taskItem=(t:Task)=><article className="mo-task" key={t.id}>
  <div className="mo-task-text"><strong>{t.title}</strong><small>{businessLabel(t.business)}{t.due_at?' Â· '+formatDue(t.due_at):' Â· No due date'}</small>
  {t.contact_name&&<span>{t.contact_name}</span>}
  <div className="mo-contact">{t.contact_phone&&<a href={'tel:'+t.contact_phone}><Phone size={15}/> Call</a>}{t.contact_email&&<a href={'mailto:'+t.contact_email}><Mail size={15}/> Email</a>}</div></div>
  <button className="mo-complete" disabled={busy} aria-label={'Complete '+t.title} onClick={()=>action(()=>api('/owner/tasks/'+t.id+'/status','POST',{status:'done'}))}><CheckCircle2 size={21}/><span>Done</span></button>
 </article>;
 return <div className="mobile-owner">
  <header className="mo-header"><img src="/palehorse-logo.png" alt="Pale Horse"/><div><small>PALE HORSE Â· PRIVATE OWNER</small><strong>{view==='today'?'Owner Today':view==='tasks'?'Owner Operations':'More'}</strong></div><button type="button" className="mo-refresh" aria-label="Refresh tasks" onClick={()=>setRefreshKey(v=>v+1)}><RefreshCw size={21}/></button></header>
  <main className="mo-main">
   {view==='today'&&<>
    <p className="mo-eyebrow">{new Intl.DateTimeFormat('en-US',{timeZone:TIME_ZONE,weekday:'long',month:'long',day:'numeric'}).format(new Date())}</p>
    <h1>Good day, {me.name.split(' ')[0]}.</h1><p className="mo-muted">Here's what needs your attention.</p>
    <div className="mo-stats"><div><strong>{dueTasks.length}</strong><span>Due / overdue</span></div><div><strong>{open.length}</strong><span>Open tasks</span></div></div>
    <div className="mo-actions"><button className="mo-primary" onClick={()=>setShowAdd(v=>!v)}><Plus size={18}/> New Task</button><button className="mo-secondary" onClick={newProspect}><UserPlus size={18}/> New Prospect</button></div>
    {showAdd&&<form className="mo-form" onSubmit={createTask}><h2>New Task</h2>
      <label>Business<select value={business} onChange={e=>setBusiness(e.target.value)}><option value="pale_horse">Pale Horse Barbell</option><option value="crucible_wellness">Crucible Wellness</option></select></label>
      <label>Type<select value={kind} onChange={e=>setKind(e.target.value)}><option value="callback">Return a call</option><option value="follow_up">Follow-up</option><option value="supplier">Supplier / order</option><option value="admin">Administration</option><option value="other">Other</option></select></label>
      <label>What needs doing?<input required maxLength={180} minLength={2} value={title} onChange={e=>setTitle(e.target.value)} placeholder="Return business call"/></label>
      <label>Contact name (optional)<input maxLength={150} value={contactName} onChange={e=>setContactName(e.target.value)}/></label>
      <label>Phone (optional)<input type="tel" maxLength={50} value={phone} onChange={e=>setPhone(e.target.value)}/></label>
      <label>Email (optional)<input type="email" maxLength={255} value={email} onChange={e=>setEmail(e.target.value)}/></label>
      <label>Due date (optional)<input type="datetime-local" value={due} onChange={e=>setDue(e.target.value)}/></label>
      <button className="mo-primary" disabled={busy||title.trim().length<2}>Save Task</button><button type="button" className="mo-secondary" onClick={()=>setShowAdd(false)}>Cancel</button>
    </form>}
    <h2>Due Today & Overdue</h2>{loading?<p className="mo-muted">Loading tasksâ€¦</p>:dueTasks.length?dueTasks.map(taskItem):<p className="mo-empty">Nothing due. You're caught up!</p>}
    <button className="mo-link" onClick={()=>switchView('tasks')}>All Owner Operations <ChevronRight size={18}/></button>
    {upcoming.length>0&&<p className="mo-muted">{upcoming.length} other open task{upcoming.length===1?'':'s'} in your list</p>}
   </>}
   {view==='tasks'&&<OwnerOperations/>}
   {view==='more'&&<div className="mo-more"><h1>More</h1><button onClick={newProspect}><UserPlus/> Add prospect contact <ChevronRight/></button><button onClick={()=>switchView('tasks')}><ClipboardList/> All Owner Operations <ChevronRight/></button><button onClick={openFull}><Monitor/> Open Full CRM <ChevronRight/></button><button onClick={logout}><LogOut/> Sign out <ChevronRight/></button><p className="mo-muted">The complete gym dashboard remains available on desktop.</p></div>}
   {error&&<p role="alert" className="mo-error">{error}</p>}
  </main>
  <nav className="mo-nav" aria-label="Owner mobile navigation"><button className={view==='today'?'active':''} onClick={()=>switchView('today')}><House size={20}/>Today</button><button className={view==='tasks'?'active':''} onClick={()=>switchView('tasks')}><ClipboardList size={20}/>Tasks</button><button onClick={newProspect}><UserPlus size={20}/>Prospect</button><button className={view==='more'?'active':''} onClick={()=>switchView('more')}><Menu size={20}/>More</button></nav>
 </div>;
}

