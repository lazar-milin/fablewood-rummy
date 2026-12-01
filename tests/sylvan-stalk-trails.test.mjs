import test from 'node:test';
import assert from 'node:assert/strict';
import {activeStalkLinks,roundedStalkTrail,routeStalkTrail} from '../public/sylvan-stalk-trails.js';
import {stalkMeldTags} from '../public/sylvan-ui.js';

const box=(left,top,right,bottom)=>({left,top,right,bottom});

test('bends start earlier in open space and tighten beside a meld',()=>{
 const route=[{x:0,y:0},{x:80,y:0},{x:80,y:80}];
 const clear=roundedStalkTrail(route);
 const crowded=roundedStalkTrail(route,[box(64,4,76,16)]);
 assert.equal(clear,'M 0 0 L 38 0 Q 80 0 80 42 L 80 80');
 assert.ok(Number(crowded.split(' ')[4])>38);
});

function crossesBox(a,b,r){
 if(a.x===b.x)return a.x>r.left&&a.x<r.right&&Math.max(a.y,b.y)>r.top&&Math.min(a.y,b.y)<r.bottom;
 return a.y>r.top&&a.y<r.bottom&&Math.max(a.x,b.x)>r.left&&Math.min(a.x,b.x)<r.right;
}

test('a trail goes around a Pack blocking the direct line',()=>{
 const source=box(10,40,55,100),obstacle=box(70,30,130,110),target=box(200,45,250,95);
 const route=routeStalkTrail({width:270,height:145},source,target,[source,obstacle,target]);
 assert.ok(route.length>2);
 const clear=box(64,24,136,116);
 assert.ok(route.slice(1).every((end,i)=>!crossesBox(route[i],end,clear)));
});

test('no trail cuts through a meld that blocks the entire board',()=>{
 const source=box(8,25,38,55),wall=box(55,0,75,100),target=box(90,25,125,55);
 assert.equal(routeStalkTrail({width:135,height:100},source,target,[source,wall,target]),null);
});

test('both ends of a Stalk show the stalking Pack rank',()=>{
 const melds=[
  {id:'six',owner:0,kind:'set',rank:6},{id:'nine',owner:1,kind:'set',rank:9},
  {id:'hare',owner:2,kind:'run',suit:'hare',stalkedFrom:'six',stalkedUntilTurn:8},
  {id:'toad',owner:3,kind:'run',suit:'toad',stalkedFrom:'nine',stalkedUntilTurn:9}
 ];
 const links=activeStalkLinks({melds,turns:7,names:['Juniper','Bramble','Rowan','Hazel']});
 assert.match(stalkMeldTags(links,'six'),/data-stalk-tone="0"[^>]*>Stalking the 6</);
 assert.match(stalkMeldTags(links,'hare'),/Juniper’s Pack → Rowan’s Hare Path[^>]*>Stalked 6</);
 assert.match(stalkMeldTags(links,'nine'),/data-stalk-tone="1"[^>]*>Stalking the 9</);
 assert.match(stalkMeldTags(links,'toad'),/>Stalked 9</);
});

test('a second trail takes a separate corridor when there is space',()=>{
 const a=box(10,20,60,60),b=box(210,20,260,60);
 const first=[{x:70,y:40},{x:200,y:40}];
 const route=routeStalkTrail({width:270,height:120},a,b,[a,b],[first]);
 assert.ok(route.some(point=>point.y!==40));
});
