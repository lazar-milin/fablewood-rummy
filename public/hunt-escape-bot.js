import {ESCAPE_PAIR_SIZE,ESCAPE_SOLO_SIZE,huntEscapeCanDraw,huntEscapeDrawTarget,huntEscapeWinningPaths,resolveHuntEscapeMeld} from './hunt-escape.js';

const otherRole=role=>role==='hunt'?'escape':'hunt';
const handAt=(state,player=state.turn)=>state.hands[player]||[];
const cardFamily=(card,rules)=>card?.joker?null:(rules.hunterSuits||['fox','owl']).includes(card.suit)?'hunt':(rules.preySuits||['hare','toad']).includes(card.suit)?'escape':null;
const cardRank=card=>card?.as?.rank||card?.rank;
const cardSuit=card=>card?.as?.suit||card?.suit;
const discardCount=state=>state.skipDiscard?0:state.discardRequired||2;
const pointValue=card=>card?.joker?20:card?.rank===1?10:Math.min(card?.rank||0,10);

function roleAfterDiscard(before,cards,rules){
 if(!cards.length)return before;
 const jokers=cards.filter(card=>card.joker);
 const families=cards.filter(card=>!card.joker).map(card=>cardFamily(card,rules));
 const oneFamily=families.length&&families[0]&&families.every(value=>value===families[0]);
 if(jokers.length){
  const firstFamily=families[0];
  return before?otherRole(before):firstFamily?otherRole(firstFamily):'hunt';
 }
 if(cards.length===1)return families[0]?otherRole(families[0]):before;
 if(oneFamily)return otherRole(families[0]);
 return before;
}

function activeMelds(state,melds=state.melds||[]){
 return melds.filter(meld=>!meld.closed&&(!meld.stalkedUntilTurn||state.turns>=meld.stalkedUntilTurn));
}
function hasHuntVictory(state,player,melds=state.melds||[]){
 const parties=activeMelds(state,melds).filter(meld=>meld.owner===player&&meld.kind==='set');
 const ranks=new Set(parties.map(meld=>meld.rank??meld.cards.find(card=>!card.joker)?.rank));
 return ranks.size>=3&&parties.reduce((sum,meld)=>sum+meld.cards.length,0)>=9;
}
function hasEscapeVictory(state,player,melds=state.melds||[]){
 return huntEscapeWinningPaths(state,player,melds).length>0;
}
function roleProgress(state,player,role,melds=state.melds||[]){
 if(!role)return 0;
 if(role==='hunt'){
  const parties=activeMelds(state,melds).filter(meld=>meld.owner===player&&meld.kind==='set');
  const ranks=new Set(parties.map(meld=>meld.rank??meld.cards.find(card=>!card.joker)?.rank));
  const cards=parties.reduce((sum,meld)=>sum+meld.cards.length,0);
  return hasHuntVictory(state,player,melds)?1000:Math.min(3,ranks.size)*24+Math.min(9,cards)*3;
 }
 const paths=activeMelds(state,melds).filter(meld=>meld.owner===player&&meld.kind==='run');
 const cards=paths.reduce((sum,meld)=>sum+meld.cards.length,0);
 const qualified=paths.filter(meld=>meld.cards.length>=ESCAPE_PAIR_SIZE);
 const nearSolo=paths.some(meld=>meld.cards.length===ESCAPE_SOLO_SIZE-1);
 return hasEscapeVictory(state,player,melds)?1000:Math.min(2*ESCAPE_PAIR_SIZE,cards)*3+new Set(qualified.map(meld=>meld.suit)).size*12+Number(nearSolo)*5;
}
function threatOf(state,player){
 return state.roles?.[player]==='hunt'?roleProgress(state,player,'hunt'):state.roles?.[player]==='escape'?roleProgress(state,player,'escape'):0;
}

function routeRequirements(state,player,role,melds=state.melds||[]){
 const owned=activeMelds(state,melds).filter(meld=>meld.owner===player);
 if(role==='hunt'){
  const packs=owned.filter(meld=>meld.kind==='set');
  const ranks=new Set(packs.map(meld=>meld.rank)).size;
  const missingRanks=Math.max(0,3-ranks),missingCards=Math.max(0,9-packs.reduce((sum,meld)=>sum+meld.cards.length,0));
  const moves=Math.max(missingRanks,Math.ceil(missingCards/6));
  return {moves,distance:moves?moves+missingCards*.1+missingRanks*.08:0};
 }
 if(hasEscapeVictory(state,player,melds))return {moves:0,distance:0};
 const paths=owned.filter(meld=>meld.kind==='run');
 const [a,b]=state.options.preySuits;
 const sizes=[a,b].map(suit=>Math.max(0,...paths.filter(meld=>meld.suit===suit).map(meld=>meld.cards.length)));
 const gaps=sizes.map(size=>Math.max(0,ESCAPE_PAIR_SIZE-size));
 const pairMoves=gaps.filter(Boolean).length;
 const pairDistance=pairMoves+(gaps[0]+gaps[1])*.18+sizes.filter(size=>!size).length*.35;
 const soloSize=Math.max(0,...paths.map(meld=>meld.cards.length).filter(size=>size<ESCAPE_SOLO_SIZE));
 // A fresh six-card Path is legal but needs more coordination than a short extension.
 const soloDistance=1+(ESCAPE_SOLO_SIZE-soloSize)*.27+(soloSize?0:1.7);
 return pairDistance<=soloDistance?{moves:pairMoves,distance:pairDistance}:{moves:1,distance:soloDistance};
}

function publicWinThreat(state,player,role,melds){
 return routeThreat(routeRequirements(state,player,role,melds));
}

function routePlans(state,player,hand){
 const plans={};
 for(const role of ['hunt','escape']){
  const requirements=routeRequirements(state,player,role);
  const finishes=[];
  if(requirements.moves===1){
   const roles=[...state.roles];roles[player]=role;
   // A following draw can fund the Cleanse, but cannot supply a known missing meld card.
   const next={...state,roles,meldedThisTurn:false,skipDiscard:true,discardRequired:2};
   for(const entry of legalMeldActions(next,player,hand)){
    if(entry.source&&entry.source.target.owner!==player)continue;
    if(routeRequirements(next,player,role,boardAfterMeld(next,player,entry)).moves===0)finishes.push(entry.action.ids);
   }
  }
  plans[role]={...requirements,finishes};
 }
 return plans;
}

function plannedDistance(plan,hand){
 if(!plan)return 4.4;
 const ids=new Set(hand.map(card=>card.id));
 if(plan.finishes.some(cards=>cards.every(id=>ids.has(id))&&Math.max(7,hand.length+2)-cards.length>=2))return 1;
 return plan.distance+(plan.moves===1?.75:0);
}
function retention(card,hand,role,rules){
 if(card.joker)return 14;
 const family=cardFamily(card,rules);
 let value=0.4;
 const roles=role?[role]:['hunt','escape'];
 for(const candidateRole of roles){
  if(candidateRole==='hunt'&&family==='hunt'){
   const links=hand.filter(other=>other.id!==card.id&&!other.joker&&cardFamily(other,rules)==='hunt'&&other.rank===card.rank);
   value=Math.max(value,1.2+links.length*2.4);
  }else if(candidateRole==='escape'&&family==='escape'){
   const links=hand.filter(other=>other.id!==card.id&&!other.joker&&other.suit===card.suit&&Math.abs(other.rank-card.rank)<=2);
   value=Math.max(value,0.8+links.length*1.6);
  }
 }
 return value;
}
function combinations(items,size,visit){
 const chosen=[];
 function walk(start){
  if(chosen.length===size){visit([...chosen]);return;}
  for(let i=start;i<=items.length-(size-chosen.length);i++){chosen.push(items[i]);walk(i+1);chosen.pop();}
 }
 walk(0);
}
function uniqueMeldAdd(output,seen,cards,role,rules){
 if(!cards.length)return;
 const key=cards.map(card=>card.id).sort().join('|');
 if(seen.has(key))return;
 const meld=resolveHuntEscapeMeld(cards,{role,rules});
 if(!meld)return;
 seen.add(key);
 output.push({kind:meld.kind,cards:meld.cards,ids:cards.map(card=>card.id),points:meld.points,rank:meld.rank,suit:meld.suit});
}
function handMelds(hand,role,rules){
 if(!role)return[];
 const output=[],seen=new Set(),jokers=hand.filter(card=>card.joker);
 if(role==='hunt'){
  for(let rank=1;rank<=13;rank++){
   const matching=hand.filter(card=>!card.joker&&card.rank===rank&&(rules.hunterSuits||['fox','owl']).includes(card.suit));
   for(let size=2;size<=Math.min(matching.length,(rules.deckCount||4)*2);size++)combinations(matching,size,cards=>uniqueMeldAdd(output,seen,cards,role,rules));
   if(jokers.length)for(let size=1;size<=Math.min(matching.length,(rules.deckCount||4)*2-1);size++)combinations(matching,size,fixed=>{for(const joker of jokers)uniqueMeldAdd(output,seen,[...fixed,joker],role,rules);});
  }
 }else{
  const wild=jokers;
  for(const suit of (rules.preySuits||['hare','toad'])){
   for(const highAce of [false,true]){
    const available=new Map();
    for(const card of hand)if(!card.joker&&card.suit===suit){const value=highAce&&card.rank===1?14:card.rank;if(!available.has(value))available.set(value,[]);available.get(value).push(card);}
    for(const cards of available.values())cards.sort((a,b)=>retention(a,hand,role,rules)-retention(b,hand,role,rules)||String(a.id).localeCompare(String(b.id)));
    const low=highAce?2:1,high=highAce?14:13;
    for(let start=low;start<=high-2;start++)for(let end=start+2;end<=high;end++){
     const values=Array.from({length:end-start+1},(_,i)=>start+i);
     const missing=values.filter(value=>!available.has(value));
     if(missing.length>1||missing.length===1&&!wild.length)continue;
     const cards=values.filter(value=>available.has(value)).map(value=>available.get(value)[0]);
     if(missing.length===0)uniqueMeldAdd(output,seen,cards,role,rules);
     else for(const joker of wild)uniqueMeldAdd(output,seen,[...cards,joker],role,rules);
    }
   }
  }
 }
 return output;
}
function handPotential(hand,role,rules){
 if(!role)return Math.max(handPotential(hand,'hunt',rules),handPotential(hand,'escape',rules));
 const groups=handMelds(hand,role,rules).sort((a,b)=>meldPotentialValue(b,role)-meldPotentialValue(a,role));
 const used=new Set();let value=0;const distinct=new Set();
 for(const meld of groups){
  if(meld.ids.some(id=>used.has(id)))continue;
  const key=role==='hunt'?String(meld.rank):meld.suit;
  if(role==='hunt'&&distinct.has(key))continue;
  meld.ids.forEach(id=>used.add(id));distinct.add(key);value+=meldPotentialValue(meld,role);
 }
 if(role==='escape'){
  for(const suit of (rules.preySuits||['hare','toad'])){
   const ranks=new Set(hand.filter(card=>!card.joker&&card.suit===suit).map(card=>card.rank));
   for(let start=1;start<=11;start++){
    const present=[start,start+1,start+2].filter(rank=>ranks.has(rank)).length;
    if(present===2)value+=1.3;
    if(present===1&&hand.some(card=>card.joker))value+=0.6;
   }
  }
 }
 return value;
}
function meldPotentialValue(meld,role){
 if(role==='hunt')return 3.5+Math.min(7,meld.ids.length)*1.7;
 return 3+Math.min(ESCAPE_PAIR_SIZE,meld.ids.length)*2.1+(meld.ids.length>=ESCAPE_PAIR_SIZE?3:0)+(meld.ids.length===ESCAPE_SOLO_SIZE?5:0);
}
function normalizedPotential(hand,role,rules){return role?handPotential(hand,role,rules):Math.max(handPotential(hand,'hunt',rules),handPotential(hand,'escape',rules))*.35;}

function openingValue(hand,role,rules,keep=0){
 if(!role)return 0;
 const size=role==='hunt'?2:3;
 if(keep>0&&hand.length<keep+size)return 0;
 let progress=0;
 if(role==='hunt'){
  const counts=new Map();
  for(const card of hand)if(cardFamily(card,rules)==='hunt'){
   const count=(counts.get(card.rank)||0)+1;
   counts.set(card.rank,count);
   progress=Math.max(progress,count);
  }
 }else{
  for(const suit of rules.preySuits||['hare','toad']){
   const ranks=new Set(hand.filter(card=>!card.joker&&card.suit===suit).map(card=>card.rank));
   for(let start=1;start<=12;start++){
    const end=start===12?1:start+2;
    progress=Math.max(progress,Number(ranks.has(start))+Number(ranks.has(start+1))+Number(ranks.has(end)));
   }
  }
 }
 const missing=size-progress-Number(hand.some(card=>card.joker));
 return missing<=0?18:missing===1?6:0;
}

function seatDistance(state,player,target){
 return (target-player+state.names.length)%state.names.length;
}

function boardOnNextTurn(state,player,target,melds){
 const turns=state.turns+seatDistance(state,player,target);
 const projected=melds.map(meld=>{
  if(!meld.closed)return meld;
  const returnTurn=meld.closedBy==null?meld.evokeReopensOnTurn:
   state.turns+(seatDistance(state,player,meld.closedBy)||state.names.length);
  return returnTurn<=turns?{...meld,closed:false,haunted:true}:meld;
 });
 return {...state,turns,melds:projected};
}

export function requirementsOnNextTurn(state,player,target,role,melds=state.melds){
 return routeRequirements(boardOnNextTurn(state,player,target,melds),target,role);
}

function routeThreat(requirements){
 return requirements.distance===0?100:65/(requirements.distance+.25);
}

function targetingImpact(state,player,target,role,before,after){
 const prior=requirementsOnNextTurn(state,player,target,role,before);
 const next=requirementsOnNextTurn(state,player,target,role,after);
 const active=state.roles[target]===role;
 return {
  loss:routeThreat(prior)-routeThreat(next),
  weight:2**(1-seatDistance(state,player,target))*(active?1:.25),
  delayed:Number(active&&prior.moves<=1&&next.moves>1),
  enabled:Number(active&&prior.moves>1&&next.moves<=1)
 };
}

function multiplayerEvokeImpact(state,player,pack){
 const before=state.melds;
 const target=pack.owner;
 const after=before.filter(meld=>meld!==pack||!pack.haunted).map(meld=>{
  if(meld===pack)return {...meld,closed:true,closedBy:player};
  if(meld.stalkedFrom===pack.id)return {...meld,stalkedFrom:null,stalkedUntilTurn:null};
  return meld;
 });
 const block=targetingImpact(state,player,target,'hunt',before,after);
 // Both can block the rival’s next turn, but banishment also removes future value.
 const boardLoss=publicWinThreat(state,target,'hunt',before)-publicWinThreat(state,target,'hunt',after);
 const futureValue=boardLoss*(pack.haunted?.12:.04);
 let score=target===player?-block.loss*.12:block.loss*block.weight*.35+futureValue;
 let enabled=0;
 const releasedOwners=new Set(before.filter(meld=>meld.stalkedFrom===pack.id).map(meld=>meld.owner));
 for(const owner of releasedOwners){
  const release=targetingImpact(state,player,owner,'escape',before,after);
  score+=owner===player?-release.loss*.55:release.loss*release.weight*.55;
  if(owner!==player)enabled+=release.enabled;
 }
 return {score,delayed:target===player?0:block.delayed,enabled};
}

function evokeImpact(state,player,pack){
 const melds=state.melds||[];
 const after=melds.map(meld=>meld===pack?{...meld,closed:true}:meld.stalkedFrom===pack.id?
  {...meld,stalkedFrom:null,stalkedUntilTurn:null}:meld);
 const lost=publicWinThreat(state,pack.owner,'hunt')-publicWinThreat(state,pack.owner,'hunt',after);
 const hostileWeight=state.roles[pack.owner]==='hunt'?.35:.14;
 const impact=pack.haunted?1:.4;
 let score=pack.owner===player?-lost*.12*impact:Math.min(lost,150)*hostileWeight*impact;
 for(const path of melds){
  if(path.stalkedFrom!==pack.id||!(path.stalkedUntilTurn>state.turns))continue;
  const restored=publicWinThreat(state,path.owner,'escape',after)-publicWinThreat(state,path.owner,'escape');
  score+=Math.min(restored,150)*(path.owner===player?.55:state.roles[path.owner]==='escape'?-.55:-.1);
 }
 return score;
}
function winningPickupCards(state,player,cards){
 const next=(player+1)%state.names.length,role=state.roles?.[next];
 const winning=new Set();
 if(!role||!state.opened?.[next]||state.turns+1<state.names.length)return winning;
 const projected=boardOnNextTurn(state,player,next,state.melds||[]);
 if(routeRequirements(projected,next,role).moves!==1)return winning;
 const targets=activeMelds(projected).filter(meld=>meld.owner===next&&meld.kind===(role==='hunt'?'set':'run'));
 for(const meld of targets)for(const card of cards){
  if(card.joker||card.rank>=10||cardFamily(card,state.options)!==role)continue;
  if(meld.kind==='set'?card.rank!==meld.rank:card.suit!==meld.suit)continue;
  const merged=resolveHuntEscapeMeld([...meld.cards,card],{role,rules:state.options});
  if(!merged)continue;
  const after=projected.melds.map(item=>item===meld?{...item,...merged}:item);
  const wins=role==='hunt'?hasHuntVictory(projected,next,after):hasEscapeVictory(projected,next,after);
  if(wins)winning.add(card.id);
 }
 return winning;
}
function discardContext(state,player,cards){
 return{
  nextThreat:threatOf(state,(player+1)%state.names.length),
  winningPickups:winningPickupCards(state,player,cards),
  evokeTargets:(state.melds||[]).filter(meld=>meld.kind==='set'&&!meld.closed)
   .map(pack=>evokeImpact(state,player,pack)).sort((a,b)=>b-a)
 };
}
function winningPickupCost(ordered,returned,{context,firstPile,fixedPiles,suppressHurry}){
 if(!context.winningPickups.size)return 0;
 const hurries=ordered.filter(card=>!card.joker&&card.rank===10).length;
 if(!suppressHurry&&hurries>=2&&!ordered.some(card=>!card.joker&&card.rank===12))return 0;
 const tops=[],protectedPiles=[];
 for(const [index,card] of ordered.entries()){
  if(returned.includes(card))continue;
  const pile=fixedPiles[index]??(firstPile+index-fixedPiles.length)%2;
  tops[pile]=card;
  if(card.joker||card.rank>=10)protectedPiles[pile]=true;
 }
 return tops.some((card,pile)=>!protectedPiles[pile]&&context.winningPickups.has(card.id))?24:0;
}
function publicEffectValue(cards,{suppressHurry=false,bonusDiscard=false,context}){
 const quench=cards.filter(card=>!card.joker&&card.rank===12).length;
 const hurry=suppressHurry?0:cards.filter(card=>!card.joker&&card.rank===10).length;
 const blaze=cards.some(card=>!card.joker&&card.rank===11);
 const evoke=cards.filter(card=>!card.joker&&card.rank===13).length;
 let score=0;
 if(quench)score+=5+Math.min(5,context.nextThreat/24);
 if(hurry)score+=Math.min(2,hurry)*5+(hurry>=2?7:0);
 if(blaze)score+=bonusDiscard?1:4;
 if(evoke)score+=context.evokeTargets.slice(0,evoke).reduce((sum,impact)=>sum+impact,0);
 return score;
}
function orderedDiscardVariants(cards,beforeRole,rules){
 if(!cards.some(card=>card.joker)||beforeRole)return[cards];
 const firstHunter=cards.filter(card=>cardFamily(card,rules)==='hunt');
 const firstPrey=cards.filter(card=>cardFamily(card,rules)==='escape');
 const others=cards.filter(card=>card.joker);
 const result=[];
 for(const first of [...firstHunter,...firstPrey])result.push([first,...cards.filter(card=>card.id!==first.id)]);
 if(!firstHunter.length&&!firstPrey.length)result.push([...others]);
 return result.length?result:[cards];
}
function scoreDiscard(state,player,hand,cards,options={}){
 const role=state.roles?.[player]||null,rules=state.options;
 const variants=options.fixedPiles.length?[cards]:orderedDiscardVariants(cards,role,rules);
 let best=null;
 for(const ordered of variants){
  const nextRole=roleAfterDiscard(role,ordered,rules);
  const quench=!options.bonusDiscard&&state.discardRequired===4;
  const returned=options.suppressArise||quench?[]:ordered.filter(card=>!card.joker&&card.rank===1);
  const removed=new Set(ordered.filter(card=>!returned.includes(card)).map(card=>card.id));
  const after=hand.filter(card=>!removed.has(card.id));
  const current=options.currentPotential,future=normalizedPotential(after,nextRole,rules);
  const pointSavings=ordered.filter(card=>!returned.includes(card)).reduce((sum,card)=>sum+pointValue(card)*.22,0);
  const effect=publicEffectValue(ordered,options);
  const pickupCost=winningPickupCost(ordered,returned,options);
  const opening=state.opened?.[player]?0:openingValue(after,nextRole,rules)-options.currentOpening;
  const beforeDistance=options.currentDistance;
  const nextDistance=plannedDistance(options.plans[nextRole],after);
  const roleSwitch=(beforeDistance-nextDistance)*19+(nextRole===role?0:nextRole?(role?-2:6):-8);
  const won=nextRole&&((nextRole==='hunt'&&hasHuntVictory(state,player))||(nextRole==='escape'&&hasEscapeVictory(state,player)));
  const score=future-current+pointSavings+effect+roleSwitch+opening-pickupCost+(won?10000:0);
  const detail=[{name:'hand-plan',value:future-current},{name:'points-cleared',value:pointSavings},{name:'effects',value:effect},{name:'spirit-change',value:roleSwitch},{name:'immediate-win',value:won?10000:0}];
  if(opening)detail.push({name:'opening-plan',value:opening});
  if(pickupCost)detail.push({name:'next-seat-winning-pickup',value:-pickupCost});
  if(!best||score>best.score)best={score,ordered,role:nextRole,components:detail};
 }
 return best;
}
function candidateDiscardCards(hand,role,rules){
 const sorted=hand.map(card=>({card,keep:retention(card,hand,role,rules)})).sort((a,b)=>a.keep-b.keep||pointValue(b.card)-pointValue(a.card)||String(a.card.id).localeCompare(String(b.card.id)));
 const limit=Math.min(24,sorted.length);
 const keep=new Map(sorted.slice(0,limit).map(item=>[item.card.id,item.card]));
 for(const item of sorted)if(item.card.joker||[1,10,11,12,13].includes(item.card.rank))keep.set(item.card.id,item.card);
 return [...keep.values()];
}
function bestDiscard(state,player,hand,count,options={}){
 if(count===0)return{ids:[],cards:[],score:0,components:[]};
 const fixed=options.fixedCards||[];
 const needed=Math.max(0,count-fixed.length);
 const candidates=candidateDiscardCards(hand,state.roles?.[player]||null,state.options);
 if(needed>candidates.length)return null;
 const plans=routePlans(state,player,hand);
 const fixedPiles=options.fixedPiles||[];
 options={...options,fixedPiles,firstPile:fixedPiles.length?1-fixedPiles.at(-1):0,
  context:discardContext(state,player,options.bonusDiscard&&discardCount(state)>0?[]:[...fixed,...candidates]),plans,
  currentOpening:state.opened?.[player]?0:openingValue(hand,state.roles?.[player],state.options),
  currentDistance:plannedDistance(plans[state.roles?.[player]],hand),
  currentPotential:normalizedPotential(hand,state.roles?.[player],state.options)};
 let best=null,available=0;
 combinations(candidates,needed,selected=>{
  available++;
  const cards=[...fixed,...selected];
  const scored=scoreDiscard(state,player,hand,cards,options);
  if(!best||scored.score>best.score)best={...scored,ids:scored.ordered.slice(fixed.length).map(card=>card.id)};
 });
 return best?{...best,available}:null;
}
function canLayoff(state,player,meld){
 if(!state.opened?.[player]||meld.closed||meld.stalkedUntilTurn&&state.turns<meld.stalkedUntilTurn)return false;
 if(meld.kind==='set')return state.roles?.[player]==='hunt';
 return state.roles?.[player]==='escape'&&meld.owner===player;
}
function extensionGroups(state,player,hand,meld,rules){
 if(!canLayoff(state,player,meld))return[];
 const groups=[],seen=new Set(),role=state.roles[player];
 const add=cards=>{
  if(!cards.length||cards.length>hand.length)return;
  const key=cards.map(card=>card.id).sort().join('|');if(seen.has(key))return;
  const merged=resolveHuntEscapeMeld([...meld.cards,...cards],{role,rules});if(!merged)return;
  seen.add(key);groups.push({cards,merged});
 };
 if(meld.kind==='set'){
  const rank=meld.rank??meld.cards.find(card=>!card.joker)?.rank;
  const suits=rules.hunterSuits||['fox','owl'],counts=new Map(suits.map(suit=>[suit,0]));
  for(const card of meld.cards){const suit=cardSuit(card);if(counts.has(suit))counts.set(suit,counts.get(suit)+1);}
  const capacities=suits.map(suit=>Math.max(0,(rules.deckCount||4)-(counts.get(suit)||0)));
  const options=suits.map((suit,index)=>hand.filter(card=>!card.joker&&card.suit===suit&&card.rank===rank).sort((a,b)=>retention(a,hand,role,rules)-retention(b,hand,role,rules)).slice(0,capacities[index]));
  for(let a=0;a<=options[0].length;a++)for(let b=0;b<=options[1].length;b++){
   if(!a&&!b)continue;
   const first=[],second=[];combinations(options[0],a,cards=>first.push(cards));combinations(options[1],b,cards=>second.push(cards));
   for(const x of first)for(const y of second)add([...x,...y]);
  }
  if(!meld.cards.some(card=>card.joker))for(const joker of hand.filter(card=>card.joker))add([joker]);
  return groups;
 }
 const wildAvailable=!meld.cards.some(card=>card.joker)?hand.filter(card=>card.joker):[];
 const suit=meld.suit;
 for(const highAce of [false,true]){
  const values=meld.cards.map(card=>{const rank=cardRank(card);return highAce&&rank===1?14:rank;});
  if(new Set(values).size!==values.length)continue;
  const min=Math.min(...values),max=Math.max(...values),low=highAce?2:1,high=highAce?14:13;
  const available=new Map();
  for(const card of hand)if(!card.joker&&card.suit===suit){const value=highAce&&card.rank===1?14:card.rank;if(!available.has(value))available.set(value,[]);available.get(value).push(card);}
  for(const cards of available.values())cards.sort((a,b)=>retention(a,hand,role,rules)-retention(b,hand,role,rules));
  let left=[];for(let value=min-1;value>=low&&available.has(value);value--)left.push(available.get(value));
  let right=[];for(let value=max+1;value<=high&&available.has(value);value++)right.push(available.get(value));
  for(let l=0;l<=left.length;l++)for(let r=0;r<=right.length;r++){
   if(!l&&!r)continue;
   const cards=[...left.slice(0,l).map(list=>list[0]),...right.slice(0,r).map(list=>list[0])];add(cards);
  }
  for(const joker of wildAvailable){
   for(const value of [min-1,max+1]){
    if(value<low||value>high)continue;
    const cards=[joker,...(value===min-1?left.slice(0,Math.max(0,Math.min(left.length-1,high-min+1))):right.slice(0,Math.max(0,Math.min(right.length-1,max-low+1)))).map(list=>list[0])];
    add(cards);
   }
  }
 }
 return groups;
}
function legalMeldActions(state,player,hand){
 if(state.meldedThisTurn||!state.roles?.[player])return[];
 const role=state.roles[player],rules=state.options,keep=discardCount(state),groups=handMelds(hand,role,rules),actions=[];
 for(const meld of groups)if(hand.length-meld.ids.length>=keep){
  actions.push({action:{type:'meld',ids:meld.ids},meld,source:null});
 }
 if(state.opened?.[player]){
  for(let index=0;index<(state.melds||[]).length;index++){
   const target=state.melds[index];
   for(const extension of extensionGroups(state,player,hand,target,rules)){
    if(hand.length-extension.cards.length<keep)continue;
    actions.push({action:{type:'layoff',index,ids:extension.cards.map(card=>card.id)},meld:extension.merged,source:{target,index,cards:extension.cards}});
   }
  }
 }
 return actions;
}
function chooseEvoke(state,player){
 const packs=(state.melds||[]).filter(meld=>meld.kind==='set'&&!meld.closed)
  .map(meld=>({meld,...(state.names.length>2?multiplayerEvokeImpact(state,player,meld):{score:evokeImpact(state,player,meld)})}));
 if(!packs.length)return{action:{type:'evoke-pass'},score:0,components:[]};
 packs.sort((a,b)=>b.score-a.score);
 const {meld,score,delayed,enabled}=packs[0];
 const components=[{name:'net-evoke-impact',value:score}];
 if(delayed!==undefined)components.push({name:'near-wins-delayed',value:delayed},{name:'near-wins-enabled',value:enabled});
 return{action:{type:'evoke',meldId:meld.id},score,components};
}
function chooseStalk(state){
 const ids=state.pendingEffect?.targetIds||[];
 const targets=ids.map(id=>state.melds.find(meld=>meld.id===id)).filter(Boolean).map(meld=>{
  const multiplayer=state.names.length>2;
  const duration=multiplayer?seatDistance(state,state.turn,meld.owner)+1:1;
  const after=state.melds.map(item=>item===meld?{...item,stalkedUntilTurn:state.turns+duration}:item);
  if(multiplayer){
   const impact=targetingImpact(state,state.turn,meld.owner,'escape',state.melds,after);
   return {meld,loss:impact.loss,delayed:impact.delayed,score:impact.loss*impact.weight+meld.cards.length*.05};
  }
  const loss=publicWinThreat(state,meld.owner,'escape')-publicWinThreat(state,meld.owner,'escape',after);
  return {meld,loss,score:loss*(state.roles[meld.owner]==='escape'?1:.25)+meld.cards.length*.05};
 });
 targets.sort((a,b)=>b.score-a.score);
 const chosen=targets[0];
 if(!chosen)return {action:{type:'stalk-pass'},score:0,components:[]};
 const components=[{name:'escape-threat-denied',value:chosen.loss}];
 if(chosen.delayed!==undefined)components.push({name:'near-wins-delayed',value:chosen.delayed});
 return {action:{type:'stalk',meldId:chosen.meld.id},score:chosen.score,components};
}
function chooseDiversion(state,player){
 const stalked=(state.melds||[]).filter(meld=>meld.owner===player&&meld.kind==='run'&&meld.stalkedUntilTurn);
 let best=null;
 for(const meld of stalked){
  const copy=(state.melds||[]).map(item=>item===meld?{...item,stalkedUntilTurn:null,stalkedFrom:null}:item);
  const completes=hasEscapeVictory(state,player,copy);
  const progress=roleProgress(state,player,'escape',copy)-roleProgress(state,player,'escape');
  const score=(completes?1000:0)+progress;
  if(!best||score>best.score)best={action:{type:'diversion',choice:'clear',meldId:meld.id},score,components:[{name:'escape-progress-restored',value:progress},{name:'immediate-win',value:completes?1000:0}]};
 }
 if(huntEscapeCanDraw(state,2)){
  const drawScore=8+Math.max(0,6-handAt(state,player).length);
  if(!best||drawScore>best.score)best={action:{type:'diversion',choice:'draw'},score:drawScore,components:[{name:'two-cards-for-one-discard',value:drawScore}]};
 }
 return best||{action:null,score:-100,components:[{name:'no-legal-diversion-choice',value:-100}]};
}
function drawPickScore(state,player,card){
 const hand=handAt(state,player),role=state.roles?.[player]||null,rules=state.options;
 const before=normalizedPotential(hand,role,rules);
 const after=normalizedPotential([...hand,card],role,rules);
 const ready=state.opened?.[player]?0:openingValue([...hand,card],role,rules,discardCount(state));
 const opening=ready-(state.opened?.[player]?0:openingValue(hand,role,rules,discardCount(state)));
 let score=after-before+opening,winningExtension=false;
 if(role){
  const plays=legalMeldActions(state,player,[...hand,card]).filter(entry=>entry.action.ids.includes(card.id));
  if(plays.length)score+=4;
  const beforeBoard=roleProgress(state,player,role);
  for(const entry of plays){
   const afterBoard=roleProgress(state,player,role,boardAfterMeld(state,player,entry));
   if(afterBoard===1000){winningExtension=true;score+=50;break;}
   if(entry.source?.target.owner===player)score=Math.max(score,3+(afterBoard-beforeBoard)*.65);
  }
 }
 const nearest=hand.filter(item=>!item.joker&&!card.joker&&cardFamily(item,rules)===cardFamily(card,rules)&&(role==='hunt'?item.rank===card.rank:role==='escape'?item.suit===card.suit&&Math.abs(item.rank-card.rank)<=2:false)).length;
 score+=nearest*1.4;
 return {score,winningExtension,opening};
}

function publicDrawSamples(state,player,count){
 const rules=state.options;
 // Opponent hands and stock order are never inspected. Unknown cards are exchangeable estimates.
 const observed=[...handAt(state,player),...(state.discardPiles||[]).flat(),
  ...(state.melds||[]).filter(meld=>!meld.closed).flatMap(meld=>meld.cards)];
 const known=new Map();
 for(const card of observed){
  const key=card.joker?'joker':`${card.suit}:${card.rank}`;
  known.set(key,(known.get(key)||0)+1);
 }
 const bag=[];
 for(const suit of [...(rules.hunterSuits||['fox','owl']),...(rules.preySuits||['hare','toad'])]){
  for(let rank=1;rank<=13;rank++){
   const copies=(rules.deckCount??4)-(known.get(`${suit}:${rank}`)||0);
   for(let i=0;i<copies;i++)bag.push({suit,rank});
  }
 }
 for(let i=0;i<(rules.jokerCount??8)-(known.get('joker')||0);i++)bag.push({suit:'joker',rank:0,joker:true});
 if(bag.length<count)return [];
 let seed=(state.turns+1)*0x9e3779b1+player*113;
 return Array.from({length:6},()=>{
  const positions=new Set(),hand=[];
  while(hand.length<count){
   seed=(Math.imul(seed,1664525)+1013904223)>>>0;
   const index=seed%bag.length;
   if(positions.has(index))continue;
   positions.add(index);
   hand.push({...bag[index],id:`hypothetical-${index}`});
  }
  return hand;
 });
}

function projectedDrawValue(state,player,hand){
 const role=state.roles[player];
 const value=normalizedPotential(hand,role,state.options);
 if(!role)return value;
 const before=routeRequirements(state,player,role).distance;
 let best=0;
 for(const entry of legalMeldActions(state,player,hand)){
  if(entry.source&&entry.source.target.owner!==player)continue;
  const after=routeRequirements(state,player,role,boardAfterMeld(state,player,entry)).distance;
  best=Math.max(best,after===0?55:4+12*(before-after));
 }
 const opening=state.opened?.[player]?0:openingValue(hand,role,state.options,discardCount(state));
 return value*.65+best+opening;
}
function chooseDraw(state,player){
 const hand=handAt(state,player),hurries=Number(state.hurryDraw?.[player])||0,target=state.drawState?.target??huntEscapeDrawTarget(state,player);
 const drawn=state.drawState?.drawn||0,remaining=Math.max(0,target-drawn),secondTurn=state.drawState?.secondTurn??(state.turns>=state.names.length&&state.turns<state.names.length*2);
 if(remaining===0&&hurries>=2)return{action:{type:'skip-hurry-draw'},score:0,components:[{name:'Hurry-reduced-draw',value:0}],availableCounts:{stock:0,discards:0}};
 const canTake=!!state.opened?.[player]||secondTurn||hurries>0;
 const chosenPiles=state.drawState?.piles||[];
 const discards=[];
 if(canTake)for(let index=0;index<2;index++){
  if(chosenPiles.includes(index))continue;
  const card=state.discardPiles?.[index]?.at(-1);
  if(!card||card.protected)continue;
  discards.push({index,card,...drawPickScore(state,player,card)});
 }
 discards.sort((a,b)=>b.score-a.score||a.index-b.index);
 const stockLegal=remaining>0&&huntEscapeCanDraw(state,remaining);
 const availableCounts={stock:Number(stockLegal),discards:discards.length};
 if(stockLegal&&discards.length){
  const samples=publicDrawSamples(state,player,remaining);
  if(samples.length){
   const evaluate=(visible,blindCount)=>samples.reduce((sum,sample)=>sum+
    projectedDrawValue(state,player,[...hand,...(visible?[visible]:[]),...sample.slice(0,blindCount)]),0)/samples.length;
   const stockScore=evaluate(null,remaining);
   return {availableCounts,candidates:[
    {action:{type:'draw',source:'stock'},score:stockScore,components:[
     {name:'sampled-stock-value',value:stockScore},{name:'hypothetical-stock-samples',value:samples.length}]},
    ...discards.map(({index,card,winningExtension,opening})=>{
     const value=evaluate(card,secondTurn?0:remaining-1)+(winningExtension?55:0);
     return {action:{type:'draw',source:`discard-${index}`},score:value,
      components:[{name:'visible-card-and-remaining-draw',value},{name:'opening-ready',value:opening}]};
    })
   ]};
  }
 }
 const forced=hurries>0||state.discardRequired===4||remaining>1&&hand.length<7;
 let selected=null;
 if(discards.length){
  const best=discards[0];
  const pickupThreshold=forced?-1.5:(secondTurn?3.5:2.8);
  if(best.score>=pickupThreshold||!stockLegal)selected=best;
 }
 if(selected)return{action:{type:'draw',source:'discard-'+selected.index},score:selected.score,components:[{name:'known-discard-synergy',value:selected.score},{name:'opening-ready',value:selected.opening}],availableCounts:{stock:Number(stockLegal),discards:discards.length}};
 if(stockLegal)return{action:{type:'draw',source:'stock'},score:forced?0:1,components:[{name:'unknown-pool-draw',value:forced?0:1}],availableCounts:{stock:1,discards:discards.length}};
 if(discards.length)return{action:{type:'draw',source:'discard-'+discards[0].index},score:discards[0].score,components:[{name:'only-available-draw',value:discards[0].score}],availableCounts:{stock:0,discards:discards.length}};
 return{action:null,score:-Infinity,components:[{name:'no-legal-draw',value:-Infinity}],availableCounts:{stock:0,discards:0}};
}
function boardAfterMeld(state,player,entry){
 const after=state.melds||[];
 if(entry.source){
  const {target,index}=entry.source;
  const merged={...target,...entry.meld,cards:entry.meld.cards,owner:target.owner,id:target.id};
  if(merged.kind==='set')delete merged.haunted;
  return after.map((meld,i)=>i===index?merged:meld);
 }
 return [...after,{...entry.meld,id:'planned',owner:player,closed:false}];
}
function planMeld(state,player,hand,entry,passScore){
 const nextMelds=boardAfterMeld(state,player,entry);
 const opening=state.opened?.[player]?0:18;
 const opened=state.opened?.map((value,seat)=>seat===player||value);
 const discard=bestDiscard({...state,melds:nextMelds,opened},player,hand,discardCount(state));
 const role=state.roles[player];
 const progress=12*(routeRequirements(state,player,role).distance-routeRequirements(state,player,role,nextMelds).distance);
 const wins=(state.roles[player]==='hunt'?hasHuntVictory(state,player,nextMelds):hasEscapeVictory(state,player,nextMelds));
 let threatValue=0;
 if(entry.meld.kind==='set'&&entry.meld.cards.length>=3){
  const rank=entry.meld.rank??entry.meld.cards.find(card=>!card.joker)?.rank;
  const stalkable=nextMelds.some(meld=>meld.kind==='run'&&meld.owner!==player&&!meld.closed&&!meld.stalkedUntilTurn&&meld.cards.some(card=>cardRank(card)===rank));
  if(stalkable&&(!entry.source||entry.source.target.owner===player))threatValue=4+Math.max(0,...nextMelds.filter(meld=>meld.kind==='run'&&meld.owner!==player&&meld.cards.some(card=>cardRank(card)===rank)).map(meld=>threatOf(state,meld.owner)/40));
 }
 const cardCount=entry.source?.cards.length||entry.meld.cards.length;
 const handPlan=discard?.score??passScore;
 const owner=entry.source?.target.owner;
 const rivalGain=owner!=null&&owner!==player?
  roleProgress(state,owner,'hunt',nextMelds)-roleProgress(state,owner,'hunt'):0;
 const rivalCost=Math.min(rivalGain,150)*(state.roles?.[owner]==='hunt'?.9:.25);
 const repairCost=owner!=null&&owner!==player&&entry.source?.target.haunted?
  publicWinThreat(state,owner,'hunt',nextMelds)*(state.roles[owner]==='hunt'?.15:.04):0;
 const score=(wins?10000:0)+8+cardCount*1.4+progress+threatValue+handPlan+opening-rivalCost-repairCost;
 return{score,components:[{name:'melded-cards',value:cardCount*1.4},{name:'victory-progress',value:progress},{name:'Stalk-opportunity',value:threatValue},{name:'planned-cleanse',value:handPlan},{name:'first-meld',value:opening},{name:'rival-progress',value:-rivalCost},{name:'rival-repair',value:-repairCost},{name:'immediate-win',value:wins?10000:0}]};
}
function finalDecision(candidates,availableCounts={}){
 candidates.sort((a,b)=>b.score-a.score||JSON.stringify(a.action).localeCompare(JSON.stringify(b.action)));
 const best=candidates[0]||{action:null,score:-Infinity,components:[]};
 const immediateWins=candidates.filter(item=>(item.components||[]).some(component=>component.name==='immediate-win'&&component.value>0)).length;
 return{
  action:best.action,score:best.score,components:best.components||[],
  alternatives:candidates.slice(1,4).map(item=>({action:item.action,score:item.score,components:item.components||[]})),
  availableCounts:{...availableCounts,immediateWins},consideredActions:candidates.length,
  missedImmediateWin:immediateWins>0&&!(best.components||[]).some(component=>component.name==='immediate-win'&&component.value>0)
 };
}
export function huntEscapeBotDecision(state){
 const player=state.turn,hand=handAt(state,player),rules=state.options||{};
 if(state.fieldGroups?.length)return finalDecision([{action:{type:'field-return'},score:0,components:[{name:'return-provisional-field-cards',value:0}]}],{fieldReturn:1});
 const pending=state.pendingEffect;
 if(pending?.type==='evoke'){const result=chooseEvoke(state,player);return finalDecision([result],{evoke:(state.melds||[]).filter(meld=>meld.kind==='set'&&!meld.closed).length});}
 if(pending?.type==='stalk'){const result=chooseStalk(state);return finalDecision([result],{stalk:(pending.targetIds||[]).length});}
 if(pending?.type==='diversion'){const result=chooseDiversion(state,player),available={clear:(state.melds||[]).filter(meld=>meld.owner===player&&meld.kind==='run'&&meld.stalkedUntilTurn).length,draw:huntEscapeCanDraw(state,2)?1:0};return finalDecision(result.action?[result]:[],available);}
 if(state.pendingDiscard&&state.pendingDiscard.player!==player)return finalDecision([],{pendingDiscard:0});
 if(state.bonusDiscard){
  const result=bestDiscard(state,player,hand,1,{bonusDiscard:true});
  if(!result)return finalDecision([],{bonusDiscard:0});
  return finalDecision([{action:{type:'bonus-discard',ids:result.ids},score:result.score,components:result.components}],{bonusDiscard:result.available});
 }
 if(state.stage==='draw'){
  const result=chooseDraw(state,player);
  return finalDecision(result.candidates||(result.action?[result]:[]),result.availableCounts);
 }
 if(state.pendingDiscard?.player===player){
  const fixed=(state.pendingDiscard.ids||[]).map((id,index)=>state.discardPiles?.[state.pendingDiscard.piles?.[index]]?.find(card=>card.id===id)).filter(Boolean);
  const required=discardCount(state),result=bestDiscard(state,player,hand,required,{fixedCards:fixed,fixedPiles:state.pendingDiscard.piles,suppressHurry:state.stage==='first-discard',suppressArise:required===4});
  if(!result)return finalDecision([],{discard:0});
  return finalDecision([{action:{type:'discard',ids:result.ids},score:result.score,components:result.components}],{discard:result.available});
 }
 if(state.stage==='first-discard'||state.stage==='meld'){
  const required=discardCount(state);
  const choice=bestDiscard(state,player,hand,required,{suppressHurry:state.stage==='first-discard',suppressArise:required===4});
  const candidates=[];
  if(choice)candidates.push({action:{type:'discard',ids:choice.ids},score:choice.score,components:choice.components});
  if(state.stage==='meld'){
   const actions=legalMeldActions(state,player,hand);
   for(const entry of actions){
    const postHand=hand.filter(card=>!entry.action.ids.includes(card.id));
    const plan=planMeld(state,player,postHand,entry,choice?.score??0);
    candidates.push({...entry,...plan});
   }
   return finalDecision(candidates,{discard:choice?.available||0,open:state.opened?.[player]?0:actions.filter(entry=>!entry.source).length,meld:state.opened?.[player]?actions.filter(entry=>!entry.source).length:0,extension:actions.filter(entry=>entry.source).length});
  }
  return finalDecision(candidates,{discard:choice?.available||0});
 }
 return finalDecision([],{unknownPhase:1});
}
export const huntEscapeBotAction=state=>huntEscapeBotDecision(state).action;
