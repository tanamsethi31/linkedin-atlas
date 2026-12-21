import { linkedIn } from './linkedin.js';
import vault from './vault.generated.js';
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
  valid(name,proof){
    const row=this.sql.exec('SELECT verifier FROM users WHERE name=?',name).toArray()[0];
    return !!row&&same(proof,row.verifier);
  }
  invite(code){
    this.sql.exec('DELETE FROM invites WHERE expires <= ?', Date.now());
    this.sql.exec('INSERT INTO invites VALUES (?,?)',code,Date.now()+86400000);
  }
  register(code,name,hash){
    return this.ctx.storage.transactionSync(()=>{
      if(!this.sql.exec('SELECT 1 FROM invites WHERE code=? AND expires>?',code,Date.now()).toArray().length)return 403;
      if(this.sql.exec('SELECT 1 FROM users WHERE name=?',name).toArray().length)return 409;
      this.sql.exec('INSERT INTO users VALUES (?,?)',name,hash);
      this.sql.exec('DELETE FROM invites WHERE code=?',code);
      return 201;
    });
  }
  access(name,proof,update){
    if(name!=='atlas'&&!this.valid(name,proof))return reply(401);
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
    const op=action.match(/^\/api\/linkedin\/(status|connect|refresh|disconnect|callback)$/)?.[1];
    if(op==='callback'&&request.method==='GET')return linkedIn(request,env,env.ACCOUNTS.getByName('private-v1'),null,op);
    if(!op&&!['/api/snapshot','/api/invite','/api/register','/api/save'].includes(action))return reply(404);
    if(request.method!=='POST'||request.headers.get('Origin')!==url.origin)return reply(403);
    const token=request.headers.get('Authorization')?.match(/^Bearer ([A-Za-z0-9+/]{43}=)$/)?.[1];
    if(!token)return reply(401);
    const proof=await digest(Uint8Array.from(atob(token),c=>c.charCodeAt(0)));
    const account=request.headers.get('X-Atlas-User')??'atlas';
    if(!/^[a-z0-9_-]{3,30}$/.test(account))return reply(401);
    const accounts=env.ACCOUNTS.getByName('private-v1');
    if(op){
      if(op==='callback'||!(account==='atlas'?same(proof,vault.verifier):await accounts.valid(account,proof)))return reply(401);
      return linkedIn(request,env,accounts,account,op);
    }
    if(account==='atlas'){
      if(!same(proof,vault.verifier))return reply(401);
      if(action==='/api/invite'){
        const code=hex(crypto.getRandomValues(new Uint8Array(24)));
        await accounts.invite(hex(await digest(new TextEncoder().encode(code))));
        return reply(200,code);
      }
      if(action==='/api/snapshot'){
        const current=await accounts.access(account,proof,null);
        if(current.status===200)return current;
        return reply(200,Uint8Array.from(atob(vault.blob),c=>c.charCodeAt(0)));
      }
      if(action!=='/api/save'||!env.LINKEDIN_ID)return reply(403);
    }
    if(action==='/api/register'){
      const code=request.headers.get('X-Invite')||'';
      if(!/^[a-f0-9]{48}$/.test(code))return reply(403);
      return reply(await accounts.register(hex(await digest(new TextEncoder().encode(code))),account,hex(proof)));
    }
    if(action==='/api/snapshot')return accounts.access(account,proof,null);
    if(action!=='/api/save')return reply(403);
    const size=Number(request.headers.get('Content-Length'));
    if(size<28||size>8388608)return reply(413);
    const update=await request.arrayBuffer();
    if(update.byteLength!==size)return reply(400);
    return accounts.access(account,proof,update);
  }
};
