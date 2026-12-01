import {createGame,resolveMeld} from './engine.js';
import {resetRummikubTable} from './rummikub.js';

const suits={F:'fox',O:'owl',H:'hare',T:'toad'};
const tokens=text=>text.split(' ').filter(Boolean);
const matches=(card,face)=>face==='J'?card?.joker:card?.suit===suits[face[0]]&&card.rank===Number(face.slice(1));
function position(variant,{hand,pool='',discard='',cut,table=[],drafts=[],opened=true,stage='meld',turns=4}){
 const state=createGame(['You','Moss'],{variant,handSize:14,dealDuplicateLimit:0},()=>.47);
 const deck=[...state.hands.flat(),...state.stock,...(state.cutCard?[state.cutCard]:[])];
 const take=face=>{
  const index=deck.findIndex(card=>matches(card,face));
  if(index<0)throw Error('Missing tutorial card '+face);
  return deck.splice(index,1)[0];
 };
 const takeAll=text=>tokens(text).map(take);
 state.hands=[takeAll(hand),takeAll('F2 O3 H6 T5 T12')];
 state.discard=takeAll(discard);
 state.melds=table.map(text=>{
  const meld=resolveMeld(takeAll(text),{rules:state.options});
  if(!meld)throw Error('Invalid tutorial meld '+text);
  return {...meld,owner:1};
 });
 state.cutCard=variant==='remi51'?(cut?take(cut):deck.splice(deck.findIndex(card=>!card.joker),1)[0]):null;
 const top=takeAll(pool).reverse();
 state.stock=[...deck,...top];
 Object.assign(state,{opened:[opened,turns>=2],stage,turns});
 if(variant==='rummikub')resetRummikubTable(state);
 for(const group of drafts)state.fieldGroups.push({owner:0,ids:tokens(group).map(face=>state.hands[0].find(card=>matches(card,face)).id)});
 return state;
}

const lesson=(variant,id,title,instruction,hint,feedback,config,targets,check)=>({
 id,title,instruction,hint,feedback,setup:()=>position(variant,config),targets,check
});
const classic=(...args)=>lesson('remi51',...args);
const kub=(...args)=>lesson('rummikub',...args);
const chapter=(title,recap,why,lessons)=>({title,recap,why,lessons});
const stock=()=>({type:'draw',source:'stock'});
const pickup=()=>({type:'draw',source:'discard'});
const button=selector=>()=>({selector});
const handTargets=(faces,other={})=>state=>({ids:tokens(faces).map(face=>state.hands[0].find(card=>matches(card,face))?.id).filter(Boolean),...other});
const build=faces=>handTargets(faces,{selector:'.meld-area'});
const discard=faces=>handTargets(faces,{selector:'#discard'});
const played=(state,face)=>state.melds.some(meld=>meld.cards.some(card=>matches(card,face)));
const win=state=>state.winner===0;
const countStock=(next,prior)=>next.stock.length<prior.stock.length;
const challenge=(practice,guide)=>({...practice,guide,failedFeedback:'Your turn ended without a win. Replay to try a different plan.'});

export const classicTutorial={
 chapters:[
  chapter('Draw and discard',
   'The starting player already has an extra card and discards first. Later players draw, may play legal groups after the first lap, then discard to pass the turn.',
   'Plan what to keep before you draw. The face-up discard is known, and your own discard can help the next player.',[
   classic('first-discard','Start with a discard','You start with an extra card. Select the glowing Fox 4 and press Discard & end turn.','The starting player has no draw to take.','Moss can now draw. Nobody can open during the first lap.',
    {hand:'F4 O9 O10 O11 H8 T8',turns:0,opened:false},discard('F4'),s=>s.turn===1),
   classic('first-lap-pickup','Pick up during the first lap','Take the visible Owl 8 from the discard pile.','This table allows first-lap pickups, even though opening is still blocked.','The discard goes into your hand. Next you would discard one card and pass.',
    {hand:'F3 O9 O10 H8 T8',discard:'O8',turns:1,stage:'draw',opened:false},pickup,s=>s.stage==='meld'&&s.hands[0].some(c=>matches(c,'O8'))),
   classic('deck-draw','Draw from the deck','Draw a hidden card from the Deck.','Use the face-down Deck.','You can now build groups or discard. Drawing from the deck does not commit you to an opening.',
    {hand:'F3 O9 O10 H8 T8',pool:'F7',stage:'draw',opened:false},stock,(s,prior)=>s.stage==='meld'&&countStock(s,prior))
  ]),
  chapter('Meld and open',
   'A run is consecutive ranks in one animal. A set is the same rank in different animals. Your first groups must come from your hand and total the table’s opening threshold, 51 here.',
   'Combine groups for an opening you can afford. A low-point meld can help reach 51 without using a card you need to keep.',[
   classic('build-run','Build a run','Build Owl 8, 9 and H in one group on the field. Drag the first card to the field, then drop the others onto its group.','You can also click two separate groups on the field to combine them.','Three consecutive cards of the same animal make a run.',
    {hand:'O8 O9 O10 F2 T6'},build('O8 O9 O10'),s=>s.melds.some(m=>m.kind==='run')),
   classic('build-set','Build a set','Build a set from three 7s of different animals on the field.','The Fox, Hare and Toad 7 belong together. Two cards with the same animal can’t share a set.','Three matching ranks of different animals make a set.',
    {hand:'F7 H7 T7 F7 F4 O8'},build('F7 H7 T7'),s=>s.melds.some(m=>m.kind==='set'&&m.cards[0].rank===7)),
   classic('open-51','Reach 51 to open','A 30-point Owl run is already staged. Build a set of three 7s beside it to reach 51.','Put the three 7s in their own group. Leave at least one card in hand for your final discard.','Both groups are now exposed and you are open.',
    {hand:'O10 O11 O12 F7 H7 T7 F4',opened:false,drafts:['O10 O11 O12']},build('F7 H7 T7'),s=>s.opened[0]),
   classic('forced-pickup','Know when a pickup commits you','You haven’t opened yet. Take the face-up Hare 7.','After the first lap, a closed player who takes the discard must open that turn.','You now need to open. If you can’t, Cancel draw restores the discard and lets you choose again.',
    {hand:'O10 O11 O12 F7 T7 F3',opened:false,stage:'draw',discard:'H7'},pickup,s=>s.mustOpen)
  ]),
  chapter('Play on the shared table',
   'Once open, you can extend existing melds, including a rival’s. A run Joker represents one exact rank and animal. Replace it with that card to reclaim the Joker.',
   'Extending a group sheds cards efficiently. Before reclaiming a Joker, check that you can reuse it in a new meld or bury it with an ordinary card.',[
   classic('extend-rival','Extend a rival’s run','Select Owl B and Moss’s Owl run, then press Add selected. You can also drag the Owl onto the run.','Add B after the H in the Owl run.','The run is longer and still belongs to Moss.',
    {hand:'O11 F3 T8',table:['O8 O9 O10']},handTargets('O11',{type:'layoff',index:0}),s=>played(s,'O11')),
   classic('reclaim-joker','Reclaim a Joker','Drag the Owl 9 from your hand onto the Joker in Moss’s Owl run.','Replace the exact card represented by the Joker.','The Joker is now in your hand. Use it in a new meld this turn, or bury it with one ordinary card.',
    {hand:'O9 F7 H7 T3',table:['O8 J O10']},handTargets('O9',{selector:'[data-table-meld="0"] .joker'}),s=>s.pendingJokers.length===1)
  ]),
  chapter('Finish the round',
   'Classic requires a final discard. A closed hand can finish in one turn with its own opening groups and final discard. Taking the cut card commits you to that kind of finish.',
   'Count the cards you can play and set aside your final discard before taking the cut card or opening from a nearly complete hand.',[
   classic('cut-card','Read the cut-card commitment','Take the visible cut card. This option is only open to a closed player after the first lap.','Use the separate cut-card button on the Deck.','You must finish from hand this turn. Cancel draw is available if you can’t finish.',
    {hand:'O10 O11 F7 H7 T7 F4',opened:false,stage:'draw',cut:'O12'},button('#draw-cut'),s=>s.fromCut&&s.mustHand),
   challenge(classic('classic-final','Open and finish in one turn','Win from this closed hand. Draw, open with your own groups, and leave one final discard.','', 'You opened with your own groups and discarded your last card.',
    {hand:'O10 O11 F7 H7 T7 F4',opened:false,stage:'draw',discard:'O12',pool:'O12',cut:'F6'},null,win),
    state=>state.stage==='draw'?{goal:pickup(),hint:'The visible Owl Q completes a 30-point run. Together with three 7s you have 51 points.'}:
     state.opened[0]?{goal:discard('F4')(state),hint:'Discard the remaining Fox 4.'}:
      {goal:build('O10 O11 O12 F7 H7 T7')(state),hint:'Build Owl H, B, Q and the three 7s as two separate groups. Keep Fox 4 for your final discard.'})
  ])
 ],
 reference:[
  ['Turn and opening','The first seat starts with one extra card. No melding on the first lap. The table setting governs whether you may take the discard on that lap. Afterwards, a closed player taking the discard must open that turn.'],
  ['Valid groups','A run is at least three consecutive ranks in one animal. A set is at least three matching ranks in different animals. The Ace can be low or high under the default settings. It cannot wrap. Opening allows at most one Joker per group.'],
  ['Opening points','51 by default. Numbered cards count their rank. H, B, Q and E each count 10. Aces follow the selected rule. Jokers take the point value of the cards they represent in a meld. Multiple groups can open together.'],
  ['Jokers and finishing','A run Joker needs its exact represented card. A set Joker can be reclaimed from a complete four-card set with a missing animal of that rank. Reuse a reclaimed Joker in a new meld or bury it with an ordinary card. Keep a final discard.'],
  ['Table settings','The Grimoire controls hand size, Ace and Joker rules, opening, duplicate deals, cut-card and hand finishes, visibility, and scoring. The lessons use the game’s default opening rules.']
 ]
};

const endButton=()=>({selector:'#rk-end'});
const workspace=(faces,selector='.meld-area')=>handTargets(faces,{selector});
export const rummikubTutorial={
 chapters:[
  chapter('Draw or play',
   'A turn is either a committed play or a draw. Taking a kub from the Pool ends your turn. There is no discard pile.',
   'Look at your rack and the table before drawing. Once the draw ends the turn, the new kub is for a later turn.',[
   kub('rk-draw','Draw a kub to pass','You can’t play a group here. Press Draw & end turn or tap the Pool.','The Pool draws one kub and passes the turn.', 'Moss is now playing. The new tile stays in your rack.',
    {hand:'F4 H7 T11',opened:false,pool:'O5'},()=>({selector:'#draw-stock,#rk-draw'}),(s,prior)=>s.turn===1&&countStock(s,prior))
  ]),
  chapter('Open from your rack',
   'Runs use consecutive numbers of one animal. Sets use the same number in different animals. Open with legal groups from your own rack totaling 30 in this tutorial.',
   'Stage groups and check the opening meter before pressing Play turn. The existing table stays locked for your opening turn.',[
   kub('rk-opening','Stage 30 points and play','Make a set of three 10s with different animals. Stage them as one group, then press Play turn.',
    'Drag the three 10s into one group. You can click separate groups to combine them.','You committed 30 points from your rack. The table unlocks for you on your next turn.',
    {hand:'F10 H10 T10 O2',opened:false,table:['F6 F7 F8']},s=>s.fieldGroups.some(g=>g.owner===0&&g.ids.length===3)?endButton():workspace('F10 H10 T10')(s),s=>s.opened[0]),
   kub('rk-run','Build a run','Put Owl 8–10 in one group, then press Play turn.','Keep all three tiles the same animal and consecutive.','The run is now part of the shared table.',
    {hand:'O8 O9 O10 T3'},s=>s.fieldGroups.some(g=>g.ids.length===3)?endButton():workspace('O8 O9 O10')(s),s=>played(s,'O10')),
   kub('rk-joker','Fill a gap with a Joker','Stage Hare 4, Hare 6 and a Joker together. Then play the turn.','The Joker stands for the missing Hare 5.','The Joker fills the gap. Any later rearrangement must still leave every group legal.',
    {hand:'H4 H6 J T3'},s=>s.fieldGroups.some(g=>g.ids.length===3)?endButton():workspace('H4 H6 J')(s),s=>s.melds.some(m=>m.cards.some(c=>c.joker&&c.as?.rank===5)))
  ]),
  chapter('Rearrange the table',
   'After opening, you can stage edits to shared groups. Every tile already on the table must remain there, every group must end legal, and the turn must add at least one kub from your rack.',
   'Use the unfinished-groups message when experimenting. Reset turn restores the committed table and returns your own staged kubs.',[
   kub('rk-extend','Extend a shared run and commit','Drag the Hare 7 onto the Hare 4–6 run, then press Play turn.','The existing three tiles stay on the table. Your Hare 7 makes four.', 'You added a rack tile and committed a legal table.',
    {hand:'H7 F2 T5',table:['H4 H5 H6']},s=>s.fieldGroups[0].ids.length===4?endButton():workspace('H7','[data-field-group="0"]')(s),s=>played(s,'H7')),
   kub('rk-split','Split a shared group','Use the X on the Owl 7–12 group to split it into individual tiles.','The group’s X splits the group. A tile’s X detaches just that tile.', 'The tiles are still on the table. Regroup them into legal runs before you commit.',
    {hand:'O6 H4',table:['O7 O8 O9 O10 O11 O12']},button('[data-rk-split],[data-return-field="0"]'),s=>s.fieldGroups.length===6),
   kub('rk-reset','Recover from an unfinished workspace','A Fox 7 is staged by itself. Press Reset turn to restore the table and get it back.','Reset turn is next to Play turn.','Your rack tile was returned and the original shared group is intact.',
    {hand:'F7 O3 T4',table:['H8 H9 H10'],drafts:['F7']},button('#rk-reset'),(s,_,action)=>action.type==='rk-reset'&&s.fieldGroups.length===1)
  ]),
  chapter('Empty your rack',
   'Your last kubs can go into shared groups. Commit the legal workspace with Play turn to win when the rack is empty.',
   'When you’re close to winning, look across the whole table. Several small additions can finish a rack even if the remaining kubs don’t form their own group.',[
   challenge(kub('rk-final','Empty the rack this turn','Find a place for both kubs and commit a legal table. You have one turn.','', 'You added both kubs and ended the round with an empty rack.',
    {hand:'O9 H7',table:['F9 H9 T9','H4 H5 H6']},null,win),
    state=>{
     const staged=state.fieldGroups.flatMap(g=>g.ids);
     const next=state.hands[0].find(c=>!staged.includes(c.id));
     return next?
      {goal:{ids:[next.id],selector:next.rank===9?'[data-field-group="0"]':'[data-field-group="1"]'},hint:next.rank===9?'Add Owl 9 to the set of 9s.':'Add Hare 7 to the Hare run.'}:
      {goal:endButton(),hint:'Both rack tiles are staged. Press Play turn when every group is legal.'};
    })
  ])
 ],
 reference:[
  ['Rack and Pool','2–6 players. Every player draws the same starting number, 14 by default. Drawing one kub or passing an empty Pool ends the turn. There are no discards.'],
  ['Groups and opening','Runs are three or more consecutive numbers of one animal, from 1–13 without wrapping. Sets use three or four different animals with the same number. The first turn you play requires 30 points from your rack, or 31 if the host changes it.'],
  ['Jokers','A Joker fills a gap or missing animal. After opening, it may move as part of reworking the table as long as every resulting group is legal.'],
  ['Shared workspace','Keep every existing table kub on the field exactly once. Add at least one rack kub and commit only legal groups. Reset turn cancels your edits. Drawing instead restores the table and ends your turn.'],
  ['Finish','Empty your rack by committing a legal play. When the Pool is empty and all seats pass, the lowest rack total wins. A remaining Joker counts 30.']
 ]
};
