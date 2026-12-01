import {ESCAPE_PAIR_SIZE,huntEscapeWinningPaths} from './hunt-escape.js';

const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const pathSuitNames={hare:'Hare',toad:'Toad'};

export function stalkMeldTags(links,id){
 return links.filter(link=>link.source===id||link.target===id).map(link=>{
  const status=link.source===id?'Stalking the':'Stalked';
  return `<span class="hunt-stalked-tag" data-stalk-tone="${link.tone}" title="${escapeHtml(link.label)}">${status} ${escapeHtml(link.rankLabel)}</span>`;
 }).join('');
}

export function sylvanProgress(state,player){
 if(!state.opened[player])return 'closed';
 const owned=state.melds.filter(meld=>meld.owner===player&&!meld.closed);
 const packs=owned.filter(meld=>meld.kind==='set'&&meld.cards.length>=3);
 const packCount=Math.min(3,new Set(packs.map(pack=>pack.rank)).size);
 const role=state.roles?.[player], showPacks=packs.length>0||role==='hunt';
 const paths=owned.filter(meld=>meld.kind==='run'&&Object.hasOwn(pathSuitNames,meld.suit)&&
  meld.cards.length>=ESCAPE_PAIR_SIZE&&!(meld.stalkedUntilTurn>state.turns));
 if(!showPacks&&!paths.length)return 'open';
 const won=state.winner===player;
 const mine=active=>active?' sylvan-progress-current':'';
 const complete=finished=>finished?' sylvan-progress-complete':'';
 const winningPaths=new Set(won&&role==='escape'?huntEscapeWinningPaths(state,player):[]);
 const grouped=new Map();
 for(const path of [...paths].sort((a,b)=>b.cards.length-a.cards.length)){
  const length=path.cards.length, finished=winningPaths.has(path),key=length+':'+finished;
  if(!grouped.has(key))grouped.set(key,{length,finished,paths:[]});
  grouped.get(key).paths.push(path);
 }
 const marks=[];
 for(const {length,finished,paths} of grouped.values()){
  for(let i=0;i<paths.length;i+=3){
   const names=paths.slice(i,i+3).map(({suit})=>`<span class="sylvan-path-${suit}">${pathSuitNames[suit]}</span>`).join(', ');
   marks.push(`<span class="sylvan-path-mark${mine(role==='escape')}${complete(finished)}" aria-hidden="true">${length} of ${names}</span>`);
  }
 }
 if(showPacks)marks.push(`<span class="sylvan-pack-progress sylvan-pack-progress-${packCount}${mine(role==='hunt')}${complete(won&&role==='hunt')}" aria-hidden="true">${packCount}/3 Packs</span>`);
 const label=paths.map(path=>`${path.cards.length}-card ${pathSuitNames[path.suit]} Path`);
 if(showPacks)label.unshift(`${packCount} of 3 Packs`);
 return `<small class="sylvan-score-indicators" role="img" aria-label="Open; ${label.join(' · ')}">${marks.join('')}</small>`;
}
