// Embedded transport adapter for BAS2 V1.4. No external runtime SDK.
window.S2Network = class {
 constructor(p,post,api){
  this.matchId=p.matchId;this.seat=p.network.seat;this.count=p.players.length;this.role=this.seat===0?'host':'guest';this.post=post;this.api=api;this.rev=-1;this.lastStatus='';this.waiting=false;
  this.humanSeats=new Set(p.players.map((pl,i)=>pl?.type==='ai'?-1:(Number.isInteger(pl?.seat)?pl.seat:i)).filter(s=>s>0&&s<this.count));
  this.timer=setInterval(()=>{if(this.role==='guest')this.sync();},2500);
 }
 send(to,data){this.post('NET_SEND',{matchId:this.matchId,to,data});}
 sync(){if(this.role==='guest')this.send(0,{kind:'sync'});}
 publish(to){if(this.role!=='host')return;const seats=Number.isInteger(to)?(this.humanSeats.has(to)?[to]:[]):[...this.humanSeats];for(const s of seats){const view=this.api.view(s);if(view)this.send(s,{kind:'snapshot',rev:this.api.rev(),view});}}
 move(move){if(this.role!=='guest'||this.rev<0||this.waiting)return false;this.waiting=true;this.send(0,{kind:'action',rev:this.rev,move});return true;}
 receive(type,p){if(p?.matchId!==this.matchId)return;
  if(type==='NET_ERROR'){this.waiting=false;this.api.status?.(p.message);return;}
  if(type==='NET_STATUS'){const status=JSON.stringify(p.seats?.map(s=>[s.online,s.compatible,s.connection]));if(status!==this.lastStatus){this.lastStatus=status;if(this.role==='guest')this.sync();else this.publish();}this.api.status?.(p.online?'온라인 연결 · '+(this.seat+1)+'번 좌석':'연결 끊김 · 재접속 대기');return;}
  if(type!=='NET_RECEIVE')return;const d=p.data;if(!d||typeof d!=='object')return;
  if(this.role==='host'&&Number.isInteger(p.from)&&this.humanSeats.has(p.from)){
   if(d.kind==='sync'){this.publish(p.from);return;}
   if(d.kind==='action'){let ok=false;if(d.rev===this.api.rev()){try{ok=this.api.move(p.from,d.move)===true;}catch{}}if(!ok){this.send(p.from,{kind:'reject',rev:this.api.rev()});this.publish(p.from);}else this.publish();}
  }else if(this.role==='guest'&&p.from===0){
   if(d.kind==='reject'){this.waiting=false;this.api.status?.('행동이 반영되지 않았습니다. 다시 선택하세요.');return;}
   if(d.kind==='snapshot'&&Number.isInteger(d.rev)&&d.rev>=this.rev){this.waiting=false;if(d.rev===this.rev)return;this.rev=d.rev;this.api.receive(d.view);}
  }
 }
 close(){clearInterval(this.timer);}
};
