from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
from functools import partial
from pathlib import Path
import json
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent.parent
srv=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(root)))
Thread(target=srv.serve_forever,daemon=True).start()
base=f'http://127.0.0.1:{srv.server_port}'
errors=[]
scout_version=json.loads((root/'scout/game.json').read_text())['version']
with sync_playwright() as w:
    b=w.chromium.launch(headless=True,args=['--no-sandbox'])
    p=b.new_page(viewport={'width':393,'height':852},is_mobile=True,has_touch=True)
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto(base+'/scout/index.html')
    p.locator('#btnStartGame').click()
    p.locator('#setupModal').wait_for(state='hidden')
    p.wait_for_function("!!localStorage.getItem('ba_s2_scout_active_match_v1')")
    p.reload()
    p.locator('#btnResumeGame').click()
    p.locator('#setupModal').wait_for(state='hidden')
    assert p.locator('#gameRoot').get_attribute('data-round')=='1'
    assert p.evaluate("document.body.scrollWidth<=innerWidth+1")
    assert p.locator('#baBgmAudio').evaluate('(el)=>el.getAttribute("src")==="assets/bgm.mp3"')
    p.close()
    p=b.new_page()
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto(base+'/')
    p.evaluate("""() => {window.results=[];window.addEventListener('message',e=>window.results.push(e.data));let f=document.createElement('iframe');f.id='runner';f.src='/scout/index.html';document.body.append(f)}""")
    p.wait_for_function("version=>results.some(r=>r.type==='READY' && r.payload.gameVersion===version)",arg=scout_version)
    for n in range(2,6):
        mid=f'auto-{n}'
        payload={'matchId':mid,'gameId':'scout','gameVersion':scout_version,'mode':'auto','seed':42,'players':[{'seat':i,'type':'ai','character':{'id':f'c{i}','name':f'AI {i}','skill':i+5,'traits':{'aggression':5,'risk':5,'patience':5,'bluff':5}}} for i in range(n)]}
        p.evaluate("x=>document.querySelector('#runner').contentWindow.postMessage({type:'START',protocolVersion:1,payload:x},location.origin)",payload)
        p.wait_for_function("id=>results.some(r=>r.type==='RESULT' && r.payload.matchId===id)",arg=mid)
        ranks=p.evaluate("id=>results.find(r=>r.type==='RESULT'&&r.payload.matchId===id).payload.ranking",mid)
        assert len(ranks)==n and len({r['seat'] for r in ranks})==n
        p.evaluate("id=>document.querySelector('#runner').contentWindow.postMessage({type:'ACK',protocolVersion:1,payload:{matchId:id}},location.origin)",mid)
    p.close()
    for game,count in [('scout',2),('for-sale',3),('century-spice-road',2),('jaipur',2),('azul',2)]:
        version=json.loads((root/game/'game.json').read_text())['version']
        p=b.new_page(viewport={'width':393,'height':852},is_mobile=True,has_touch=True)
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto(base+'/')
        p.evaluate("""({game,count})=>{window.framesNet=[];window.eventsNet=[];window.addEventListener('message',e=>{const from=framesNet.findIndex(f=>f.contentWindow===e.source);if(from<0)return;const m=e.data;eventsNet.push({from,...m});if(m.type==='NET_SEND'){const q=m.payload;framesNet[q.to]?.contentWindow.postMessage({type:'NET_RECEIVE',protocolVersion:1,payload:{matchId:q.matchId,from,data:q.data}},location.origin)}});for(let i=0;i<count;i++){const f=document.createElement('iframe');f.src='/'+game+'/index.html';f.style.cssText='width:390px;height:840px';framesNet.push(f);document.body.append(f)}}""",{'game':game,'count':count})
        p.wait_for_function("n=>eventsNet.filter(m=>m.type==='READY'&&m.payload.networkVersion===1).length>=n",arg=count)
        payload={'matchId':'net-'+game,'gameId':game,'gameVersion':version,'mode':'multiplayer','seed':1,'players':[{'seat':i,'type':'human','character':None,'profile':{'name':f'플레이어 {i+1}','portrait':'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a8H0AAAAASUVORK5CYII='}} for i in range(count)]}
        pic=p.evaluate("()=>{const c=document.createElement('canvas');c.width=c.height=8;c.getContext('2d').fillRect(0,0,8,8);return c.toDataURL('image/png')}")
        for player in payload['players']: player['profile']['portrait']=pic
        p.evaluate("p=>framesNet.forEach((f,i)=>f.contentWindow.postMessage({type:'START',protocolVersion:1,payload:{...p,seed:i===0?p.seed:0,network:{version:1,seat:i,hostSeat:0}}},location.origin))",payload)
        p.wait_for_function("n=>new Set(eventsNet.filter(m=>m.type==='NET_SEND'&&m.from===0&&m.payload.data.kind==='snapshot').map(m=>m.payload.to)).size===n-1",arg=count)
        snapshot=p.evaluate("()=>eventsNet.find(m=>m.type==='NET_SEND'&&m.from===0&&m.payload.to===1&&m.payload.data.kind==='snapshot').payload.data.view")
        if game=='scout': assert snapshot['players'][0]['hand']==[] and snapshot['players'][1]['hand']
        elif game=='for-sale': assert snapshot['players'][0]['properties'] is None and isinstance(snapshot['players'][1]['properties'],list)
        elif game=='century-spice-road': assert snapshot['merchantDeck']==[] and snapshot['pointDeck']==[] and snapshot['players'][0]['hand']==[] and snapshot['players'][1]['hand']
        for i in range(count):
            f=p.frame_locator('iframe').nth(i)
            profile=f.locator('#s2SelfProfile')
            profile.locator('img').wait_for()
            assert profile.locator('.s2-self-name').inner_text()==f'플레이어 {i+1}'
            assert profile.evaluate('el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=el.ownerDocument.defaultView.innerWidth+1}')
        p.wait_for_timeout(400)
        assert not p.evaluate("()=>eventsNet.some(m=>m.type==='ERROR')")
        print(game,'network START and private snapshot OK')
        p.close()
    b.close()
srv.shutdown()
assert not errors,errors
print('SCOUT browser verification passed: mobile standalone, saved game resume, actual 2–5 player iframe auto matches, READY/START/RESULT/ACK.')
