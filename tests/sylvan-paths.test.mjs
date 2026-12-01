import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createGame,play} from '../public/engine.js';
import {sylvanProgress} from '../public/sylvan-ui.js';
import {huntEscapePathLengths} from '../public/hunt-escape.js';

const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
const css=await readFile(new URL('../public/hunt-escape.css',import.meta.url),'utf8');
const card=(rank,suit='hare',copy=0)=>({id:`${copy}-${suit}-${rank}`,rank,suit});
const run=(id,from,to,suit='hare',owner=0,extra={})=>({id,owner,kind:'run',suit,closed:false,cards:Array.from({length:to-from+1},(_,i)=>card(from+i,suit,9)),...extra});
function ready(role='escape'){
 const state=createGame(['A','B'],{variant:'hunt-escape'},()=>0.37);
 state.turn=0;state.turns=6;state.stage='meld';state.roles=[role,'hunt'];state.opened=[true,true];
 state.stock=Array.from({length:20},(_,i)=>card((i%9)+2,'owl',5));
 return state;
}

test('path lengths count only the current length of each unblocked path of four or more',()=>{
 const state=ready();state.melds=[run('three',1,3),run('four',2,5,'toad'),run('seven',4,10),run('stalked',1,6,'toad',0,{stalkedUntilTurn:99}),run('theirs',1,5,'hare',1)];
 assert.deepEqual(huntEscapePathLengths(state,0),[7,4]);
 state.melds[1].cards.push(card(6,'toad',9));
 assert.deepEqual(huntEscapePathLengths(state,0),[7,5],'extending 4→5 replaces the old length');
});

test('Escape wins at once when a path reaches exactly six cards',()=>{
 const state=ready();state.melds=[run('path',2,6)];state.hands[0]=[card(7),card(2,'toad'),card(3,'toad')];
 const next=play(state,0,{type:'layoff',index:0,ids:[card(7).id]});
 assert.equal(next.winner,0);
});

test('a seven-card path does not keep qualifying through its former six',()=>{
 const state=ready();state.melds=[run('path',2,7)];state.hands[0]=[card(8),card(2,'toad'),card(3,'toad')];
 const next=play(state,0,{type:'layoff',index:0,ids:[card(8).id]});
 assert.equal(next.winner,null);assert.deepEqual(huntEscapePathLengths(next,0),[7]);
});

test('Escape pairs need two live Paths of four or more in different suits',()=>{
 const wins=melds=>{const state=ready();state.melds=melds;state.hands[0]=[card(8,'toad',3),card(8,'owl',3),card(9,'owl',3)];return play(state,0,{type:'discard',ids:[card(8,'toad',3).id,card(8,'owl',3).id]}).winner===0;};
 assert.equal(wins([run('four-a',1,4),run('four',1,4,'toad')]),true);
 assert.equal(wins([run('five',1,5),run('four',1,4,'toad')]),true);
 assert.equal(wins([run('five',1,5),run('four',7,10)]),false,'the four must be the other Prey suit');
 assert.equal(wins([run('seven',1,7),run('four',1,4,'toad')]),true,'a seven can still count as one half of a pair');
 assert.equal(wins([run('five',1,5),run('five-b',1,5,'toad')]),true,'both Paths may be longer than four');
 assert.equal(wins([run('six',1,6,'hare',0,{stalkedUntilTurn:99})]),false,'a Stalked six does not count');
 assert.equal(wins([run('four-a',1,4),run('four',1,4,'toad',0,{stalkedUntilTurn:99})]),false,'a Stalked four does not count');
});

test('becoming Escape with an existing six-card path wins with that cleanse',()=>{
 const state=ready('hunt');state.melds=[{id:'pack',owner:1,kind:'set',rank:9,closed:false,cards:[card(9,'fox',1),card(9,'owl',1)]},run('six',2,7)];
 state.hands[0]=[card(13,'fox',2),card(4,'owl',2),card(5,'toad',2)];
 const next=play(state,0,{type:'discard',ids:[card(13,'fox',2).id,card(4,'owl',2).id]});
 assert.equal(next.roles[0],'escape');assert.equal(next.winner,0);assert.equal(next.pendingEffect,null,'the win resolves before Evoke');
 const hunt=ready('hunt');hunt.melds=[run('six',2,7)];hunt.hands[0]=[card(2,'toad',2),card(4,'hare',2),card(5,'toad',2)];
 assert.equal(play(hunt,0,{type:'discard',ids:[card(2,'toad',2).id,card(4,'hare',2).id]}).winner,null,'other Spirits do not qualify');
});

test('tiles show true Path lengths and reserve solid borders for a winning route',()=>{
 const state=ready();state.melds=[run('solo',1,6),run('spare',7,10)];
 const progress=()=>sylvanProgress(state,0);
 assert.match(progress(),/sylvan-path-mark sylvan-progress-current[^>]*>6 of /);
 assert.doesNotMatch(progress(),/sylvan-progress-complete/);
 state.winner=0;
 assert.match(progress(),/sylvan-progress-complete[^>]*>6 of /);
 assert.doesNotMatch(progress(),/sylvan-progress-complete[^>]*>4 of /);
 state.melds=[run('a',1,4),run('b',1,4,'toad')];
 assert.match(progress(),/sylvan-progress-complete[^>]*>4 of .*Hare.*Toad/);
 state.roles[0]='hunt';state.winner=null;
 assert.doesNotMatch(progress(),/sylvan-path-mark sylvan-progress-current/);
 assert.match(app,/sylvan-player-footer/);
 assert.match(css,/sylvan-progress-current\{[^}]*border-style:dashed/);
 assert.match(css,/sylvan-progress-complete\{[^}]*border-style:solid/);
});

test('Diversion awards Escape immediately if clearing Stalk restores a four-plus-four win',()=>{
 const s=ready();
 s.melds=[run('stalked',1,4,'toad',0,{stalkedUntilTurn:99}),
  {id:'rival',owner:1,kind:'set',rank:6,cards:[card(6,'fox'),card(6,'owl')]}];
 const hare=[5,6,7,8].map(rank=>card(rank));
 s.hands[0]=[...hare,card(7,'toad'),card(8,'toad')];
 const before=play(s,0,{type:'meld',ids:hare.map(c=>c.id)});
 assert.equal(before.winner,null);assert.equal(before.pendingEffect.type,'diversion');
 const finished=play(before,0,{type:'diversion',choice:'clear',meldId:'stalked'});
 assert.equal(finished.winner,0);assert.equal(finished.pendingEffect,null);
});
