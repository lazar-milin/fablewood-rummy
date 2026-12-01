import {createGame} from './engine.js';
import {resolveHuntEscapeMeld} from './hunt-escape.js';

const suits={F:'fox',O:'owl',H:'hare',T:'toad'};
const faces=(card)=>card.joker?'J':Object.keys(suits).find(suit=>suits[suit]===card.suit)+card.rank;
const cards=(tokens)=>tokens.trim().split(/\s+/).filter(Boolean);
const handIds=(state,tokens,player=0)=>{
 const remaining=[...state.hands[player]];
 return cards(tokens).map(token=>{
  const index=remaining.findIndex(card=>faces(card)===token);
  if(index<0)throw new Error('Missing tutorial card '+token);
  return remaining.splice(index,1)[0].id;
 });
};

function position({hand='',opponent='F2 O3 H4 T5 F8',pool='',piles=[],melds=[],role='hunt',rivalRole='hunt',opened=[true,true],turns=6,stage='meld',effect=null,...flags}={}){
 const state=createGame(['You','Moss'],{variant:'hunt-escape'},()=>.47);
 const deck=[...state.hands.flat(),...state.stock];
 const take=token=>{
  const i=deck.findIndex(card=>faces(card)===token);
  if(i<0)throw new Error('Tutorial ran out of '+token);
  return deck.splice(i,1)[0];
 };
 const takeAll=tokens=>cards(tokens).map(take);
 const hands=[takeAll(hand),takeAll(opponent)];
 const discardPiles=[0,1].map(i=>{
  const values=piles[i]||'';
  return cards(values).map(token=>token.endsWith('!')?
   {...take(token.slice(0,-1)),protected:true,protectedByEffect:true}:take(token));
 });
 const exposed=melds.map(([id,owner,tokens,flags={}])=>{
  const meld=resolveHuntEscapeMeld(takeAll(tokens));
  if(!meld)throw new Error('Invalid tutorial meld '+id);
  return {...meld,id,owner,closed:false,...flags};
 });
 const top=takeAll(pool).reverse();
 return {...state,...flags,hands,stock:[...deck,...top],discardPiles,melds:exposed,
  roles:[role,rivalRole],opened,turns,stage,pendingEffect:effect};
}

function exercise(id,title,instruction,hint,feedback,configuration,goal,check){
 return {id,title,instruction,hint,feedback,setup:()=>position(configuration),goal,check};
}

export function expectedMove(lesson,state){
 const {type,cards:tokens,...details}=lesson.goal;
 return {type,...details,...(tokens===undefined?{}:{ids:handIds(state,tokens)})};
}

const opened=state=>state.opened[0];
const wins=state=>state.winner===0;
const role=expected=>state=>state.roles[0]===expected;
const hunter=card=>card.suit==='fox'||card.suit==='owl';
const effect=expected=>state=>state.pendingEffect?.type===expected;
const firstTurn={turns:0,stage:'first-discard',opened:[false,false],role:null,rivalRole:null};
const discard=cards=>({type:'discard',cards});
const meld=cards=>({type:'meld',cards});
const layoff=(index,cards)=>({type:'layoff',index,cards});
const draw=source=>({type:'draw',source});
const evade={opened:[true,true],role:'escape'};
const pending=(type,extra={})=>({type,...extra});
const chapter=(title,recap,why,lessons)=>({title,recap,why,lessons});

function finalChallengeGuide(state){
 const hare=state.hands[0].find(card=>faces(card)==='H8');
 if(state.stage==='draw'){
  if(hare)return {goal:draw('stock'),hint:'You have the Hare 8. Take the remaining draw from the Pool or the other Cleanse pile.'};
  const pile=state.discardPiles.findIndex(cards=>cards.length&&faces(cards.at(-1))==='H8');
  return {goal:draw('discard-'+pile),hint:'Your Toad Path has four cards. The Hare 8 in the Cleanse pile can give your other Path its fourth card.'};
 }
 if(hare&&!state.meldedThisTurn&&!state.pendingEffect){
  return {goal:{type:'layoff',index:state.melds.findIndex(meld=>meld.id==='hare'),ids:[hare.id]},
   hint:'Extend your Hare Path with the Hare 8. Two active Paths of four cards in different suits win immediately.'};
 }
 return {goal:null,hint:'The Hare 8 was your chance to finish this turn. Replay to plan your draw again.'};
}

export const tutorialChapters=[
 chapter('Choose your spirit',
  'Cleanse Hares or Toads to Hunt with Foxes and Owls. Cleanse Foxes or Owls to Escape with Hares and Toads. A mixed Cleanse keeps your current spirit. A Joker flips an established spirit.',
  'Choose the spirit that suits the cards you’re keeping. Read both players’ progress before switching, since a meld you built earlier can count immediately.',[
  exercise('choose-hunt','Choose Hunt','Each lesson gives you a position to practice. Here, select the glowing Hare and Toad, then press Cleanse to choose Hunt.','Cleanse the two orange Prey cards.','Cleansing Prey cards chooses Hunt. Foxes and Owls are the cards you’ll build with.',
   {...firstTurn,hand:'H3 T5 F8 O8 F4 O9' },discard('H3 T5'),role('hunt')),
  exercise('choose-escape','Choose Escape','Cleanse two Hunter cards to follow Escape.','Cleanse the orange Fox and Owl.','Cleansing Hunter cards chooses Escape. Hares and Toads are the cards you’ll build with.',
   {...firstTurn,hand:'H3 H4 H5 T7 F4 O9'},discard('F4 O9'),role('escape')),
  exercise('keep-spirit','Keep your spirit','You’re already Hunting. Cleanse one Hunter and one Prey card to stay in that spirit.','Use the Fox and the Toad together.','A mixed Cleanse keeps your spirit. A mixed first Cleanse leaves it unset.',
   {hand:'F4 T6 F8 O8 T3 H5'},discard('F4 T6'),(s,_,move)=>s.roles[0]==='hunt'&&move.cards.filter(hunter).length===1),
  exercise('joker-spirit','Switch with a Joker','Cleanse the Joker and the Hare to switch from Hunt to Escape.','Select the two orange cards, then Cleanse.','A Joker flips an established spirit. The Joker also protects its Cleanse pile.',
   {hand:'J H4 F5 H6 H7 T9'},discard('J H4'),s=>s.roles[0]==='escape'&&s.discardPiles.flat().some(c=>c.joker&&c.protected)),
 ]),
 chapter('Play a turn',
  'Draw, build or extend one meld if you can, then usually Cleanse two cards. Your first exposed meld opens you for later Cleanse pickups. Your second turn has an early pickup exception. You can only take an unprotected top card.',
  'Opening lets you pick up known cards that finish a Pack or Path. Before you Cleanse, check what useful card you might leave for the next player.',[
  exercise('draw-pool','Draw from the pool','Draw before you meld. Take your cards from the face-down pool.','Tap the orange pool.','Normally you draw two cards, or enough to get back to seven when your hand is below seven.',
   {hand:'F4 T5 H7 O3 F8',pool:'O8 H9',stage:'draw',opened:[false,true]},draw('stock'),s=>s.stage==='meld'&&s.hands[0].length===7),
  exercise('second-turn','Use the second-turn pickup','You’re still unopened. On your second turn, you can take either unprotected top card from a Cleanse pile.','Tap a Cleanse pile. The glowing Owl is one option.','That one pickup normally completes the second-turn draw. Quench can still require a top-up. After this turn you usually need to open before taking from a Cleanse pile.',
   {hand:'F8 T5 H7 O3 F5 O6',piles:['O8','T4'],stage:'draw',turns:2,opened:[false,true]},draw('discard-0'),s=>s.stage==='meld'&&s.hands[0].length===7),
  exercise('open-pack','Expose your first Pack','Select the two 8s and expose them as a Pack. Leave cards in your hand to Cleanse.','The Fox 8 and Owl 8 are a legal pair.','Your first meld opens you. You can expose or extend one meld per turn, then usually Cleanse two cards.',
   {hand:'F8 O8 H7 O3 F5 T6',opened:[false,true]},meld('F8 O8'),opened),
  exercise('end-turn','Finish with a Cleanse','You’ve already melded. Pick two cards to Cleanse and pass the turn to Moss.','The orange Hare and Owl are one example.','A normal turn is draw, optional meld, then Cleanse. The cleansed cards go to the visible piles.',
   {hand:'H7 O3 H4 O5',meldedThisTurn:true,melds:[['pack',0,'F8 O8']]},discard('H7 O3'),s=>s.turn===1),
  exercise('protect-pile','Read pile protection','The left Cleanse is Protected. You’ve opened, so take the glowing Hare from the right Cleanse.','The Protected label means the card is visible but unavailable. Tap the glowing Hare.','You can only take an unprotected top card. Taking one protects the card it exposes underneath. A new Cleanse recalculates protection on the pile it touches.',
   {hand:'H7 H8 H4 T5 F3 O8 O9',stage:'draw',piles:['F10!','H6 H9'],role:'escape'},draw('discard-1'),s=>s.discardPiles[1].at(-1).protectedByExposure===true),
 ]),
 chapter('Win as Hunt',
  'Hunt wins with at least three different Pack ranks and nine cards across active Packs. A two-card Pack helps toward that total. The tile’s Pack counter tracks ranks with three cards or more.',
  'Check the actual Packs as well as the tile when estimating a win. A card added to a rival’s Pack advances their position, so check how close they are before helping.',[
  exercise('extend-pack','Help another player’s Pack','As an opened Hunter you can add to any face-up Pack. Add your Fox 8 to Moss’s 8s.','Select your Fox 8 and Moss’s Pack, then press Add selected.','You can extend a rival’s Pack, but it still belongs to them. It can bring them closer to winning and it doesn’t let you Stalk.',
   {hand:'F8 T4 H7 O3 F5',melds:[['rival-eight',1,'F8 O8']]},layoff(0,'F8'),s=>s.melds[0].owner===1&&s.melds[0].cards.length===3&&!s.pendingEffect),
  exercise('hunt-win','Claim three ranks','You own three different ranks with eight cards between them. Add your Owl 9 to your Pack of 9s.','Select the Owl 9 and extend your 9s.','Hunt wins immediately with three distinct Pack ranks and at least nine cards across your active Packs.',
   {hand:'O9 F2 H5 T8',melds:[['six',0,'F6 O6 F6'],['seven',0,'F7 O7 O7'],['nine',0,'F9 O9']]},layoff(2,'O9'),wins),
 ]),
 chapter('Win as Escape',
  'Build consecutive Hares or consecutive Toads. Escape wins with two active Paths of different animals at four cards or longer, or one active Path of exactly six. A qualifying Path can win as soon as you switch to Escape.',
  'Look for the quickest route in your hand and on the board. A Stalk can block a Path just when you need it, so check whether your other animal offers a finish.',[
  exercise('build-path','Make a Path with a Joker','You have two Hares with a gap. Build a three-card Path with the Joker filling the missing rank.','Choose Hare 4, Joker, and Hare 6.','A Path is a run in one Prey suit. One Joker can fill a gap. An Ace may sit before 2 or after E.',
   {...evade,opened:[false,true],hand:'H4 J H6 F3 T5 H8'},meld('H4 J H6'),s=>opened(s)&&s.melds[0].cards.some(c=>c.joker&&c.as?.rank===5)),
  exercise('escape-pair','Finish with two suits','Your Hare Path already has four cards. Extend your Toad Path to four to win.','Use the Toad 8 on your three Toads.','Two active Paths of at least four cards in different Prey suits win. The qualifying Path indicators turn solid.',
   {...evade,hand:'T8 F2 O4 H3',melds:[['hare',0,'H2 H3 H4 H5'],['toad',0,'T5 T6 T7']]},layoff(1,'T8'),wins),
  exercise('escape-six','Finish with exactly six','This time you only need one Path. Extend your Hares to exactly six.','Add the Hare 7 to the five-card Hare Path.','One active Path of exactly six wins immediately. Seven by itself doesn’t win. A Stalked Path doesn’t count.',
   {...evade,hand:'H7 F3 O5 T4',melds:[['solo',0,'H2 H3 H4 H5 H6']]},layoff(0,'H7'),wins),
  exercise('cleanse-win','Win by switching spirits','You are Hunting, but your earlier Hare Path is already six cards long. Cleanse two Hunters to switch to Escape and claim the win.',
   'Cleanse the Fox and Owl.','The game checks victory as soon as the spirit changes. A qualifying Path you built earlier can win without another meld.',
   {hand:'F3 O5 T4 H8',melds:[['solo',0,'H2 H3 H4 H5 H6 H7']]},discard('F3 O5'),wins),
 ]),
 chapter('Cleanse effects',
  'Hurry reduces the next draw, Blaze gives you an extra card, and Quench makes the next player Cleanse four. An Ace normally Arises back to your hand. Under Quench it stays in the pile.',
  'Decide who benefits from each Cleanse before choosing it. Hurry can buy time against a player close to winning, while Quench can make them give up cards they meant to keep.',[
  exercise('hurry','Shorten the next draw','Cleanse the two H cards together to make Moss skip the ordinary draw.','Both orange cards are H. Use them in the same Cleanse.','One H reduces the next draw by one. Two Hs together can reduce it to zero. Quench can still force a top-up. First-turn H cards protect the pile without applying Hurry.',
   {hand:'F10 O10 T4 H6 F7'},discard('F10 O10'),s=>s.turn===1&&s.hurryDraw[1]===2),
  exercise('blaze','Draw with Blaze','Cleanse a B with an ordinary card. Watch the new card arrive as your turn ends.','The glowing Toad is one card you can use with the B.','Blaze draws one extra card and ends your turn. The new card carries the Blazed badge.',
   {hand:'F11 T4 H6 F7 O3',pool:'O8'},discard('F11 T4'),s=>s.turn===1&&s.hands[0].some(c=>c.gainedBy==='Blaze')),
  exercise('quench','Quench the next player','Cleanse a Q and an ordinary card. Moss will have to Cleanse four cards on the next turn.','Choose the Q and the Toad.','Quench always requires exactly four cards. Extra Qs don’t stack the requirement.',
   {hand:'F12 T4 H6 F7 O3'},discard('F12 T4'),s=>s.turn===1&&s.discardRequired===4),
  exercise('quench-top-up','Draw enough to pay Quench','Two Hs would normally cancel your draw. You are also Quenched and only have three cards. Draw the one card you still need.',
   'Tap the pool for your mandatory top-up.','Quench requires four cards. It can force a short-handed player to draw even when Hurry reduces their usual draw to zero.',
   {stage:'draw',hand:'F1 O4 T5',pool:'H8',hurryDraw:[2,0],discardRequired:4},draw('stock'),s=>s.stage==='meld'&&s.hands[0].length===4&&s.discardRequired===4),
  exercise('pay-quench','Pay the four-card Cleanse','You’re Quenched. Select four cards, including the Ace, to see what happens to it.','Include the Ace. The other three glowing cards are one option.','Aces in the mandatory four are lost to the piles. They do not Arise.',
   {hand:'F1 O4 T5 H8 F3 O5',discardRequired:4},discard('F1 O4 T5 H8'),s=>!s.hands[0].some(c=>c.rank===1)&&s.discardPiles.flat().some(c=>c.rank===1)),
  exercise('arise','Return an Ace','Cleanse the Ace normally to see it return to your hand.','Cleanse the Ace with another card. The glowing Hare is one option.','An ordinary Cleanse returns the Ace with the Arisen badge. You can use it again on a later turn.',
   {hand:'F1 H4 O8 T6 F3'},discard('F1 H4'),s=>s.hands[0].some(c=>c.rank===1&&c.effectGlow==='arise')),
 ]),
 chapter('Stalk and Diversion',
  'A Pack of three or more can Stalk a rival Path that contains its rank. An overlapping Path can trigger Diversion, which clears a Stalk or gives you two draws followed by one bonus Cleanse.',
  'Stalk the Path that threatens a win. As Escape, check whether removing a Stalk restores a winning combination before choosing to draw.',[
  exercise('trigger-stalk','Grow a Pack to Stalk','Extend your Pack of 6s to three. Moss has a Path containing a 6.','Add the Fox 6 to your Pack.','Your own Pack can trigger Stalk at three or more cards. Its rank must appear in a rival’s eligible Path.',
   {hand:'F6 F2 O4 T8',melds:[['six',0,'F6 O6'],['rival-path',1,'H5 H6 H7 H8']]},layoff(0,'F6'),effect('stalk')),
  exercise('stalk','Block a Path','Follow your Pack’s rank and Stalk Moss’s matching Hare Path.','Select the Hare Path, then press Stalk.','A Stalked Path can’t be extended or count toward Escape during its owner’s next turn. The purple trail names the Pack that caused it.',
   {hand:'F2 O4 T8',effect:pending('stalk',{partyId:'six',rank:6,targetIds:['rival-path']}),melds:[['six',0,'F6 O6 F6'],['rival-path',1,'H5 H6 H7 H8']]},
   {type:'stalk',meldId:'rival-path'},s=>s.melds[1].stalkedFrom==='six'),
  exercise('pass-stalk','Choose when to pass','Moss has switched to Hunt. Their old Path does not currently help their win. Try passing on the Stalk.',
   'Press Let it pass.','Stalk is optional. The tiles show each player’s active spirit, which helps you judge whether blocking a Path matters right now.',
   {hand:'F2 O4 T8',effect:pending('stalk',{partyId:'six',rank:6,targetIds:['rival-path']}),melds:[['six',0,'F6 O6 F6'],['rival-path',1,'H5 H6 H7 H8']]},
   {type:'stalk-pass'},s=>!s.pendingEffect&&!s.melds[1].stalkedFrom),
  exercise('trigger-diversion','Create a Diversion','Expose your Hare Path across a rank in Moss’s face-up Pack.','Expose the Hare 5, 6, and 7 together.','A new or extended Path overlapping a face-up rival Pack can trigger Diversion.',
   {...evade,hand:'H5 H6 H7 F4 T9',melds:[['rival-pack',1,'F6 O6']]},meld('H5 H6 H7'),effect('diversion')),
  exercise('diversion-clear','Clear a Stalk to win','Moss’s 6s are Stalking your Hare Path. Clear that Stalk to make both of your four-card Paths active.','Pick your Stalked Hare Path, then choose Clear Stalk.','Diversion can clear one of your own Stalks. Restoring a winning combination wins immediately.',
   {...evade,hand:'F3 O4 T8',effect:pending('diversion',{cleanable:true}),melds:[['pack',1,'F6 O6 F6'],['blocked',0,'H5 H6 H7 H8',{stalkedFrom:'pack',stalkedUntilTurn:9}],['toad',0,'T2 T3 T4 T5']]},
   {type:'diversion',choice:'clear',meldId:'blocked'},wins),
  exercise('diversion-draw','Draw with a Diversion','You have no Stalk to clear. Use Diversion to draw two extra cards.','Press Draw 2 with Diversion.','The other Diversion option draws two cards and requires a one-card bonus Cleanse.',
   {...evade,hand:'F3 O4 T8',effect:pending('diversion'),pool:'T9 O11'}, {type:'diversion',choice:'draw'},s=>s.bonusDiscard===1&&s.hands[0].length===5),
  exercise('bonus-cleanse','Cleanse one card','Choose a Hunter card for your one-card Diversion Cleanse.','Cleanse the orange Fox.','A single Hunter card chooses Escape. A single Prey card chooses Hunt. A bonus Cleanse can trigger a card effect too.',
   {...evade,hand:'F6 T4 H5 T8 O2',bonusDiscard:1}, {type:'bonus-discard',cards:'F6'},s=>s.bonusDiscard===0&&s.roles[0]==='escape'&&s.turn===0),
 ]),
 chapter('Haunted Packs',
  'The first Evoke makes a Pack Flee and releases its Stalks. It returns Haunted on the Evoker’s next turn. Any legal extension clears Haunted. Evoke a Haunted Pack to return its cards to the pool.',
  'A first Evoke can buy time or free a Path. If you want to remove the Pack entirely, watch for a second Evoke before someone extends it.',[
  exercise('evoke-trigger','Trigger Evoke','Cleanse an E while there is a face-up Pack on the table.','Cleanse the orange E and Toad.','Evoke lets you choose a face-up Pack. Each E in the Cleanse can trigger one choice while targets remain.',
   {hand:'F13 T5 H7 O4 F9',melds:[['rival',1,'F6 O6 F6']]},discard('F13 T5'),effect('evoke')),
  exercise('evoke-flee','Make a Pack Flee','Evoke Moss’s Pack of 6s. Watch the Pack turn face down and the Stalk trail disappear.','Select the orange Pack, then choose Evoke Pack.','The first Evoke makes it Flee. Its Stalks are released and the Pack stays inactive until the Evoker’s next turn.',
   {hand:'H5 F4 O7',effect:pending('evoke',{remaining:1}),pendingTurnEnd:true,melds:[['rival',1,'F6 O6 F6'],['stalked',0,'H5 H6 H7',{stalkedFrom:'rival',stalkedUntilTurn:9}]]},
   {type:'evoke',meldId:'rival'},s=>s.melds[0].closed&&s.melds[0].closedBy===0&&!s.melds[1].stalkedFrom),
  exercise('evoke-haunt','Watch a Pack reopen','Moss previously Evoked your Pack. End your turn and watch it reopen as Moss’s next turn starts.','Cleanse the orange Fox and Hare.','It was Moss’s Evoke, so it reopens on Moss’s turn. The reopened Pack is face up, counts again, and is now Haunted.',
   {hand:'F4 H5 T8 O7',melds:[['fleeing',0,'F6 O6 F6',{closed:true,closedBy:1}]]},discard('F4 H5'),s=>s.turn===1&&s.melds[0].haunted&&!s.melds[0].closed),
  exercise('repair-haunt','Clear Haunted with a card','Moss’s 6s are Haunted. Add your matching card to clear the Haunt.','Choose your Fox 6, then extend Moss’s Pack.','Any player’s legal extension clears Haunted. This also helps the Pack’s owner.',
   {hand:'F6 O4 H7 T8',melds:[['haunted',1,'F6 O6 F6',{haunted:true}]]},layoff(0,'F6'),s=>s.melds[0].cards.length===4&&!s.melds[0].haunted),
  exercise('evoke-banish','Banish a Haunted Pack','Choose the face-up Haunted Pack for Evoke a second time.','Select the Haunted Pack and press Banish Pack.','A second Evoke on a Haunted Pack immediately returns its cards to the pool and shuffles them in.',
   {hand:'O4 H7 T8',effect:pending('evoke',{remaining:1}),pendingTurnEnd:true,melds:[['haunted',1,'F6 O6 F6',{haunted:true}]]}, {type:'evoke',meldId:'haunted'},s=>s.melds.length===0&&s.stock.filter(c=>faces(c)==='F6').length===4),
 ]),
 chapter('Final challenge',
  'You saw a winning card in the Cleanse piles, completed your draw and used the Hare 8 to finish a second Path before Moss could play.',
  'Before you draw, check your own shortest route to victory and the rival’s next threat. In this position you could finish immediately, so there was no need to spend the turn slowing Moss down.',[
  {
   id:'final-challenge',title:'Win this turn',
   instruction:'Moss is one card short of a Hunt win. Read the table, make your draw, and win before passing the turn.',
   feedback:'You won before Moss could take a turn.',
   failedFeedback:'Your turn ended without a win. Replay to try a different draw or play.',
   setup:()=>position({...evade,stage:'draw',hand:'F6 O7 H12 T8 T11 F2 O5',piles:['H8','O13'],pool:'T10 H2',
    melds:[['hare',0,'H5 H6 H7'],['toad',0,'T3 T4 T5 T6'],['moss-six',1,'F6 O6 F6'],['moss-nine',1,'F9 O9 F9'],['moss-three',1,'F3 O3']]}),
   guide:finalChallengeGuide,check:wins
  },
 ]),
];

export const ruleReference=[
 ['Table and setup','Sylvan Trail supports two to six players. The default is 12 cards each, with a host setting from 7 to 14. The shared pool uses four decks and eight Jokers. The first lap is for choosing spirits through Cleanse. There is no draw or meld on that lap.'],
 ['Spirits and Jokers','Cleansing one Hunter card or a group of only Hunters chooses Escape. One Prey or a group of only Prey chooses Hunt. Mixed families keep your spirit, even if it is unset. A Joker flips an existing spirit. With no spirit it chooses the opposite of the first non-Joker family in the Cleanse, or Hunt if there is none. An unset player cannot meld.'],
 ['Draw and open','Draw two from the pool, or enough to reach seven if your hand is short. On your second turn you may take one unprotected visible card in place of the usual draw. Later, Cleanse pickups normally require a first meld. Hurry also permits them when you have a draw left. You may use each Cleanse pile at most once per turn. Take the rest of your draw from the pool if required. When the pool runs short, cards under the two pile tops can refill it.'],
 ['Build and extend','A Pack is two or more Hunter cards of the same rank. The animals may match. An opened Hunter may extend any face-up Pack. A Path is at least three consecutive cards of one Prey animal. An opened Escape player may extend only their own active Path. One Joker per meld. An Ace can be low or high, with no wrap. Expose or extend once per turn and keep the cards required for your Cleanse.'],
 ['Cleanse and pile protection','A normal Cleanse uses two cards across the two visible piles. H, B, Q, E, and Jokers protect their pile. A protected top card cannot be taken. A newly exposed top card is also protected after a pickup. New Cleanse cards reset protection on the piles they enter.'],
 ['A, H, B, Q and E','Arise returns an ordinary cleansed Ace. Hurry reduces the next draw by one per H cleansed together, to a minimum of zero, and is suppressed on the first lap. Blaze draws a card and ends the turn. Quench requires exactly four cards, including Aces that would usually Arise, and forces a draw top-up when necessary. Evoke makes a Pack Flee and releases its Stalks. It reopens Haunted on the Evoker’s next turn. Evoking a Haunted Pack banishes it into the shuffled pool. Any legal extension clears Haunted.'],
 ['Stalk and Diversion','Exposing or extending your own Pack at three or more can Stalk a rival Path containing its rank. Choose an eligible Path or pass. A rival with a Stalked Path cannot be Stalked again until it clears. The blocked Path stays inactive through its owner’s next turn unless released earlier. Exposing or extending your Path across a face-up rival Pack’s rank can trigger Diversion. Clear one of your Stalks or draw two and Cleanse one.'],
 ['At the table','Use the rules menu whenever you need a reminder. Build a meld by dragging its cards into one group on the field. To extend, drag onto a meld or select the cards and target, then press Add selected. The host can track round victories or scores if enabled in the rules.'],
 ['Victory and player tiles','Hunt needs three different Pack ranks totaling at least nine cards in live Packs. Escape needs two active Paths of different animals at four cards or longer, or a single active Path of exactly six. Stalked Paths and Fleeing Packs do not count. The game checks victory as soon as a qualifying move or spirit switch lands. The tile shows distinct ranks of Packs with at least three cards and the lengths of live Paths at four or more. The border marks the current spirit; winning marks turn solid.'],
];
