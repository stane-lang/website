'use strict';
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const root = document.documentElement;
const icon = name => '<svg class="icon" aria-hidden="true"><use href="'+(name==='github'?'':'assets/ui.svg')+'#'+name+'"></use></svg>';
const esc = text => String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
$$('[data-icon]').forEach(el=>el.outerHTML=icon(el.dataset.icon));
const label = (el,str)=>{el.title=str;el.setAttribute('aria-label',str)};
function theme(){
  const dark=root.dataset.theme==='dark',button=$('.theme');
  label(button,dark?'Use light theme':'Use dark theme');
  $('meta[name="theme-color"]').content=dark?'#070c14':'#ffffff';
}
function changeTheme(){
  root.dataset.theme=root.dataset.theme==='dark'?'light':'dark';
  try{localStorage.staneTheme=root.dataset.theme}catch{}
  theme();
  window.dispatchEvent(new Event('stane-motion'));
}
let sceneTransition;
$('.theme').onclick=()=>{
  if(sceneTransition)return;
  if(paused || reduced.matches || !document.startViewTransition)return changeTheme();
  // Reveal the other scene from the stone while it's in view, or from the switch lower down.
  const art=$('.monolith').getBoundingClientRect();
  const button=$('.theme').getBoundingClientRect();
  let x=art.left+art.width*.5,y=art.top+art.height*.51;
  if(!art.width || y<=button.bottom || y>innerHeight){
    x=button.left+button.width/2;y=button.top+button.height/2;
  }
  root.style.setProperty('--iris-origin',x+'px '+y+'px');
  root.style.setProperty('--iris-radius',Math.ceil(Math.hypot(Math.max(x,innerWidth-x),Math.max(y,innerHeight-y)))+'px');
  root.classList.add('changing-scene');
  sceneTransition=document.startViewTransition(changeTheme);
  sceneTransition.finished.finally(()=>{
    root.classList.remove('changing-scene');
    sceneTransition=null;
  });
};
theme();
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let paused=reduced.matches;
const motion=$('.motion');
function motionUI(){
  root.classList.toggle('paused',paused);
  motion.innerHTML=icon(paused?'Play':'Pause');
  label(motion,paused?'Resume animations':'Pause animations');
  $('.monolith').disabled=paused||reduced.matches;
  window.dispatchEvent(new Event('stane-motion'));
}
motion.onclick=()=>{paused=!paused;motionUI()};
reduced.addEventListener('change',()=>{paused=reduced.matches;motionUI()});
motionUI();

// The language is in private preview, while the website repository is public.
const repo=$('#repo');
$$('[data-repo]').forEach(el=>el.onclick=()=>repo.showModal());
$('[data-close]').onclick=()=>repo.close();
repo.addEventListener('click',e=>{
  if(e.target!==repo)return;
  const b=repo.getBoundingClientRect();
  if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)repo.close();
});

function highlight(source){
  const pattern=/\/\/.*|"(?:\\.|[^"\\])*"|\b(?:scenario|request|expect|approved|true|false|constraint|minimum|maximum|must|equal|satisfies|module|pub|import|use|guard|facts|require|not|is|and|from|borrow|as|release|perform|on|once|expires|audit|acquire|hold|reason|using|permit|enum|tool|requires|policy|revision|stane|on|write|fn|if|else|let|test|workflow|return|type|assert|match|new|allow|agent|budget|perform|ask|key|approval|resource|read)\b|\b\d+\b|\b[A-Z]\w*\b|\b[a-z]\w*(?=\()/g;
  const decorate=line=>{
    let pos=0,result='';
    for(const m of line.matchAll(pattern)){
      const token=m[0];
      const style=token[0]==='/'?'comm':token[0]==='"'?'str':/^\d/.test(token)?'num':/^[A-Z]/.test(token)?'type':line[m.index+token.length]==='('?'fn':'kw';
      result+=esc(line.slice(pos,m.index))+'<span class="'+style+'">'+esc(token)+'</span>';
      pos=m.index+token.length;
    }
    result+=esc(line.slice(pos));
    return result;
  };
  return source.split('\n').map(decorate).join('\n');
}
function editor(title,source,id,stane){
  return '<div class="editor"><div class="edit-head"><span>'+esc(title)+'</span><button class="iconbtn" data-copy="'+id+'" aria-label="Copy code" title="Copy code">'+icon('Copy')+'</button></div><pre tabindex="0"><code id="'+id+'">'+(stane?highlight(source):esc(source))+'</code></pre></div>';
}
let noticeTimer;
function notify(message){const n=$('#notice');n.textContent=message;n.classList.add('on');clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>n.classList.remove('on'),2200)}
document.addEventListener('click',async e=>{
  const copy=e.target.closest('[data-copy]');if(!copy)return;
  const el=document.getElementById(copy.dataset.copy);
  const code=el.textContent;
  try{
    try{await navigator.clipboard.writeText(code)}
    catch{
      const field=document.createElement('textarea');field.value=code;
      field.style.position='fixed';field.style.top='0';field.style.opacity='0';
      document.body.append(field);field.select();
      let success;try{success=document.execCommand('copy')}finally{field.remove();copy.focus()}
      if(!success)throw new Error('Clipboard unavailable');
    }
    copy.innerHTML=icon('Check');notify('Code copied');setTimeout(()=>copy.innerHTML=icon('Copy'),1800);
  }catch{
    const r=document.createRange();r.selectNodeContents(el);getSelection().removeAllRanges();getSelection().addRange(r);notify('Code selected. Use your copy shortcut.');
  }
});
const diagram=$('#diagram');
const zoom=$('#diagram .diagram-view button');
function figure(d){
  return '<button class="diagram-link" aria-haspopup="dialog"><img loading="lazy" src="'+esc(d.src)+'" alt="'+esc(d.alt)+'"><span>'+esc(d.caption)+' '+icon('Search')+'</span></button>';
}
$('#guide').addEventListener('click',e=>{
  const link=e.target.closest('.diagram-link');if(!link)return;
  const img=link.querySelector('img'),large=zoom.querySelector('img');
  large.src=img.src;large.alt=img.alt;
  $('#diagram-name').textContent=link.textContent.trim();
  zoom.setAttribute('aria-pressed','false');
  diagram.showModal();$('.diagram-view').scrollTo(0,0);
});
zoom.onclick=()=>zoom.setAttribute('aria-pressed',String(zoom.getAttribute('aria-pressed')!=='true'));
$('#diagram .iconbtn').onclick=()=>diagram.close();
diagram.addEventListener('click',e=>{if(e.target===diagram)diagram.close()});
const guides=window.STANE_GUIDES;
const homeTitle=document.title;
const guideAliases=new Map([['why','language'],['workflows','workflows'],['integrations','integrations']]);
function route(){
  if(diagram.open)diagram.close();
  let id=location.hash.slice(1);
  if(guideAliases.has(id)){
    id='docs/'+guideAliases.get(id);
    history.replaceState(null,'','#'+id);
  }
  const manual=id.startsWith('docs/');
  const cameFromDocs=!$('#manual').hidden;
  $('#manual').hidden=!manual;$('#home').hidden=manual;
  document.title=homeTitle;
  if(manual){
    const selected=guides.find(g=>g.id===id.slice(5))||guides[0];
    const next=guides[guides.indexOf(selected)+1];
    $('#guide-nav').innerHTML=guides.map(g=>'<a href="#docs/'+g.id+'"'+(g===selected?' aria-current="page"':'')+'>'+esc(g.title)+'</a>').join('');
    document.title=selected.title+' — Stane Docs';
    $('#guide').innerHTML='<h1>'+esc(selected.title)+'</h1><p>'+esc(selected.intro)+'</p>'+selected.sections.map((s,i)=>
      '<section><h2>'+esc(s.heading)+'</h2><p>'+esc(s.body)+'</p>'+
      (s.code?editor(s.lang,s.code,'block'+i,s.lang==='Stane'):'')+
      (s.note?'<p class="tip">'+esc(s.note)+'</p>':'')+(s.diagram?figure(s.diagram):'')+'</section>'
    ).join('')+'<div class="actions"><a class="btn primary" href="'+(next?'#docs/'+next.id:'#playground')+'">'+icon(next?'BookOpen':'Terminal')+(next?esc(next.title):'Try the playground')+'</a><button class="btn outline" id="manual-source">'+icon('github')+'Repository access</button></div>';
    $('#manual-source').onclick=()=>repo.showModal();
    window.scrollTo({top:0,behavior:'instant'});
    $('#main').focus({preventScroll:true});
  }else if(cameFromDocs){
    (document.getElementById(id)||$('#main')).scrollIntoView({behavior:'instant'});
  }
  syncHeader();
}
const header=$('#header'),playgroundLink=$('#nav a[href="#playground"]'),docsLink=$('#nav a[href="#docs/quickstart"]');
function syncHeader(){
  const docs=!$('#manual').hidden;
  header.classList.toggle('scrolled',scrollY>10||docs);
  docsLink.classList.toggle('current',docs);
  playgroundLink.classList.toggle('current',!docs&&$('#playground').getBoundingClientRect().top<innerHeight*.35);
}
addEventListener('scroll',syncHeader,{passive:true});
addEventListener('hashchange',route);
route();
