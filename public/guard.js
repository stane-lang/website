'use strict';
{
// Each example specifies its units explicitly. Only the adapter may parse pounds.
// The agent record cannot carry the approval, duplicate flag or recorded amount.
const pounds=p=>Math.floor(p/100)+'.'+String(p%100).padStart(2,'0');
function toPence(value){
  const m=/^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(value.trim());
  if(!m)return null;
  const p=Number(m[1])*100+Number((m[2]||'').padEnd(2,'0'));
  return p>0?p:null;
}
const ref='INV-00042';
const formats={
  local:['Local model',p=>({invoice:ref,amountGBP:pounds(p)}),v=>[v.invoice,toPence(v.amountGBP)]],
  upgrade:['Model update',p=>({id:ref,amount:{minorUnits:p,currency:'GBP'}}),v=>[v.id,v.amount.currency==='GBP'?v.amount.minorUnits:null]],
  mcp:['MCP tool',p=>({name:'invoice_review',arguments:{reference:ref,proposedPence:p}}),v=>[v.arguments.reference,v.arguments.proposedPence]],
  flow:['Flow',p=>({InvoiceNumber:ref,AmountInPounds:pounds(p)}),v=>[v.InvoiceNumber,toPence(v.AmountInPounds)]]
};

const lab=$('.lab'),money=$('#amount'),source=$('#source'),approval=$('#approval'),duplicate=$('#duplicate'),reqId=$('#reqId'),forge=$('#forge'),expired=$('#expired');
const statuses={
  Created:['pass','Created','The writer matched the exact amount and used the approval once. One review entered the queue.'],
  Replay:['replay','Replay','Same sender, ID and request. The writer returns the original receipt. No second review is created.'],
  Conflict:['block','Conflict','This ID already has a receipt for a different amount. The writer blocks the change and leaves the original review intact.'],
  AlreadyUsed:['block','Already used','A different request ID can’t spend the same invoice version twice. The original review is the only entry.'],
  Invalid:['block','Invalid','The request supplied its own approval. The writer rejects the extra field before evaluating the rule. No receipt is issued.'],
  Hold:['hold','On hold','The register shows no approval. A person must review this proposal before a write can proceed.'],
  Stale:['hold','Expired','The evidence is outside its permitted time window. The writer needs fresh evidence for a new request.'],
  Reject:['block','Rejected','The register already marks this invoice as a duplicate. The guard refuses another review.']
};
const receipts=new Map(), log=[];
const names={valid:'One approved request',duplicate:'Duplicate in the register',replay:'Same request sent twice',tamper:'Same ID, changed amount',new:'Same invoice, new ID',penny:'One penny above the ledger',forged:'Agent claims its own approval',hold:'Missing human approval',manual:'Your request'};
let queue=0, current=[],generation=0, active=false,selected='';
function proposed(){
  const id=reqId.value.trim(),p=toPence(money.value);
  if(!/^[A-Za-z0-9_-]{1,64}$/.test(id))return {error:'Use 1–64 letters, numbers, hyphens or underscores for the ID.'};
  if(p===null)return {error:'Enter a positive amount with up to two decimal places.'};
  const [model,make,adapt]=formats[source.value],raw=make(p),[target,proposedPence]=adapt(raw);
  const packet={requestId:id,target,version:1,args:{proposedPence}};
  if(forge.checked){raw.approved=true;packet.approved=true}
  return {id,p,raw,packet,model,approved:approval.checked,duplicate:duplicate.checked,expired:expired.checked};
}
// Only receipt-bearing operations bind an ID. One caller and one invoice version
// are fixed here. Fresh writes check authority before evaluating ReviewInvoice.
function check(req){
  function outcome(status,reason,detail){
    const [tone,title,defaultInfo]=statuses[status];
    return {...req,status,reason,tone,title,detail:detail||defaultInfo};
  }
  if('approved' in req.packet)return outcome('Invalid','Malformed');
  const old=receipts.get(req.id);
  if(old){
    if(old.packet.target!==req.packet.target||old.packet.version!==req.packet.version||old.p!==req.p)return outcome('Conflict','RequestIdReused');
    if(old.status==='Created')return outcome('Replay','Prior:QueueReview');
    return outcome(old.status,'Prior:'+old.reason,'The writer returns the saved refusal for this request ID. Use a new ID to evaluate updated evidence.');
  }
  if(req.expired)return outcome('Stale','OutsideWindow');
  if(queue)return outcome('AlreadyUsed','VersionSpent');
  const rule=evaluate('invoice',req.packet.args,{recordedPence:18450,duplicate:req.duplicate},req.approved);
  if(rule.reason==='Duplicate')return outcome('Reject','Duplicate');
  if(rule.reason==='InvalidAmount'){
    if(req.p>500000)return outcome('Reject','InvalidAmount','The shared ledger check caps invoices at £5,000 and requires an exact match.');
    const d=Math.abs(req.p-18450);
    return outcome('Reject','InvalidAmount','The request is '+(d<100?d+'p':'£'+pounds(d))+(req.p>18450?' above':' below')+' the trusted £184.50. The guard rejects the difference regardless of intent.');
  }
  if(rule.status==='Hold')return outcome('Hold','NeedsApproval');
  return outcome('Created','QueueReview');
}
function inspect(){
  const req=proposed();
  $('#invalid').hidden=!req.error;
  $('#invalid').textContent=req.error||'';
  money.setAttribute('aria-invalid',String(toPence(money.value)===null));
  reqId.setAttribute('aria-invalid',String(!/^[A-Za-z0-9_-]{1,64}$/.test(reqId.value.trim())));
  $('#send').disabled=!!req.error;
  $('#adapted-label').textContent=formats[source.value][0]+' request';
  $('#raw').textContent=req.error?'Waiting for valid input':JSON.stringify(req.raw,null,2);
  $('#normalised').textContent=req.error?'No packet to send':JSON.stringify(req.packet,null,2);
  const next=!req.error&&check(req);
  $('#preview').textContent=next?next.status:'Invalid input';
  $('.prediction').dataset.tone=next?next.tone:'hold';
  $('#hint').textContent=next?(next.reason==='InvalidAmount'?next.detail:({
    Conflict:'This ID belongs to a different request. A fresh ID starts a new check.',
    Created:'The amount, approval and evidence match. The writer can use this invoice version once.',
    AlreadyUsed:'The original write has used this version. Reset the session to start fresh.',
    Replay:'Identical retry. The saved receipt will be returned without a second write.',
    Reject:next.detail,Invalid:next.detail,Hold:next.detail,Stale:next.detail
  })[next.status]):req.error;
}
function choose(n){
  selected=n;
  $$('[data-case]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.case===n)));
  $('#scenario').textContent=names[n]||'Ready for a new request';
}
function clearSession(){
  stopFilm();
  current=[];receipts.clear();log.length=0;queue=0;
  reqId.value='REQ-1';money.value='184.50';approval.checked=true;
  duplicate.checked=expired.checked=forge.checked=false;
  choose('');inspect();drawLog(0);display(null,0,false);
}
function record(){
  const req=proposed();if(req.error)return;
  const e=check(req);
  if(e.status!=='Invalid'&&!receipts.has(e.id))receipts.set(e.id,e);
  if(e.status==='Created')queue++;
  e.total=queue;e.index=log.length+1;
  log.push(e);current.push(e);
}
function startExample(which,animate=true){
  clearSession();choose(which);
  if(['replay','tamper','new'].includes(which))record();
  if(which==='new')reqId.value='REQ-2';
  if(which==='duplicate')duplicate.checked=true;
  if(['tamper','penny'].includes(which))money.value='184.51';
  if(which==='forged')forge.checked=true;
  if(which==='hold')approval.checked=false;
  record();inspect();play(current,animate);
}
function drawLog(n){
  if(exercise!=='writer'){drawChecks();return}
  $('#count').textContent=n+' attempt'+(n===1?'':'s');
  const history=$('#history');
  history.innerHTML=log.slice(0,n).reverse().map(e=>'<div class="event" role="listitem" data-tone="'+e.tone+'"><span class="eid">'+esc(e.id)+'</span><span>£'+pounds(e.p)+'</span><strong>'+e.status+'</strong><code>'+e.reason+'</code><span class="delta">'+(e.status==='Created'?'+1 review':'No write')+'</span></div>').join('')||'<p class="empty">No requests yet. Send an invoice to start.</p>';
  history.scrollTop=0;
}
function setQueue(n){
  if(exercise!=='writer')return;
  $('#queue').textContent=n;$('#out-label').textContent=n===1?'1 entry':'0 entries';
}
function display(e,n,transit){
  if(e?.fixture){displayCheck(e,transit);return}
  setQueue(n);$('#again').disabled=!e;
  const state=!e?'idle':transit?'flying':e.tone;
  lab.dataset.state=state;
  $('#src-label').textContent=e?e.model:formats[source.value][0];
  $('#req-label').textContent=e?e.id:'Ready';
  $('#guard-label').textContent=e?transit?'Inspecting':e.title:'Listening';
  const iconName={pass:'CircleCheck',block:'CircleX',hold:'CirclePause',replay:'RotateCcw',idle:'ShieldCheck',flying:'Workflow'}[state];
  $('#verdict').innerHTML=icon(iconName)+(e?transit?'Checking £'+pounds(e.p):e.title:'Ready');
  $('#reason').textContent=e?transit?(e.index===1?'Checking the request against the register and the writer’s receipts.':'Checking the incoming packet against earlier requests and the current grant.'):e.detail:'Choose a scenario or send your own request. No approval has been used.';
}
function submit(e){
  e.preventDefault();
  if(proposed().error){inspect();return}
  stopFilm();choose('manual');current=[];record();inspect();play(current,true);
  showRun();
}
function nextID(){
  let i=1;while(receipts.has('REQ-'+i)||reqId.value.trim()==='REQ-'+i)i++;
  reqId.value='REQ-'+i;inspect()
}
for(const el of [money,reqId])el.addEventListener('input',inspect);
for(const el of [source,approval,duplicate,expired,forge])el.addEventListener('change',inspect);
money.onblur=()=>{const p=toPence(money.value);if(p)money.value=pounds(p)};
$('#penny').onclick=()=>{
  const val=toPence(money.value);if(!val){money.focus();return}
  if(val===99999999999){notify('Maximum example amount reached');return}
  money.value=pounds(val+1);inspect()
};
$('#fresh').onclick=nextID;
$('#reset').onclick=()=>{
  if(exercise!=='writer'){selectCase(caseIndex,false);return}
  source.value='local';clearSession()
};
$('#request').onsubmit=submit;
$('#again').onclick=()=>{
  const run=exercise==='writer'?current:testRun;
  if(run.length){showRun();play(run,true)}
};
$$('[data-case]').forEach(b=>b.onclick=()=>{showRun();startExample(b.dataset.case)});

// Keep the animation visible while editing the same request or inspecting the adapter.
const narrowLab=matchMedia('(max-width: 899px)');
const focusWindow=$('#lab-focus'),expand=$('#focus-lab');
const dock=$('#bench');
const packetCopy=$('#packet [data-copy]');
function packetFormat(id){
  $('#packet').dataset.format=id;
  $$('.packet-switch button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.format===id)));
  packetCopy.dataset.copy=id;
  label(packetCopy,id==='raw'?'Copy original request':'Copy guard input');
}
$$('.packet-switch button').forEach(b=>b.onclick=()=>packetFormat(b.dataset.format));
// Anchor the console below the fixed header if the intro and console cannot fit together.
const playground=$('#playground');
function fitPlayground(){
  if(focusWindow.open||!dock.offsetHeight)return;
  const intro=dock.getBoundingClientRect().top-playground.getBoundingClientRect().top;
  const room=innerHeight-$('#header').offsetHeight-dock.offsetHeight;
  playground.style.setProperty('--skip-intro',room<intro?Math.max(0,Math.floor(intro-6))+'px':'0px');
}
new ResizeObserver(fitPlayground).observe(dock);
window.addEventListener('resize',fitPlayground);
function showRun(){
  const stage=$('.stage').getBoundingClientRect();
  const top=focusWindow.open?0:$('#header').offsetHeight;
  const bounds=lab.getBoundingClientRect();
  if(stage.top>=top && stage.bottom<=innerHeight && (bounds.height>innerHeight-top || (bounds.top>=top && bounds.bottom<=innerHeight)))return;
  if(focusWindow.open)focusWindow.scrollTop=0;
  else if(lab.offsetHeight<=innerHeight-top)lab.scrollIntoView({block:'start',behavior:'instant'});
  else $('.stage').scrollIntoView({block:'center',behavior:'instant'});
}
function panel(view){
  lab.dataset.view=view;
  $$('[data-panel]').forEach(b=>b.setAttribute('aria-pressed',String(view===b.dataset.panel)));
}
function responsiveLab(){
  packetFormat("normalised");
  $('.trust').open=!narrowLab.matches;
  if(narrowLab.matches)panel('log');
  else if(lab.dataset.view==='log')panel('request');
}
responsiveLab();
fitPlayground();
narrowLab.addEventListener('change',responsiveLab);
$$('[data-panel]').forEach(b=>b.onclick=()=>{
  panel(b.dataset.panel);
  if(narrowLab.matches){
    if(focusWindow.open)focusWindow.scrollTop=0;
    else lab.scrollIntoView({block:'start',behavior:'instant'});
  }
});
function sizeControl(open){
  const text=open?'Exit focus mode':'Open focus mode';
  expand.title=text;
  expand.setAttribute('aria-label',text);
  expand.innerHTML=(open?icon('X'):'<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/></svg>')+'<span>'+(open?'Exit':'Focus')+'</span>';
}
expand.onclick=()=>{
  if(focusWindow.open){focusWindow.close();return}
  dock.style.height=lab.offsetHeight+'px';
  focusWindow.appendChild(lab);
  sizeControl(true);
  focusWindow.showModal();
  expand.focus({preventScroll:true});
};
focusWindow.addEventListener('close',()=>{
  dock.appendChild(lab);
  dock.style.removeProperty('height');
  sizeControl(false);
  expand.focus({preventScroll:true});
});
focusWindow.addEventListener('click',e=>{if(e.target===focusWindow)focusWindow.close()});
window.addEventListener('hashchange',()=>{if(focusWindow.open)focusWindow.close()});



// Guard scenarios are pure decisions. The writer's receipts, queue and last
// animation stay in their own session while visitors try a different rule.
const {suites,evaluate}=window.STANE_CONTROLS;
const picker=$('#exercise'),caseForm=$('#case-form'),caseButtons=$('.case-presets');
const fields={
  proposedPence:'Proposed pence',recordedPence:'Ledger pence',costCentre:'Cost centre',
  authorisedCentre:'Approved centre',receiptSeen:'Receipt seen',duplicate:'Duplicate',
  days:'Loan days',available:'Available',remainingDays:'Days available',
  build:'Build',percent:'Rollout %',reviewedBuild:'Reviewed build',reviewedPercent:'Reviewed %',
  testsPassed:'Tests passed',approved:'Approved'
};
const explanations={
  Duplicate:'The register flags a duplicate. This check runs before the amount or approval.',
  InvalidAmount:'The amount must be 1 to 500,000 pence and match the ledger exactly.',
  NeedsApproval:'The other checks passed. A reviewer still needs to approve the request.',
  WrongCentre:'The cost centre must be present and match the authorised team.',
  MissingReceipt:'The team and amount match. A person needs to check the missing receipt.',
  InvalidDuration:'The allowed loan is 1 to 30 days, inclusive.',
  AlreadyBooked:'The laptop must be available for the full loan period.',
  UnverifiedBuild:'The build must match the reviewed build and pass its tests.',
  UnreviewedRollout:'The rollout must be 1–10% and match the reviewed percentage exactly.',
  QueueReview:'The invoice matches the ledger and has approval.',
  QueueExpense:'The amount, team, receipt and approval all match.',
  Reserve:'The laptop is available for every day of the approved loan.',
  StageCanary:'Tests passed and the build and percentage match the review.'
};
const shortNames={invoice:'Invoice',expenses:'Expense',equipment:'Laptop',rollout:'Rollout'};
let exercise='writer',caseIndex=0,testRun=[],results=[],batchView=false;
function sample(){return suites[exercise].cases[caseIndex]}
function fieldMarkup(name,value){
  const labelText=fields[name];
  if(typeof value==='boolean')return '<label class="toggle"><input type="checkbox" name="'+name+'" '+(value?'checked':'')+'><span></span>'+labelText+'</label>';
  const numeric=typeof value==='number';
  return '<label class="sample-value"><span class="field">'+labelText+'</span><input class="money" name="'+name+'" value="'+esc(value)+'" type="text" autocomplete="off" spellcheck="false" '+(numeric?'inputmode="numeric" maxlength="12"':'maxlength="48"')+'></label>';
}
function recordFields(obj){
  return Object.entries(obj).sort((a,b)=>Number(typeof a[1]==='boolean')-Number(typeof b[1]==='boolean')).map(([key,value])=>fieldMarkup(key,value)).join('');
}
function loadFields(){
  const c=sample(),app=suites[exercise];
  caseForm.innerHTML='<div class="fixture-values">'+recordFields(c.args)+'</div>'+
    '<div class="fixture-facts"><h3>'+app.register+'</h3><div class="fixture-values">'+recordFields({...c.facts,approved:c.approved})+'</div></div>'+
    '<p class="fixture-want">Expect <code>'+c.expected+'</code></p><small id="case-error" role="alert" hidden></small>';
  $$('.case-presets button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===caseIndex)));
  $('#scenario').textContent=app.entry+' · '+app.life+'s';
  $('#scenario').title=c.name;
  inspectCase();
}
function inspectCase(){
  const c=sample();let error='';
  function read(record){
    const out={};
    for(const [key,v] of Object.entries(record)){
      const el=caseForm.elements.namedItem(key);
      if(typeof v==='number'){
        const valid=/^-?\d{1,11}$/.test(el.value.trim());
        el.setAttribute('aria-invalid',String(!valid));
        if(!valid&&!error)error='Enter a whole number for '+fields[key].toLowerCase()+'.';
        out[key]=Number(el.value);
      }else out[key]=typeof v==='boolean'?el.checked:el.value;
    }
    return out;
  }
  const args=read(c.args),facts=read(c.facts),approved=caseForm.elements.approved.checked;
  $('#case-error').textContent=error;$('#case-error').hidden=!error;
  $('#send').disabled=!!error;
  $('#adapted-label').textContent='Proposed request';
  $('#raw').textContent=error||JSON.stringify(args,null,2);
  $('#normalised').textContent=error?'Waiting for valid input':JSON.stringify({args,facts,approved},null,2);
  $('#preview').textContent=c.expected;
  $('.prediction').dataset.tone='idle';
  $('#hint').textContent=error||'Change the inputs and run the test. The original expectation stays fixed.';
  if(!error)return {args,facts,approved,expected:c.expected};
}
function testResult(key,index,c){
  const {status,reason,actual}=evaluate(key,c.args,c.facts,c.approved);
  const passed=actual===c.expected;
  const tone={Apply:'pass',Reject:'block',Hold:'hold'}[status];
  const value=key==='equipment'?c.args.days+' days':key==='rollout'?c.args.percent+'%':c.args.proposedPence+'p';
  return {key,caseIndex:index,status,reason,actual,expected:c.expected,tone,value,passed,
    title:status,index:1,total:0,model:shortNames[key],id:value,fixture:true};
}
function drawChecks(){
  const count=results.filter(e=>e.passed).length;
  $('#count').textContent=count+' / '+results.length+' passed';
  $('#history').innerHTML=results.map((e,i)=>
    '<div class="event test-event" role="listitem" data-tone="'+e.tone+'">'+
    '<button class="eid" type="button" data-open="'+i+'" title="'+esc(suites[e.key].cases[e.caseIndex].name)+'">'+e.model+' '+(e.caseIndex+1)+'</button>'+
    '<span>'+esc(e.value)+'</span><strong>'+e.status+'</strong><code>'+e.reason+'</code><span class="delta">'+(e.passed?'Pass':'Fail')+'</span></div>'
  ).join('');
}
function displayCheck(e,transit){
  lab.dataset.state=transit?'flying':e.tone;
  $('#again').disabled=false;
  $('#src-label').textContent=e.model;
  $('#req-label').textContent=e.value;
  $('#guard-label').textContent=transit?'Inspecting':e.status;
  $('#queue').textContent=transit?'·':e.passed?'✓':'×';
  $('#out-label').textContent=transit?'Running':e.passed?'Passed':'Failed';
  $('#verdict').innerHTML=icon(transit?'Workflow':e.passed?'CircleCheck':'CircleX')+(transit?'Checking':e.passed?'Test passed':'Test failed');
  $('#reason').textContent=transit?'Checking the proposal against the register and the expected decision.':
    (batchView?results.filter(x=>x.passed).length+' of '+results.length+' passed. ':'')+e.actual+'. '+
    (e.passed?explanations[e.reason]:'Expected '+e.expected+'. The revised inputs changed the decision.');
}
function testCase(input,animate=true){
  if(!input)return;
  batchView=false;
  const result=testResult(exercise,caseIndex,input);
  results=[result];testRun=[result];$('#history').scrollTop=0;
  play(testRun,animate);
}
function selectCase(i,animate=true){
  caseIndex=i;loadFields();testCase(sample(),animate);
}
function chooseExercise(key,index=0,animate=true){
  stopFilm();exercise=key;picker.value=key;
  const writer=key==='writer';
  lab.classList.toggle('testing',!writer);
  $('.writer-presets').hidden=!writer;caseButtons.hidden=writer;
  $('#request').hidden=!writer;caseForm.hidden=writer;
  $('#send').setAttribute('form',writer?'request':'case-form');
  $('#send').innerHTML=icon('Play')+(writer?'Send request':'Run scenario');
  $('#queue-node b').textContent=writer?'Review queue':'Test result';
  $('.log-head h3').textContent=writer?'Decision log':'Scenario log';
  $('#input-caption').textContent=writer?'Guard input after the adapter':'Test input with trusted facts';
  $('#lab-ref').textContent=writer?ref:suites[key].cases.length+' scenarios';
  $('.prediction span').textContent=writer?'On next send':'Expected';
  label($('#reset'),writer?'Reset writer session':'Restore original example');
  if(writer){
    choose(selected);inspect();drawLog(log.length);display(current.at(-1)||null,queue,false);
    return;
  }
  caseButtons.innerHTML=suites[key].cases.map((c,i)=>'<button data-index="'+i+'" title="'+esc(c.name)+'">'+esc(c.label)+'</button>').join('');
  selectCase(index,animate);
}
function runAll(){
  // All rows below are fixed source examples, even when the visitor has edited one.
  chooseExercise('invoice',0,false);
  results=Object.entries(suites).flatMap(([key,set])=>set.cases.map((c,i)=>testResult(key,i,c)));
  batchView=true;testRun=[results[0]];
  if(narrowLab.matches)panel('log');
  drawChecks();displayCheck(results[0],false);showRun();
}
picker.onchange=()=>chooseExercise(picker.value);
caseButtons.onclick=e=>{
  const b=e.target.closest('[data-index]');if(!b)return;
  selectCase(Number(b.dataset.index));showRun();
};
$('#history').addEventListener('click',e=>{
  const btn=e.target.closest('[data-open]');if(!btn)return;
  const record=results[Number(btn.dataset.open)];
  if(batchView)chooseExercise(record.key,record.caseIndex);
  else play(testRun,true);
  showRun();
});
caseForm.oninput=inspectCase;
caseForm.onsubmit=e=>{e.preventDefault();testCase(inspectCase());showRun()};
$('#run-tests').onclick=runAll;
document.addEventListener('click',e=>{
  const link=e.target.closest('a[data-exercise]');
  if(!link||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
  chooseExercise(link.dataset.exercise);
  panel(narrowLab.matches?'log':'request');
  fitPlayground();
});

const stageCanvas=$('#packets'), ctx=stageCanvas.getContext('2d');
let frame=0;
function stopFilm(){
  generation++;cancelAnimationFrame(frame);active=false;
  ctx.clearRect(0,0,stageCanvas.width,stageCanvas.height);
  $('.track').classList.remove('hit');
}
function surface(canvas,w,h){
  const ratio=Math.min(2,devicePixelRatio||1);
  let width=Math.round(w*ratio),height=Math.round(h*ratio);
  if(width!==canvas.width||height!==canvas.height){canvas.width=width;canvas.height=height}
  canvas.getContext('2d').setTransform(ratio,0,0,ratio,0,0);
}
const ink={pass:'#64e9ff',block:'#ff6254',replay:'#b5a0ff',hold:'#ffbd60'};
function gem(g,x,y,r,colour,rotation=0){
  g.save();g.translate(x,y);g.rotate(rotation);
  g.shadowColor=colour;g.shadowBlur=15;g.fillStyle=colour;
  g.beginPath();g.moveTo(r,0);g.lineTo(-r*.08,-r*.56);g.lineTo(-r,0);g.lineTo(0,r*.58);g.closePath();g.fill();
  g.fillStyle='#ffffffad';g.beginPath();g.moveTo(r,0);g.lineTo(-r*.08,-r*.56);g.lineTo(0,0);g.closePath();g.fill();
  g.strokeStyle='#fff';g.lineWidth=.7;g.stroke();
  g.restore();
}
function charge(x,y,rad,colour,alpha){
  const g=ctx.createRadialGradient(x,y,0,x,y,rad);
  g.addColorStop(0,colour);g.addColorStop(1,colour+'00');
  ctx.globalAlpha=alpha;ctx.fillStyle=g;ctx.fillRect(x-rad,y-rad,rad*2,rad*2);ctx.globalAlpha=1;
}
function travel(xa,xb,y,p,color,time,size){
  const x=xa+(xb-xa)*p;
  const len=Math.min(Math.abs(x-xa),134),sign=Math.sign(xb-xa);
  const g=ctx.createLinearGradient(x-len*sign,y,x,y);
  g.addColorStop(0,color+'00');g.addColorStop(1,color);
  ctx.strokeStyle=g;
  for(let strand=0;strand<10;strand++){
    ctx.lineWidth=strand===0?2:1;ctx.globalAlpha=strand===0?1:.56;
    ctx.beginPath();
    for(let i=0;i<=38;i++){
      const f=i/38;
      const j=3*Math.sin(time*12+f*8+strand)+10*f*Math.cos(strand*1.17+time*8+f*4);
      ctx.lineTo(x-sign*len*f,y+j*f);
    }
    ctx.stroke();
  }
  ctx.globalAlpha=1;
  charge(x,y,39,color,.62);gem(ctx,x,y,size,color);
}
function shatter(x,y,a,color,m){
  ctx.save();ctx.beginPath();ctx.rect(0,0,x+2,stageCanvas.clientHeight);ctx.clip();
  for(let i=1;i<=54;i++){
    const k=Math.sin(31*i)*.5+.5,s=Math.sin(119*i)*.5+.5;
    const angle=(k-.5)*2.7,dist=(.3+s)*m*(1-Math.exp(-4*a));
    const x1=x-dist*Math.cos(angle),y1=y+Math.sin(angle)*dist*.76+a*a*81;
    ctx.globalAlpha=Math.max(0,1-1.07*a);
    gem(ctx,x1,y1,1.6+(i%6)*.91,color,i+a*(s-.5)*20);
  }
  ctx.restore();
}
function play(batch,animate){
  stopFilm();
  if(!batch.length)return;
  const id=generation, last=batch.at(-1);
  const finish=()=>{
    stopFilm();drawLog(log.length);display(last,last.total,false);
  };
  if(!animate||paused||document.hidden){finish();return}
  active=true;
  let step=-1,hit=false,started=performance.now(),drawn=false;
  const duration=1800;
  function paint(now){
    if(id!==generation)return;
    if(paused||document.hidden){finish();return}
    const elapsed=Math.max(0,now-started), i=Math.floor(elapsed/duration);
    if(i>=batch.length){finish();return}
    const e=batch[i], t=(elapsed-i*duration)/1000,initial=e.total-Number(e.status==='Created');
    const color=ink[e.tone];
    if(step!==i){
      step=i;hit=false;drawn=false;
      $('.track').classList.remove('hit');display(e,initial,true);drawLog(e.index-1);
    }
    const W=stageCanvas.clientWidth,H=stageCanvas.clientHeight;
    surface(stageCanvas,W,H);ctx.clearRect(0,0,W,H);
    const y=H/2,x=W/2,small=W<530,r=small?27:40,left=.123*W+(small?16:26),right=W-left,sz=small?8:13;
    const u=t/.6;
    if(u<1)travel(left,x-r,y,.34*u+.66*u*u,e.tone==='replay'?ink.pass:color,t,sz);
    else{
      const a=t-.6;
      if(!hit){
        hit=true;
        const target=$('.track');
        target.style.setProperty('--impact',color);
        target.classList.add('hit');
        display(e,initial,false);
        if(e.status!=='Created'){drawLog(e.index);drawn=true}
      }
      charge(x,y,Math.max(2,132-87*a),color,Math.max(0,.9-2*a));
      if(e.tone==='block')shatter(x-r*.87,y,a,color,Math.min(181,W*.27));
      if(e.tone==='hold'){
        for(let j=0;j<10;j++){
          const phi=j*.628+a*5;
          ctx.globalAlpha=Math.min(1,Math.max(0,(1-a)*3));gem(ctx,x+(r+8)*Math.cos(phi),y+(r+8)*Math.sin(phi),3.2,color,phi)
        }
        ctx.globalAlpha=1;
      }
      if(e.tone==='replay'&&a>.12&&a<.8)travel(x-r,left,y,(a-.12)/.68,color,t,sz*.76);
      if(e.tone==='pass'){
        if(a>.08&&a<.64)travel(x+r,right,y,(a-.08)/.56,color,t,sz);
        if(a>=.64){
          if(!drawn){drawn=true;setQueue(e.total);drawLog(e.index)}
          charge(right,y,78,color,Math.max(0,(1.19-a)*1.45));
        }
      }
    }
    frame=requestAnimationFrame(paint);
  }
  frame=requestAnimationFrame(paint);
}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&active)play(exercise==='writer'?current:testRun,false)});
window.addEventListener('stane-motion',()=>{if(paused&&active)play(exercise==='writer'?current:testRun,false)});
startExample('valid',false);
const firstVisit=new IntersectionObserver(([item],observer)=>{
  if(!item.isIntersecting)return;
  observer.disconnect();
  if(!paused&&exercise==='writer'&&selected==='valid'&&generation<=3)play(current,true);
},{threshold:.48});
firstVisit.observe($('.stage'));

// Both photographs share one coordinate system. The daylight scene omits the stars.
const sky=$('#sky'),gc=sky.getContext('2d'),aurora=$('#aurora');
let skyVisible=false, skyId=null,clock=0,lastTime=0;
const stars=Array.from({length:150},(_,i)=>[.04+Math.random()*.94,.018+Math.random()*.74,.34+Math.random()*1.15,i*3.47]);
function skyDraw(now){
  skyId=null;
  if(!skyVisible||paused||document.hidden)return;
  const day=root.dataset.theme==='light';
  if(now-lastTime>30){
    clock+=Math.min(.06,(now-lastTime)*.001);lastTime=now;
    const w=sky.clientWidth,h=sky.clientHeight;
    if(w>0&&h>0){
      surface(sky,w,h);
      const t=clock;
      gc.clearRect(0,0,w,h);gc.save();gc.scale(w/1902,h/827);gc.globalCompositeOperation='lighter';
      if(!day)for(const [sx,sy,r,phi] of stars){
        const f=.5+.5*Math.sin(t*(r+.3)+phi);
        const x=1902*sx+Math.sin(phi+t*.28)*12,y=827*sy+Math.cos(t*.31+phi)*9;
        gc.fillStyle='#bdefff';gc.globalAlpha=f*(sx<.55?.26:.74);
        gc.beginPath();gc.arc(x,y,r+.5*f,0,Math.PI*2);gc.fill();
      }
      const aura=(x,y,r,k)=>{
        const g=gc.createRadialGradient(x,y,0,x,y,r);
        g.addColorStop(0,'#4bddff');g.addColorStop(.4,'#3191f25a');g.addColorStop(1,'#2261ed00');
        gc.fillStyle=g;gc.globalAlpha=k;gc.fillRect(x-r,y-r,r*2,r*2);
      };
      const path=day?[[1497,247],[1255,362],[1595,443],[1214,660]]:[[1499,250],[1259,364],[1592,443],[1218,656]];
      for(let i=0;i<3;i++){
        const [ax,ay]=path[i],[bx,by]=path[i+1];
        const q=(t*.66+3.2-i)%3.2;
        if(q<1){
          const v=Math.sin(q*Math.PI);
          aura(ax+(bx-ax)*q,ay+(by-ay)*q,94,.53*v);
          gc.lineWidth=5;gc.strokeStyle='#72cfff';gc.globalAlpha=v*.78;gc.shadowBlur=17;gc.shadowColor='#43dcff';
          gc.beginPath();gc.moveTo(ax+(bx-ax)*Math.max(0,q-.2),ay+(by-ay)*Math.max(0,q-.2));gc.lineTo(ax+(bx-ax)*q,ay+(by-ay)*q);gc.stroke();gc.shadowBlur=0;
        }
      }
      for(let j=0;j<24;j++){
        const a=t*(.4+j%4*.027)+j*2.54,y=(j*71+t*14)%549;
        const x=1437+Math.sin(a)*(250+Math.cos(j)*39);
        if(x>1250&&x<1600&&Math.cos(a)>.06)continue;
        if(day){
          gc.globalCompositeOperation='source-over';gc.fillStyle='#3579dd';
          gc.globalAlpha=(.21+.33*Math.sin(y*.0055));gc.beginPath();gc.arc(x,y+70,1.2+j%4*.55,0,2*Math.PI);gc.fill();
          gc.globalCompositeOperation='lighter';
        }else aura(x,y+70,3.5+(j%4),.8*Math.sin(y*.0055));
      }
      gc.save();gc.translate(1420,691);gc.scale(1,.18);aura(0,0,180,.32+.22*Math.sin(t*2.43));gc.restore();
      for(let j=0;j<57;j++){
        const f=j/57;
        gc.strokeStyle='#81efff';gc.globalAlpha=(.2+.2*Math.sin(t*(2.3+f)+j*9.57))*(1-f*.7);
        gc.lineWidth=1+j%3*.6;gc.beginPath();
        const x=1417+Math.sin(j*7.8+t*.73)*(52+f*133),y=690+f*136+Math.sin(t*2+j)*2;
        gc.moveTo(x-14,y);gc.lineTo(x+21,y);gc.stroke();
      }
      gc.restore();
    }
  }
  skyId=requestAnimationFrame(skyDraw);
}
function skyStart(){if(!skyId)skyId=requestAnimationFrame(skyDraw)}
new IntersectionObserver(([e])=>{skyVisible=e.isIntersecting;skyStart()}).observe(aurora);
window.addEventListener('stane-motion',()=>{
  if(paused)gc.clearRect(0,0,sky.width,sky.height);
  skyStart();
});
document.addEventListener('visibilitychange',skyStart);
}
