"""Tiered automated verification suite for BAG1 independent games.

Usage:
  python3 tests/smoke.py --game <id>   # Fast single-game check (regular deploys)
  python3 tests/smoke.py --compat      # All 10 games compatibility & online guards (default)
  python3 tests/smoke.py --full        # All leagueSizes + cover/spine dims + compat
"""
from __future__ import annotations

import argparse
import json
import struct
import sys
import time
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
VIEWPORTS = [('m390', (390, 844)), ('t750', (750, 1200)), ('t1200', (1200, 750))]
DIALOGUE_GAMES = {'jaipur', 'cartographers', 'patchwork'}
DIALOGUE_LINES = {k: [f'검증-{k}-대사'] for k in ('start','good','bad','block','overtaken','assist','win','lose','draw')}
DIALOGUE_ACTORS = [('rapi','라피'),('fern','페른'),('hange','한지 조에'),('char','샤아 아즈나블'),('anis','아니스')]

def central_line_visible(locator, ids):
    # Validate displayed text against the actual platform-owned speaker/event pool.
    # The old START.lines fixture stays deliberately bogus so it cannot pass by accident.
    return locator.evaluate_all('''(els, ids) => els.some(el => {
      const d=window.__BA_DIALOGUE_DATA__, event=el.dataset.baDialogue;
      return ids.some(id=>{const c=d.characters[id];if(!c)return false;
        const pack=d.events[event]?.lines?.[id]||[], tweak=c.gameLines[event]||c.gameLines[d.gameId+'.'+event]||[], base=c.lines[event]||[];
        const pool=pack.length?pack:tweak.length?tweak:base;
        return pool.some(line=>el.textContent===c.name+': '+line);
      });
    })''', ids)


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def img_dims(path: Path) -> tuple[int, int] | None:
    if not path.is_file():
        return None
    b = path.read_bytes()
    if len(b) >= 24 and b[:8] == b'\x89PNG\r\n\x1a\n' and b[12:16] == b'IHDR':
        return struct.unpack('>II', b[16:24])
    if len(b) >= 20 and b[:4] == b'RIFF' and b[8:12] == b'WEBP':
        off = 12
        while off + 8 <= len(b):
            chunk = b[off:off + 4]
            ln = struct.unpack('<I', b[off + 4:off + 8])[0]
            i = off + 8
            if i + ln > len(b):
                break
            if chunk == b'VP8X' and ln >= 10:
                return (1 + int.from_bytes(b[i + 4:i + 7], 'little'), 1 + int.from_bytes(b[i + 7:i + 10], 'little'))
            if chunk == b'VP8 ' and ln >= 10 and b[i + 3:i + 6] == b'\x9d\x01\x2a':
                return (struct.unpack('<H', b[i + 6:i + 8])[0] & 0x3fff, struct.unpack('<H', b[i + 8:i + 10])[0] & 0x3fff)
            if chunk == b'VP8L' and ln >= 5 and b[i] == 0x2f:
                v = struct.unpack('<I', b[i + 1:i + 5])[0]
                return (1 + (v & 0x3fff), 1 + ((v >> 14) & 0x3fff))
            off = i + ln + (ln % 2)
    return None


def list_games(only: str | None) -> list[Path]:
    games = sorted(d for d in ROOT.iterdir() if d.is_dir() and (d / 'game.json').is_file())
    if only:
        games = [d for d in games if d.name == only]
        if not games:
            raise SystemExit(f'Unknown game id: {only}')
    return games


def check_native_host(browser, base, gdir, meta):
    """Exercise the delivered native source, not a synthetic auto engine.
    Completion scenarios arrange an end condition and call its native check.
    """
    gid,ver=meta['id'],meta['version']
    errors=[]
    if meta['modes']!=['coop','multiplayer'] or meta['leaguePlayers'] or meta.get('networkVariant')!='coop' or meta.get('networkVersion')!=1 or 'caseVersion' in meta:
        return [f'{gid}: invalid native-host declarations']
    def page(vw=1000,vh=844):
        p=browser.new_page(viewport={'width':vw,'height':vh})
        p.on('pageerror',lambda e:errors.append(f'{gid}: {e}'))
        return p
    roster=[{'seat':0,'type':'human','profile':{'name':'방장 테스트','portrait':None}},
            {'seat':1,'type':'human','profile':{'name':'참가 테스트','portrait':None}}]
    def open_frames(p,n,players,mid,options=None):
        p.goto(base+'/')
        p.evaluate("""({gid,n})=>{
          document.body.innerHTML='';window.framesNet=[];window.eventsNet=[];
          window.addEventListener('message',e=>{
            const from=framesNet.findIndex(f=>f.contentWindow===e.source);
            if(from<0)return;
            const m=e.data;eventsNet.push({from,type:m?.type,payload:m?.payload});
            if(m?.type==='NET_SEND'&&framesNet[m.payload.to]){
              framesNet[m.payload.to].contentWindow.postMessage({type:'NET_RECEIVE',protocolVersion:1,payload:{matchId:m.payload.matchId,from,data:m.payload.data}},location.origin);
            }
          });
          for(let i=0;i<n;i++){
            const f=document.createElement('iframe');f.id='native-'+i;f.allow='autoplay; fullscreen';f.src='/'+gid+'/index.html';
            f.style.cssText='position:absolute;top:0;left:'+(i*100/n)+'%;width:'+(100/n)+'%;height:100vh;border:0';framesNet.push(f);document.body.append(f);
          }
        }""",{'gid':gid,'n':n})
        p.wait_for_function("n=>eventsNet.filter(x=>x.type==='READY'&&x.payload.networkVersion===1).length>=n",arg=n)
        p.evaluate("""({gid,ver,players,mid,n,options})=>framesNet.forEach((f,i)=>f.contentWindow.postMessage({type:'START',protocolVersion:1,payload:{
          gameId:gid,gameVersion:ver,matchId:mid,seed:11,mode:n===1?'play':'multiplayer',options,players,
          ...(n===1?{rematchAllowed:true}:{network:{version:1,seat:i,hostSeat:0}})
        }},location.origin))""",{'gid':gid,'ver':ver,'players':players,'mid':mid,'n':n,'options':options or {'ruleMode':'coop','difficulty':'normal'}})
        fs=[p.locator('#native-'+str(i)).element_handle().content_frame() for i in range(n)]
        for f in fs:f.locator('#hand-row > *').first.wait_for(timeout=15000)
        return fs
    for label,(vw,vh) in VIEWPORTS:
        p=page(vw,vh)
        try:
            p.goto(base+'/'+gid+'/index.html')
            p.locator('#hand-row > *').first.wait_for()
            assert p.evaluate('document.body.scrollWidth<=innerWidth+1')
            media=p.locator('audio[data-bas2-local-bgm]')
            p.wait_for_function("document.querySelector('audio[data-bas2-local-bgm]').readyState>=1",timeout=10000)
            assert media.evaluate('a=>a.loop&&Number.isFinite(a.duration)&&a.duration>0')
            p.locator('body').click(position={'x':1,'y':1})
            p.wait_for_function("()=>{const a=document.querySelector('audio[data-bas2-local-bgm]');return !a.paused&&a.currentTime>0}",timeout=10000)
        except Exception as e:errors.append(f'{gid} {label}: {e}')
        finally:p.close()
    p=page()
    try:
        players=[roster[0],{'seat':1,'type':'ai','character':{'id':'test-ai','name':'테스트 AI','skill':9,'lines':{'start':['검증 시작']}}}]
        (f,)=open_frames(p,1,players,'native-local',{'ruleMode':'standard','difficulty':'hard'})
        assert f.evaluate("G.players[0].name==='방장 테스트'&&G.players[1].name==='테스트 AI'&&cpTier(G.players[1])===3&&config.mode==='standard'&&config.difficulty==='hard'")
        f.locator('#hand-row > *').first.click()
        f.locator('#act-left:not([disabled])').click()
        f.wait_for_function("G.discardedThisTurn===true")
        # A controlled end-condition fixture exercises the original win check.
        f.evaluate("()=>{G.monsterPile=[];G.monsters=[];checkEndGame();renderAll()}")
        p.wait_for_function("eventsNet.some(x=>x.type==='RESULT'&&x.payload.result?.outcome==='win'&&x.payload.result.score===6)")
        p.evaluate("framesNet[0].contentWindow.postMessage({type:'ACK',protocolVersion:1,payload:{matchId:'native-local'}},location.origin)")
        f.locator('#end-restart:not([disabled])').click()
        p.wait_for_function("eventsNet.some(x=>x.type==='REMATCH'&&x.payload.matchId==='native-local')")
    except Exception as e:errors.append(f'{gid} managed local: {e}')
    finally:p.close()
    p=page()
    try:
        players=[{'seat':0,'type':'ai','character':{'id':'test-ai','name':'선공 AI','skill':1}},
                 {**roster[0],'seat':1}]
        (f,)=open_frames(p,1,players,'native-second-seat')
        assert f.evaluate("cpSeat()===1&&G.players[1].isHuman&&!G.players[0].isHuman")
        f.evaluate("config.speed='fast'")
        # The original AI may ask for an exchange or a discard before our turn.
        deadline=time.monotonic()+25
        while time.monotonic()<deadline and not f.evaluate('G.turnSeat===1&&cpCanAct()'):
            for selector in ['#trade-req-modal.open #tr-accept','#event-modal.open #ev-ok','#discard1-modal.open #d1-grid > *']:
                b=f.locator(selector).first
                if b.is_visible():b.click(timeout=1500)
            p.wait_for_timeout(100)
        assert f.evaluate('G.turnSeat===1&&G.turnCount===2&&cpCanAct()')
        f.locator('#hand-row > *').first.click()
        f.locator('#act-left:not([disabled])').click()
        f.wait_for_function("G.discardedThisTurn&&G.turnSeat===1")
    except Exception as e:errors.append(f'{gid} local second seat: {e}')
    finally:p.close()
    p=page()
    try:
        host,guest=open_frames(p,2,roster,'native-online')
        assert host.evaluate('G.players[1].isHuman&&G.turnSeat===0')
        assert guest.evaluate("G.players[1].name==='참가 테스트'&&G.castleDeck.every(x=>x===null)&&G.monsterPile.every(x=>x===null)&&cpSeat()===1")
        # Reject a forged non-turn intent without poisoning the correct next seq.
        before=host.evaluate('G.players[0].hand.map(c=>c.id)')
        host.evaluate("()=>cpReceive(1,{kind:'intent',action:'end',args:[],seq:900,turn:G.turnCount,rev:cpRevision})")
        assert host.evaluate('G.turnSeat')==0 and host.evaluate('G.players[0].hand.map(c=>c.id)')==before
        # Arrange the next draw to be a regular monster. Actual turn transition
        # still executes the original movement, spawn, hand refill and UI.
        host.evaluate("()=>{config.speed='fast';const i=G.monsterPile.findIndex(x=>x.type==='monster');G.monsterPile.push(G.monsterPile.splice(i,1)[0])}")
        host.locator('#act-right').click()
        guest.wait_for_function("G.turnSeat===1&&cpCanAct()",timeout=15000)
        guest.locator('#hand-row > *').first.click()
        guest.locator('#act-left:not([disabled])').click()
        guest.wait_for_function("G.discardedThisTurn&&cpCanAct()")
        guest.locator('#hand-row > *').first.click()
        guest.locator('#act-left:not([disabled])').click()
        guest.wait_for_function("G.tradeMode&&cpCanAct()")
        guest.locator('.seat[data-seat="0"]').click()
        guest.locator('#tp-grid > *').first.click()
        host.locator('#trade-req-modal.open #tr-accept').click(timeout=10000)
        guest.wait_for_function("G.tradedThisTurn&&cpCanAct()",timeout=10000)
        assert host.evaluate('G.players.map(p=>p.hand.map(c=>c.id))')==guest.evaluate('G.players.map(p=>p.hand.map(c=>c.id))')
        # A real remote modal and both players' native discard selection.
        host.evaluate("()=>{let i=G.monsterPile.findIndex(x=>x.type==='monster');G.monsterPile.push(G.monsterPile.splice(i,1)[0]);i=G.monsterPile.findIndex(x=>x.sub==='discard1');G.monsterPile.push(G.monsterPile.splice(i,1)[0])}")
        guest.locator('#act-right').click()
        guest.locator('#event-modal.open #ev-ok').click(timeout=15000)
        host.locator('#discard1-modal.open #d1-grid > *').first.click(timeout=10000)
        guest.locator('#discard1-modal.open #d1-grid > *').first.click(timeout=10000)
        host.wait_for_function("G.turnSeat===0&&cpCanAct()",timeout=15000)
        # Reconnect sync request returns the same authoritative public view.
        guest.evaluate("()=>cpSend(0,{kind:'sync'})")
        guest.wait_for_function("G.turnSeat===0")
        assert host.evaluate('G.players.map(p=>p.hand.map(c=>c.id))')==guest.evaluate('G.players.map(p=>p.hand.map(c=>c.id))')
        host.evaluate("()=>{G.towers.fill(false);checkEndGame();renderAll()}")
        p.wait_for_function("new Set(eventsNet.filter(x=>x.type==='RESULT'&&x.payload.result?.outcome==='lose').map(x=>x.from)).size===2")
        results=p.evaluate("eventsNet.filter(x=>x.type==='RESULT').map(x=>x.payload)")
        assert results[0]==results[-1] and results[0]['result']=={'outcome':'lose','score':0}
        assert p.evaluate("eventsNet.filter(x=>x.type==='NET_SEND'&&x.payload.data.kind==='state').every(x=>JSON.stringify(x.payload).length<65536&&!JSON.stringify(x.payload).includes('data:image/'))")
    except Exception as e:errors.append(f'{gid} managed multiplayer: {e}')
    finally:p.close()
    return errors


def check_coop_case(browser, base, gid, meta):
    errors = []
    totals = meta['supportedPlayers']
    online = 'multiplayer' in meta['modes']
    count = min((n for n in totals if n >= 2), default=totals[0])
    humans = 2 if online else 1
    mode = 'multiplayer' if online else 'play'
    players = [
        {'seat': seat, 'type': 'human', 'character': None,
         'profile': {'name': f'Player {seat + 1}', 'portrait': None}}
        if seat < humans else
        {'seat': seat, 'type': 'ai', 'character': {'id': f'smoke-bot-{seat}', 'name': 'Smoke bot', 'skill': 5}}
        for seat in range(count)
    ]
    for label, (width, height) in VIEWPORTS:
        page = browser.new_page(viewport={'width':width, 'height':height})
        page.on('pageerror', lambda exc, label=label: errors.append(f'{gid} {label}: {exc}'))
        try:
            page.goto(base + '/')
            mid = f'smoke-coop-{gid}-{label}'
            payload = dict(matchId=mid, gameId=gid, gameVersion=meta['version'], mode=mode,
                           seed=44, players=players, options={'variant':'coop'})
            page.evaluate("""([gid, humans]) => {
              window.coopFrames = []; window.coopMessages = [];
              window.coopSend = (seat, type, payload) => coopFrames[seat].contentWindow
                .postMessage({type, protocolVersion:1, payload}, location.origin);
              window.addEventListener('message', event => {
                const from=coopFrames.findIndex(frame=>frame.contentWindow===event.source);
                if(from<0||event.origin!==location.origin||event.data?.protocolVersion!==1)return;
                const {type,payload}=event.data;
                coopMessages.push({from,type,payload});
                if(type==='NET_SEND')coopSend(payload.to,'NET_RECEIVE',{matchId:payload.matchId,from,data:payload.data});
              });
              for(let i=0;i<humans;i++){
                const frame=document.createElement('iframe');
                frame.src='/'+gid+'/index.html?baCaseTest=1';
                frame.style.cssText='display:block;border:0;width:100vw;height:100vh';
                coopFrames.push(frame);document.body.append(frame);
              }
            }""", [gid, humans])
            page.wait_for_function("n=>coopMessages.filter(m=>m.type==='READY').length===n", arg=humans)
            page.evaluate("""([payload,online])=>coopFrames.forEach((_,seat)=>{
              coopSend(seat,'START',online?{...payload,seed:seat===0?payload.seed:0,network:{version:1,seat,hostSeat:0}}:payload);
              if(online)coopSend(seat,'NET_STATUS',{matchId:payload.matchId,online:true,
                seats:coopFrames.map((_,seat)=>({seat,online:true,compatible:true}))});
            })""", [payload, online])
            page.wait_for_function("""()=>coopFrames.every(frame=>frame.contentWindow.__BAS2_CASE_TEST__
                ?.inspect().context?.phase==='running')""")
            assert page.evaluate("""()=>coopFrames.every(frame=>{
                const d=frame.contentDocument;
                return Math.max(d.body.scrollWidth,d.documentElement.scrollWidth)<=frame.clientWidth+2;
            })"""), 'horizontal overflow'
            if label != VIEWPORTS[0][0]:
                continue
            deadline=time.monotonic()+110
            while time.monotonic()<deadline:
                results = page.evaluate("()=>coopMessages.filter(m=>m.type==='RESULT')")
                if len(results) >= humans:
                    break
                assert not page.evaluate("()=>coopMessages.some(m=>m.type==='ERROR')"), 'CASE reported an error'
                page.evaluate("()=>coopFrames.forEach(f=>f.contentWindow.__BAS2_CASE_TEST__.step())")
                page.wait_for_timeout(50)
            assert len(results)==humans and len({item['from'] for item in results})==humans, 'missing or duplicated team result'
            result=results[0]['payload']
            assert all(item['payload']==result for item in results), 'team results disagree'
            assert result['matchId']==mid and result['status']=='completed' and 'ranking' not in result
            assert result['result']['outcome'] in ('win','lose','draw','completed')
            page.evaluate("id=>coopFrames.forEach((_,seat)=>coopSend(seat,'ACK',{matchId:id}))", mid)
            page.wait_for_function("()=>coopFrames.every(f=>f.contentWindow.__BAS2_CASE_TEST__.inspect().context.acked)")
        except Exception as exc:
            errors.append(f'{gid} {label} cooperative CASE: {exc}')
        finally:
            page.close()
    return errors


def check_game(browser, base: str, gdir: Path, full: bool) -> list[str]:
    gid = gdir.name
    meta = json.loads((gdir / 'game.json').read_text())
    ver = meta['version']
    errors: list[str] = []

    if full:
        cover_path = gdir / meta.get('cover', '')
        cd = img_dims(cover_path)
        if cd != (1024, 1024):
            errors.append(f'{gid}: cover dims {cd} != (1024, 1024)')
        if meta.get('spine'):
            sd = img_dims(gdir / meta['spine'])
            if sd != (256, 1024):
                errors.append(f'{gid}: spine dims {sd} != (256, 1024)')

    if meta.get('caseVersion') in ('0.1.0-coop', '0.1.1-coop'):
        return errors + check_coop_case(browser, base, gid, meta)

    if meta.get("integration")=="native-host":
        return errors + check_native_host(browser,base,gdir,meta)

    # Explicit local-only migration: check actual standalone play, never send fake START.
    if meta.get('launchMode') == 'standalone':
        if meta.get('modes') != ['standalone'] or meta.get('leaguePlayers') != [] or meta.get('onlineBots') is not False or 'networkVersion' in meta or 'caseVersion' in meta:
            return errors + [f'{gid}: local-only metadata falsely declares managed mode']
        for label, (vw, vh) in VIEWPORTS:
            p = browser.new_page(viewport={'width': vw, 'height': vh})
            p.on('pageerror', lambda e, lb=label: errors.append(f'{gid} {lb} pageerror: {e}'))
            try:
                p.goto(base + '/')
                p.evaluate("""(gid) => {
                  window.msgs=[];window.addEventListener('message', e=>msgs.push(e.data));
                  const f=document.createElement('iframe');f.id='local';f.src='/'+gid+'/index.html';
                  f.allow='autoplay; fullscreen';f.style.cssText='position:fixed;inset:0;width:100vw;height:100vh;border:0';document.body.append(f);
                }""", gid)
                frame=p.frame_locator('#local')
                frame.locator('body').wait_for()
                p.wait_for_function("() => document.querySelector('#local')?.contentDocument?.readyState==='complete'")
                body=frame.locator('body')
                if not body.evaluate("(b)=>b.innerText.trim().length>0"):
                    errors.append(f'{gid} {label}: empty local game')
                if not body.evaluate("(b)=>b.scrollWidth<=innerWidth+1"):
                    errors.append(f'{gid} {label}: horizontal overflow')
                if meta.get('bgm'):
                    media=frame.locator('audio[data-bas2-local-bgm]')
                    assert media.count()==1, 'missing actual local BGM'
                    p.wait_for_function("() => document.querySelector('#local').contentDocument.querySelector('audio[data-bas2-local-bgm]').readyState>=1", timeout=10000)
                    assert media.evaluate("a=>a.loop&&Number.isFinite(a.duration)&&a.duration>0"), 'invalid BGM'
                    body.click(position={'x': 1,'y': 1})
                    p.wait_for_function("() => {const a=document.querySelector('#local').contentDocument.querySelector('audio[data-bas2-local-bgm]');return !a.paused&&a.currentTime>0}",timeout=10000)
                assert not p.evaluate("() => msgs.some(m=>['READY','RESULT','NET_SEND'].includes(m?.type))"), 'unexpected managed protocol'
            except Exception as e:
                errors.append(f'{gid} {label}: {e}')
            finally:
                p.close()
        return errors

    # 1. Auto league match check (first size in --compat, all sizes in --full)
    sizes = meta.get('leaguePlayers') or [meta['players']['min']]
    if not full:
        sizes = sizes[:1]
    for idx, n in enumerate(sizes):
        p = browser.new_page()
        p.on('pageerror', lambda e: errors.append(f'{gid} auto {n}P pageerror: {e}'))
        p.goto(base + '/', wait_until='domcontentloaded')
        p.evaluate(f"""() => {{
            window.msgs = [];
            window.addEventListener('message', e => window.msgs.push(e.data));
            const f = document.createElement('iframe');
            f.id = 'runner'; f.src = '/{gid}/index.html';
            document.body.append(f);
        }}""")
        p.wait_for_function("() => msgs.some(m => m && m.type === 'READY')", timeout=10000)
        if idx == 0:
            ready = p.evaluate("() => msgs.find(m => m && m.type === 'READY')")
            if 'multiplayer' in meta.get('modes', []) and ready.get('payload', {}).get('networkVersion') != 1:
                errors.append(f'{gid}: READY missing networkVersion:1')
        mid = f'smoke-auto-{gid}-{n}'
        payload = {
            'matchId': mid, 'gameId': gid, 'gameVersion': ver, 'mode': 'auto', 'seed': 42 + n,
            'players': [{'seat': i, 'type': 'ai', 'character': {
                'id': f'c{i}', 'name': f'AI {i}', 'skill': 4 + (i % 6),
                'traits': {'aggression': 5, 'risk': 5, 'patience': 5, 'bluff': 5}
            }} for i in range(n)],
        }
        p.evaluate("x => document.querySelector('#runner').contentWindow.postMessage({type:'START',protocolVersion:1,payload:x}, location.origin)", payload)
        p.wait_for_function("id => msgs.some(m => m && m.type==='RESULT' && m.payload?.matchId===id)", arg=mid, timeout=15000)
        res = p.evaluate("id => msgs.find(m => m && m.type==='RESULT' && m.payload?.matchId===id).payload", mid)
        ranks = res.get('ranking') or []
        if res.get('status') != 'completed' or len(ranks) != n or len({r['seat'] for r in ranks}) != n:
            errors.append(f'{gid} auto {n}P invalid RESULT: {res}')
        if gid in DIALOGUE_GAMES and p.frame_locator('#runner').locator('[data-ba-dialogue]').count():
            errors.append(f'{gid}: dialogue visible during auto mode')
        p.evaluate("id => document.querySelector('#runner').contentWindow.postMessage({type:'ACK',protocolVersion:1,payload:{matchId:id}}, location.origin)", mid)
        p.close()

    # 2. Multiplayer snapshot, no-leak, no-AI-send, spoof guard & reconnect sync
    if 'multiplayer' in meta.get('modes', []):
        is_2p_only = meta['players']['max'] == 2
        p = browser.new_page(viewport={'width': 390, 'height': 844})
        p.on('pageerror', lambda e: errors.append(f'{gid} mp pageerror: {e}'))
        p.goto(base + '/', wait_until='domcontentloaded')
        p.evaluate("""(gid) => {
            window.framesNet = []; window.eventsNet = [];
            window.addEventListener('message', e => {
                const from = framesNet.findIndex(f => f.contentWindow === e.source);
                if (from < 0) return;
                const m = e.data;
                eventsNet.push({from, type: m?.type, payload: m?.payload});
                if (m?.type === 'NET_SEND' && framesNet[m.payload.to]) {
                    framesNet[m.payload.to].contentWindow.postMessage({type:'NET_RECEIVE',protocolVersion:1,payload:{matchId:m.payload.matchId,from,data:m.payload.data}}, location.origin);
                }
            });
            for (let i = 0; i < 2; i++) {
                const f = document.createElement('iframe'); f.src = '/' + gid + '/index.html';
                f.style.cssText = 'width:390px;height:844px'; framesNet.push(f); document.body.append(f);
            }
        }""", gid)
        p.wait_for_function("() => eventsNet.filter(m => m.type==='READY' && m.payload?.networkVersion===1).length >= 2", timeout=10000)
        pic = p.evaluate("() => {const c=document.createElement('canvas');c.width=c.height=8;c.getContext('2d').fillRect(0,0,8,8);return c.toDataURL('image/png')}")
        players = [
            {'seat': 0, 'type': 'human', 'character': None, 'profile': {'name': '방장', 'portrait': pic}},
            {'seat': 1, 'type': 'human', 'character': None, 'profile': {'name': '손님', 'portrait': pic}},
        ]
        if not is_2p_only:
            players.append({'seat': 2, 'type': 'ai', 'character': {'id': 'c2', 'name': '테스트봇', 'skill': 6, 'traits': {'aggression': 5, 'risk': 5, 'patience': 5, 'bluff': 5}}})
        mid = f'smoke-mp-{gid}'
        payload = {'matchId': mid, 'gameId': gid, 'gameVersion': ver, 'mode': 'multiplayer', 'seed': 77, 'players': players}
        p.evaluate("p => framesNet.forEach((f, i) => f.contentWindow.postMessage({type:'START',protocolVersion:1,payload:{...p, seed:i===0?p.seed:0, network:{version:1,seat:i,hostSeat:0}}}, location.origin))", payload)
        p.wait_for_function("() => eventsNet.some(m => m.type==='NET_SEND' && m.from===0 && m.payload?.to===1)", timeout=8000)
        snap = p.evaluate("() => eventsNet.find(m => m.type==='NET_SEND' && m.from===0 && m.payload?.to===1).payload.data")
        raw = json.dumps(snap)
        if '"seed":77' in raw or '"seed": 77' in raw:
            errors.append(f'{gid}: leaked host seed in snapshot')
        if 'data:image/' in raw:
            errors.append(f'{gid}: leaked portrait data URI in snapshot')
        if len(raw) > 65536:
            errors.append(f'{gid}: snapshot exceeds 64KiB ({len(raw)}B)')
        # Spoofed packet from AI seat 2 must be ignored
        if not is_2p_only:
            p.evaluate("mid => framesNet[0].contentWindow.postMessage({type:'NET_RECEIVE',protocolVersion:1,payload:{matchId:mid,from:2,data:{kind:'sync'}}}, location.origin)", mid)
            p.wait_for_timeout(300)
        # Reconnect test (using exact BAS2 seats array shape)
        before_cnt = p.evaluate("() => eventsNet.filter(m => m.type==='NET_SEND' && m.from===0 && m.payload?.to===1).length")
        p.evaluate("mid => framesNet[1].contentWindow.postMessage({type:'NET_STATUS',protocolVersion:1,payload:{matchId:mid,seat:1,count:2,online:false,locked:true,seats:[{seat:0,online:true},{seat:1,online:false}]}}, location.origin)", mid)
        p.wait_for_timeout(150)
        p.evaluate("mid => framesNet[1].contentWindow.postMessage({type:'NET_STATUS',protocolVersion:1,payload:{matchId:mid,seat:1,count:2,online:true,locked:true,seats:[{seat:0,online:true},{seat:1,online:true}]}}, location.origin)", mid)
        p.wait_for_timeout(500)
        after_cnt = p.evaluate("() => eventsNet.filter(m => m.type==='NET_SEND' && m.from===0 && m.payload?.to===1).length")
        if after_cnt <= before_cnt:
            errors.append(f'{gid}: guest reconnect did not trigger snapshot resync ({before_cnt}->{after_cnt})')
        to_ai = p.evaluate("() => eventsNet.filter(m => m.type==='NET_SEND' && m.from===0 && m.payload?.to===2).length")
        to_all = p.evaluate("() => eventsNet.filter(m => m.type==='NET_SEND' && m.payload?.to==='all').length")
        if to_ai > 0:
            errors.append(f'{gid}: sent {to_ai} NET_SEND packets to AI seat 2')
        if to_all > 0:
            errors.append(f'{gid}: sent {to_all} NET_SEND packets with to="all"')
        p.close()

    # 3. Active-play 3-viewport overflow & error check
    for label, (vw, vh) in VIEWPORTS:
        p = browser.new_page(viewport={'width': vw, 'height': vh}, has_touch=True)
        p.on('pageerror', lambda e, lb=label: errors.append(f'{gid} {lb} pageerror: {e}'))
        p.goto(base + '/', wait_until='domcontentloaded')
        p.evaluate(f"""() => {{
            window.msgs = [];
            window.addEventListener('message', e => window.msgs.push(e.data));
            const f = document.createElement('iframe'); f.id = 'g'; f.src = '/{gid}/index.html';
            f.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;border:0'; document.body.append(f);
        }}""")
        p.wait_for_function("() => msgs.some(m => m && m.type==='READY')", timeout=10000)
        n = meta['players']['min']
        players = [{'seat': 0, 'type': 'human', 'character': None, 'profile': {'name': '테스트나', 'portrait': None}}] + [
            {'seat': i, 'type': 'ai', 'character': {'id': f'c{i}', 'name': f'AI{i}', 'skill': 6, 'traits': {'aggression': 5, 'risk': 5, 'patience': 5, 'bluff': 5}}} for i in range(1, n)
        ]
        if gid in DIALOGUE_GAMES:
            for i, bot in enumerate(players[1:]):
                cid, cname = DIALOGUE_ACTORS[i % len(DIALOGUE_ACTORS)]
                bot['character'].update(id=cid, name=cname, lines=DIALOGUE_LINES)
            dialogue_ids = [b['character']['id'] for b in players[1:]]
        payload = {'matchId': f'vp-{gid}-{label}', 'gameId': gid, 'gameVersion': ver, 'mode': 'play', 'seed': 42, 'players': players, 'options': {'mapId': 'A'}}
        if gid == 'jaipur' and label == 'm390':
            payload.update(rematchAllowed=True, exitAllowed=True)
        p.evaluate("x => document.querySelector('#g').contentWindow.postMessage({type:'START',protocolVersion:1,payload:x}, location.origin)", payload)
        p.wait_for_timeout(700)
        ovf = p.frame_locator('#g').locator('html').evaluate("el => el.scrollWidth - el.ownerDocument.defaultView.innerWidth")
        if ovf > 2:
            errors.append(f'{gid} {label}: horizontal overflow +{ovf}px')
        if gid in DIALOGUE_GAMES:
            frame = p.frame_locator('#g')
            start_line = frame.locator('[data-ba-dialogue="start"]')
            try:
                start_line.wait_for(timeout=3000)
                if not central_line_visible(start_line, dialogue_ids):
                    errors.append(f'{gid} {label}: character start line not used')
            except Exception as exc:
                errors.append(f'{gid} {label}: missing start dialogue ({exc})')
        if gid == 'cartographers' and label == 'm390':
            # Execute a legal placement through the game's actual confirmation handler.
            p.wait_for_timeout(1800)
            placed = frame.locator('html').evaluate("""() => {
                const card=CARD_BY_ID[state.currentCardId];
                for(let sh=0;sh<card.shapes.length;sh++)for(let rot=0;rot<4;rot++)for(let flip=0;flip<2;flip++){
                    state.shapeIndex=sh;state.rot=rot;state.flip=flip;
                    for(let r=0;r<11;r++)for(let c=0;c<11;c++)if(isPreviewValid([r,c])){
                        confirmMove([r,c]); return true;
                    }
                }
                return false;
            }""")
            if not placed:
                errors.append(f'{gid}: no legal dialogue test placement')
            elif not central_line_visible(frame.locator('[data-ba-dialogue]:not([data-ba-dialogue="start"])'), dialogue_ids):
                errors.append(f'{gid}: real placement did not display character reaction')
        if gid == 'patchwork' and label == 'm390':
            # Real pass button interaction, after the initial AI turn if any.
            p.wait_for_timeout(1800)
            try:
                frame.locator('#btn-pass').click(timeout=8000)
                reaction = frame.locator('[data-ba-dialogue]:not([data-ba-dialogue="start"])')
                reaction.wait_for(timeout=4000)
                if not central_line_visible(reaction, dialogue_ids):
                    errors.append(f'{gid}: real turn used no character line')
            except Exception as exc:
                errors.append(f'{gid}: real turn dialogue failed ({exc})')
        if gid == 'jaipur' and not meta.get('caseVersion') and label == 'm390':
            frame = p.frame_locator('#g')
            assert not frame.locator('#startOverlay').is_visible()
            assert not frame.locator('#btnMenu').is_visible()
            # Confirm a real accepted turn leads to an AI reaction.
            p.wait_for_timeout(1800)
            frame.locator('html').evaluate('''() => {
                if(state.phase==="playing"&&state.turn===mySeat){const m=getAllLegalMoves(state,mySeat)[0];if(m)submitMove(m);}
            }''')
            try:
                reaction=frame.locator('[data-ba-dialogue]:not([data-ba-dialogue="start"])')
                reaction.wait_for(timeout=4000)
                if not central_line_visible(reaction, dialogue_ids): errors.append(f'{gid}: no character line on real turn')
            except Exception as exc:
                errors.append(f'{gid}: real turn dialogue failed ({exc})')
            # Finish a real seeded match via the unchanged rules/AI engine.
            phase = frame.locator('html').evaluate("""() => {
                clearTimeout(botTimer);
                const r=mulberry32(111);let st=createRoundState(1,0,[0,0],r),n=0;
                while(st.phase!=='match_end'&&n++<500){
                    if(st.phase==='round_end'){const w=st.roundSummary.winner;st=createRoundState(st.round+1,w===-1?0:1-w,st.seals,r);continue;}
                    const m=chooseAIMove(st,st.turn,{skill:6},r);
                    if(!m||!applyMove(st,st.turn,m))throw Error('illegal AI action');
                }
                state=st;clearSel();render(viewFor(state,mySeat));afterChange();return st.phase;
            }""")
            assert phase == 'match_end'
            p.wait_for_function("() => msgs.some(m=>m?.type==='RESULT')")
            frame.locator('#roundOverlay.show').wait_for()
            result_lines = frame.locator('[data-ba-dialogue-result] [data-ba-dialogue]')
            if not central_line_visible(result_lines, dialogue_ids):
                errors.append(f'{gid}: result character dialogue missing')
            assert frame.locator('#btnNextRound').is_disabled(), 'rematch allowed before ACK'
            p.evaluate("id => document.querySelector('#g').contentWindow.postMessage({type:'ACK',protocolVersion:1,payload:{matchId:id}}, location.origin)", payload['matchId'])
            frame.get_by_role('button', name='새 매치').click()
            p.wait_for_function("id => msgs.some(m=>m?.type==='REMATCH'&&m.payload?.matchId===id)", arg=payload['matchId'])
            assert not frame.locator('#startOverlay').is_visible(), 'prototype overlay opened after managed match'
        p.close()

    return errors


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('--game', help='Run check for a single game id')
    ap.add_argument('--compat', action='store_true', help='Run compat check for all games (default)')
    ap.add_argument('--full', action='store_true', help='Run full league sizes + asset dimension check')
    args = ap.parse_args()

    games = list_games(args.game)
    srv = ThreadingHTTPServer(('127.0.0.1', 0), partial(QuietHandler, directory=str(ROOT)))
    Thread(target=srv.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{srv.server_port}'
    all_errors: list[str] = []
    t0 = time.time()
    try:
        with sync_playwright() as w:
            browser = w.chromium.launch(headless=True, args=['--no-sandbox'])
            for gdir in games:
                errs = check_game(browser, base, gdir, full=args.full)
                if errs:
                    all_errors.extend(errs)
                    print(f'[FAIL] {gdir.name}: {errs}')
                else:
                    print(f'[PASS] {gdir.name}')
            browser.close()
    finally:
        srv.shutdown()
    dt = time.time() - t0
    print(f'\nChecked {len(games)} game(s) in {dt:.1f}s — errors={len(all_errors)}')
    return 1 if all_errors else 0


if __name__ == '__main__':
    sys.exit(main())
