import {play} from './engine.js';
import {describeMove} from './move-events.js';
import {expectedMove,ruleReference,tutorialChapters} from './sylvan-tutorial-lessons.js';
import {classicTutorial,rummikubTutorial} from './variant-tutorial-lessons.js';
import {rummikubCards} from './rummikub.js';

const courses={
 'hunt-escape':{chapters:tutorialChapters,reference:ruleReference},
 remi51:classicTutorial,
 rummikub:rummikubTutorial
};
const previousFinalLessons=new Set(['final-choice','final-top-up','final-finish']);
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const tutorialTerms={
 hunt:['hunt','hunting','hunter','hunters'],pack:['pack','packs'],
 escape:['escape','prey'],path:['path','paths'],
 fox:['fox','foxes'],owl:['owl','owls'],hare:['hare','hares'],toad:['toad','toads'],
 draw:['draw','draws','drew','pool','pickup','pickups'],
 cleanse:['cleanse','cleanses','cleansed','cleansing','add selected'],
 run:['run','runs'],set:['set','sets'],opening:['open','opening','opened'],
 discard:['discard','discards','discarded'],deck:['deck'],play:['play turn','reset turn','rack','kubs','kub'],
 joker:['joker','jokers'],protected:['protected','protection'],available:['unprotected'],
 arise:['ace','aces','arise','arises','arisen'],
 hurry:['h','hs','hurry','hurried'],blaze:['b','blaze','blazed'],quench:['q','qs','quench','quenched'],
 evoke:['e','es','evoke','evoked','evoking','evoker','flee','fleeing','haunt','haunted','banish','banishes'],
 stalk:['stalk','stalks','stalked','stalking'],diversion:['diversion','diversions']
};
const tutorialTermColors=new Map(Object.entries(tutorialTerms).flatMap(([color,words])=>words.map(word=>[word,color])));
const tutorialTermPattern=new RegExp(`\\b(${[...tutorialTermColors.keys()].join('|')})\\b`,'gi');

export function tutorialText(value,variant='hunt-escape'){
 return String(value).split(tutorialTermPattern).map((part,i)=>{
  if(i%2===0||/^[behq]s?$/.test(part))return esc(part);
  const color=tutorialTermColors.get(part.toLowerCase());
  if(variant!=='hunt-escape'&&['hurry','blaze','quench','evoke','stalk','diversion'].includes(color))return esc(part);
  return `<span class="tutorial-term tutorial-term--${color}">${esc(part)}</span>`;
 }).join('');
}

export function playTutorialTurn(lesson,state,action,goal){
 const next=play(state,0,action,()=>.38);
 if(next.fieldNotice)throw Error(next.fieldNotice);
 if(lesson.guide||lesson.targets)return {next,solved:lesson.check(next,state,action)};
 goal??=expectedMove(lesson,lesson.setup());
 const practice=()=>{throw Error('That move is legal, but it doesn’t meet this lesson’s goal. '+lesson.hint);};
 const ids=action.type==='field-play'&&action.source!==undefined?state.fieldGroups[action.source].ids:action.ids;
 const move=action.type==='field-play'?{...action.move,ids}:action;

 // The highlighted cards are examples. Grade the taught action and its result.
 if(goal.type==='meld'&&action.type.startsWith('field-')&&action.type!=='field-play'){
  const exposed=next.melds.find(meld=>!state.melds.some(old=>old.id===meld.id));
  if(!exposed)return {next,solved:false};
  if(!lesson.check(next,state,{type:'meld'}))practice();
 }else if(goal.type==='discard'&&(move.type==='discard'||move.type==='stage-discard')){
  if(next.pendingDiscard)return {next,solved:false};
  const placed=new Set([...(state.pendingDiscard?.ids||[]),...(move.ids||[])]);
  const cards=[...state.hands[0],...state.discardPiles.flat()].filter(card=>placed.has(card.id));
  if(!lesson.check(next,state,{...move,cards}))practice();
 }else{
  const matches=Object.entries(goal).every(([key,value])=>{
   if(key==='ids'||key==='index'||key==='meldId')return true;
   if(key==='source'&&value.startsWith('discard-'))return move.source?.startsWith('discard-');
   return move[key]===value;
  });
  if(!matches||!lesson.check(next,state,move))practice();
 }
 return {next,solved:true};
}

export function createGameTutorial(requested,storage,variant='hunt-escape'){
 if(!Object.hasOwn(courses,variant))variant='hunt-escape';
 const {chapters,reference}=courses[variant];
 const lessons=chapters.flatMap((chapter,chapterIndex)=>chapter.lessons.map(lesson=>({...lesson,chapterIndex})));
 const chapterStarts=chapters.map((_,index)=>lessons.findIndex(lesson=>lesson.chapterIndex===index));
 const progressKey=variant==='hunt-escape'?'sylvan-trail-tutorial-completed':variant+'-tutorial-completed';
 const colorize=value=>tutorialText(value,variant);
 let completed=new Set();
 try{completed=new Set(JSON.parse(storage.getItem(progressKey)||'[]').filter(id=>lessons.some(lesson=>lesson.id===id)));}catch{}
 if(variant==='hunt-escape'&&previousFinalLessons.has(requested))requested='final-challenge';
 let index=Math.max(0,lessons.findIndex(lesson=>lesson.id===requested)),state,goal,solved=false,revision=0,dealNumber=0,moves=[],hintOpen=false,drawBackup=null;
 const lesson=()=>lessons[index];
 const failed=()=>!!state&&!!(lesson().guide||lesson().targets)&&!solved&&(state.turn!==0||state.winner!==null);
 const chapterProgress=(chapterIndex=lesson().chapterIndex)=>{
  const {lessons:chapterLessons}=chapters[chapterIndex];
  const count=chapterLessons.filter(item=>completed.has(item.id)).length;
  return {count,total:chapterLessons.length,complete:count===chapterLessons.length};
 };
 return {
  variant,get index(){return index;},get lesson(){return lesson();},get state(){return state;},
  get solved(){return solved;},get failed(){return failed();},get revision(){return revision;},get moves(){return moves;},get dealNumber(){return dealNumber;},
  load(next){
   index=next;state=lesson().setup();goal=lesson().guide||lesson().targets?null:expectedMove(lesson(),state);
   solved=false;hintOpen=false;drawBackup=null;moves=[];revision++;dealNumber++;
  },
  goal(){
   if(solved||failed())return null;
   return lesson().guide?(hintOpen?lesson().guide(state).goal:null):lesson().targets?lesson().targets(state):goal;
  },
  toggleHint(){hintOpen=!hintOpen;},
  cancelDraw(){
   if(!drawBackup||(!state.mustOpen&&!state.mustHand))throw Error('There is no committed draw to cancel.');
   state=drawBackup;drawBackup=null;moves=[];revision++;
  },
  play(action){
   const wasComplete=chapterProgress().complete;
   const result=playTutorialTurn(lesson(),state,action,goal);
   if(action.type==='draw'&&(result.next.mustOpen||result.next.mustHand))drawBackup=state;
   revision++;
   moves=describeMove(tutorialStateView(state),tutorialStateView(result.next)).map((move,index)=>({...move,id:revision*256+index}));
   state=result.next;solved=result.solved;
   if(solved){completed.add(lesson().id);try{storage.setItem(progressKey,JSON.stringify([...completed]));}catch{}}
   return !wasComplete&&chapterProgress().complete;
  },
  recap(){
   const progress=chapterProgress();
   if(!progress.complete)return '';
   const chapter=chapters[lesson().chapterIndex];
   const remaining=item=>!completed.has(item.id);
   const following=lessons.findIndex((item,i)=>i>index&&remaining(item));
   const next=following>=0?following:lessons.findIndex(remaining);
   return `<div class="tutorial-recap">
    <p class="eyebrow">Chapter complete · ${progress.count}/${progress.total} lessons solved</p>
    <h2 id="tutorial-recap-title" tabindex="-1">${colorize(chapter.title)}</h2>
    <h3>What you learned</h3>
    <p>${colorize(chapter.recap)}</p>
    <h3>Why it matters</h3>
    <p>${colorize(chapter.why)}</p>
    ${next<0?`<p>All ${lessons.length} tutorial lessons solved.</p>`:''}
    <div class="tutorial-recap-actions">
     <button type="button" data-recap-close ${next<0?'class="primary"':''}>View table</button>
     ${next<0?'':`<button type="button" class="primary" data-recap-next="${next}">Continue tutorial →</button>`}
    </div>
   </div>`;
  },
  markup(){
   const current=lesson(),guided=current.goal?.type==='meld',challenge=current.guide;
   const hint=challenge?challenge(state).hint:guided?'Drag the orange cards onto the highlighted lane. Drop each new card onto the group you started. If cards land separately, select their groups to combine them.':current.hint;
   const progress=chapterProgress();
   const instruction=guided&&state.fieldGroups.length>1?
    'The cards landed in separate groups. Select the orange groups to combine them.':({
    'open-pack':'Drag the two 8s to the Packs lane. Leave cards in your hand for the Cleanse.',
    'build-path':'Drag Hare 4, Hare 6, and the Joker to the Paths lane. Build them into one group.',
    'trigger-diversion':'Drag Hare 5, 6, and 7 into one group in the Paths lane.',
    'stalk':'Use the Stalk button for Moss’s highlighted Hare Path.',
    'diversion-clear':'Use the highlighted Clear Stalk button to free your Hare Path and win.'
   })[current.id]||current.instruction;
   return `<section id="tutorial-guide" class="pass-screen tutorial-guide" aria-labelledby="tutorial-heading"><div class="tutorial-guide-inner">
    <nav class="tutorial-chapters" aria-label="Tutorial chapters">
     ${chapters.map((chapter,i)=>{
      const {count,total,complete}=chapterProgress(i);
      return `<button type="button" data-chapter-start="${chapterStarts[i]}" aria-label="${esc(`Chapter ${i+1}, ${chapter.title}, ${count} of ${total} lessons solved`)}" ${i===current.chapterIndex?'aria-current="true"':''} ${complete?'data-chapter-complete':''}>${i+1}. ${esc(chapter.title)}</button>`;
     }).join('')}
    </nav>
    <div class="tutorial-guide-copy">
     <span class="eyebrow">Lesson ${index+1} of ${lessons.length}</span>
     <h2 id="tutorial-heading" tabindex="-1">${colorize(current.title)}</h2>
     <p id="tutorial-instruction" aria-live="polite">${colorize(solved?current.feedback:failed()?current.failedFeedback||'That turn ended. Replay to practice the move for this lesson.':instruction)}</p>
     <p class="tutorial-chapter-progress">Chapter ${current.chapterIndex+1} · ${progress.count}/${progress.total} solved</p>
     <div class="tutorial-guide-details">
      ${solved||failed()?'':challenge?
       `<button type="button" class="text-button" data-final-hint aria-expanded="${hintOpen}" aria-controls="final-hint">${hintOpen?'Hide hint':'Hint'}</button><p id="final-hint" ${hintOpen?'':'hidden'}>${hintOpen?colorize(hint):''}</p>`:
       `<details><summary>Hint</summary><p>${colorize(hint)}</p></details>`}
      ${progress.complete?'<button type="button" class="text-button" data-open-recap>Chapter recap</button>':''}
      <details><summary>Rules reference</summary><p>${completed.size} of ${lessons.length} lessons complete</p>${reference.map(([title,description])=>`<h3>${colorize(title)}</h3><p>${colorize(description)}</p>`).join('')}</details>
     </div>
    </div>
    <div class="tutorial-guide-actions">
     <button type="button" data-lesson-step="-1" ${index===0?'disabled':''}>Back</button>
     <button type="button" id="tutorial-replay" data-lesson-step="0">Replay</button>
     ${solved&&index<lessons.length-1?'<button type="button" id="tutorial-next" class="orange" data-lesson-step="1">Next lesson →</button>':''}
     <button type="button" class="rose tutorial-exit" data-tutorial-exit ${solved&&index===lessons.length-1?'id="tutorial-next"':''}>Exit tutorial</button>
    </div>
   </div></section>`;
  }
 };
}

export function tutorialRoomView(tutorial){
 const state=tutorial.state;
 return {
  code:tutorial.variant+'-tutorial',phase:'game',mode:'local',host:0,you:0,players:state.names,
  seatTypes:['human','bot'],seated:[true,true],round:1,dealNumber:tutorial.dealNumber,revision:tutorial.revision,
  options:state.options,completedGames:0,moves:tutorial.moves,state:tutorialStateView(state)
 };
}

function tutorialStateView(state){
 const cards=rummikubCards(state);
 return {...state,hands:state.hands.map((hand,i)=>i===0?hand:hand.map(()=>({hidden:true}))),
   stock:state.stock.map(()=>({hidden:true})),fieldGroups:state.fieldGroups.map(group=>({
    owner:group.owner,cards:group.ids.map(id=>cards.get(id))
   }))
 };
}

export function paintTutorialTargets(goal,selectedMeld,role){
 if(!goal)return;
 const board=document.querySelector('.movement-game');
 const mark=selector=>board.querySelectorAll(selector).forEach(element=>element.classList.add('tutorial-accent'));
 goal.ids?.forEach(id=>mark(`.hand [data-card="${CSS.escape(id)}"]:not(.meld-area *)`));
 if(goal.selector)mark(goal.selector);
 if(goal.type==='draw'){
  mark(goal.source==='stock'?'#draw-stock':goal.source==='discard'?'#discard-pile':`#hunt-discard-${goal.source.at(-1)}`);
 }
 if(goal.type==='meld'){
  const lane=board.querySelector(`[data-sylvan-lane="${role==='escape'?'path':'party'}"]`);
  const drafts=lane?.querySelectorAll('[data-field-group]');
  if(drafts?.length)drafts.forEach(draft=>draft.classList.add('tutorial-accent'));
  else lane?.classList.add('tutorial-accent');
 }
 if(goal.type==='layoff'){
  mark(`[data-table-meld="${goal.index}"]`);
  if(selectedMeld===goal.index)mark(`[data-extend="${goal.index}"]`);
 }
 if(goal.meldId)mark(`[data-meld-id="${CSS.escape(goal.meldId)}"]`);
 if(goal.type==='stalk')mark(`[data-stalk="${CSS.escape(goal.meldId)}"]`);
 if(goal.type==='diversion'&&goal.choice==='clear')mark(`[data-diversion-clear="${CSS.escape(goal.meldId)}"]`);
 if(goal.type==='diversion'&&goal.choice==='draw')mark('#diversion-draw');
 if(goal.type==='evoke')mark('#evoke-pack:not(:disabled)');
 if(goal.type==='discard')mark('#discard');
 if(goal.type==='bonus-discard')mark('#hunt-bonus-discard');
 if(goal.type==='stalk-pass')mark('#stalk-pass');
 if(goal.type==='skip-hurry-draw')mark('#skip-hurry-draw');
}
