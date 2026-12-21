import vault from './vault.generated.js';
const headers = {
  'Cache-Control':'private, no-store',
  'X-Content-Type-Options':'nosniff',
  'Content-Type':'application/octet-stream',
  'Cross-Origin-Resource-Policy':'same-origin'
};
export default {
  async fetch(request) {
    const url = new URL(request.url);
    if(url.pathname !== '/api/snapshot') return new Response(null,{status:404,headers});
    if(request.method!=='POST' || request.headers.get('Origin')!==url.origin)
      return new Response(null,{status:403,headers});
    const token = request.headers.get('Authorization')?.match(/^Bearer ([A-Za-z0-9+/]{43}=)$/)?.[1];
    if(token){
      const bytes=Uint8Array.from(atob(token),c=>c.charCodeAt(0));
      const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
      const expected=Uint8Array.from(vault.verifier.match(/../g),v=>parseInt(v,16));
      if(crypto.subtle.timingSafeEqual(digest,expected)){
        return new Response(Uint8Array.from(atob(vault.blob),c=>c.charCodeAt(0)),{headers});
      }
    }
    return new Response(null,{status:401,headers});
  }
};
