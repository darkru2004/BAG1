import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const html=readFileSync(new URL('../jaipur/index.html',import.meta.url),'utf8');
const source=html.slice(html.indexOf('const GOODS ='),html.indexOf('// ==================== PROCEDURAL FOLEY'));
const E=new Function(source+'\nreturn {createRoundState,mulberry32,chooseAIMove,getAllLegalMoves,applyMove,publicHerd,JAIPUR_AI_LEVELS};')();
const copy=s=>JSON.parse(JSON.stringify(s));

test('ten distinct level configurations',()=>{
  const rows=E.JAIPUR_AI_LEVELS.slice(1);
  assert.equal(rows.length,10);
  assert.equal(new Set(rows.map(x=>JSON.stringify(x))).size,10);
  for(let i=1;i<rows.length;i++)assert.ok(rows[i].noise<rows[i-1].noise);
  assert.ok(rows[9].breadth>rows[8].breadth);
});

test('AI uses no hidden cards, herd count, or unseen bonus values',()=>{
  const rng=E.mulberry32(88842);
  for(let i=0;i<12;i++){
    const s=E.createRoundState(1,i%2,[0,0],rng);
    for(let turn=0;turn<20&&s.phase==='playing';turn++){
      const seat=s.turn,opp=1-seat,masked=copy(s);
      assert.equal(E.publicHerd(s,seat),s.players[opp].camels);
      masked.players[opp].hand.fill('hidden');
      masked.players[opp].camels=-999;
      masked.players[opp].bonusTokens.forEach(b=>b.val=-999);
      masked.deck.fill('hidden');
      for(const t of [3,4,5])masked.bonusTokens[t].fill(-999);
      const skill=1+(i+turn)%10,seed=i*1000+turn,original=JSON.stringify(s);
      const m=E.chooseAIMove(s,seat,{skill},E.mulberry32(seed));
      const n=E.chooseAIMove(masked,seat,{skill},E.mulberry32(seed));
      assert.deepEqual(m,n);
      assert.equal(JSON.stringify(s),original);
      assert.ok(E.applyMove(s,seat,m));
    }
  }
});

test('all levels complete seeded matches within the auto turn budget',()=>{
  for(let i=1;i<=10;i++)for(let j=0;j<3;j++){
    const rng=E.mulberry32(10000+i*51+j),seals=[0,0];let s=E.createRoundState(1,j%2,seals,rng),turns=0;
    while(s.phase!=='match_end'&&turns<500){
      if(s.phase==='round_end'){
        const w=s.roundSummary.winner;
        s=E.createRoundState(s.round+1,w===0||w===1?1-w:0,s.seals,rng);
        continue;
      }
      const seat=s.turn,skill=seat===0?i:Math.min(10,i+1);
      const m=E.chooseAIMove(s,seat,{skill},rng);
      assert.ok(m);
      assert.ok(E.applyMove(s,seat,m));
      turns++;
    }
    assert.equal(s.phase,'match_end','level '+i);
  }
});
