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
async function loadSnapshot(buffer,save){
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256',buffer));
  if(Array.from(digest,x=>x.toString(16).padStart(2,'0')).join('')!=='c6afecba25e3245e103e442d8894cf2f34eca74dcdf37d1d603e1e6545882873'){
    showNotice('This file does not match this edition of Atlas. Choose the original Atlas-private.json.');
    return;
  }
  const {rows,details} = JSON.parse(new TextDecoder().decode(buffer));
  if(save) await storage('put',buffer,'snapshot');
  for(const [key,value] of Object.entries(details)){
    (key==='footer'?document.querySelector('footer'):element(key)).innerHTML=value;
  }
  window.atlasData=rows;
  element('welcome').hidden=true;
  element('app').hidden=false;
  const script=document.createElement('script');
  script.src='/dashboard.js';
  script.onerror=()=>{element('welcome').hidden=false; element('app').hidden=true;showNotice('Reconnect and reload Atlas to finish setup.')};
  document.body.append(script);
}
element('file').onchange=async event=>{
  const file=event.target.files[0];
  if(!file)return;
  try {await loadSnapshot(await file.arrayBuffer(),true)}
  catch {showNotice('Could not save your file. Check available device storage and try again.')}
  finally {event.target.value=''}
};
element('forget').onclick=async()=>{
  if(confirm('Remove the saved network from this app? You’ll need the original file to import it again.')){
    await storage('delete','snapshot');
    location.reload();
  }
};
storage('get','snapshot').then(bytes=>bytes&&loadSnapshot(bytes,false)).catch(()=>showNotice('Local storage unavailable. Try opening Atlas outside private browsing.'));
