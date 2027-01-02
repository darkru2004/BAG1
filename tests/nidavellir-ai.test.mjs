import fs from 'node:fs';
import assert from 'node:assert/strict';
const html=fs.readFileSync(new URL('../nidavellir/index.html',import.meta.url),'utf8');
const r=html.match(/function rng\(seed\)\{.*?\};\}/)[0];
const start=html.indexOf('const CLASSES =',html.indexOf('// Nidavellir (Base Game'));
const end=html.indexOf('// Nidavellir UI +',start);
const newer=new Function(r+'\nconst BAS2Case={rng};\n'+html.slice(start,end)+'\nreturn {E:engine,rng,queueEarnedHero,availableHeroesFor,getFullRowCount,discardCandidates,recruitCardToPlayer};')();
const E=newer.E;
const classes=['blacksmith','hunter','explorer','warrior','miner'];
const dwarf=(cls,i=0,ranks=1,values=[])=>({id:cls+'_'+i,kind:'dwarf',cls,ranks,values});
function create(n,seed=1){return E.create({seed,mode:'auto',variant:'competitive',players:Array.from({length:n},(_,seat)=>({seat,type:'ai'}))})}
function fixture(counts,heroCount){const s=create(3), p=s.players[0]; classes.forEach((k,i)=>p.army[k]=Array.from({length:counts[i]},(_,j)=>dwarf(k,j))); p.heroes=Array.from({length:heroCount},(_,i)=>({id:'dwerg',kind:'hero'})); s.players.forEach(p=>{p.bids=p.coins.slice(1,4).map(c=>c.id);p.pouch=[p.coins[0].id,p.coins[4].id]}); s.pending=[];s.phase='resolve_tavern';s.tavernOrder=[0,1,2];s.tavernStep=0;s.taverns[0]=[dwarf('miner',999)];return s;}
let s=fixture([2,2,2,2,1],1);newer.recruitCardToPlayer(s,0,dwarf('miner',1));assert.equal(s.pending[0].type,'pick_hero');assert(E.validateAction(s,0,{type:'pick_hero',heroId:'bonfur'}));s=E.apply(s,0,{type:'pick_hero',heroId:'bonfur'});assert.equal(s.pending[0].type,'discard_dwarf');assert(!E.validateAction(s,0,{type:'discard_dwarf',cardId:'blacksmith_1'}));assert(!E.validateAction(s,0,{type:'discard_dwarf',cardId:'miner_0'}));assert(E.validateAction(s,0,{type:'discard_dwarf',cardId:'miner_1'}));s=E.apply(s,0,{type:'discard_dwarf',cardId:'miner_1'}); s.pending=[];newer.recruitCardToPlayer(s,0,dwarf('miner',2));assert.equal(s.players[0].heroes.length,2);assert(!s.pending.some(t=>t.type==='pick_hero'));
s=fixture([2,4,4,4,4],1);newer.queueEarnedHero(s,0);s=E.apply(s,0,{type:'pick_hero',heroId:'aegur'});assert.equal(s.pending[0].type,'pick_hero');s=E.apply(s,0,{type:'pick_hero',heroId:'skaa'});assert.equal(s.pending[0].type,'pick_hero');s=E.apply(s,0,{type:'pick_hero',heroId:'astrid'});assert.equal(s.players[0].heroes.length,4);assert(!s.pending.some(t=>t.type==='pick_hero'));
s=fixture([1,1,1,1,1],0);newer.queueEarnedHero(s,0);s=E.apply(s,0,{type:'pick_hero',heroId:'dagda'});const legal=E.legalActions(s,0);assert(legal.length===6);assert(legal.every(a=>a.cardIds.length===2&&a.cardIds.every(id=>!id.startsWith('hunter'))));assert(!E.validateAction(s,0,{type:'discard_2_dwarves',cardIds:['miner_0']}));s=E.apply(s,0,legal[0]);assert(!s.pending.some(t=>t.type==='pick_hero'));
s=fixture([1,1,1,1,1],0);s.players[0].army.blacksmith=[{...dwarf('blacksmith',0),kind:'hero'}];s.players[0].army.explorer=[{...dwarf('explorer',0),kind:'hero'}];s.players[0].army.warrior=[{...dwarf('warrior',0),kind:'hero'}];newer.queueEarnedHero(s,0);assert(!E.validateAction(s,0,{type:'pick_hero',heroId:'dagda'}));
console.log('hero regression: PASS (repeated row, legitimate chain, discard count/class/last card, impossible hero)');

// Near the end, sacrificing a small personal gain can deny a rival a large gain.
const scenario=create(2);
scenario.age=2;scenario.round=scenario.roundsPerAge;
scenario.phase='resolve_tavern';scenario.currentTavern=2;scenario.tavernOrder=[0,1];scenario.tavernStep=0;
scenario.players[0].army.hunter=[dwarf('hunter',0),dwarf('hunter',1)];
scenario.players[1].army.hunter=Array.from({length:10},(_,i)=>dwarf('hunter',i));
scenario.players[0].army.explorer=[dwarf('explorer',0,1,[8])];
scenario.taverns[2]=[dwarf('hunter',99),dwarf('explorer',99,1,[9])];
scenario.pending=[{type:'pick_card',seat:0,tavern:2}];
Object.keys(scenario.heroTavern).forEach(h=>scenario.heroTavern[h]=0);
const snapshot={view:E.view(scenario,0),legalActions:E.legalActions(scenario,0)};
const choose=(skill)=>E.chooseAction(snapshot,{seat:0,skill,random:()=>0});
assert.equal(choose(4).cardId,'explorer_99');
assert.equal(choose(5).cardId,'hunter_99');
assert.equal(choose(6).cardId,'hunter_99');
assert.equal(choose(10).cardId,'hunter_99');
// Decision must be unchanged if concealed deck order or concealed opponent bid changes.
const bid=create(3), seat=0;bid.players[1].bids=bid.players[1].coins.slice(0,3).map(c=>c.id);
const chooseBid=()=>E.chooseAction({view:E.view(bid,seat),legalActions:E.legalActions(bid,seat)},{seat,skill:10,random:newer.rng(7)});
const before=chooseBid();bid.decks.age1.reverse();bid.decks.age2.reverse();
bid.players[1].bids=bid.players[1].coins.slice(2,5).map(c=>c.id);
assert.deepEqual(chooseBid(),before);
console.log('AI tests: PASS (level 6/10 denial, level 4 own gain, hidden-information independence)');
