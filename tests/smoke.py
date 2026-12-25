from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
from functools import partial
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent.parent
srv=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(root)))
Thread(target=srv.serve_forever,daemon=True).start()
base=f'http://127.0.0.1:{srv.server_port}'
errors=[]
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
    p.wait_for_function("results.some(r=>r.type==='READY' && r.payload.gameVersion==='2.0.4')")
    for n in range(2,6):
        mid=f'auto-{n}'
        payload={'matchId':mid,'gameId':'scout','gameVersion':'2.0.4','mode':'auto','seed':42,'players':[{'seat':i,'type':'ai','character':{'id':f'c{i}','name':f'AI {i}','skill':i+5,'traits':{'aggression':5,'risk':5,'patience':5,'bluff':5}}} for i in range(n)]}
        p.evaluate("x=>document.querySelector('#runner').contentWindow.postMessage({type:'START',protocolVersion:1,payload:x},location.origin)",payload)
        p.wait_for_function("id=>results.some(r=>r.type==='RESULT' && r.payload.matchId===id)",arg=mid)
        ranks=p.evaluate("id=>results.find(r=>r.type==='RESULT'&&r.payload.matchId===id).payload.ranking",mid)
        assert len(ranks)==n and len({r['seat'] for r in ranks})==n
        p.evaluate("id=>document.querySelector('#runner').contentWindow.postMessage({type:'ACK',protocolVersion:1,payload:{matchId:id}},location.origin)",mid)
    b.close()
srv.shutdown()
assert not errors,errors
print('SCOUT browser verification passed: mobile standalone, saved game resume, actual 2–5 player iframe auto matches, READY/START/RESULT/ACK.')
