import React,{useEffect,useState} from 'react';
import {UserPlus,RefreshCw,Copy,CheckCircle2} from 'lucide-react';
type Trainer={id:string;name:string;first_name:string;last_name:string;email:string;phone:string;status:'invited'|'active'|'deactivated'};
function csrf(){return decodeURIComponent(document.cookie.split('; ').find(x=>x.startsWith('phcrm_csrf='))?.split('=')[1]||'')}
async function api(path:string,method='GET',body?:unknown){const r=await fetch('/api'+path,{method,credentials:'include',headers:{'Content-Type':'application/json',...(method!=='GET'?{'X-CSRF-Token':csrf()}:{})},body:body?JSON.stringify(body):undefined});const d=await r.json();if(!r.ok)throw Error(d.detail||'Could not save');return d}
export default function TrainerManagement(){
 const [trainers,setTrainers]=useState<Trainer[]>([]),[firstName,setFirstName]=useState(''),[lastName,setLastName]=useState(''),[email,setEmail]=useState(''),[phone,setPhone]=useState('');
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[link,setLink]=useState('');
 const load=async()=>setTrainers(await api('/trainer-management'));
 useEffect(()=>{load().catch(e=>setError(String(e)))},[]);
 async function run(cb:()=>Promise<any>){setBusy(true);setError('');setMessage('');setLink('');try{const x=await cb();await load();if(x?.invitation_url){setLink(x.invitation_url);setMessage(x.email_sent?'Invitation emailed. Copy link is also available below.':x.email_message||'Invitation created; email not sent. Copy the link below.')}else{setMessage('Trainer updated.')}}catch(e){setError(String(e))}finally{setBusy(false)}}
 return <section className="trainer-management"><header><div><p className="kicker">OWNER / STAFF</p><h1>Trainers<span className="accent">.</span></h1><p className="muted">Invite, deactivate and reactivate without deleting history.</p></div><button className="secondary" onClick={()=>load().catch(e=>setError(String(e)))}><RefreshCw size={16}/> Refresh</button></header>
 <section className="panel tm-card"><h2><UserPlus size={20}/> Invite trainer</h2><form onSubmit={e=>{e.preventDefault();run(async()=>{const r=await api('/trainer-management/invite','POST',{first_name:firstName,last_name:lastName,email,phone});setFirstName('');setLastName('');setEmail('');setPhone('');return r})}}>
 <div className="tm-name-fields"><label>First name<input required autoComplete="given-name" maxLength={100} value={firstName} onChange={e=>setFirstName(e.target.value)}/></label>
 <label>Last name<input required autoComplete="family-name" maxLength={100} value={lastName} onChange={e=>setLastName(e.target.value)}/></label></div>
 <label>Email<input required type="email" autoComplete="email" maxLength={255} value={email} onChange={e=>setEmail(e.target.value)}/></label>
 <label>Phone (trainer can confirm during activation)<input type="tel" autoComplete="tel" maxLength={50} value={phone} onChange={e=>setPhone(e.target.value)} placeholder="Optional at invite"/></label>
 <button className="primary" disabled={busy}><UserPlus size={16}/> Send invitation</button></form>
 {error&&<p role="alert" className="error-banner">{error}</p>}{message&&<p role="status" className="muted">{message}</p>}
 {link&&<div className="tm-invite-link"><label>Private invitation link (displayed once)<input readOnly value={link} onFocus={e=>e.currentTarget.select()}/></label><button className="secondary" onClick={()=>navigator.clipboard.writeText(link)}><Copy size={16}/> Copy link</button><p className="muted">Expires in 72 hours. Only share with the intended trainer.</p></div>}
 </section>
 <section className="panel tm-card"><h2>Trainer directory</h2>{trainers.length===0?<p className="muted">No trainers yet.</p>:trainers.map(t=><div className="tm-person" key={t.id}><div><strong>{t.name}</strong><small>{t.email}</small>{t.phone&&<small>{t.phone}</small>}<span className={'tm-state tm-'+t.status}>{t.status==='invited'?'Invited':t.status==='active'?'Active':'Deactivated'}</span></div><div className="tm-actions">
 {t.status==='invited'&&<button className="secondary" disabled={busy} onClick={()=>run(()=>api('/trainer-management/'+t.id+'/resend','POST'))}>Resend link</button>}
 {t.status==='active'&&<button className="secondary" disabled={busy} onClick={()=>{if(window.confirm('Deactivate '+t.name+'? Existing appointments and history will be retained.'))run(()=>api('/trainer-management/'+t.id+'/status','POST',{status:'deactivated'}))}}>Deactivate</button>}
 {t.status==='deactivated'&&<button className="secondary" disabled={busy} onClick={()=>run(()=>api('/trainer-management/'+t.id+'/status','POST',{status:'active'}))}><CheckCircle2 size={16}/> Reactivate</button>}
 </div></div>)}</section></section>
}
