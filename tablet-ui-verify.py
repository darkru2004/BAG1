import json, threading, functools
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(SimpleHTTPRequestHandler,directory='.'))
threading.Thread(target=server.serve_forever,daemon=True).start()
cases=[('scout','.g-scout','.hand-rail .scard','#playerCountRow [data-val="5"]','#btnStartGame'),('for-sale','.game-shell','.offers-row > *','#countSelector [data-val="6"]','#btnStartGame'),('jaipur','#app','.market-slot',None,'#btnStartMatch'),('century-spice-road','.g-century-spice-road','.csr-z-market .ba-card','[data-p="5"]',None),('exploding-kittens','.ek-app','.ek-hand-item .ek-card',None,None)]
errors=[]
with sync_playwright() as p:
 browser=p.chromium.launch()
 for game,root,card,count,start in cases:
  ctx=browser.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,device_scale_factor=1)
  page=ctx.new_page()
  page.on('pageerror',lambda e: errors.append((game,str(e))))
  page.goto(f'http://127.0.0.1:{server.server_port}/{game}/index.html',wait_until='domcontentloaded')
  page.wait_for_timeout(500)
  for selector in (count,start):
   if selector and page.locator(selector).count() and page.locator(selector).first.is_visible(): page.locator(selector).first.click(timeout=3000)
  page.wait_for_timeout(700)
  page.evaluate("window.__tabletProbe=42")
  records=[]
  for w,h in [(390,844),(750,1200),(1200,750),(1400,900),(390,844)]:
   page.set_viewport_size({'width':w,'height':h})
   page.wait_for_timeout(450)
   data=page.evaluate("""([root,card])=>{const r=document.querySelector(root),c=document.querySelector(card); const rect=e=>e?{w:Math.round(e.getBoundingClientRect().width),h:Math.round(e.getBoundingClientRect().height),x:Math.round(e.getBoundingClientRect().x),y:Math.round(e.getBoundingClientRect().y)}:null;return {root:rect(r),card:rect(c),tablet:matchMedia('(min-width:600px) and (min-height:560px)').matches,probe:window.__tabletProbe,docWidth:document.documentElement.scrollWidth}}""",[root,card])
   records.append(data);print(game,w,h,json.dumps(data),flush=True)
   if data['probe']!=42 or not data['root'] or data['root']['w']<=0:errors.append((game,'layout/reset failure',w,h,data))
   if w>=750 and data['root'] and data['root']['w']<w*.7:errors.append((game,'tablet stays narrow',w,h,data))
  if records[0]['root']!=records[-1]['root']:errors.append((game,'mobile root differs after rotation',records[0],records[-1]))
  ctx.close()
 browser.close()
print('ERRORS',json.dumps(errors))
if errors: raise SystemExit(1)
