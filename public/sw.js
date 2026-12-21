const CACHE='atlas-shell-v2';
const assets=['/','/start.js','/dashboard.js','/manifest.webmanifest','/icon-180.png','/icon-192.png','/icon-512.png'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(assets).then(()=>self.skipWaiting()))));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const name of await caches.keys())if(name.startsWith('atlas-shell-')&&name!==CACHE)await caches.delete(name);
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method==='GET'&&url.origin===self.location.origin&&assets.includes(url.pathname)){
    event.respondWith(caches.match(url.pathname).then(hit=>hit||fetch(event.request)));
  }
});
