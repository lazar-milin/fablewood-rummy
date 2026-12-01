import {cardMarkup,cardBackMarkup,setSimpleCards} from '../card-art.js?v=hivis-official-3';

setSimpleCards(true);

const animals={hearts:'fox',diamonds:'hare',clubs:'toad',spades:'owl'};
const symbols={hearts:'♥',diamonds:'♦',clubs:'♣',spades:'♠'};
const standardRanks={1:'A',11:'J',12:'Q',13:'K'};
const animalRanks={1:'A',10:'H',11:'B',12:'Q',13:'E'};
const warm=suit=>suit==='hearts'||suit==='diamonds';

export function rankLabel(rank,style){return (style==='standard'?standardRanks:animalRanks)[rank]??rank;}
export function suitMark(suit,style){return style==='standard'?symbols[suit]:animals[suit][0].toUpperCase();}
export function suitLabel(suit,style){const name=style==='standard'?suit:animals[suit];return name[0].toUpperCase()+name.slice(1);}
export function foundationMarker(suit,style){
 if(style==='standard')return symbols[suit];
 return `<img src="/art/card-kit/assets/heads/hivis/${animals[suit]}-head-hivis.svg?v=contour-stroke-7" alt="" draggable="false">`;
}
export function cardLabel(card,style){
 if(!card.faceUp)return 'Face-down card';
 return style==='standard'?rankLabel(card.rank,style)+' of '+card.suit:animals[card.suit]+' '+rankLabel(card.rank,style);
}

export function faceMarkup(card,style){
 if(!card.faceUp)return cardBackMarkup;
 if(style!=='standard')return cardMarkup({...card,suit:animals[card.suit]});
 const type=warm(card.suit)?'red':'black';
 const frame=type==='red'?'hare':'owl';
 return `<span class="forest-card simple-card standard-face standard-${type}" aria-hidden="true">
  <img class="card-frame" src="/art/card-kit/assets/frames/${frame}-capsule.svg" alt="" draggable="false">
  <span class="simple-face-fill"></span><span class="standard-suit">${symbols[card.suit]}</span>
  <span class="simple-rank">${rankLabel(card.rank,style)}</span></span>`;
}

export function cornerMarkup(card,style){
 if(!card.faceUp)return '';
 return `<span class="sol-corner ${warm(card.suit)?'warm':'cool'}" aria-hidden="true">${rankLabel(card.rank,style)} <b>${suitMark(card.suit,style)}</b></span>`;
}
