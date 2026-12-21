const domains=['CONNECTIONS','COMPANY_FOLLOWS'];
export async function snapshots(token,transport=fetch){
 const lists=[];
 for(const domain of domains){
  const rows=[];
  let start=0;
  for(let page=0;page<20;page++){
   const url=new URL('https://api.linkedin.com/rest/memberSnapshotData');
   url.search=new URLSearchParams({q:'criteria',domain,start:String(start)});
   const response=await transport(url,{redirect:'error',headers:{Authorization:'Bearer '+token,'Linkedin-Version':'202312','Content-Type':'application/json'}});
   if(!response.ok){
    if(page>0&&/No data found for this memberId/i.test(await response.text()))break;
    throw Error('Snapshot not ready');
   }
   const result=await response.json();
   if(result.elements?.[0]?.snapshotDomain!==domain)throw Error('Incorrect domain');
   const part=result.elements[0].snapshotData;
   if(!Array.isArray(part))throw Error('Unexpected shape');
   rows.push(...part);
   const next=result.paging?.links?.find(x=>x.rel==='next');
   if(!next)break;
   const offset=Number(new URL(next.href,url).searchParams.get('start'));
   if(!Number.isSafeInteger(offset)||offset<=start||page===19)throw Error('Incomplete snapshot');
   start=offset;
  }
  lists.push(rows);
 }
 return lists;
}

const callback='https://linkedin-atlas.networkatlas.workers.dev/api/linkedin/callback';
const headers={'Cache-Control':'no-store','Referrer-Policy':'no-referrer'};
const hash=async text=>new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)));
const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
const random=()=>hex(crypto.getRandomValues(new Uint8Array(24)));
export async function linkedIn(req,env,store,user,action){
 const response=(status,body='')=>new Response(body,{status,headers});
 if(!env.LINKEDIN_ID||!env.LINKEDIN_SECRET||!env.LINKEDIN_STORAGE_KEY)return response(503);
 const key=await crypto.subtle.importKey('raw',await hash(env.LINKEDIN_STORAGE_KEY),'AES-GCM',false,['encrypt','decrypt']);
 if(action==='connect'){
  const state=random(),browser=random();
  await store.begin(hex(await hash(state+browser)),user);
  const query=new URLSearchParams({response_type:'code',client_id:env.LINKEDIN_ID,redirect_uri:callback,state,scope:'r_dma_portability_3rd_party'});
  return new Response('https://www.linkedin.com/oauth/v2/authorization?'+query,{headers:{...headers,'Set-Cookie':'__Host-atlas-oauth='+browser+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600'}});
 }
 if(action==='callback'){
  const query=new URL(req.url).searchParams;
  const browser=req.headers.get('Cookie')?.match(/(?:^|; *)__Host-atlas-oauth=([a-f0-9]{48})(?:;|$)/)?.[1];
  if(!browser||!query.has('state')||!query.has('code'))return response(400,'Authorization cancelled. Return to Atlas.');
  const name=await store.consume(hex(await hash(query.get('state')+browser)));
  if(!name)return response(403,'Session expired. Return to Atlas.');
  const r=await fetch('https://www.linkedin.com/oauth/v2/accessToken',{method:'POST',redirect:'error',body:new URLSearchParams({grant_type:'authorization_code',code:query.get('code'),redirect_uri:callback,client_id:env.LINKEDIN_ID,client_secret:env.LINKEDIN_SECRET})});
  if(!r.ok)return response(400,'LinkedIn could not authorize access.');
  const data=await r.json();
  if(!data.access_token||!data.expires_in)return response(502);
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const box=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode(name)},key,new TextEncoder().encode(data.access_token));
  await store.storeLink(name,iv,box,Date.now()+1000*data.expires_in);
  return new Response(null,{status:303,headers:{...headers,Location:'/', 'Set-Cookie':'__Host-atlas-oauth=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0'}});
 }
 if(action==='disconnect'){await store.unlink(user);return response(200)}
 const link=await store.link(user);
 if(action==='status')return response(200,link?'connected':'available');
 if(action!=='refresh'||!link)return response(409);
 try{
  const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:link.iv,additionalData:new TextEncoder().encode(user)},key,link.box);
  return response(200,JSON.stringify(await snapshots(new TextDecoder().decode(raw))));
 }catch{return response(502)}
}
