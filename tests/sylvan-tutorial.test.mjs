import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {tutorialChapters,expectedMove} from '../public/sylvan-tutorial-lessons.js';
import {classicTutorial,rummikubTutorial} from '../public/variant-tutorial-lessons.js';
import {playTutorialTurn,createGameTutorial,tutorialRoomView,tutorialText} from '../public/game-tutorial.js';

const lessons=tutorialChapters.flatMap(chapter=>chapter.lessons);
const cardIds=s=>[...s.hands.flat(),...s.stock,...s.discardPiles.flat(),...s.melds.flatMap(m=>m.cards)].map(c=>c.id).sort();

test('the actual game controls complete every lesson and preserve all 216 cards',()=>{
 const keys=new Set();
 for(const lesson of lessons){
  assert.ok(!keys.has(lesson.id),lesson.id);keys.add(lesson.id);
  if(lesson.guide)continue;
  const original=lesson.setup(),goal=expectedMove(lesson,original);
  let state=original,result;
  if(goal.type==='meld'){
   for(const [index,id] of goal.ids.entries()){
    result=playTutorialTurn(lesson,state,index===0?{type:'field-stage',ids:[id]}:{type:'field-merge',index:0,ids:[id]},goal);
    assert.equal(result.solved,index===goal.ids.length-1,lesson.id);
    state=result.next;
   }
  }else{
   const move=['discard','layoff'].includes(goal.type)?
    {type:'field-play',ids:goal.ids,move:{type:goal.type,index:goal.index}}:goal;
   result=playTutorialTurn(lesson,state,move,goal);
   state=result.next;
  }
  assert.ok(result.solved,lesson.id);
  assert.equal(original.winner,null,lesson.id);
  assert.equal(new Set(cardIds(original)).size,216,lesson.id);
  assert.deepEqual(cardIds(state),cardIds(original),lesson.id);
 }
});

test('partial cleanses defer grading until the last card and still require the taught outcome',()=>{
 const lesson=lessons[0],state=lesson.setup(),goal=expectedMove(lesson,state);
 const wrong=state.hands[0].find(card=>!goal.ids.includes(card.id)).id;
 const mixed=playTutorialTurn(lesson,state,{type:'stage-discard',ids:[wrong],pileIndex:0});
 assert.equal(mixed.solved,false);
 assert.throws(()=>playTutorialTurn(lesson,mixed.next,{type:'stage-discard',ids:goal.ids.slice(0,1),pileIndex:1}),/doesn’t meet this lesson’s goal/);
 const first=playTutorialTurn(lesson,state,{type:'stage-discard',ids:goal.ids.slice(0,1),pileIndex:0});
 assert.equal(first.solved,false);
 const last=playTutorialTurn(lesson,first.next,{type:'stage-discard',ids:goal.ids.slice(1),pileIndex:1});
 assert.equal(last.solved,true);
 assert.equal(last.next.roles[0],'hunt');
});

test('Sylvan lessons accept different legal cards or piles that teach the same outcome',()=>{
 const tryMove=(id,action)=>{
  const lesson=lessons.find(item=>item.id===id),state=lesson.setup();
  const cards=(...faces)=>faces.map(([suit,rank])=>state.hands[0].find(card=>card.suit===suit&&card.rank===rank).id);
  return playTutorialTurn(lesson,state,action(cards));
 };
 assert.ok(tryMove('second-turn',()=>({type:'draw',source:'discard-1'})).solved);
 assert.ok(tryMove('keep-spirit',cards=>({type:'discard',ids:cards(['owl',8],['hare',5])})).solved);
 assert.throws(()=>tryMove('keep-spirit',cards=>({type:'discard',ids:cards(['toad',6],['hare',5])})),/doesn’t meet this lesson’s goal/);
 assert.ok(tryMove('end-turn',cards=>({type:'discard',ids:cards(['hare',4],['owl',5])})).solved);
 assert.ok(tryMove('blaze',cards=>({type:'discard',ids:cards(['fox',11],['hare',6])})).solved);
 assert.ok(tryMove('pay-quench',cards=>({type:'discard',ids:cards(['fox',1],['owl',4],['fox',3],['owl',5])})).solved);
 assert.throws(()=>tryMove('pay-quench',cards=>({type:'discard',ids:cards(['toad',5],['owl',4],['fox',3],['owl',5])})),/doesn’t meet this lesson’s goal/);
 assert.ok(tryMove('bonus-cleanse',cards=>({type:'bonus-discard',ids:cards(['owl',2])})).solved);
 assert.ok(tryMove('joker-spirit',cards=>({type:'discard',ids:cards(['hare',6],['joker',0])})).solved);
});

test('tutorial uses the regular Sylvan game and passes its view only visible cards',()=>{
 const tutorial=createGameTutorial('',new Map());
 tutorial.load(0);
 const {state}=tutorialRoomView(tutorial);
 assert.ok(state.hands[0].every(card=>card.id));
 assert.ok(state.hands[1].every(card=>card.hidden&&!card.id));
 assert.ok(state.stock.every(card=>card.hidden&&!card.id));
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(app,/data-tutorial-launch href=/);
 assert.match(app,/hunt-escape-game">\$\{tutorial\?\.markup\(\)/);
 assert.match(tutorial.markup(),/pass-screen tutorial-guide/);
});

test('chapter recaps unlock once all lessons are solved, in any order, and stay available after reload',()=>{
 const saved=new Map();
 const storage={getItem:key=>saved.get(key),setItem:(key,value)=>saved.set(key,value)};
 const tutorial=createGameTutorial('',storage);
 const finish=index=>{
  tutorial.load(index);
  return tutorial.play(tutorial.goal());
 };
 assert.equal(finish(3),false);
 assert.match(tutorial.markup(),/Chapter 1 · 1\/4 solved/);
 assert.equal(tutorial.recap(),'');
 assert.equal(finish(0),false);
 assert.equal(finish(1),false);
 assert.equal(finish(2),true);
 assert.match(tutorial.markup(),/Chapter 1 · 4\/4 solved/);
 assert.match(tutorial.recap(),/Chapter complete · 4\/4 lessons solved/);
 assert.match(tutorial.recap(),/Why it matters/);
 assert.match(tutorial.recap(),/data-recap-next="4"/);
 assert.equal(finish(2),false);
 const returning=createGameTutorial('choose-hunt',storage);
 returning.load(returning.index);
 assert.equal(returning.solved,false);
 assert.match(returning.recap(),/Choose your spirit/);
});

test('tutorial text colors actions and effects while preserving readable text and escaping markup',()=>{
 const markup=tutorialText('Cleanse an H or a <Joker> to switch to Escape.');
 assert.match(markup,/tutorial-term--cleanse">Cleanse<\/span>/);
 assert.match(markup,/tutorial-term--hurry">H<\/span>/);
 assert.match(markup,/&lt;<span class="tutorial-term tutorial-term--joker">Joker<\/span>&gt;/);
 assert.match(markup,/tutorial-term--escape">Escape<\/span>/);
 assert.equal(tutorialText('The phrase es stays plain.'),'The phrase es stays plain.');
});

test('the final challenge keeps one board and accepts either legal way to finish drawing the winning Hare',()=>{
 for(const draws of [['discard-0','stock'],['discard-1','discard-0'],['discard-0','discard-1']]){
  const tutorial=createGameTutorial('final-challenge',new Map());
  tutorial.load(tutorial.index);
  const initial=tutorial.state,deal=tutorial.dealNumber;
  assert.equal(tutorial.goal(),null);
  for(const source of draws){
   assert.equal(tutorial.play({type:'draw',source}),false);
   assert.equal(tutorial.solved,false);
   assert.deepEqual(cardIds(tutorial.state),cardIds(initial));
  }
  const hare=tutorial.state.hands[0].find(c=>c.suit==='hare'&&c.rank===8);
  assert.ok(hare);
  assert.equal(tutorial.play({type:'field-play',move:{type:'layoff',index:0},ids:[hare.id]}),true);
  assert.equal(tutorial.state.winner,0);
  assert.equal(tutorial.state.turn,0);
  assert.equal(tutorial.dealNumber,deal);
  assert.deepEqual(cardIds(tutorial.state),cardIds(initial));
 }
});

test('the final challenge hints are optional, passing the turn fails, and replay resets the attempt',()=>{
 const oldProgress=JSON.stringify(['final-choice','final-top-up','final-finish']);
 const tutorial=createGameTutorial('final-top-up',{getItem:()=>oldProgress,setItem(){}});
 tutorial.load(tutorial.index);
 assert.equal(tutorial.lesson.id,'final-challenge');
 assert.equal(tutorial.recap(),'');
 assert.equal(tutorial.goal(),null);
 tutorial.toggleHint();
 assert.deepEqual(tutorial.goal(),{type:'draw',source:'discard-0'});
 tutorial.play({type:'draw',source:'discard-0'});
 assert.deepEqual(tutorial.goal(),{type:'draw',source:'stock'});
 tutorial.toggleHint();
 assert.equal(tutorial.goal(),null);
 tutorial.load(tutorial.index);
 tutorial.play({type:'draw',source:'stock'});
 const ids=tutorial.state.hands[0].slice(0,2).map(c=>c.id);
 assert.equal(tutorial.play({type:'discard',ids}),false);
 assert.equal(tutorial.failed,true);
 assert.match(tutorial.markup(),/Your turn ended without a win/);
 tutorial.load(tutorial.index);
 assert.equal(tutorial.failed,false);
 assert.equal(tutorial.goal(),null);
 assert.equal(tutorial.state.stage,'draw');
});

test('Classic and Rummikub lessons are playable through the game actions and conserve their decks',()=>{
 const actions={
  'first-discard':id=>[{type:'field-play',move:{type:'discard'},ids:id('fox',4)}],
  'first-lap-pickup':()=>[{type:'draw',source:'discard'}],
  'deck-draw':()=>[{type:'draw',source:'stock'}],
  'build-run':id=>[{type:'field-stage',ids:[...id('owl',8),...id('owl',9),...id('owl',10)]}],
  'build-set':id=>[{type:'field-stage',ids:[...id('fox',7),...id('hare',7),...id('toad',7)]}],
  'open-51':id=>[{type:'field-stage',ids:[...id('fox',7),...id('hare',7),...id('toad',7)]}],
  'forced-pickup':()=>[{type:'draw',source:'discard'}],
  'extend-rival':id=>[{type:'field-play',move:{type:'layoff',index:0},ids:id('owl',11)}],
  'reclaim-joker':(id,s)=>[{type:'field-play',move:{type:'replace',index:0,jokerId:s.melds[0].cards.find(c=>c.joker).id},ids:id('owl',9)}],
  'cut-card':()=>[{type:'draw',source:'cut'}],
  'classic-final':(id,s)=>[{type:'draw',source:'discard'},
   {type:'field-stage',ids:[...id('owl',10),...id('owl',11),s.discard.at(-1).id]},
   {type:'field-stage',ids:[...id('fox',7),...id('hare',7),...id('toad',7)]},
   {type:'field-play',move:{type:'discard'},ids:id('fox',4)}],
  'rk-draw':()=>[{type:'draw',source:'stock'}],
  'rk-opening':id=>[{type:'field-stage',ids:[...id('fox',10),...id('hare',10),...id('toad',10)]},{type:'rk-end'}],
  'rk-run':id=>[{type:'field-stage',ids:[...id('owl',8),...id('owl',9),...id('owl',10)]},{type:'rk-end'}],
  'rk-joker':id=>[{type:'field-stage',ids:[...id('hare',4),...id('hare',6),...id('joker',0)]},{type:'rk-end'}],
  'rk-extend':id=>[{type:'field-merge',index:0,ids:id('hare',7)},{type:'rk-end'}],
  'rk-split':()=>[{type:'rk-split',index:0}],
  'rk-reset':()=>[{type:'rk-reset'}],
  'rk-final':id=>[{type:'field-merge',index:0,ids:id('owl',9)},{type:'field-merge',index:1,ids:id('hare',7)},{type:'rk-end'}]
 };
 const ids=s=>[...s.hands.flat(),...s.stock,...s.discard,...(s.cutCard?[s.cutCard]:[]),...s.melds.flatMap(m=>m.cards)].map(c=>c.id).sort();
 for(const [variant,course,size] of [['remi51',classicTutorial,108],['rummikub',rummikubTutorial,106]]){
  for(const lesson of course.chapters.flatMap(chapter=>chapter.lessons)){
   const tutorial=createGameTutorial(lesson.id,new Map(),variant);
   tutorial.load(tutorial.index);
   const original=tutorial.state;
   const byFace=(suit,rank)=>[original.hands[0].find(c=>c.suit===suit&&c.rank===rank).id];
   assert.equal(new Set(ids(original)).size,size,lesson.id);
   assert.match(tutorial.markup(),/tutorial-chapters/);
   if(lesson.guide)tutorial.toggleHint();
   assert.ok(tutorial.goal(),lesson.id);
   for(const action of actions[lesson.id](byFace,original)){
    tutorial.play(action);
    assert.deepEqual(ids(tutorial.state),ids(original),lesson.id);
    assert.ok(tutorialRoomView(tutorial).state.fieldGroups.every(group=>group.cards.every(Boolean)),lesson.id);
    assert.doesNotThrow(()=>tutorial.goal(),lesson.id);
   }
   assert.equal(tutorial.solved,true,lesson.id);
   if(lesson.id==='cut-card'||lesson.id==='forced-pickup'){
    tutorial.cancelDraw();
    assert.deepEqual(tutorial.state,original,lesson.id);
   }
  }
 }
});

test('Classic accepts a duplicate copy and Rummikub accepts another winning move order',()=>{
 const classic=createGameTutorial('build-set',new Map(),'remi51');
 classic.load(classic.index);
 const foxes=classic.state.hands[0].filter(c=>c.suit==='fox'&&c.rank===7);
 assert.equal(classic.goal().ids.includes(foxes[1].id),false);
 const ids=['hare','toad'].map(suit=>classic.state.hands[0].find(c=>c.suit===suit&&c.rank===7).id);
 classic.play({type:'field-stage',ids:[foxes[1].id,...ids]});
 assert.equal(classic.solved,true);

 const rummikub=createGameTutorial('rk-final',new Map(),'rummikub');
 rummikub.load(rummikub.index);
 const [owl,hare]=rummikub.state.hands[0];
 rummikub.play({type:'field-merge',index:1,ids:[hare.id]});
 rummikub.play({type:'field-merge',index:0,ids:[owl.id]});
 rummikub.play({type:'rk-end'});
 assert.equal(rummikub.solved,true);
});
