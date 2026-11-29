import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
        pg=await b.new_page(viewport={'width':1366,'height':860})
        reqs=[]; pg.on('requestfinished',lambda r: reqs.append(r.url.split('/')[-1]));
        errs=[]; pg.on('pageerror',lambda e: errs.append(str(e))); pg.on('console',lambda m: errs.append(m.text) if m.type=='error' else None)
        await pg.goto('http://localhost:8766/_preview.html'); await pg.wait_for_timeout(1200)
        await pg.click('#tv'); await pg.wait_for_timeout(900)
        a=await pg.evaluate("({jaw:document.getElementById('jaw').style.transform,talk:document.getElementById('pres').classList.contains('talk')})")
        await pg.click('#pl'); await pg.wait_for_timeout(4500)
        c=await pg.evaluate("({jaw:document.getElementById('jaw').style.transform,talk:document.getElementById('pres').classList.contains('talk'),mood:document.getElementById('pres').dataset.mood})")
        print('mp3 fetched',sum(1 for r in reqs if r.endswith('.mp3')),'json',[r for r in reqs if r.endswith('.json')]);print('click',a,'replay',c,'errors',errs)
        await b.close()
asyncio.run(main())
