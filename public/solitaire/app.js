import {cardLabel,cornerMarkup,faceMarkup,foundationMarker,suitLabel} from './cards.js';

const games=[
 {id:'klondike',title:'Klondike',settings:'Draw one',summary:'Build four foundations from Ace to King.',rules:['Move descending runs in alternating colors. Empty columns take a King or a run beginning with a King.','Draw one from the stock. Tap the empty stock to cycle the waste back. Build each foundation upward in one suit.']},
 {id:'klondike-three',title:'Klondike',settings:'Draw three',summary:'The familiar game with three-card draws.',rules:['Build descending, alternating-color runs and fill empty columns with Kings. Sort all four suits into foundations from Ace to King.','Draw up to three cards at a time. Only the top of the waste is playable. The empty stock cycles the remaining waste back.']},
 {id:'freecell',title:'FreeCell',summary:'Four spare cells. Every card face up.',rules:['Move cards into any of the four empty cells for temporary storage. Build down in alternating colors on the table. Any card may start an empty column.','You can move a run if you have enough free cells and empty columns to move its cards one at a time. Build four single-suit foundations from Ace to King.']},
 {id:'spider',title:'Spider',settings:'One suit',summary:'Untangle eight complete descending runs.',rules:['Build from King down to Ace. A complete same-suit run moves off the table automatically. Clear eight runs to win.','Empty columns accept any card or movable run. Deal ten cards from the stock only when every column has a card.']},
 {id:'spider-two',title:'Spider',settings:'Two suits',summary:'Stack across suits. Move in suit.',rules:['You can build down across suits. A run can move together only when every card has the same suit. A complete same-suit King-to-Ace run clears.','Fill all empty columns before dealing another ten cards. Clear eight runs to win.']},
 {id:'spider-four',title:'Spider',settings:'Four suits',summary:'The full two-deck Spider challenge.',rules:['Build down regardless of suit. You can move only single cards or descending runs in one suit. A complete same-suit King-to-Ace run clears.','A stock deal adds one card to every column, and requires all columns occupied. Clear eight runs to win.']},
 {id:'pyramid',title:'Pyramid',summary:'Pair exposed ranks to make thirteen.',rules:['Remove two exposed cards whose ranks add to 13. A King removes on its own, an Ace counts 1, a Jack 11 and a Queen 12.','An uncovered pyramid card or the waste top may be part of a pair. Advance the stock one card at a time. Clear the pyramid to win.']},
 {id:'golf',title:'Golf',summary:'Clear the columns one rank at a time.',rules:['Play an exposed column card one rank higher or lower than the waste top. Suits do not matter. Ranks do not wrap, and nothing plays onto a King.','Draw from the stock when you need a new waste card. One pass through the stock. Clear all seven columns to win.']},
 {id:'yukon',title:'Yukon',summary:'Move entire tails, even out of sequence.',rules:['Choose any face-up card and move every card below it together. The first card of the moved group must land one rank lower and in the opposite color.','Only a King can start an empty column. There is no stock. Build four foundations upward by suit.']}
];
const byId=new Map(games.map(game=>[game.id,game]));
const families=[
 {id:'klondike',label:'Cards per draw',options:[['klondike','1'],['klondike-three','3']]},
 {id:'freecell',options:[['freecell']]},
 {id:'spider',label:'Suits',options:[['spider','1'],['spider-two','2'],['spider-four','4']]},
 {id:'pyramid',options:[['pyramid']]},
 {id:'golf',options:[['golf']]},
 {id:'yukon',options:[['yukon']]}
];
const app=document.getElementById('solitaire');
const headerOptions=document.getElementById('sol-header-options');
const playTitle=document.getElementById('sol-play-title');
const rules=document.getElementById('sol-rules');
const storageKey='fablewood-solitaire-v1';
const suits=['hearts','diamonds','clubs','spades'];
const read=key=>{try{return JSON.parse(localStorage.getItem(key));}catch{return null;}};
const write=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));}catch{}};
const saveKey=id=>storageKey+':'+id;
const saved=id=>{const entry=read(saveKey(id));return entry?.state?.variant===id&&Array.isArray(entry.state.piles)?entry:null;};
const gameHref=id=>id?'?game='+id:'/solitaire/index.html';
const currentRoute=()=>new URLSearchParams(location.search).get('game');
let deck=read(storageKey+':deck')==='standard'?'standard':'woodland';
const preferences=read(storageKey+':rules')||{};
const lastGame=read(storageKey+':last');
let chosenFamily=families.find(family=>family.id===preferences.family)||
 families.find(family=>family.options.some(([id])=>id===lastGame))||families[0];
const chosenOptions=Object.fromEntries(families.map(family=>[family.id,
 family.options.find(([id])=>id===preferences.options?.[family.id])?.[0]||
 family.options.find(([id])=>id===lastGame)?.[0]||family.id]));
let engine,state=null,legal=[],selected=null,hint=null,historyLog=[],steps=0,message='',routeVersion=0;
let drag,suppressClick=false;
const eq=(a,b)=>a?.from===b.from&&a?.index===b.index;
const pileOf=id=>state.piles.find(pile=>pile.id===id);
const pileSuit=pile=>suits.find(suit=>pile.id==='foundation-'+suit);
const pileLabel=pile=>pileSuit(pile)?suitLabel(pileSuit(pile),deck):pile.label;

function deckControls(){
 return `<div class="sol-deck-picker"><span id="sol-deck-label">Deck</span>
 <div role="group" aria-labelledby="sol-deck-label">
 <button type="button" data-deck="woodland" aria-pressed="${deck==='woodland'}"><img src="/art/card-kit/assets/heads/hivis/fox-head-hivis.svg?v=contour-stroke-7" alt=""> Woodland</button>
 <button type="button" data-deck="standard" aria-pressed="${deck==='standard'}"><span aria-hidden="true">♠</span> Standard</button>
 </div></div>`;
}
function renderHeader(game){
 playTitle.hidden=!game;
 playTitle.innerHTML=game?`${game.title}${game.settings?` <small>${game.settings}</small>`:''}`:'';
 headerOptions.innerHTML=deckControls()+(game?'<button type="button" data-action="rules" aria-haspopup="dialog">Rules</button>':'');
}
const tableDiagrams={
 klondike:{top:'■ □ · □ □ □ □',stacks:[1,2,3,4,5,6,7]},
 freecell:{top:'□ □ □ □ · □ □ □ □',stacks:[5,5,5,5,4,4,4,4]},
 spider:{top:'■ · □ □ □ □',stacks:[5,5,5,5,4,4,4,4,4,4]},
 golf:{top:'■ ■',stacks:[3,3,3,3,3,3,3]},
 yukon:{top:'□ □ □ □',stacks:[1,4,5,6,7,6,7]}
};
function variantDiagram(id){
 const chip=()=>'<i></i>';
 if(id==='pyramid')return `<span class="sol-tile-diagram sol-diagram-pyramid" aria-hidden="true">
  ${[1,2,3,4].map(count=>`<span>${chip().repeat(count)}</span>`).join('')}</span>`;
 const {top,stacks}=tableDiagrams[id];
 return `<span class="sol-tile-diagram sol-diagram-${id}" aria-hidden="true">
  <span class="sol-diagram-top">${top.split(' ').map(part=>`<i class="${part==='■'?'filled':part==='·'?'blank':''}"></i>`).join('')}</span>
  <span class="sol-diagram-stacks">${stacks.map(count=>`<i style="--stack:${count}"></i>`).join('')}</span>
 </span>`;
}
function chooseGame(id){
 chosenFamily=families.find(family=>family.options.some(([option])=>option===id));
 chosenOptions[chosenFamily.id]=id;
 write(storageKey+':rules',{family:chosenFamily.id,options:chosenOptions});
}
function renderCollection(){
 renderHeader();
 const game=byId.get(chosenOptions[chosenFamily.id]);
 const options=chosenFamily.label?`<div class="sol-rule-row"><span id="sol-option-label">${chosenFamily.label}</span>
  <div class="sol-rule-options" role="group" aria-labelledby="sol-option-label">
   ${chosenFamily.options.map(([id,label])=>`<button type="button" data-rule-option="${id}" aria-pressed="${game.id===id}">${label}</button>`).join('')}
  </div></div>`:'';
 app.className='sol-collection';
 app.innerHTML=`<section class="sol-intro" aria-labelledby="sol-title">
  <h1 id="sol-title">Solitaire</h1>
 </section>
 <section class="sol-launch-panel" aria-labelledby="sol-variant-title">
  <h2 id="sol-variant-title">Choose a game variant</h2>
  <div class="sol-launch-grid" role="group" aria-labelledby="sol-variant-title">${families.map(family=>{
   const variant=byId.get(family.id);
   return `<button type="button" class="sol-launch-card" data-variant="${family.id}" aria-pressed="${chosenFamily.id===family.id}" aria-controls="sol-variant-rules">
    <span class="sol-tile-copy"><strong>${variant.title}</strong><small>${variant.summary}</small></span>${variantDiagram(family.id)}
   </button>`;
  }).join('')}</div>
 </section>
 <section class="sol-settings-panel" id="sol-variant-rules" aria-labelledby="sol-variant-rules-title">
  <h2 id="sol-variant-rules-title">${game.title} rules</h2>
  ${options}
  <div class="sol-setting-copy">${game.rules.map(rule=>`<p>${rule}</p>`).join('')}</div>
 </section>
 <div class="sol-start-row"><a class="sol-button sol-primary" href="${gameHref(game.id)}" data-game="${game.id}">${saved(game.id)?'Resume game':'Start game'}</a></div>`;
}

function save(){
 write(saveKey(state.variant),{state,steps});
 write(storageKey+':last',state.variant);
}
function newDeal(seed=crypto.getRandomValues(new Uint32Array(1))[0]){
 state=engine.createDeal(state.variant,seed);
 historyLog=[];steps=0;selected=null;hint=null;message='';
 save();renderBoard();
}

async function openGame(id,{push=false}={}){
 const version=++routeVersion;
 const game=byId.get(id);
 if(!game){state=null;renderCollection();return;}
 chooseGame(id);
 if(push)history.pushState(null,'',gameHref(id));
 try{
  engine??=await import('./engine.js');
  if(version!==routeVersion)return;
  const backup=saved(id);
  state=backup?.state??engine.createDeal(id,crypto.getRandomValues(new Uint32Array(1))[0]);
  try{engine.legalMoves(state);}catch{state=engine.createDeal(id,crypto.getRandomValues(new Uint32Array(1))[0]);}
  steps=state===backup?.state&&Number.isInteger(backup.steps)?backup.steps:0;
  historyLog=[];selected=null;hint=null;message='';save();renderBoard();
  if(push){window.scrollTo(0,0);document.getElementById('sol-play-title').focus({preventScroll:true});}
 }catch{
  if(version!==routeVersion)return;
  state=null;renderCollection();
  app.insertAdjacentHTML('afterbegin','<p class="sol-load-error" role="alert">The game could not load. Select a game to try again.</p>');
 }
}

function countCards(kind){return state.piles.filter(p=>p.kind===kind).reduce((n,p)=>n+p.cards.length,0);}
function gameProgress(){
 if(state.variant.startsWith('spider'))return `${countCards('foundation')/13}/8 runs cleared`;
 if(state.variant==='pyramid')return `${28-countCards('pyramid')}/28 pyramid cards cleared`;
 if(state.variant==='golf')return `${35-countCards('tableau')}/35 cards cleared`;
 return `${countCards('foundation')}/52 in foundations`;
}

function cardButton(pile,index,{fanned=false,offset=0}={}){
 const card=pile.cards[index],clickable=card.faceUp&&(legal.some(move=>move.from===pile.id&&move.index===index)||index===pile.cards.length-1||pile.kind==='pyramid');
 if(!clickable)return `<span class="card sol-card ${card.faceUp?'':'sol-down'}" style="--offset:${offset}" aria-hidden="true">${faceMarkup(card,deck)}${fanned?cornerMarkup(card,deck):''}</span>`;
 const active=eq(selected,{from:pile.id,index}),clued=eq(hint,{from:pile.id,index})||hint?.type==='pair'&&hint.to===pile.id&&hint.targetIndex===index;
 return `<button type="button" class="card sol-card${clued?' sol-hinted':''}" data-card-source="${index}" style="--offset:${offset}" aria-pressed="${active}" aria-label="${cardLabel(card,deck)}">${faceMarkup(card,deck)}${fanned?cornerMarkup(card,deck):''}</button>`;
}
function emptySlot(pile){
 const suit=pileSuit(pile);
 const marker=suit?foundationMarker(suit,deck):pile.kind==='cell'?'◇':'';
 return `<button type="button" class="sol-slot" data-slot aria-label="${pileLabel(pile)} empty">${marker}</button>`;
}
function wasteFan(pile){
 const top=pile.cards.length-1,lower=pile.cards.slice(-3,-1);
 return `<div class="sol-waste-fan">${lower.map((card,i)=>`<span class="card sol-waste-under" style="--fan-index:${i}" aria-label="${cardLabel(card,deck)}">${faceMarkup(card,deck)}${cornerMarkup(card,deck)}</span>`).join('')}
  <div class="sol-waste-top" style="--fan-index:${lower.length}">${cardButton(pile,top)}</div></div>`;
}
function pileMarkup(pile){
 if(pile.kind==='stock'){
  const action=legal.some(move=>move.type==='draw'&&move.from===pile.id);
  return `<div class="sol-pile sol-stock ${hint?.from===pile.id?'sol-pile-hint':''}" data-pile="${pile.id}">
   <button type="button" class="card sol-card sol-draw ${pile.cards.length?'':'sol-slot'}" data-draw ${action?'':'disabled'} aria-label="${pile.cards.length?'Draw from stock, '+pile.cards.length+' left':'Recycle stock'}">
   ${pile.cards.length?faceMarkup({faceUp:false},deck):'<span aria-hidden="true">↻</span>'}</button><span class="sol-pile-label">Stock · ${pile.cards.length}</span></div>`;
 }
 const clued=hint?.type!=='pair'&&hint?.to===pile.id;
 const fanned=pile.kind==='tableau';
 let concealed=0,shown=0;
 const cards=fanned?pile.cards.map((card,index)=>{
  const offset=`calc(${concealed} * var(--fan-down) + ${shown} * var(--fan-up))`;
  if(card.faceUp)shown++;else concealed++;
  return cardButton(pile,index,{fanned:index!==pile.cards.length-1,offset});
 }).join(''):pile.cards.length?
  (pile.kind==='waste'&&state.variant==='klondike-three'?wasteFan(pile):cardButton(pile,pile.cards.length-1,{fanned:pile.kind==='pyramid'&&pile.row<6})):
  emptySlot(pile);
 const height=fanned?` style="--down:${concealed};--up:${shown};--last-gap:var(--fan-${pile.cards.at(-1)?.faceUp?'up':'down'})"`:pile.kind==='pyramid'?` style="--position:${7-pile.row+2*pile.column};--row:${pile.row+1}"`:'';
 return `<div class="sol-pile sol-${pile.kind}${clued?' sol-pile-hint':''}" data-pile="${pile.id}"${height}>
 ${fanned&& !pile.cards.length?emptySlot(pile):cards}
 ${fanned||pile.kind==='pyramid'?'':`<span class="sol-pile-label">${pileLabel(pile)}${pile.kind==='waste'&&pile.cards.length?' · '+pile.cards.length:''}</span>`}</div>`;
}

function renderBoard(){
 legal=engine.legalMoves(state);
 const status=engine.gameStatus(state);
 const game=byId.get(state.variant),spider=state.variant.startsWith('spider'),pyramid=state.variant==='pyramid';
 renderHeader(game);
 const tableau=state.piles.filter(p=>p.kind==='tableau'||p.kind==='pyramid');
 const foundations=state.piles.filter(p=>p.kind==='foundation');
 const drawPiles=state.piles.filter(p=>p.kind==='stock'||p.kind==='waste'||p.kind==='cell');
 const out=spider?`<p class="sol-cleared-runs">Cleared runs <strong>${countCards('foundation')/13} / 8</strong></p>`:
  pyramid?`<p class="sol-cleared-runs">Removed cards <strong>${countCards('foundation')}</strong></p>`:
  foundations.map(pileMarkup).join('');
 app.className='sol-game';
 app.innerHTML=`<section class="sol-turn-strip" aria-label="Turn controls"><div class="sol-turn-inner">
  <div><div class="sol-turn-title"><h2>${status==='won'?'Deal complete':status==='blocked'?'Deal blocked':'Your turn'}</h2>
   <p class="sol-progress">${gameProgress()} <span>·</span> ${steps} ${steps===1?'move':'moves'}</p></div>
   <p class="sol-status" role="status">${status==='won'?'You won this deal.':status==='blocked'?'No legal moves remain. Undo a move or start a new deal.':message||'Select a card, then its destination. You can also drag.'}</p></div>
  <div class="sol-toolbar">
   <button type="button" data-action="undo" ${historyLog.length?'':'disabled'}>Undo</button>
   <button type="button" data-action="hint" ${legal.length&&status!=='won'?'':'disabled'}>Hint</button>
   <button type="button" data-action="restart">Restart</button>
   <button type="button" class="sol-primary" data-action="new">New deal</button>
   <a class="sol-button sol-leave" href="/solitaire/index.html" data-collection>Leave table</a>
  </div>
 </div></section>
 <section class="sol-table" aria-label="${game.title} board" style="--columns:${pyramid?7:tableau.length}">
  <div class="sol-board-top"><div class="sol-pile-row">${drawPiles.map(pileMarkup).join('')}</div><div class="sol-pile-row">${out}</div></div>
  <div class="${pyramid?'sol-pyramid-board':'sol-tableau-board'}">${tableau.map(pileMarkup).join('')}</div>
 </section>`;
}

function focusCard(cardId,pileId){
 const pile=[...app.querySelectorAll('[data-pile]')].find(node=>node.dataset.pile===pileId);
 const index=pileOf(pileId)?.cards.findIndex(card=>card.id===cardId);
 const target=index>=0?pile?.querySelector(`[data-card-source="${index}"]`):null;
 (target||pile?.querySelector('button:enabled')||app.querySelector('[data-action="undo"]:enabled'))?.focus({preventScroll:true});
}
function commit(move,focus=false){
 const card=pileOf(move.from)?.cards[move.index];
 const next=engine.applyMove(state,move);
 historyLog.push({state,steps});
 if(historyLog.length>120)historyLog.shift();
 state=next;steps++;selected=null;hint=null;message='';save();renderBoard();
 if(focus)focusCard(card?.id,move.to||move.from);
}
function useCard(pileId,index,focus=false){
 if(index!==null&&selected&&selected.from===pileId&&selected.index===index){selected=null;message='';renderBoard();if(focus)focusCard(pileOf(pileId).cards[index].id,pileId);return;}
 if(selected){
  const move=legal.find(item=>eq(selected,item)&&item.to===pileId&&(item.type!=='pair'||item.targetIndex===index));
  if(move){commit(move,focus);return;}
 }
 if(index===null)return;
 const solo=legal.find(move=>move.type==='remove'&&move.from===pileId&&move.index===index);
 if(solo){commit(solo,focus);return;}
 const destinations=legal.filter(move=>move.from===pileId&&move.index===index);
 if(destinations.length){selected={from:pileId,index};message='Choose where to play the selected card.';hint=null;renderBoard();if(focus)focusCard(pileOf(pileId).cards[index].id,pileId);}
 else if(selected){message='That play is unavailable. Choose another target or select a different card.';app.querySelector('.sol-status').textContent=message;}
}
function showRules(){
 const game=byId.get(state.variant);
 rules.innerHTML=`<div class="sol-rules-head"><h2 id="sol-rules-title">${game.title} ${game.settings||''}</h2><form method="dialog"><button type="submit">Close</button></form></div>
  ${game.rules.map(rule=>`<p>${rule}</p>`).join('')}
  ${deck==='woodland'?'<p>Woodland ranks use H for 10, B for Jack, Q for Queen, and E for King. Fox and Hare are the warm suits. Owl and Toad are the cool suits.</p>':''}`;
 rules.showModal();
}
function showHint(){
 const next=legal.find(move=>move.type==='remove'||move.type==='pair'||pileOf(move.to)?.kind==='foundation')||legal.find(move=>move.type==='move')||legal[0];
 if(!next)return;
 const pile=pileOf(next.from),card=pile.cards[next.index],target=pileOf(next.to);
 hint=next;selected=null;
 message=next.type==='draw'?'Try the stock.':next.type==='remove'?'Remove the exposed King.':next.type==='pair'?`Pair ${cardLabel(card,deck)} with ${cardLabel(target.cards[next.targetIndex],deck)}.`:`Try ${cardLabel(card,deck)} on ${pileLabel(target)}.`;
 renderBoard();app.querySelector('[data-action="hint"]')?.focus({preventScroll:true});
}

headerOptions.addEventListener('click',event=>{
 const pick=event.target.closest('[data-deck]');
 if(pick){
  deck=pick.dataset.deck;write(storageKey+':deck',deck);
  state?renderBoard():renderCollection();
  headerOptions.querySelector(`[data-deck="${deck}"]`)?.focus({preventScroll:true});
 }else if(state&&event.target.closest('[data-action="rules"]'))showRules();
});
app.addEventListener('click',event=>{
 if(suppressClick){suppressClick=false;return;}
 const variant=event.target.closest('[data-variant],[data-rule-option]');
 if(variant){
  const family=variant.dataset.variant;
  const id=family?chosenOptions[family]:variant.dataset.ruleOption;
  chooseGame(id);renderCollection();
  app.querySelector(family?`[data-variant="${family}"]`:`[data-rule-option="${id}"]`)?.focus({preventScroll:true});
  return;
 }
 const link=event.target.closest('[data-game],[data-collection]');
 if(link){
  if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  event.preventDefault();
  if(link.hasAttribute('data-collection')){history.pushState(null,'',gameHref());openGame();window.scrollTo(0,0);}
  else openGame(link.dataset.game,{push:true});
  return;
 }
 if(!state)return;
 const button=event.target.closest('[data-action]');
 if(button){
  const action=button.dataset.action;
  if(action==='hint')showHint();
  if(action==='new')newDeal();
  if(action==='restart')newDeal(state.seed);
  if(action==='undo'&&historyLog.length){
   ({state,steps}=historyLog.pop());selected=null;hint=null;message='Move undone.';save();renderBoard();
   (app.querySelector('[data-action="undo"]:enabled')||app.querySelector('[data-action="hint"]:enabled'))?.focus({preventScroll:true});
  }
  return;
 }
 const node=event.target.closest('[data-pile]');
 if(!node)return;
 const pileId=node.dataset.pile;
 if(event.target.closest('[data-draw]')){
  const draw=legal.find(move=>move.type==='draw'&&move.from===pileId);
  if(draw)commit(draw,event.detail===0);
  return;
 }
 const card=event.target.closest('[data-card-source]');
 useCard(pileId,card?Number(card.dataset.cardSource):null,event.detail===0);
});
app.addEventListener('dblclick',event=>{
 const card=event.target.closest('[data-card-source]');
 if(!state||!card)return;
 const from=card.closest('[data-pile]').dataset.pile,index=Number(card.dataset.cardSource);
 const move=legal.find(item=>item.type==='move'&&item.from===from&&item.index===index&&pileOf(item.to)?.kind==='foundation');
 if(move)commit(move);
});

app.addEventListener('pointerdown',event=>{
 suppressClick=false;
 if(!state||event.button!==0)return;
 const target=event.target.closest('[data-card-source]');
 if(!target)return;
 const from=target.closest('[data-pile]').dataset.pile,index=Number(target.dataset.cardSource);
 if(!legal.some(move=>move.from===from&&move.index===index&&move.to))return;
 drag={pointer:event.pointerId,x:event.clientX,y:event.clientY,from,index};
});
app.addEventListener('pointermove',event=>{
 if(!drag||drag.pointer!==event.pointerId)return;
 if(!drag.active&&Math.hypot(event.clientX-drag.x,event.clientY-drag.y)>8){
  drag.active=true;app.setPointerCapture(event.pointerId);
  const card=pileOf(drag.from).cards[drag.index];
  drag.ghost=document.createElement('div');drag.ghost.className='card sol-drag-ghost';drag.ghost.innerHTML=faceMarkup(card,deck);
  document.body.append(drag.ghost);
 }
 if(drag.active)drag.ghost.style.transform=`translate(${event.clientX+10}px,${event.clientY+10}px)`;
});
function finishDrag(event){
 if(!drag||drag.pointer!==event.pointerId)return;
 const source=drag;drag=null;source.ghost?.remove();
 if(!source.active||event.type==='pointercancel')return;
 suppressClick=true;
 const target=document.elementFromPoint(event.clientX,event.clientY);
 const destination=target?.closest('[data-pile]'),index=Number(target?.closest('[data-card-source]')?.dataset.cardSource);
 const move=legal.find(item=>eq(source,item)&&item.to===destination?.dataset.pile&&(item.type!=='pair'||item.targetIndex===index));
 if(move)commit(move);
}
app.addEventListener('pointerup',finishDrag);
app.addEventListener('pointercancel',finishDrag);
window.addEventListener('keydown',event=>{if(event.key==='Escape'&&selected&&!rules.open){selected=null;hint=null;message='';renderBoard();}});
window.addEventListener('popstate',()=>openGame(currentRoute()));
openGame(currentRoute());
