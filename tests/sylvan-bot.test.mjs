import test from 'node:test';
import assert from 'node:assert/strict';
import {huntEscapeBotDecision,requirementsOnNextTurn} from '../public/hunt-escape-bot.js';

const card=(id,rank,suit)=>({id,rank,suit});
const state=(hand,extra={})=>({
 names:['Bot','Rival'],turn:0,turns:2,stage:'meld',winner:null,
 options:{variant:'hunt-escape',deckCount:4,hunterSuits:['fox','owl'],preySuits:['hare','toad']},
 hands:[hand,[]],roles:['hunt','escape'],opened:[true,true],meldedThisTurn:false,
 fieldGroups:[],melds:[],discardPiles:[[],[]],stock:[],discardRequired:2,skipDiscard:false,
 hurryDraw:[0,0],discardSurges:[0,0],pendingEffect:null,turnEffects:{next:[],self:[]},
 scores:[0,0],stalkTracks:[0,0],...extra
});
const run=(id,owner,suit,ranks,extra={})=>({id,owner,kind:'run',suit,closed:false,cards:ranks.map((rank,i)=>card(id+'-'+i,rank,suit)),...extra});
const party=(id,owner,rank,size=2)=>({id,owner,kind:'set',rank,closed:false,cards:Array.from({length:size},(_,i)=>card(id+'-'+i,rank,i%2?'owl':'fox'))});

test('first discard chooses the spirit supported by the hand instead of a fixed suit priority',()=>{
 const hand=[
  card('f5',5,'fox'),card('o5',5,'owl'),card('f8',8,'fox'),card('o8',8,'owl'),
  card('h1',1,'hare'),card('h4',4,'hare'),card('t9',9,'toad'),card('t13',13,'toad'),card('dead',2,'fox')
 ];
 const d=huntEscapeBotDecision(state(hand,{turns:0,stage:'first-discard',roles:[null,null]}));
 assert.equal(d.action.type,'discard');
 assert.equal(d.action.ids.length,2);
 assert.ok(d.action.ids.every(id=>['h1','h4','t9','t13'].includes(id)),'discarding Prey cards selects Hunt and keeps the Hunter Parties');
});

test('the bot makes a winning Path extension before cleansing cards',()=>{
 const hand=[card('h5',5,'hare'),card('h6',6,'hare'),card('dead1',2,'fox'),card('dead2',11,'toad')];
 const s=state(hand,{roles:['escape','hunt'],melds:[run('own',0,'hare',[2,3,4]),run('own-other',0,'toad',[6,7,8,9])]});
 const d=huntEscapeBotDecision(s);
 assert.deepEqual(d.action,{type:'layoff',index:0,ids:['h5','h6']});
});

test('Stalk selection targets only a legal Path and returns useful decision diagnostics',()=>{
 const s=state([],{pendingEffect:{type:'stalk',targetIds:['safe','threat']},melds:[
  run('safe',1,'hare',[2,3,4]),run('threat',1,'toad',[5,6,7,8,9])
 ]});
 const d=huntEscapeBotDecision(s);
 assert.equal(d.action.type,'stalk');
 assert.ok(s.pendingEffect.targetIds.includes(d.action.meldId));
 assert.ok(Number.isFinite(d.score));
 assert.ok(Array.isArray(d.components));
 assert.ok(Array.isArray(d.alternatives));
 assert.ok(d.availableCounts.stalk>=1);
});

test('Evoke targets an exposed opponent Pack with the greatest public Hunt progress',()=>{
 const s=state([],{roles:['escape','hunt'],pendingEffect:{type:'evoke',remaining:1},melds:[
  party('own',0,4,3),party('weak',1,6,2),party('leader-a',1,7,3),party('leader-b',1,9,3)
 ]});
 const d=huntEscapeBotDecision(s);
 assert.equal(d.action.type,'evoke');
 assert.ok(['leader-a','leader-b'].includes(d.action.meldId));
});

test('Diversion clears a Stalk when doing so completes the Escape victory pattern',()=>{
 const s=state([],{roles:['escape','hunt'],pendingEffect:{type:'diversion',cleanable:true},melds:[
  run('long',0,'hare',[1,2,3,4,5],{stalkedUntilTurn:99}),
  run('short',0,'toad',[6,7,8,9])
 ]});
 const d=huntEscapeBotDecision(s);
 assert.deepEqual(d.action,{type:'diversion',choice:'clear',meldId:'long'});
});

test('Diversion counts recyclable discards as available pool cards',()=>{
 const s=state([],{pendingEffect:{type:'diversion'},stock:[card('stock',4,'fox')],discardPiles:[
  [card('old-a',2,'hare'),card('old-b',3,'hare'),card('top-a',4,'hare')],
  [card('old-c',5,'toad'),card('top-b',6,'toad')]
 ]});
 const d=huntEscapeBotDecision(s);
 assert.deepEqual(d.action,{type:'diversion',choice:'draw'});
 assert.equal(d.availableCounts.draw,1);
});

test('two Hs may skip an empty draw, but Quench still forces enough cards to reach four',()=>{
 const skipped=huntEscapeBotDecision(state([card('a',2,'fox'),card('b',3,'owl')],{stage:'draw',hurryDraw:[2,0]}));
 assert.deepEqual(skipped.action,{type:'skip-hurry-draw'});
 const forced=huntEscapeBotDecision(state([card('a',2,'fox'),card('b',3,'owl')],{stage:'draw',discardRequired:4,hurryDraw:[2,0],stock:[{id:'secret1'},{id:'secret2'}]}));
 assert.deepEqual(forced.action,{type:'draw',source:'stock'});
});

test('the bot picks up a visible discard that completes a legal meld',()=>{
 const s=state([card('fox5',5,'fox'),card('dead1',2,'toad'),card('dead2',11,'hare'),card('dead3',13,'owl')],{
  stage:'draw',turns:3,opened:[true,true],discardPiles:[[],[card('owl5',5,'owl')]],stock:[{id:'stock1'},{id:'stock2'}]
 });
 const d=huntEscapeBotDecision(s);
 assert.deepEqual(d.action,{type:'draw',source:'discard-1'});
});

test('the bot picks up a visible card that enables a winning Path extension',()=>{
 const s=state([card('f2',2,'fox'),card('h11',11,'hare'),card('o9',9,'owl'),card('t1',1,'toad'),card('t7',7,'toad'),card('t4',4,'toad'),card('f12',12,'fox')],{
  stage:'draw',turns:8,roles:['escape','hunt'],melds:[run('hare',0,'hare',[2,3,4,5]),run('toad',0,'toad',[9,10,11,12])],
  discardPiles:[[card('hare-six',6,'hare')],[]],stock:[{},{}]
 });
 assert.deepEqual(huntEscapeBotDecision(s).action,{type:'draw',source:'discard-0'});
});

test('Cleanse keeps the final Pack card when the next Hunt rival could pick it up',()=>{
 const hand=[card('o9',9,'owl'),card('f3',3,'fox'),card('h8',8,'hare'),card('t2',2,'toad')];
 const melds=[party('rival-nine',1,9,2),party('rival-seven',1,7,3),party('rival-eight',1,8,3)];
 const s=state(hand,{turns:10,roles:['hunt','hunt'],melds});
 const decision=huntEscapeBotDecision(s);
 assert.equal(decision.action.type,'discard');
 assert.ok(!decision.action.ids.includes('o9'));
 s.opened[1]=false;
 assert.ok(huntEscapeBotDecision(s).action.ids.includes('o9'),'an unopened rival cannot extend a Pack');
});

test('Cleanse holds back a winning Path extension unless the Path stays Stalked',()=>{
 const hand=[card('h9',9,'hare'),card('t7',7,'toad'),card('f3',3,'fox'),card('o2',2,'owl')];
 const s=state(hand,{turns:10,melds:[run('short',1,'hare',[6,7,8]),run('long',1,'toad',[2,3,4,5,6])]});
 assert.ok(!huntEscapeBotDecision(s).action.ids.includes('h9'));
 s.melds[0].stalkedUntilTurn=12;
 assert.ok(huntEscapeBotDecision(s).action.ids.includes('h9'));
 s.melds[0].stalkedUntilTurn=11;
 assert.ok(!huntEscapeBotDecision(s).action.ids.includes('h9'),'a Stalk expiring before their turn will not protect the Path');
});

test('a forced Cleanse reports a winning extension it cannot hold back',()=>{
 const hand=[card('h9',9,'hare'),card('f3',3,'fox')];
 const s=state(hand,{turns:10,melds:[run('short',1,'hare',[6,7,8]),run('long',1,'toad',[2,3,4,5,6])]});
 const decision=huntEscapeBotDecision(s);
 assert.equal(decision.action.ids.length,2);
 assert.ok(decision.components.some(part=>part.name==='next-seat-winning-pickup'&&part.value<0));
});

test('a protected Hurry card does not count as a winning pickup',()=>{
 const hand=[card('h10',10,'hare'),card('f3',3,'fox')];
 const s=state(hand,{turns:10,melds:[run('short',1,'hare',[7,8,9]),run('long',1,'toad',[2,3,4,5,6])]});
 const decision=huntEscapeBotDecision(s);
 assert.ok(decision.action.ids.includes('h10'));
 assert.ok(!decision.components.some(part=>part.name==='next-seat-winning-pickup'));
});

test('an unopened Escape bot switches when its draw gives it a Pack it can preserve',()=>{
 const hand=[card('f4',4,'fox'),card('o4',4,'owl'),card('h2',2,'hare'),card('t4',4,'toad'),card('h9',9,'hare'),card('t6',6,'toad')];
 const s=state(hand,{turns:11,roles:['escape','hunt'],opened:[false,true]});
 const choice=huntEscapeBotDecision(s);
 assert.equal(choice.action.type,'discard');
 assert.ok(choice.action.ids.every(id=>!['f4','o4'].includes(id)));
 assert.ok(choice.components.some(part=>part.name==='opening-plan'&&part.value>0));
});

test('an unopened Escape bot can switch toward a Pack that still needs one draw',()=>{
 const hand=[card('fox-eight',8,'fox'),card('fox-five',5,'fox'),card('toad-eight',8,'toad'),card('hare-eleven',11,'hare')];
 const s=state(hand,{turns:9,roles:['escape','hunt'],opened:[false,true]});
 const choice=huntEscapeBotDecision(s);
 assert.deepEqual(new Set(choice.action.ids),new Set(['hare-eleven','toad-eight']));
 assert.equal(choice.components.find(part=>part.name==='opening-plan')?.value,6);
});

test('an unopened bot takes a visible card on the second lap when it gives it a legal opening',()=>{
 const hand=[card('h9',9,'hare'),card('h11',11,'hare'),card('o2',2,'owl'),card('f5',5,'fox'),card('t8',8,'toad'),card('t2',2,'toad'),card('f7',7,'fox')];
 const s=state(hand,{turns:2,stage:'draw',roles:['escape','hunt'],opened:[false,true],
  discardPiles:[[card('visible-gap',10,'hare')],[]],stock:[{},{},{}]});
 const choice=huntEscapeBotDecision(s);
 assert.deepEqual(choice.action,{type:'draw',source:'discard-0'});
 assert.ok(choice.components.some(part=>part.name==='opening-ready'&&part.value>0));
});

test('the bot keeps a productive spirit when a mixed Cleanse is available',()=>{
 const hand=[card('f4',4,'fox'),card('o8',8,'owl'),card('h2',2,'hare'),card('t3',3,'toad')];
 const s=state(hand,{meldedThisTurn:true,melds:[party('own-six',0,6,3),party('own-nine',0,9,3)]});
 const ids=huntEscapeBotDecision(s).action.ids;
 assert.equal(ids.filter(id=>id==='f4'||id==='o8').length,1);
});

test('the bot can switch to Escape when it already holds the winning extension',()=>{
 const hand=[card('fox2',2,'fox'),card('owl3',3,'owl'),card('hare6',6,'hare'),card('toad2',2,'toad'),
  card('hare9',9,'hare'),card('toad13',13,'toad'),card('hare12',12,'hare')];
 const s=state(hand,{meldedThisTurn:true,melds:[party('own-six',0,6,3),party('own-nine',0,9,3),
  run('long',0,'hare',[2,3,4,5]),run('short',0,'toad',[5,6,7,8])]});
 assert.deepEqual(new Set(huntEscapeBotDecision(s).action.ids),new Set(['fox2','owl3']));
});

test('stock comparisons use hypothetical cards and never inspect the stock entries',()=>{
 const setup=()=>state(Array.from({length:7},(_,i)=>card('fox-'+i,i+2,'fox')),{
  stage:'draw',turns:10,discardPiles:[[card('visible',4,'owl')],[]]
 });
 const s=setup();
 s.stock=new Proxy(Array(20),{get(target,key){if(key!=='length')throw Error('stock identity read');return target.length;}});
 const before=huntEscapeBotDecision(s);
 const all=[before,...before.alternatives];
 assert.equal(all.find(d=>d.action.type==='draw'&&d.action.source==='stock')
  ?.components.find(c=>c.name==='hypothetical-stock-samples')?.value,6);
 assert.ok(all.some(d=>d.action.type==='draw'&&d.action.source==='discard-0'));
});

test('Stalk blocks the only complementary suit when a rival has redundant Hare Paths',()=>{
 const s=state([],{roles:['hunt','escape'],pendingEffect:{type:'stalk',targetIds:['redundant','critical']},melds:[
  run('redundant',1,'hare',[2,3,4,5]),run('critical',1,'toad',[2,3,4,5]),run('long',1,'hare',[4,5,6,7,8])
 ]});
 assert.deepEqual(huntEscapeBotDecision(s).action,{type:'stalk',meldId:'critical'});
});

test('multiplayer Stalk blocks the equally close Escape rival who acts sooner, including across seat zero',()=>{
 const s=state([],{names:['Next','Later','Fourth','Bot'],turn:3,turns:12,
  roles:['escape','escape','hunt','hunt'],pendingEffect:{type:'stalk',targetIds:['later-short','next-short']},
  melds:[run('later-short',1,'hare',[2,3,4]),run('later-long',1,'toad',[4,5,6,7,8]),
   run('next-short',0,'hare',[2,3,4]),run('next-long',0,'toad',[4,5,6,7,8])]
 });
 assert.deepEqual(huntEscapeBotDecision(s).action,{type:'stalk',meldId:'next-short'});
});

test('multiplayer Evoke prefers a block of the next seat over an equally close distant board',()=>{
 const haunted=(id,owner,rank)=>({...party(id,owner,rank,3),haunted:true});
 const s=state([],{names:['Bot','Next','Other','Last'],turns:12,roles:['escape','hunt','escape','hunt'],
  pendingEffect:{type:'evoke',remaining:1},
  melds:[haunted('last',3,4),party('last-b',3,5,3),
   haunted('next',1,9),party('next-b',1,10,3)]
 });
 assert.deepEqual(huntEscapeBotDecision(s).action,{type:'evoke',meldId:'next'});
});

test('a first Evoke prices a released Path and keeps the Pack down through a rival turn',()=>{
 const s=state([],{names:['Bot','Next','Hunter','Last'],turns:12,roles:['hunt','escape','hunt','hunt'],
  pendingEffect:{type:'evoke',remaining:1},
  melds:[party('dangerous',2,6,3),party('safe',2,7,3),
   run('blocked',1,'hare',[2,3,4,5],{stalkedUntilTurn:14,stalkedFrom:'dangerous'}),
   run('long',1,'toad',[4,5,6,7,8])]
 });
 const d=huntEscapeBotDecision(s);
 assert.deepEqual(d.action,{type:'evoke',meldId:'safe'});
 assert.equal(d.components.find(c=>c.name==='near-wins-delayed')?.value,1);
 const prior=[{...party('fleeing',2,6,3),closed:true,closedBy:0},party('existing',2,7,3)];
 assert.equal(requirementsOnNextTurn(s,0,2,'hunt',prior).moves,2);
 prior[0].closedBy=1;
 assert.equal(requirementsOnNextTurn(s,0,2,'hunt',prior).moves,1);
});

test('the bot uses a legal Joker to complete a Path when it can still pay the required cleanse',()=>{
 const joker={id:'wild',rank:0,suit:'joker',joker:true};
 const hand=[card('h4',4,'hare'),card('h6',6,'hare'),joker,card('dead1',2,'fox'),card('dead2',12,'toad')];
 const d=huntEscapeBotDecision(state(hand,{roles:['escape','hunt'],opened:[false,true]}));
 assert.equal(d.action.type,'meld');
 assert.ok(d.action.ids.includes('wild'));
 assert.equal(d.action.ids.length,3);
});

test('bot decisions cannot read opponents’ private hands or stock order',()=>{
 const hand=[card('f1',5,'fox'),card('f2',5,'owl'),card('p1',2,'hare'),card('p2',4,'toad')];
 const s=state(hand);
 const forbidden=new Proxy([], {get(){throw new Error('hidden state was read');}});
 s.hands=new Proxy([hand,forbidden],{get(target,key,receiver){if(key==='1')throw new Error('opponent hand was read');return Reflect.get(target,key,receiver);}});
 s.stock=new Proxy([], {get(){throw new Error('stock order was read');}});
 assert.doesNotThrow(()=>huntEscapeBotDecision(s));
});

test('bot diagnostics never copy other players’ names or hidden card identities',()=>{
 const s=state([card('a',6,'hare'),card('b',7,'hare'),card('c',8,'hare'),card('d',2,'fox')]);
 s.stock=[card('stock-secret',1,'owl')];s.hands[1]=[card('opponent-card-secret',12,'fox')];
 const encoded=JSON.stringify(huntEscapeBotDecision(s));
 assert.doesNotMatch(encoded,/Rival|stock-secret|opponent-card-secret/);
});

test('the bot finishes an exact six by using a Joker to bridge to the next natural card',()=>{
 const joker={id:'wild',rank:0,suit:'joker',joker:true};
 const s=state([card('h10',10,'hare'),joker,card('f3',3,'fox'),card('o4',4,'owl')],{
  roles:['escape','hunt'],melds:[run('path',0,'hare',[5,6,7,8])]
 });
 const decision=huntEscapeBotDecision(s);
 assert.equal(decision.action.type,'layoff');
 assert.deepEqual(new Set(decision.action.ids),new Set(['h10','wild']));
 assert.ok(decision.availableCounts.immediateWins>0);
});

test('the bot can extend a winning Hunt Pack with a natural card and a Joker together',()=>{
 const joker={id:'wild',rank:0,suit:'joker',joker:true};
 const s=state([card('f5',5,'fox'),joker,card('h3',3,'hare'),card('t4',4,'toad')],{
  melds:[party('five',0,5,2),party('six',0,6,2),party('seven',0,7,3)]
 });
 const decision=huntEscapeBotDecision(s);
 assert.equal(decision.action.type,'layoff');
 assert.deepEqual(new Set(decision.action.ids),new Set(['f5','wild']));
 assert.ok(decision.availableCounts.immediateWins>0);
});
