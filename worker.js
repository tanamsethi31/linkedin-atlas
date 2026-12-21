import { linkedIn } from './linkedin.js';
import vault from './vault.generated.js';
import reviewed from './riya-review.generated.js';
import { DurableObject } from 'cloudflare:workers';
const headers = {'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',
  'Content-Type':'application/octet-stream','Cross-Origin-Resource-Policy':'same-origin'};
const reply=(status,body=null)=>new Response(body,{status,headers});
const digest=async bytes=>new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
const hex=bytes=>Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');
const same=(bytes,hash)=>crypto.subtle.timingSafeEqual(bytes,Uint8Array.from(hash.match(/../g),v=>parseInt(v,16)));
export class Accounts extends DurableObject {
  constructor(ctx,env){
    super(ctx,env);
    this.sql=ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS oauth (state TEXT PRIMARY KEY, user TEXT, expires INTEGER)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS links (user TEXT PRIMARY KEY, iv BLOB, box BLOB, expires INTEGER)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS invites (code TEXT PRIMARY KEY, expires INTEGER)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS users (name TEXT PRIMARY KEY, verifier TEXT)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS chunks (name TEXT, seq INTEGER, data BLOB, PRIMARY KEY(name,seq))');
    if(!this.sql.exec('PRAGMA table_info(users)').toArray().some(col=>col.name==='kdf'))this.sql.exec('ALTER TABLE users ADD COLUMN kdf TEXT');
  }
  begin(state,user){
    this.sql.exec('DELETE FROM oauth WHERE expires<=? OR user=?',Date.now(),user);
    this.sql.exec('INSERT INTO oauth VALUES (?,?,?)',state,user,Date.now()+600000);
  }
  consume(state){
    return this.sql.exec('DELETE FROM oauth WHERE state=? AND expires>? RETURNING user',state,Date.now()).toArray()[0]?.user;
  }
  storeLink(user,iv,box,expires){
    this.sql.exec('INSERT OR REPLACE INTO links VALUES (?,?,?,?)',user,iv.buffer,box,expires);
  }
  link(user){
    this.sql.exec('DELETE FROM links WHERE expires<=?',Date.now());
    return this.sql.exec('SELECT iv,box FROM links WHERE user=?',user).toArray()[0];
  }
  unlink(user){
    this.sql.exec('DELETE FROM links WHERE user=?',user);
    this.sql.exec('DELETE FROM oauth WHERE user=?',user);
  }
  valid(name,proof,fallback){
    const row=this.sql.exec('SELECT verifier FROM users WHERE name=?',name).toArray()[0];
    return row? same(proof,row.verifier) : name==='atlas'&&same(proof,fallback);
  }
  kdf(name){
    const row=this.sql.exec('SELECT kdf FROM users WHERE name=?',name).toArray()[0];
    return row?.kdf??'legacy';
  }
  rotate(name,proof,fallback,expected,replacement,newVerifier,initial,kdf){
    return this.ctx.storage.transactionSync(()=>{
      if(!this.valid(name,proof,fallback))return 401;
      const parts=this.sql.exec('SELECT data FROM chunks WHERE name=? ORDER BY seq',name).toArray();
      const total=parts.reduce((n,p)=>n+p.data.byteLength,0);
      if(parts.length){
        if(total!==expected.byteLength)return 409;
        let at=0;const old=new Uint8Array(expected);
        for(const part of parts){for(const byte of new Uint8Array(part.data))if(old[at++]!==byte)return 409;}
      }else if(name==='atlas'){
        const a=new Uint8Array(expected),b=new Uint8Array(initial);
        if(a.length!==b.length||a.some((x,i)=>x!==b[i]))return 409;
      }else if(expected.byteLength!==0)return 409;
      this.sql.exec('DELETE FROM chunks WHERE name=?',name);
      for(let i=0;i<replacement.byteLength;i+=262144)this.sql.exec('INSERT INTO chunks VALUES (?,?,?)',name,i,replacement.slice(i,i+262144));
      this.sql.exec('INSERT INTO users(name,verifier,kdf) VALUES (?,?,?) ON CONFLICT(name) DO UPDATE SET verifier=excluded.verifier,kdf=excluded.kdf',name,newVerifier,kdf);
      return 204;
    });
  }
  invite(code){
    this.sql.exec('DELETE FROM invites WHERE expires <= ?', Date.now());
    this.sql.exec('INSERT INTO invites VALUES (?,?)',code,Date.now()+86400000);
  }
  register(code,name,hash){
    return this.ctx.storage.transactionSync(()=>{
      if(!this.sql.exec('SELECT 1 FROM invites WHERE code=? AND expires>?',code,Date.now()).toArray().length)return 403;
      if(this.sql.exec('SELECT 1 FROM users WHERE name=?',name).toArray().length)return 409;
      this.sql.exec('INSERT INTO users(name,verifier) VALUES (?,?)',name,hash);
      this.sql.exec('DELETE FROM invites WHERE code=?',code);
      return 201;
    });
  }
  access(name,proof,update,fallback){
    if(!this.valid(name,proof,fallback))return reply(401);
    if(update){
      this.ctx.storage.transactionSync(()=>{
        this.sql.exec('DELETE FROM chunks WHERE name=?',name);
        for(let i=0;i<update.byteLength;i+=262144)
          this.sql.exec('INSERT INTO chunks VALUES (?,?,?)',name,i,update.slice(i,i+262144));
      });
      return reply(204);
    }
    const parts=this.sql.exec('SELECT data FROM chunks WHERE name=? ORDER BY seq',name).toArray();
    return parts.length?reply(200,new Blob(parts.map(p=>p.data))):reply(204);
  }
}
export default {
  async fetch(request,env){
    const url=new URL(request.url);
    const action=url.pathname;
    if(action==='/-'&&request.method==='GET')return Response.redirect(url.origin+'/',302);
    if(action==='/api/kdf'){
      if(request.method!=='POST'||request.headers.get('Origin')!==url.origin)return reply(403);
      const name=request.headers.get('X-Atlas-User')||'';
      if(!/^[a-z0-9_-]{3,30}$/.test(name))return reply(400);
      const kdf=await env.ACCOUNTS.getByName('private-v1').kdf(name);
      return new Response(kdf,{headers:{...headers,'Content-Type':'text/plain'}});
    }
    const op=action.match(/^\/api\/linkedin\/(status|connect|refresh|disconnect|callback)$/)?.[1];
    if(op==='callback'&&request.method==='GET')return linkedIn(request,env,env.ACCOUNTS.getByName('private-v1'),null,op);
    if(!op&&!['/api/snapshot','/api/invite','/api/register','/api/save','/api/password','/api/reviewed-snapshot','/api/save-reviewed'].includes(action))return reply(404);
    if(request.method!=='POST'||request.headers.get('Origin')!==url.origin)return reply(403);
    const token=request.headers.get('Authorization')?.match(/^Bearer ([A-Za-z0-9+/]{43}=)$/)?.[1];
    if(!token)return reply(401);
    const proof=await digest(Uint8Array.from(atob(token),c=>c.charCodeAt(0)));
    const account=request.headers.get('X-Atlas-User')??'atlas';
    if(!/^[a-z0-9_-]{3,30}$/.test(account))return reply(401);
    const accounts=env.ACCOUNTS.getByName('private-v1');
    if(op){
      if(op==='callback'||!(await accounts.valid(account,proof,vault.verifier)))return reply(401);
      return linkedIn(request,env,accounts,account,op);
    }
    if(action==='/api/save-reviewed'){
      if(account!=='riya'||!await accounts.valid(account,proof,vault.verifier))return reply(403);
      const size=Number(request.headers.get('Content-Length'));
      if(!Number.isInteger(size)||size<32||size>16777220)return reply(413);
      const data=await request.arrayBuffer();
      if(data.byteLength!==size)return reply(400);
      const oldLength=new DataView(data).getUint32(0);
      if(oldLength>8388608||4+oldLength+28>size||size-4-oldLength>8388608)return reply(400);
      const kdf=await accounts.kdf(account);
      return reply(await accounts.rotate(account,proof,vault.verifier,data.slice(4,4+oldLength),data.slice(4+oldLength),hex(proof),new ArrayBuffer(0),kdf));
    }
    if(action==='/api/reviewed-snapshot'){
      if(account!=='riya'||!await accounts.valid(account,proof,vault.verifier))return reply(403);
      if(!env.RIYA_REVIEW_KEY)return reply(503);
      const bytes=Uint8Array.from(atob(reviewed),c=>c.charCodeAt(0));
      const key=await crypto.subtle.importKey('raw',Uint8Array.from(atob(env.RIYA_REVIEW_KEY),c=>c.charCodeAt(0)),'AES-GCM',false,['decrypt']);
      const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12)},key,bytes.slice(12));
      return new Response(clear,{headers:{...headers,'Content-Type':'application/json'}});
    }
    if(account==='atlas'){
      if(!await accounts.valid(account,proof,vault.verifier))return reply(401);
      if(action==='/api/invite'){
        const code=hex(crypto.getRandomValues(new Uint8Array(24)));
        await accounts.invite(hex(await digest(new TextEncoder().encode(code))));
        return reply(200,code);
      }
      if(action==='/api/snapshot'){
        const current=await accounts.access(account,proof,null,vault.verifier);
        if(current.status===200)return current;
        return reply(200,Uint8Array.from(atob(vault.blob),c=>c.charCodeAt(0)));
      }
      if(action!=='/api/password'&&(action!=='/api/save'||!env.LINKEDIN_ID))return reply(403);
    }
    if(action==='/api/register'){
      const code=request.headers.get('X-Invite')||'';
      if(!/^[a-f0-9]{48}$/.test(code))return reply(403);
      return reply(await accounts.register(hex(await digest(new TextEncoder().encode(code))),account,hex(proof)));
    }
    if(action==='/api/snapshot')return accounts.access(account,proof,null,vault.verifier);
    if(action==='/api/password'){
      const kdf=request.headers.get('X-Atlas-Kdf')||'legacy';
      if(kdf!=='legacy'&&!/^pbkdf2-sha256-600000:[a-f0-9]{32}$/.test(kdf))return reply(400);
      const newToken=request.headers.get('X-Atlas-New-Key');
      if(!/^[A-Za-z0-9+/]{43}=$/.test(newToken||''))return reply(400);
      const size=Number(request.headers.get('Content-Length'));
      if(!Number.isInteger(size)||size<4+28||size>16777220)return reply(413);
      const data=await request.arrayBuffer();
      if(data.byteLength!==size)return reply(400);
      const oldLength=new DataView(data).getUint32(0);
      if(oldLength>8388608||4+oldLength+28>size||size-4-oldLength>8388608)return reply(400);
      const expected=data.slice(4,4+oldLength), next=data.slice(4+oldLength);
      const initial=account==='atlas'?Uint8Array.from(atob(vault.blob),c=>c.charCodeAt(0)).buffer:new ArrayBuffer(0);
      const newProof=await digest(Uint8Array.from(atob(newToken),c=>c.charCodeAt(0)));
      return reply(await accounts.rotate(account,proof,vault.verifier,expected,next,hex(newProof),initial,kdf));
    }
    if(action!=='/api/save')return reply(403);
    const size=Number(request.headers.get('Content-Length'));
    if(size<28||size>8388608)return reply(413);
    const update=await request.arrayBuffer();
    if(update.byteLength!==size)return reply(400);
    return accounts.access(account,proof,update,vault.verifier);
  }
};
