
let [people,firms]=window.atlasData,$=id=>document.getElementById(id),lower=s=>s.toLowerCase(),num=n=>n.toLocaleString('en-US'),esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'),date=s=>new Date(s+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});
const companyKey=name=>{const key=lower(name.trim());return Object.hasOwn(sessionInfo.employerAliases||{},key)?sessionInfo.employerAliases[key]:key};
const counts=new Map,names=new Map,followed=new Set(firms.map(r=>companyKey(r[1])));
for(const [,name] of people)if(name){const key=companyKey(name);counts.set(key,(counts.get(key)||0)+1);if(!names.has(key))names.set(key,name)}
for(const [,name] of firms)if(counts.has(companyKey(name)))names.set(companyKey(name),name);
const hits=r=>counts.get(companyKey(r[1]))||0,match=r=>followed.has(companyKey(r[1]));
let art='<g transform="rotate(-23 270 148)" stroke="#82ddc3" fill="none" stroke-opacity=".23" stroke-width=".8">';
for(let i=1;i<=12;i++)art+='<ellipse cx="270" cy="148" rx="'+(166*Math.sin(i*Math.PI/24))+'" ry="166"/>';
for(let i=-150;i<=150;i+=25)art+='<ellipse cx="270" cy="'+(148+i)+'" rx="'+Math.sqrt(166**2-i*i)+'" ry="12"/>';
$('art').innerHTML=art+'</g><g stroke="#93e9cc" fill="none"><path d="M32 209 Q188 -66 400 112 M130 176 Q230 24 462 54 M97 92Q282 209 421 22" stroke-dasharray="4 5"/><path d="M8 175Q145 223 335 67" stroke-width="2"/></g><g fill="#b5f6d6">'+[[130,176],[400,112],[97,92],[421,22],[220,142]].map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="4" stroke="#a5efcf33" stroke-width="11"/>').join('')+'<path transform="translate(335 67) rotate(51)" d="M0 -31 Q5 -31 4 -7 L29 9V14L4 7 3 23 11 29V32L0 29 -11 32V29L-3 23 -4 7 -29 14V9L-4 -7Q-5 -31 0 -31"/></g>';

let mode=0,data=people,tag='',period='',company='',page=0,results=[];
const opts=a=>a.map(x=>'<option>'+x+'</option>').join('');
$('year').innerHTML+=opts([2026,2025,2024,2023,2022,2021]);
let firmTopics=Object.fromEntries(['Aviation','Aviation practice','Finance','Data & AI','Advisory','Technology',...[...new Set(firms.flatMap(r=>r[6]))].filter(k=>!['Aviation','Aviation practice','Finance','Data & AI','Advisory','Technology','Needs review'].includes(k)).sort(),'Needs review'].map(k=>[k,null]));
function companyInfo(r){
 return '<td><div class=industry>'+r[6].map(k=>'<button class=sector onclick="drill(0,decodeURIComponent(this.dataset.cat))" data-cat="'+encodeURIComponent(k)+'">'+esc(k)+'</button>').join('')+'</div><div class=evidence>'+esc(r[2])+'</div>'+(r[7]?'<a class=ref href="'+esc(r[7])+'" target="_blank" rel="noopener noreferrer">Source <svg class="out" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 13 13 3M4 3h9v9"/></svg></a>':'')+(r[8]?'<small class=ref>New aviation match</small>':'')+'</td>'
}
function firmView(i){reset();$('firmFilter').selectedIndex=i;apply();jump()}
function firmOK(r){return (!tag||tagged(r,tag))&&[true,r[8],!!r[7],r[6].includes('Needs review'),r[6].includes('Aviation')||r[6].includes('Aviation practice')][$('firmFilter').selectedIndex]}
const sectors=[...new Set(people.flatMap(r=>[...Object.keys(r[9][0]),...r[9][1]]))].sort((a,b)=>a.localeCompare(b));
const mainTopics=['Aviation','Finance','Data & AI','Advisory','Technology','EY','Trinity'];
let indexTopics=Object.fromEntries([...mainTopics,...sectors.filter(k=>!mainTopics.includes(k))].map(k=>[k,null]));
let topics=indexTopics;
function tagged(r,k,source=0){
 if(mode)return r[6].includes(k);
 let [em,job]=r[9];
 return (source!==2&&(k?Object.hasOwn(em,k):!!Object.keys(em).length))||(source!==1&&(k?job.includes(k):!!job.length));
}
function basisOK(r){
 if(mode)return true;
 let b=$('basis').selectedIndex;
 if(b===3)return r[9][3];
 if(b===4)return r[9][2];
 if(b===5)return !tagged(r,'');
 return !b&&!tag||tagged(r,tag,b)
}
function evidence(r){
 const [em,job,maybe,added,original,source,note]=r[9];
 let lines=Object.entries(em).map(([k,v])=>'<div><b>'+esc(k)+'</b> · '+esc(v)+'</div>').join('');
 const role=job.length?'<div>Role · '+esc(job.join(' / '))+'</div>':'';
 return '<div class=evidence>'+(lines||role?'':'<small>Unclassified</small>')+lines+role+(note?'<div>'+esc(note)+'</div>':'')+(source&&source.startsWith('https://')?'<a class=ref href="'+esc(source)+'" target="_blank" rel="noopener noreferrer">Source <svg class="out" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 13 13 3M4 3h9v9"/></svg></a>':'')+(added?'<small>New aviation match</small>':'')+(maybe?'<small>Possible aviation · unconfirmed</small>':'')+'</div>'
}
const two=r=>!!(r[6]&&r[7]),cold=r=>two(r)&&r[8]<new Date(new Date((sessionInfo.messageDate||snapshotDate||'2026-12-19')+'T12:00:00Z').getTime()-180*86400000).toISOString().slice(0,10),pct=(a,b)=>b?(100*a/b).toFixed(1)+'%':'—';
const reach=new Map;
for(let r of people)if(r[1]&&two(r))reach.set(companyKey(r[1]),(reach.get(companyKey(r[1]))||0)+1);
const depth=r=>reach.get(companyKey(r[1]))||0;
const segments=[
 [['Two-way',two],['Sent only',r=>r[6]&&!r[7]],['Received only',r=>r[7]&&!r[6]],['No match',r=>!r[8]],['Two-way · over 180 days',cold],['Any messages',r=>r[8]]],
 [['5+ people',r=>hits(r)>=5],['2–4 people',r=>hits(r)>=2&&hits(r)<5],['1 person',r=>hits(r)===1],['No match',r=>!hits(r)],['Two-way contact',depth],['Connections, no two-way',r=>hits(r)&&!depth(r)]]
];
function drill(i,t='',month=''){reset();tag=t;period=month;$('segment').selectedIndex=i;apply();jump()}
function insights(){
 const seg=segments[mode],colors=['#115c52','#2a9882','#88ccac','#dce9e5'],vals=seg.slice(0,4).map(s=>data.filter(s[1]).length),n=data.length;
 $('segment').innerHTML=opts([mode?'All network sizes':'All conversations',...seg.map(s=>s[0])]);
 let offset=0;
 const arcs=vals.map((v,i)=>{let a=n?100*v/n:0,z='<circle style="cursor:pointer" onclick="drill('+(i+1)+')" cx="80" cy="80" r="67" fill="none" stroke="'+colors[i]+'" stroke-width="16" pathLength="100" stroke-dasharray="'+a+' 100" stroke-dashoffset="-'+offset+'" transform="rotate(-90 80 80)"/>';offset+=a;return z}).join('');
 $('mix').innerHTML='<h2>'+(mode?'Connections per company':'Conversation history')+'</h2><p class=sub>'+(mode?'Select a group to explore the companies.':'Select a group to see the people behind it.')+'</p><div class=ringbox><svg viewBox="0 0 160 160">'+arcs+'<g text-anchor="middle" fill="#133b38"><text x="80" y="81" font-size="26" font-weight="600">'+pct(n-vals[3],n)+'</text><text x="80" y="102" font-size="13">'+(mode?'connected':'messaged')+'</text></g></svg><div class=legend>'+vals.map((v,i)=>'<button onclick="drill('+(i+1)+')"><span class=dot style="background:'+colors[i]+'"></span>'+seg[i][0]+'<b>'+num(v)+'</b></button>').join('')+'</div></div>';
 const matchedPeople=people.filter(match).length,matchedFirms=firms.filter(hits).length;
 const overlap=$('overlapSummary');
 overlap.hidden=isGuest;
 if(!isGuest){
  const sent=people.reduce((total,row)=>total+row[6],0),received=people.reduce((total,row)=>total+row[7],0);
  const contacts=people.filter(r=>r[8]).length;
  const asOf=sessionInfo.messageDate||snapshotDate;
  overlap.innerHTML='<div class=row><h2>Network overlap</h2><span class=tiny>'+(sessionInfo.employerAliases?'Name &amp; brand matches':'Employer name matches')+'</span></div><div class=overlap-stats>'+[
   [matchedPeople,people.length,'Connections at followed companies',0,1],
   [matchedFirms,firms.length,'Followed companies with connections',1,1]
  ].map(([value,total,label,tab,filter])=>'<button class=overlap-stat onclick="overlapList('+tab+','+filter+')"><strong>'+num(value)+' <small>/ '+num(total)+'</small></strong><span>'+label+'</span><div class=meter><i style="width:'+(total?pct(value,total):'0%')+'"></i></div><small>'+pct(value,total)+' · Explore →</small></button>').join('')+'</div><p class=sub>'+num(sent+received)+' individual messages matched to '+num(contacts)+' connections · '+num(sent)+' sent · '+num(received)+' received'+(asOf?' · Archive through '+date(asOf):'')+'</p>';
 }
 let count=data.filter(seg[4][1]).length;
 $('insight').innerHTML='<strong>'+count+'</strong><span>'+(mode?'followed company records have at least one connection with two-way messages.':'connections had two-way conversations with you and no recorded messages in the last 180 days.')+'</span><button onclick="drill(5)">'+(mode?'See companies':'Review contacts')+' →</button>';
 if(!isGuest){const series=y=>Array.from({length:11},(_,i)=>data.filter(r=>r[3].startsWith(y+'-'+String(i+1).padStart(2,'0'))).length),a=series(2026),b=series(2025),sum=x=>x.reduce((s,v)=>s+v,0),max=Math.max(...a,...b,1),x=i=>40+i*53,y=v=>122-105*v/max,points=s=>s.map((v,i)=>x(i)+','+y(v)).join(' L'),months='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov'.split(' ');
 const caption='Jan–Nov 2026 compared with '+sum(b)+' in the same months of 2025';
 $('trend').innerHTML='<div class=row><h2>'+(mode?'Follow activity':'Connection activity')+'</h2><span class=tiny>Full months</span></div><div style="margin-top:8px"><b>'+sum(a)+'</b><span class=delta>'+(sum(a)>=sum(b)?'+':'')+((sum(a)/sum(b)-1)*100).toFixed(1)+'%</span> &nbsp; '+(mode?'follows':'connections')+'</div><div class=sub>'+caption+'</div><svg viewBox="0 0 590 155"><defs><linearGradient id=fade x2="0" y2="1"><stop stop-color="#65c7a6" stop-opacity=".45"/><stop offset="1" stop-color="#65c7a6" stop-opacity=".02"/></linearGradient></defs>'+[17,69,122].map((v,i)=>'<text font-size="12" text-anchor="end" fill="#627971" x="30" y="'+(v+4)+'">'+[max,Math.round(max/2),0][i]+'</text><path d="M40 '+v+'h530" stroke="#e1ebe6"/>').join('')+'<path d="M'+points(a)+' L570 122H40Z" fill="url(#fade)"/><path d="M'+points(b)+'" fill="none" stroke="#829b9b" stroke-width="2" stroke-dasharray="5 5"/><path class=line pathLength="1" d="M'+points(a)+'" fill="none" stroke="#108269" stroke-width="3"/>'+a.map((v,i)=>'<g tabindex="0" role="button" aria-label="'+months[i]+' 2026, '+v+'" style="cursor:pointer"><circle cx="'+x(i)+'" cy="'+y(v)+'" r="4" fill="#108269"/><text class="'+(i%2?'alternate':'')+'" text-anchor="middle" x="'+x(i)+'" y="148" fill="#516b65" font-size="13">'+months[i]+'</text><rect x="'+(x(i)-24)+'" width="48" height="155" fill="transparent"/></g>').join('')+'</svg><small id=readout>Solid line 2026 · Dashed line 2025 · Select a month to explore 2026</small>';
 $('trend').querySelectorAll('g').forEach((g,i)=>{g.onfocus=g.onmouseenter=()=>$('readout').textContent=months[i]+' 2026  ·  '+a[i]+'     /     '+months[i]+' 2025  ·  '+b[i]+'     /     Change '+(a[i]-b[i]>0?'+':'')+(a[i]-b[i]);g.onclick=()=>drill(0,'','2026-'+String(i+1).padStart(2,'0'));g.onkeydown=e=>{if(e.key==='Enter')g.onclick()}});
 }else{
   const total=data.length,matched=data.filter(mode?hits:match).length;
   $('mix').innerHTML='<h2>Network overlap</h2><p style="font-size:30px">'+pct(matched,total)+'</p><p>'+matched+' '+(mode?'follows match your contacts':'people work at companies you follow')+'</p>';
   const current=Number((snapshotDate||new Date().toISOString()).slice(0,4)),month=Number((snapshotDate||new Date().toISOString()).slice(5,7));
   const months=month>1?month-1:12,year=month>1?current:current-1,previous=year-1;
   const totals=y=>Array.from({length:months},(_,i)=>data.filter(r=>r[3].startsWith(y+'-'+String(i+1).padStart(2,'0'))).length);
   const a=totals(year),b=totals(previous),sum=x=>x.reduce((n,v)=>n+v,0),max=Math.max(...a,...b,1),x=i=>40+i*(530/Math.max(1,months-1)),y=v=>122-105*v/max,points=arr=>arr.map((v,i)=>x(i)+','+y(v)).join(' L');
   const label=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
   $('trend').innerHTML='<div class=row><h2>'+(mode?'Follow activity':'Connection activity')+'</h2><span class=tiny>Full months</span></div><div style="margin-top:8px"><b>'+sum(a)+'</b>'+(sum(b)?'<span class=delta>'+((sum(a)/sum(b)-1)*100>=0?'+':'')+((sum(a)/sum(b)-1)*100).toFixed(1)+'%</span>':'')+' &nbsp; '+(mode?'follows':'connections')+'</div><div class=sub>Jan–'+label[months-1]+' '+year+' compared with '+sum(b)+' in the same months of '+previous+'</div><svg viewBox="0 0 590 155">'+[17,69,122].map(v=>'<path d="M40 '+v+'h530" stroke="#e1ebe6"/>').join('')+'<path d="M'+points(b)+'" fill="none" stroke="#829b9b" stroke-width="2" stroke-dasharray="5 5"/><path class=line pathLength="1" d="M'+points(a)+'" fill="none" stroke="#108269" stroke-width="3"/>'+a.map((v,i)=>'<g tabindex="0" role="button" aria-label="'+label[i]+' '+year+', '+v+'"><circle cx="'+x(i)+'" cy="'+y(v)+'" r="5" fill="#108269"/><text class="'+(i%2?'alternate':'')+'" text-anchor="middle" x="'+x(i)+'" y="148" fill="#516b65" font-size="13">'+label[i]+'</text><rect x="'+(x(i)-20)+'" width="40" height="155" fill="transparent"/></g>').join('')+'</svg><small id=readout>Solid '+year+' · Dashed '+previous+' · Select a month to explore</small>';
   $('trend').querySelectorAll('g').forEach((g,i)=>{g.onfocus=g.onmouseenter=()=>$('readout').textContent=label[i]+' '+year+' · '+a[i]+' / '+previous+' · '+b[i];g.onclick=()=>drill(0,'',year+'-'+String(i+1).padStart(2,'0'));g.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();g.onclick()}}});
 }
 const labels=mode?['Topic','Follows','No match','Two-way contact','With connections']:['Topic','People','At followed companies','Two-way','Two-way share'];
 $('topics').innerHTML='<thead><tr>'+labels.map(l=>'<th>'+l+'</th>').join('')+'</tr></thead><tbody>'+Object.entries(topics).map(([k,re])=>{
 let list=data.filter(r=>tagged(r,k)),m=list.filter(mode?hits:two).length,rate=pct(m,list.length);
 return '<tr><td><button class=link onclick="drill(0,\''+k+'\')">'+k+' <svg class="out" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 13 13 3M4 3h9v9"/></svg></button></td><td>'+list.length+'</td><td><button class=link onclick="drill('+(mode?4:0)+',\''+k+'\');if(mode&&isGuest){$(\'statusFilter\').selectedIndex=2;$(\'segment\').selectedIndex=0;apply()}else if(!mode){$(\'statusFilter\').selectedIndex=1;apply()}">'+(mode?list.length-m:list.filter(match).length)+'</button></td><td><button class=link onclick="drill('+(mode?5:1)+',\''+k+'\')">'+list.filter(mode?depth:two).length+'</button></td><td>'+rate+'<div class=meter><i style="width:'+(list.length?rate:'0%')+'"></i></div></td></tr>'}).join('')+'</tbody>';
}


const compactTopics=matchMedia('(max-width:768px)');
const topicPrefs=[false,false];
function syncTopics(){$('topicPanel').open=!compactTopics.matches||topicPrefs[mode]}
$('topicPanel').addEventListener('toggle',()=>{if(compactTopics.matches)topicPrefs[mode]=$('topicPanel').open});
compactTopics.addEventListener('change',syncTopics);
const viewPicker=$('views'), directory=$('directory');
function displayView(choice,animate=false){
  directory.dataset.layout=choice;
  for(const button of viewPicker.querySelectorAll('button')){
    button.setAttribute('aria-pressed',String(choice===button.dataset.view));
  }
  if(animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
    $('body').animate([{opacity:.38,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:280,easing:'ease-out'});
  }
}
function restoreView(){
  let choice;
  try{choice=localStorage.getItem('atlas-layout-'+account+'-'+mode)}catch{}
  displayView(choice==='cards'||choice==='table'?choice:directory.clientWidth<=880?'cards':'table');
}
viewPicker.onclick=event=>{
  const button=event.target.closest('button');
  if(!button||button.dataset.view===directory.dataset.layout)return;
  displayView(button.dataset.view,true);
  try{localStorage.setItem('atlas-layout-'+account+'-'+mode,button.dataset.view)}catch{}
};

function refreshRows(){
 [people,firms]=window.atlasData;
 reach.clear();for(const r of people)if(r[1]&&two(r))reach.set(companyKey(r[1]),(reach.get(companyKey(r[1]))||0)+1);counts.clear();names.clear();followed.clear();
 for(const [,name] of firms)followed.add(companyKey(name));
 for(const [,name] of people)if(name){const k=companyKey(name);counts.set(k,(counts.get(k)||0)+1);if(!names.has(k))names.set(k,name)}
 for(const [,name] of firms)if(counts.has(companyKey(name)))names.set(companyKey(name),name);
 switchTo(people.length?0:1);
}
function switchTo(m){
 if(isGuest||sessionInfo.date){
  firmTopics=Object.fromEntries([...new Set(firms.flatMap(r=>r[6]))].sort().map(k=>[k,null]));
  indexTopics=Object.fromEntries([...new Set(people.flatMap(r=>[...Object.keys(r[9][0]),...r[9][1]]))].sort().map(k=>[k,null]));
 }
 if(isGuest){
  const empty=!(m?firms:people).length;
  $('emptyData').hidden=!empty;
  for(const node of document.querySelectorAll('#areas,#directory,#overview,.grid,#panel'))node.hidden=empty;
  $('basis').options[3].hidden=$('basis').options[4].hidden=true;
  $('segment').hidden=$('insight').hidden=true;
  $('year').innerHTML='<option value="">All years</option>'+opts([...new Set((m?firms:people).map(r=>r[3].slice(0,4)))].sort().reverse());
 }

 mode=m;document.body.classList.toggle('companies',!!m);restoreView();syncTopics();data=m?firms:people;topics=m?firmTopics:indexTopics;$('basis').hidden=!!m;$('review').hidden=!!m;$('firmFilter').hidden=!m;$('firmReview').hidden=!m;$('areas').querySelector('.scroll').scrollTop=0;
 $('areas').querySelector('.sub').textContent=m?'Select a sector to explore its companies. Aviation covers specialists. Aviation practice identifies diversified firms with a documented aviation business. Other categories can overlap.':'Employer sectors and role specialisms can overlap. Select a count to see the evidence in the directory.';
 $('areas').querySelector('h2').textContent=m?'Industry coverage':'Industries, roles & affiliations';
 document.querySelectorAll('.tabs button').forEach((b,i)=>b.classList.toggle('on',i===m));
 $('title').textContent=m?'Companies you follow':'Your professional network';
 $('stats').innerHTML=(m?[[firms.length,'Company follows'],[firms.filter(hits).length,'With connections'],[firms.filter(r=>!hits(r)).length,'No name match']]:[[people.length,'Connections'],[new Set(people.map(r=>lower(r[1].trim())).filter(Boolean)).size,'Employer names'],[people.filter(match).length,'At companies you follow']]).map(([v,k])=>'<div><strong>'+num(v)+'</strong>'+k+'</div>').join('');
 $('timeline').textContent=m?'New follows':'New connections';
 $('ranktitle').textContent=m?'Where you know the most people':'Top employers';
 $('ranknote').textContent=m?'Connections at companies you follow':'Select an employer to see your connections';
 let top=[...counts].filter(([k])=>!m||followed.has(k)).sort((a,b)=>b[1]-a[1]).slice(0,6);
 $('ranks').innerHTML=top.map(([k,n])=>'<button class=rank style="--v:'+n/top[0][1]*100+'%"><span>'+esc(names.get(k))+'</span><b>'+n+'</b></button>').join('');
 document.querySelectorAll('.rank').forEach((b,i)=>b.onclick=()=>showCompany(top[i][0]));
 $('heading').textContent=m?'Company directory':'Connection directory';
 $('contact').hidden=!!m; $('q').placeholder=m?'Company, sector or activity':'Name, employer, role or email';
 $('statusFilter').innerHTML=opts(m?['All companies','With connections','No name match']:['All connections','Company followed','Company not followed','Employer missing']);
 $('sort').innerHTML=opts(['Newest first','Oldest first','Name A–Z',m?'Most connections':'Largest employers',m?'Most two-way contacts':'Last message',...(m?[]:['Most messages'])]);
 if(isGuest){
  $('review').hidden=$('firmReview').hidden=$('firmFilter').hidden=true;
  $('areas').querySelector('.sub').textContent='Estimated from company and job keywords. Categories may overlap.';
  $('sort').options.length=4;
 }
 $('year').value='';insights();chart();reset();
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)for(let el of [$('panel'),$('title'),$('insight'),$('areas')])el.animate([{opacity:.25,transform:'translateY(8px)'},{opacity:1,transform:'none'}],{duration:420,easing:'ease-out'});
}
function showCompany(k){if(mode)switchTo(0);reset();company=k;apply();jump()}
function overlapList(tab,filter){if(mode!==tab)switchTo(tab);reset();$('statusFilter').selectedIndex=filter;apply();jump()}
function jump(){$('directory').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})}
function chart(){if(!data.length)return;
 let y=$('year').value,keys=y?Array.from({length:12},(_,i)=>y+'-'+String(i+1).padStart(2,'0')):[...new Set(data.map(r=>r[3].slice(0,4)))].sort(),values=keys.map(k=>data.filter(r=>r[3].startsWith(k)).length),max=Math.max(1,...values),best=values.indexOf(max),months='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' '),svg=$('chart'),w=svg.clientWidth,h=svg.clientHeight,step=w/keys.length,bw=Math.min(56,step*.63);
 $('peak').textContent='Peak '+(y?'month · '+months[best]+' '+y:'year · '+keys[best])+' with '+max+(mode?' follows':' connections');
 $('plotnote').textContent=y?'Select a month to filter the directory':'Select a year to explore monthly totals';
 svg.innerHTML=[0,.25,.5,.75,1].map(t=>'<path stroke="#deebe4" stroke-dasharray="3 4" d="M0 '+(h-34-t*(h-62))+'h'+w+'"/>').join('')+values.map((n,i)=>{
 let x=step*(i+.5),v=(h-62)*n/max,l=y?months[i]:keys[i];
 return '<g tabindex="0" role="button" aria-label="'+l+' '+n+'"><rect x="'+(x-bw/2)+'" y="'+(h-34-Math.max(2,v))+'" width="'+bw+'" height="'+Math.max(2,v)+'" rx="4" fill="'+(i===best?'#11745f':'#9bdac4')+'"/><text text-anchor="middle" fill="#284c45" font-size="'+(step<32?10:12)+'" x="'+x+'" y="'+(h-42-v)+'">'+n+'</text><text text-anchor="middle" fill="#526b63" font-size="'+(step<32?10:12)+'" x="'+x+'" y="'+(h-12)+'">'+l+'</text></g>'}).join('');
 svg.querySelectorAll('g').forEach((g,i)=>{g.onclick=()=>{reset();period=keys[i];apply();if(!y){$('year').value=period;chart()}else jump()};g.onkeydown=e=>{if(e.key==='Enter')g.onclick()}})
}
$('year').onchange=()=>{period=$('year').value;chart();apply()};window.onresize=chart;
function reviewList(b){reset();$('basis').selectedIndex=b;apply();jump()}
function reset(){$('firmFilter').selectedIndex=0;$('basis').selectedIndex=0;tag=company=period='';$('q').value='';$('segment').selectedIndex=$('contact').selectedIndex=$('sort').selectedIndex=$('statusFilter').selectedIndex=0;apply()}
function apply(){
 page=0;let term=lower($('q').value.trim()),s=$('statusFilter').selectedIndex;
 results=data.filter(r=>(!$('segment').selectedIndex||segments[mode][$('segment').selectedIndex-1][1](r))&&(mode||[true,r[5],r[4],!r[5]][$("contact").selectedIndex])&&(!company||companyKey(r[1])===company)&&r[3].startsWith(period)&&lower([...r.slice(0,3),mode?r[6].join(' '):r[5]].join(' ')).includes(term)&&(mode?firmOK(r):basisOK(r))&&(!s||(mode?s===1?hits(r):!hits(r):s===1?match(r):s===2?r[1]&&!match(r):!r[1])));
 results.sort([(a,b)=>b[3].localeCompare(a[3]),(a,b)=>a[3].localeCompare(b[3]),(a,b)=>a[0].localeCompare(b[0]),(a,b)=>hits(b)-hits(a),(a,b)=>mode?depth(b)-depth(a):b[8].localeCompare(a[8]),(a,b)=>b[6]+b[7]-a[6]-a[7]][$('sort').selectedIndex]);
 $('currentTopic').textContent=tag||'All topics';
 $('tags').innerHTML=['',...Object.keys(topics)].map(t=>'<button class="'+(tag===t?'active':'')+'">'+(t||'All topics')+'</button>').join('');
 $('tags').querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{tag=i?b.textContent:'';if($('basis').selectedIndex>=3)$('basis').selectedIndex=0;apply()});
 $('focus').textContent=[num(results.length)+' results',company&&names.get(company),period,tag,mode&&$('firmFilter').selectedIndex>0&&$('firmFilter').value, !mode&&$('basis').selectedIndex>0&&$('basis').value].filter(Boolean).join('  ·  ');
 render()
}
function render(){
 let cols=mode?['Organisation','Industry & activity','Connections','Two-way contacts','Followed']:['Name & contact','Employer','Position & evidence','Messages','Connected'];
 $('head').innerHTML='<tr>'+cols.map(c=>'<th>'+c+'</th>').join('')+'</tr>';
 $('body').innerHTML=results.slice(page*12,page*12+12).map(([n,c,t,d,u,email,sent,received,last],i)=>{
 let link=/^https:\/\/www\.linkedin\.com\/in\//i.test(u)?'<a href="'+esc(u)+'" target="_blank" rel="noopener noreferrer">'+esc(n)+' <svg class="out" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 13 13 3M4 3h9v9"/></svg></a>':esc(n),h=counts.get(companyKey(c))||0;
 if(email)link+='<br><a style="font-weight:400" href="mailto:'+encodeURIComponent(email).replace('%40','@')+'">'+esc(email)+'</a>';
 return '<tr><td>'+link+'</td>'+(mode?companyInfo(results[page*12+i])+'<td>'+(h?'<button class=link data-row="'+i+'">'+h+' '+(h===1?'person':'people')+' →</button>':'No match')+'</td><td>'+depth([n,c])+'</td>':'<td>'+esc(c||'—')+(followed.has(companyKey(c))?'<br><small>'+(companyKey(c)!==lower(c.trim())?'Following · brand match':'Following')+'</small>':'')+'</td><td>'+esc(t||'—')+evidence(results[page*12+i])+'</td><td>'+(last?'<span style="white-space:nowrap">'+sent+' sent · '+received+' received</span><br><small>'+date(last)+'</small>':'<small>No match</small>')+'</td>')+'<td>'+date(d)+'</td></tr>'}).join('')||'<tr><td colspan=5>No matches. Try a broader search or reset your filters.</td></tr>';
 for(const row of $('body').rows)if(row.cells.length===cols.length)for(const cell of row.cells)cell.dataset.label=cols[cell.cellIndex];
 $('body').querySelectorAll('button[data-row]').forEach(b=>b.onclick=()=>showCompany(companyKey(results[page*12+Number(b.dataset.row)][1])));
 $('pager').innerHTML='<button id=prev>← Previous</button><small>Page '+(page+1)+' of '+Math.max(1,Math.ceil(results.length/12))+'</small><button id=next>Next →</button>';
 $('prev').disabled=!page;$('next').disabled=(page+1)*12>=results.length;$('download').disabled=!results.length;
 for(let id of ['prev','next'])$(id).onclick=()=>{page+=id==='prev'?-1:1;render();jump()}
}
$('reset').onclick=reset;$('q').oninput=apply;$('basis').onchange=()=>{if($('basis').selectedIndex>=3)tag='';apply()};$('segment').onchange=$('contact').onchange=$('sort').onchange=$('statusFilter').onchange=apply;
$('download').onclick=()=>{
 const rows=[mode?['Organisation','Followed','Industries','Activity','Source','New aviation match','Connections',...(isGuest?[]:['Two-way contacts'])]:['Name','Employer','Position','Connected','Profile','Email',...(isGuest?[]:['Sent','Received','Last message UTC']),'Employer sectors','Employer evidence','Role topics','Aviation review','Following employer','Research source','Research note'],...results.map(r=>mode?[r[0],r[3],r[6].join(' | '),r[2],r[7],r[8]?'Yes':'No',hits(r),...(isGuest?[]:[depth(r)])]:[...r.slice(0,isGuest?6:9),Object.keys(r[9][0]).join(' | '),Object.values(r[9][0]).join(' | '),r[9][1].join(' | '),r[9][2]?'Possible':r[9][3]?'Added':r[9][4]?'Original':'',r[1]?match(r)?'Yes':'No':'Unknown',r[9][5]||'',r[9][6]||''])];
 let a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+rows.map(row=>row.map(v=>'"'+String(v).replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));a.download=mode?'companies.csv':'connections.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
};
if(isGuest){
 document.body.classList.add('member');
 $('panel').style.display='';
}
switchTo(Number(readPref('tab'))||0)
