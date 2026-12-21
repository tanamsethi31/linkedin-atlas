const CACHE='atlas-shell-v12';
const assets=['/','/start.js','/motion.js','/dashboard.js','/manifest.webmanifest','/icon-180.png','/icon-192.png','/icon-512.png'];
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const shell=await caches.open(CACHE);
  await shell.addAll(assets.map(path=>new Request(path,{cache:'reload'})));
  // Reject mixed releases while the edge is updating.
  for(const [path,marker] of [['/','Reset all directory filters'],['/start.js','applyReviewedSnapshot'],['/dashboard.js',"classList.toggle('companies'"]]){
    const response=await shell.match(path);
    if(!response||!(await response.text()).includes(marker)){
      await caches.delete(CACHE);
      throw new Error('Shell release mismatch');
    }
  }
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const name of await caches.keys())if(name.startsWith('atlas-shell-')&&name!==CACHE)await caches.delete(name);
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method==='GET'&&url.origin===self.location.origin&&assets.includes(url.pathname)){
    event.respondWith(caches.open(CACHE).then(shell=>shell.match(url.pathname)).then(hit=>hit||fetch(event.request)));
  }
});
