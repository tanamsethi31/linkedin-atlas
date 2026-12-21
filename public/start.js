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

form.onsubmit=async event=>{
  event.preventDefault();
  const submit=element('submit');
  if(submit.disabled)return;
  submit.disabled=true;
  showNotice('Opening your network…');
  try{
    if(element('username').value.trim().toLowerCase()!=='atlas')throw Error('credentials');
    const material=await crypto.subtle.importKey('raw',encoder.encode(element('password').value.trim()),'HKDF',false,['deriveBits']);
    const token=btoa(String.fromCharCode(...new Uint8Array(await keyFor(material,'login'))));
    const key=await crypto.subtle.importKey('raw',await keyFor(material,'snapshot'),'AES-GCM',false,['decrypt']);
    let buffer,online=false;
    try{
      const response=await fetch('/api/snapshot',{method:'POST',headers:{Authorization:'Bearer '+token},cache:'no-store',redirect:'error'});
      if(response.status===401)throw Error('credentials');
      if(!response.ok)throw Error('service');
      buffer=await response.arrayBuffer();
      online=true;
    }catch(error){
      if(error.message==='credentials')throw error;
      buffer=await storage('get','sealed-v2').catch(()=>null);
      if(!buffer)throw Error('offline');
    }
    const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:buffer.slice(0,12)},key,buffer.slice(12));
    const {rows,details}=JSON.parse(new TextDecoder().decode(clear));
    if(online)await storage('put',buffer,'sealed-v2').catch(()=>{});
    for(const [id,value] of Object.entries(details)){
      (id==='footer'?document.querySelector('footer'):element(id)).innerHTML=value;
    }
    window.atlasData=rows;
    element('password').value='';
    element('welcome').hidden=true;
    element('app').hidden=false;
    const script=document.createElement('script');
    script.src='/dashboard.js';
    script.onerror=()=>{element('welcome').hidden=false;element('app').hidden=true;showNotice('Reconnect and reload to finish signing in.')};
    document.body.append(script);
  }catch(error){
    showNotice(error.message==='credentials'||error.name==='OperationError'?'Check your username and password.':'Reconnect to the internet and try again.');
  }finally{submit.disabled=false}
};
element('logout').onclick=async()=>{
  element('app').hidden=true;
  try{await storage('delete','sealed-v2')}finally{location.replace('/')}
};
window.addEventListener('pageshow',event=>{if(event.persisted&&!element('app').hidden) location.reload()});
