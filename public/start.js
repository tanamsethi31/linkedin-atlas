const element = id => document.getElementById(id);
const showNotice = message => element('notice').textContent = message;
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => showNotice('Offline access unavailable. Reopen Atlas online to retry.'));
const database = new Promise((resolve,reject) => {
  const request = indexedDB.open('atlas-local',1);
  request.onupgradeneeded = () => request.result.createObjectStore('files');
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
async function storage(method, ...args){
  const db = await database;
  return new Promise((resolve,reject)=>{
    const tx = db.transaction('files',method==='get'?'readonly':'readwrite');
    const req = tx.objectStore('files')[method](...args);
    tx.oncomplete = () => resolve(req.result);
    tx.onabort = () => reject(tx.error);
  });
}
// Retire the earlier file import. Only encrypted responses are cached.
storage('delete','snapshot').catch(()=>{});
const encoder = new TextEncoder();
const form = element('login');
const keyFor = async (input,purpose) => crypto.subtle.deriveBits({
  name:'HKDF', hash:'SHA-256', salt:encoder.encode('linkedin-atlas-v2'), info:encoder.encode(purpose)
}, input, 256);

let account='',sessionToken='',sessionKey=null,sessionKdf='legacy';
const pendingInvite=location.hash.match(/^#join=([a-f0-9]{48})$/)?.[1];
const prefKey=name=>'atlas:'+account+':'+name;
const readPref=name=>{try{return localStorage.getItem(prefKey(name))}catch{return null}};
function savePref(name,value){try{localStorage.setItem(prefKey(name),value)}catch{}}
function theme(dark){
 document.documentElement.classList.toggle('dark',dark);
 element('dark').setAttribute('aria-checked',String(dark));
 document.querySelector('meta[name=theme-color]').content=dark?'#09191c':'#103c40';
}
function identity(){
 const name=readPref('name')||account;
 element('nickname').value=name;
 element('initials').textContent=name.slice(0,2).toUpperCase();
 element('who').textContent=name+' · @'+account;
 document.querySelector('.eyebrow').textContent=name+' / LinkedIn snapshot';
}
function showProfile(){
 identity();
 theme(readPref('dark')==='yes');
 element('firstTab').selectedIndex=Number(readPref('tab'))||0;
 openProfileDialog();
}
element('profile').onclick=showProfile;
element('closePrefs').onclick=()=>closeProfileDialog();
element('dark').onclick=()=>{
 const enabled=!document.documentElement.classList.contains('dark');
 savePref('dark',enabled?'yes':'no');theme(enabled)
};
element('savePrefs').onclick=()=>{
 savePref('name',element('nickname').value.trim());
 savePref('tab',element('firstTab').selectedIndex);
 identity();closeProfileDialog()
};
element('toAbout').onclick=()=>{
 closeProfileDialog(()=>{const details=document.querySelector('footer details');if(details){details.open=true;details.scrollIntoView()}})
};
function api(action,body,extra={}){
 return fetch('/api/'+action,{method:'POST',body,headers:{Authorization:'Bearer '+sessionToken,'X-Atlas-User':account,...extra},cache:'no-store',redirect:'error'})
}
element('invite').onclick=async()=>{
 const status=element('inviteStatus');
 try{
  const result=await api('invite');
  if(!result.ok)throw Error();
  element('inviteLink').value=location.origin+'/#join='+await result.text();
  element('inviteLink').hidden=element('copyLink').hidden=false;
  status.textContent='Share this link privately with one person.'
 }catch{status.textContent='Could not create an invitation. Check your connection.'}
};
element('copyLink').onclick=async()=>{
 try{await navigator.clipboard.writeText(element('inviteLink').value);element('inviteStatus').textContent='Link copied.'}
 catch{element('inviteLink').select()}
};
async function deriveMaterial(password,kdf){
 if(kdf==='legacy')return crypto.subtle.importKey('raw',encoder.encode(password.trim()),'HKDF',false,['deriveBits']);
 const m=/^pbkdf2-sha256-600000:([a-f0-9]{32})$/.exec(kdf);
 if(!m)throw Error('Unsupported password format. Update Atlas and try again.');
 const salt=Uint8Array.from(m[1].match(/../g),v=>parseInt(v,16));
 const base=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);
 const stretched=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},base,256);
 return crypto.subtle.importKey('raw',stretched,'HKDF',false,['deriveBits']);
}
async function credentials(password,kdf){
 const material=await deriveMaterial(password,kdf);
 const token=btoa(String.fromCharCode(...new Uint8Array(await keyFor(material,'login'))));
 const key=await crypto.subtle.importKey('raw',await keyFor(material,'snapshot'),'AES-GCM',false,['encrypt','decrypt']);
 return {token,key};
}
async function keys(password,kdf='legacy'){
 const result=await credentials(password,kdf);
 sessionToken=result.token;sessionKey=result.key;sessionKdf=kdf;
}
async function loadKdf(name){
 try{
  const r=await fetch('/api/kdf',{method:'POST',headers:{'X-Atlas-User':name},cache:'no-store',redirect:'error'});
  if(!r.ok)throw Error('unavailable');
  const kdf=await r.text();
  if(kdf!=='legacy'&&!/^pbkdf2-sha256-600000:[a-f0-9]{32}$/.test(kdf))throw Error('Unsupported password format. Update Atlas and try again.');
  return kdf;
 }catch(error){
  if(error.message.startsWith('Unsupported'))throw error;
  return await storage('get','kdf:'+name).catch(()=>null)||'legacy';
 }
}
if(pendingInvite){
 form.hidden=true; element('join').hidden=false;
 element('newPass').value=btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(18)))).replaceAll('/','_').replaceAll('+','-');
 element('join').onsubmit=async event=>{
  event.preventDefault();
  account=element('newName').value.trim().toLowerCase();
  if(account==='atlas'){element('joinStatus').textContent='Choose another username.';return}
  await keys(element('newPass').value);
  try{
   const r=await api('register',null,{'X-Invite':pendingInvite});
   if(!r.ok){element('joinStatus').textContent=r.status===409?'Username taken. Choose another.':'Invitation expired or already used.';return}
   history.replaceState(null,'','/');
   element('username').value=account; element('password').value=element('newPass').value;
   element('newPass').value='';element('join').hidden=true;form.hidden=false;form.requestSubmit()
  }catch{element('joinStatus').textContent='Reconnect and try again.'}
 }
}
const REVIEW_VERSION='riya-2026-12-20-v2';
async function applyReviewedSnapshot(info,previous){
 if(account!=='riya'||info.reviewVersion===REVIEW_VERSION||!info.rows[0].length)return info;
 const response=await api('reviewed-snapshot');
 if(!response.ok)return info;
 const review=await response.json();
 if(review.reviewVersion!==REVIEW_VERSION||!Array.isArray(review.rows))return info;
 // Keep the member's imported records and annotate only matched rows.
 const norm=value=>String(value||'').trim().toLowerCase();
 const personKey=r=>norm(r[4])||norm(r[0])+'|'+r[3];
 const people=new Map(review.rows[0].map(r=>[personKey(r),r]));
 const companies=new Map(review.rows[1].map(r=>[norm(r[0]),r]));
 const rows=info.rows.map((list,i)=>list.map(r=>{
  const match=i===0?people.get(personKey(r)):companies.get(norm(r[0]));
  if(!match)return r;
  if(i===0){
   const next=r.slice();
   if(norm(r[1])===norm(match[1])&&norm(r[2])===norm(match[2]))next[9]=match[9];
   next[6]=match[6];next[7]=match[7];next[8]=match[8];
   return next;
  }
  return [r[0],r[1],match[2],r[3],r[4],r[5],...match.slice(6)];
 }));
 const updated={...info,rows,details:review.details,reviewed:true,messages:true,reviewVersion:REVIEW_VERSION,
  employerAliases:review.employerAliases,messageDate:review.messageDate};
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv},sessionKey,encoder.encode(JSON.stringify(updated)));
 const buffer=await new Blob([iv,encrypted]).arrayBuffer();
 const prefix=new Uint8Array(4);new DataView(prefix.buffer).setUint32(0,previous?.byteLength||0);
 const saved=await api('save-reviewed',new Blob([prefix,previous||new ArrayBuffer(0),buffer]));
 if(!saved.ok)return info;
 await storage('put',buffer,cacheKey()).catch(()=>{});
 return updated;
}
function guestDetails(){
 element('contact').innerHTML='<option>All contact details</option><option>Has email</option><option>Has profile</option><option>No email</option>';
 document.querySelector('footer').innerHTML='<details><summary>About your data</summary><p>Imported LinkedIn CSVs belong to this account. Industries are estimated from role and company keywords. Employer matches ignore case. Messaging history is unavailable. The date shown is your import date.</p></details>';
}
form.onsubmit=async event=>{
 event.preventDefault();
 await authenticate(false);
};
async function authenticate(restored){
 const submit=element('submit');
 if(submit.disabled)return;
 submit.disabled=true;
 showNotice('Opening your network…');
 try{
  if(!restored){
   account=element('username').value.trim().toLowerCase();
   if(!/^[a-z0-9_-]{3,30}$/.test(account))throw Error('credentials');
   await keys(element('password').value,await loadKdf(account));
  }
  let buffer,online=false;
  try{
   const response=await api('snapshot');
   if(response.status===401)throw Error('credentials');
   if(!response.ok)throw Error('service');
   buffer=response.status===204?null:await response.arrayBuffer();
   online=true;
  }catch(error){
   if(error.message==='credentials')throw error;
   buffer=await storage('get',cacheKey()).catch(()=>null);
   if(!buffer)throw Error('offline');
  }
  let info={rows:[[],[]]};
  if(buffer){
   const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:buffer.slice(0,12)},sessionKey,buffer.slice(12));
   info=JSON.parse(new TextDecoder().decode(clear));
   if(online)await storage('put',buffer,cacheKey()).catch(()=>{});
  }
  if(online&&account==='riya'){try{info=await applyReviewedSnapshot(info,buffer)}catch{}}
  window.isGuest=account!=='atlas'&&!info.reviewed;
  if(isGuest)guestDetails();
  else for(const [id,value] of Object.entries(info.details||{})){
   (id==='footer'?document.querySelector('footer'):element(id)).innerHTML=value;
  }
  window.atlasData=info.rows;sessionInfo=info;
  if(!restored){
   await storage('put',sessionKdf,'kdf:'+account).catch(()=>{});
   try{await storage('put',{account,token:sessionToken,key:sessionKey,kdf:sessionKdf},'remembered-session')}
   catch{showNotice('Could not remember this sign-in on this device.')}
  }
  window.snapshotDate=info.date||(isGuest?null:'2026-12-19');
  element('imports').hidden=account==='atlas';
  element('invitations').hidden=account!=='atlas';
  const stamp=snapshotDate?new Date(snapshotDate+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}):'No import yet';
  element('stamp').textContent=stamp;
  element('dataSummary').textContent=stamp+' · '+info.rows[0].length+' connections · '+info.rows[1].length+' company follows';
  identity();theme(readPref('dark')==='yes');
  element('password').value='';
  element('welcome').hidden=true;
  element('app').hidden=false;
  const script=document.createElement('script');
  script.src='/dashboard.js';
  script.onerror=()=>{element('welcome').hidden=false;element('app').hidden=true;showNotice('Reconnect and reload to finish signing in.')};
  script.onload=checkLink;document.body.append(script);
 }catch(error){
  if(restored&&(error.message==='credentials'||error.name==='OperationError'))await storage('delete','remembered-session').catch(()=>{});
  showNotice(error.message==='credentials'||error.name==='OperationError'?'Username or password is incorrect. Check your account username and your most recent password.':'Could not load your dashboard. Check your internet connection and try again.');
 }finally{submit.disabled=false}
}
const cacheKey=()=>account==='atlas'?'sealed-v2':'sealed-v2:'+account;
element('logout').onclick=async()=>{
 element('prefs').close();element('app').hidden=true;
 try{await storage('delete','remembered-session');await storage('delete',cacheKey());location.replace('/')}
 catch{element('app').hidden=false;alert('Could not clear this device’s saved sign-in. Please try signing out again.')}
};
window.addEventListener('pageshow',event=>{if(event.persisted&&!element('app').hidden) location.reload()});

function parseCSV(input){
 const rows=[];let row=[],cell='',quoted=false;
 for(let i=0;i<input.length;i++){
  const c=input[i];
  if(c==='"'){
   if(quoted&&input[i+1]==='"'){cell+='"';i++}else quoted=!quoted;
  }else if(!quoted&&(c===','||c==='\n'||c==='\r')){
   row.push(cell.trim());cell='';
   if(c!==','){if(row.some(Boolean))rows.push(row);row=[]}
  }else cell+=c
 }
 if(quoted)throw Error('Invalid CSV quoting.');
 if(cell||row.length)rows.push([...row,cell.trim()]);
 return rows;
}
function infer(text){
 const labels={'Aviation':/aviation|aerospace|aerlytix|aercap|aircraft|airline|avolon|ryanair|easyjet|boeing|airbus|aer lingus|embraer/i,
 'Finance':/bank|financ|capital|investment|insurance|asset management|wealth|equity/i,
 'Advisory':/advisory|consult|deloitte|kpmg|pwc|\bey\b|audit/i,
 'Technology':/software|technology|microsoft|google|cloud|developer/i,
 'Data & AI':/\bai\b|analytics|machine learning|data scientist|artificial intelligence/i,
 'Education':/university|college|school|professor|lecturer/i,'Healthcare':/hospital|medic|health|pharma/i};
 return Object.keys(labels).filter(k=>labels[k].test(text))
}
function dateISO(value){
 const time=Date.parse(value);
 if(!Number.isFinite(time))throw Error('Unrecognised date. Select the original English LinkedIn CSV.');
 return new Date(time-(/GMT|UTC|Z$/.test(value)?0:new Date(time).getTimezoneOffset()*60000)).toISOString().slice(0,10)
}
function decodeCSV(input){
 const rows=parseCSV(input);
 const header=rows.findIndex(r=>r.includes('Connected On')&&r.includes('First Name')||r.includes('Organization')&&r.includes('Followed On'));
 if(header<0)throw Error('Choose Connections.csv or Company Follows.csv.');
 const fields=rows[header],peopleList=fields.includes('Connected On');
 const entries=rows.slice(header+1).map(row=>{
  const get=key=>row[fields.indexOf(key)]||'';
  if(peopleList){
   const c=get('Company'),t=get('Position'),url=get('URL');
   return [[get('First Name'),get('Last Name')].join(' ').trim()||'Name unavailable',c,t,dateISO(get('Connected On')),/^https:\/\/www\.linkedin\.com\/in\//i.test(url)?url:'',get('Email Address'),0,0,'',[Object.fromEntries(infer(c).map(k=>[k,'Employer keyword'])),infer(t),false,false,false]]
  }
  const name=get('Organization'),topics=infer(name);
  return [name,name,topics.length?'Company keyword':'No industry inferred',dateISO(get('Followed On')),'','',topics.length?topics:['Needs review'],'',false]
 });
 if(!entries.length)throw Error('No rows found.');
 return [peopleList?0:1,entries]
}
element('saveData').onclick=async()=>{
 const status=element('importStatus'),updated=atlasData.slice(),seen=new Set();
 try{
  for(const file of element('csv').files){
   if(file.size>8000000)throw Error('Choose a CSV smaller than 8 MB.');
   const [i,list]=decodeCSV(await file.text());
   if(seen.has(i))throw Error('Select one file per list.');
   seen.add(i);updated[i]=list
  }
  if(!seen.size)throw Error('Choose a file first.');
  if(!confirm('Save '+updated[0].length+' connections and '+updated[1].length+' company follows? This replaces the selected lists.'))return;
  const previous=atlasData;
  if(sessionInfo.reviewed){
   for(const i of seen){
    const norm=s=>String(s||'').trim().toLowerCase();
    const key=r=>i===0?norm(r[4])||norm(r[0])+'|'+r[3]:norm(r[0]);
    const old=new Map(previous[i].map(r=>[key(r),r]));
    updated[i]=updated[i].map(row=>{
     const prior=old.get(key(row));if(!prior)return row;
     if(i===0){const next=row.slice();if(norm(row[1])===norm(prior[1])&&norm(row[2])===norm(prior[2]))next[9]=prior[9];next[6]=prior[6];next[7]=prior[7];next[8]=prior[8];return next}
     return [row[0],row[1],prior[2],row[3],row[4],row[5],...prior.slice(6)];
    });
   }
  }
  const bytes=encoder.encode(JSON.stringify({...sessionInfo,rows:updated,date:new Date().toISOString().slice(0,10)}));
  if(bytes.length>8388580)throw Error('The combined lists exceed 8 MB.');
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const sealed=await crypto.subtle.encrypt({name:'AES-GCM',iv},sessionKey,bytes);
  const buffer=await new Blob([iv,sealed]).arrayBuffer();
  const response=await api('save',buffer);
  if(!response.ok)throw Error('Could not save your lists. Try again online.');
  await storage('put',buffer,cacheKey()).catch(()=>{});
  window.atlasData=updated;sessionInfo={...sessionInfo,rows:updated};
  window.snapshotDate=new Date().toISOString().slice(0,10);
  element('dataSummary').textContent=updated[0].length+' connections · '+updated[1].length+' company follows';
  element('stamp').textContent=snapshotDate;
  element('csv').value='';status.textContent='Saved.';
  refreshRows();closeProfileDialog()
 }catch(e){status.textContent=e.message}
};
let sessionInfo,refreshTimer,refreshing=false;
function mergeSnapshot(original,lists){
 const rows=original.map(list=>list.slice());
 for(const [index,list] of lists.entries()){
  const norm=s=>s.trim().replace(/\s+/g,' ').toLowerCase();
  const key=r=>norm(r[0])+(index?'':'|'+r[3]);
  const seen=new Set(rows[index].map(key));
  const links=new Set(rows[index].map(r=>r[4]).filter(Boolean));
  for(const item of list){
   const fields=new Map(Object.entries(item).map(([k,v])=>[k.toLowerCase().replace(/[^a-z]/g,''),String(v??'').trim()]));
   const get=(...names)=>names.map(n=>fields.get(n)).find(Boolean)||'';
   const date=get(...(index?['followedon','followeddate','followdate']:['connectedon','connectiondate','connecteddate']));
   const name=index?get('organization','organizationname','company','companyname'):[get('firstname'),get('lastname')].join(' ').trim();
   if(!date||!name)throw Error('Missing fields');
   const iso=dateISO(date);
   const c=index?name:get('company','companyname'),role=get('position','title');
   const url=get('url','profileurl');
   const topics=infer(c);
   const row=index?[name,name,'Company keyword',iso,'','',topics.length?topics:['Needs review'],'',false]:
    [name,c,role,iso,/^https:\/\/www\.linkedin\.com\/in\//i.test(url)?url:'',get('emailaddress'),0,0,'',[Object.fromEntries(topics.map(k=>[k,'Employer keyword'])),infer(role),false,false,false]];
   if(seen.has(key(row))||row[4]&&links.has(row[4]))continue;
   seen.add(key(row));if(row[4])links.add(row[4]);rows[index].push(row)
  }
 }
 return rows
}
async function checkLink(){
 try{
  const result=await api('linkedin/status');
  if(!result.ok)return;
  const connected=(await result.text())==='connected';
  element('linkAccount').hidden=false;
  element('disconnect').hidden=!connected;
  element('syncStatus').textContent=connected?'LinkedIn connected. Checking for additions…':'Connect to check for new connections and company follows while Atlas is open.';
  element('linkAccount').textContent=connected?'Check now':'Connect LinkedIn';
  element('linkAccount').onclick=async()=>{
   if(connected)return refreshLinkedIn();
   const r=await api('linkedin/connect');
   if(r.ok)location.assign(await r.text())
  };
  element('disconnect').onclick=async()=>{
   if(!confirm('Stop LinkedIn updates and remove the saved authorization? Existing records will remain.'))return;
   if((await api('linkedin/disconnect')).ok){clearInterval(refreshTimer);checkLink()}
  };
  if(connected){
   refreshTimer=setInterval(()=>{if(!document.hidden)refreshLinkedIn()},3600000);
   await refreshLinkedIn()
  }
 }catch{}
}
async function refreshLinkedIn(){
 if(refreshing)return;
 refreshing=true;
 const status=element('syncStatus');
 try{
  const r=await api('linkedin/refresh');
  if(!r.ok)throw Error();
  const lists=await r.json();
  const current=await api('snapshot');
  if(!current.ok)throw Error();
  let base={rows:[[],[]]};
  if(current.status===200){
   const buffer=await current.arrayBuffer();
   base=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:buffer.slice(0,12)},sessionKey,buffer.slice(12))));
  }
  const rows=mergeSnapshot(base.rows,lists);
  const added=rows.reduce((n,list,i)=>n+list.length-base.rows[i].length,0);
  if(added){
   const iv=crypto.getRandomValues(new Uint8Array(12));
   const date=new Date().toISOString().slice(0,10);
   const bytes=encoder.encode(JSON.stringify({...base,rows,date}));
   const sealed=await crypto.subtle.encrypt({name:'AES-GCM',iv},sessionKey,bytes);
   const buffer=await new Blob([iv,sealed]).arrayBuffer();
   if(!(await api('save',buffer)).ok)throw Error();
   await storage('put',buffer,cacheKey()).catch(()=>{});
   sessionInfo={...base,rows,date};window.atlasData=rows;window.snapshotDate=date;
   element('stamp').textContent=date;refreshRows();
   element('dataSummary').textContent=date+' · '+rows[0].length+' connections · '+rows[1].length+' follows'
  }
  status.textContent='Last checked '+new Date().toLocaleString()+' · '+added+' additions. Checks hourly while open.'
 }catch{status.textContent='Could not refresh from LinkedIn. Your saved records are unchanged. Try again later or reconnect.'}
 finally{refreshing=false}
}

if(!pendingInvite){
 storage('get','remembered-session').then(saved=>{
  if(!saved||!saved.account||!saved.token||!saved.key)return;
  account=saved.account;sessionToken=saved.token;sessionKey=saved.key;sessionKdf=saved.kdf||'legacy';
  return authenticate(true);
 }).catch(()=>{});
}

// Rotation uses the current online snapshot and commits new data and verifier together.
element('generatePassword').onclick=()=>{
 const value=btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(18)))).replaceAll('/','_').replaceAll('+','-');
 element('replacementPassword').value=value;element('confirmPassword').value=value;
 element('passwordSaved').checked=false;element('passwordStatus').textContent='';
};
element('showReplacement').onclick=()=>{
 const visible=element('replacementPassword').type==='password';
 element('replacementPassword').type=visible?'text':'password';
 element('showReplacement').setAttribute('aria-pressed',String(visible));
 element('showReplacement').textContent=visible?'Hide password':'Show password';
};
element('replacementPassword').oninput=()=>{element('passwordSaved').checked=false};
element('passwordChange').onsubmit=async event=>{
 event.preventDefault();
 const status=element('passwordStatus'),button=element('applyPassword');
 if(button.disabled)return;
 button.disabled=true;status.textContent='Saving your new password…';
 let newToken,newKey,oldToken=sessionToken;
 try{
  const oldDerived=(await credentials(element('oldPassword').value,sessionKdf)).token;
  if(oldDerived!==sessionToken)throw Error('Current password is incorrect.');
  const password=element('replacementPassword').value;
  if(password.length<16||encoder.encode(password).length>256)throw Error('Use 16 or more characters, up to 256 bytes.');
  if(password!==element('confirmPassword').value)throw Error('The new passwords do not match.');
  const salt=crypto.getRandomValues(new Uint8Array(16));
  const nextKdf='pbkdf2-sha256-600000:'+Array.from(salt,x=>x.toString(16).padStart(2,'0')).join('');
  const next=await credentials(password,nextKdf);newToken=next.token;newKey=next.key;
  if(newToken===oldToken)throw Error('Generate a different password.');
  const response=await api('snapshot');
  if(!response.ok)throw Error('Please reconnect and sign in again.');
  const previous=response.status===204?new ArrayBuffer(0):await response.arrayBuffer();
  const clear=previous.byteLength?await crypto.subtle.decrypt({name:'AES-GCM',iv:previous.slice(0,12)},sessionKey,previous.slice(12)):encoder.encode(JSON.stringify({rows:[[],[]]}));
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv},newKey,clear);
  const prefix=new Uint8Array(4);new DataView(prefix.buffer).setUint32(0,previous.byteLength);
  const updated=await new Blob([iv,encrypted]).arrayBuffer();
  const response2=await api('password',new Blob([prefix,previous,updated]),{'X-Atlas-New-Key':newToken,'X-Atlas-Kdf':nextKdf});
  if(!response2.ok)throw Error(response2.status===409?'Your dashboard changed while saving. Please try again.':'Password change failed. Your existing password remains valid.');
  sessionToken=newToken;sessionKey=newKey;sessionKdf=nextKdf;
  await storage('put',sessionKdf,'kdf:'+account).catch(()=>{});
  await storage('put',updated,cacheKey()).catch(()=>{});
  try{await storage('put',{account,token:newToken,key:newKey,kdf:sessionKdf},'remembered-session')}
  catch{await storage('delete','remembered-session').catch(()=>{});}
  element('oldPassword').value='';element('replacementPassword').value='';element('confirmPassword').value='';element('passwordSaved').checked=false;
  status.textContent='Password changed. Keep the new password saved; you will need it on your other devices.';
 }catch(error){
  if(error instanceof TypeError){status.textContent='Connection interrupted. Your change may have completed. Save your new password and try signing in with it before trying the old one.';}
  else status.textContent=error.message||'Could not change your password.';
 }finally{button.disabled=false}
};
