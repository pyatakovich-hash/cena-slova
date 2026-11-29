import asyncio, sys
from playwright.async_api import async_playwright
URL='file:///home/claude/cena-slova/tests/preview.html'
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
        out={}
        for name,w,h,sch in [('desk',1366,860,'light'),('phone',390,844,'light'),('dark',1366,860,'dark')]:
            pg=await b.new_page(viewport={'width':w,'height':h},color_scheme=sch)
            errs=[]; pg.on('pageerror',lambda e,errs=errs: errs.append(str(e))); pg.on('console',lambda m,errs=errs: errs.append(m.text) if m.type=='error' else None)
            await pg.goto(URL); await pg.wait_for_timeout(1200)
            await pg.screenshot(path=f'/home/claude/cena-slova/tests/{name}.png',full_page=(name=='phone'))
            out[name]=(await pg.evaluate('document.documentElement.scrollWidth'),errs)
            if name=='desk':
                await pg.click('#pl'); await pg.wait_for_timeout(5600)
                await pg.screenshot(path='/home/claude/cena-slova/tests/replay.png')
                st=await pg.evaluate("({mood:document.getElementById('pres').dataset.mood,talk:document.getElementById('pres').classList.contains('talk'),jaw:document.getElementById('jaw').style.transform,bt:document.getElementById('bt').textContent})")
                out['replay']=st
        print(out)
        await b.close()
asyncio.run(main())
