// Animate native disclosure widgets without changing their keyboard semantics.
const motionPreference=matchMedia('(prefers-reduced-motion: reduce)');
const disclosureStates=new WeakMap();
function wrapDisclosure(details){
 let panel=details.querySelector(':scope > .disclosure-panel');
 if(panel)return panel;
 const summary=details.querySelector(':scope > summary');
 if(!summary)return null;
 panel=document.createElement('div');panel.className='disclosure-panel';
 while(summary.nextSibling)panel.append(summary.nextSibling);
 details.append(panel);
 return panel;
}
document.addEventListener('click',event=>{
 const summary=event.target.closest('summary');
 if(!summary||motionPreference.matches)return;
 const details=summary.parentElement;
 if(!details||details.tagName!=='DETAILS'||summary!==details.querySelector(':scope > summary'))return;
 event.preventDefault();
 const panel=wrapDisclosure(details);if(!panel)return;
 let state=disclosureStates.get(details);
 if(state?.animation){state.animation.cancel();state.animation=null}
 const closing=state?.target==='open'||(!state&&details.open);
 const start=details.open?panel.getBoundingClientRect().height:0;
 if(!details.open)details.open=true;
 panel.style.overflow='hidden';panel.style.height='auto';
 const natural=panel.getBoundingClientRect().height;
 state={target:closing?'closed':'open'};disclosureStates.set(details,state);
 const anim=panel.animate([{height:start+'px',opacity:start?1:0.45},{height:(closing?0:natural)+'px',opacity:closing?0.45:1}],{duration:260,easing:'cubic-bezier(.22,1,.36,1)',fill:'forwards'});
 state.animation=anim;
 anim.onfinish=()=>{
  if(disclosureStates.get(details)!==state)return;
  if(closing)details.open=false;
  panel.style.height='';panel.style.overflow='';anim.cancel();disclosureStates.delete(details);
 };
});
const profileDialog=document.getElementById('prefs');
let profileAnimation=null,profileClosing=false;
function openProfileDialog(){
 if(profileAnimation){profileAnimation.cancel();profileAnimation=null}
 profileClosing=false;
 if(!profileDialog.open)profileDialog.showModal();
 if(!motionPreference.matches)profileAnimation=profileDialog.animate([{opacity:0,transform:'translateY(-8px) scale(.98)'},{opacity:1,transform:'none'}],{duration:220,easing:'cubic-bezier(.22,1,.36,1)'});
}
function closeProfileDialog(after){
 if(!profileDialog.open){if(after)after();return}
 if(profileClosing)return;
 profileClosing=true;if(profileAnimation)profileAnimation.cancel();
 const finish=()=>{profileClosing=false;profileAnimation=null;profileDialog.close();if(after)after()};
 if(motionPreference.matches){finish();return}
 profileAnimation=profileDialog.animate([{opacity:1,transform:'none'},{opacity:0,transform:'translateY(-6px) scale(.98)'}],{duration:180,easing:'ease-in',fill:'forwards'});
 profileAnimation.onfinish=finish;
}
profileDialog.addEventListener('cancel',event=>{event.preventDefault();closeProfileDialog()});
profileDialog.addEventListener('click',event=>{if(event.target===profileDialog)closeProfileDialog()});
