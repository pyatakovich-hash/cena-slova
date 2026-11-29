import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
        pg=await b.new_page(viewport={'width':1366,'height':860})
        errs=[]; pg.on('pageerror',lambda e: errs.append(str(e))); pg.on('console',lambda m: errs.append(m.text) if m.type=='error' else None)
        await pg.goto('http://localhost:8766/_preview.html'); await pg.wait_for_timeout(1000)
        seen=[]
        async def sample(n,label):
            for _ in range(n):
                c=await pg.evaluate("[...document.getElementById('pres').classList].filter(x=>x.startsWith('act-')||x==='talk').join(' ')+'|'+document.getElementById('pres').dataset.mood")
                if not seen or seen[-1][1]!=c: seen.append((label,c))
                await pg.wait_for_timeout(150)
        await sample(60,'idle')            # 9 c простоя
        await pg.click('#pl'); await sample(170,'replay')   # ~25 c реплея
        await pg.mouse.move(400,400); await sample(8,'hover')
        await pg.mouse.move(700,300); await sample(8,'hover')
        for s in seen: print(s)
        print('errors',errs)
        await pg.screenshot(path='/home/claude/cena-slova/tests/after.png')
        await b.close()
asyncio.run(main())
