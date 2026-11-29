import asyncio
from playwright.async_api import async_playwright
ACTS=['wave','glance','point','watch','sip','nod','headshake','fist','clap','wipe','tie','phone','facepalm','jump','shrug']
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        pg=await b.new_page(viewport={'width':1366,'height':860},device_scale_factor=1)
        errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
        await pg.goto('http://localhost:8766/_preview.html'); await pg.wait_for_timeout(1200)
        await pg.add_style_tag(content='#pres.freeze *{animation-play-state:paused!important}')
        for a in ACTS:
            await pg.evaluate(f"""(()=>{{const s=document.getElementById('pres');s.className.baseVal='';s.classList.add('act-{a}');}})()""")
            await pg.wait_for_timeout(60)
            await pg.evaluate("""(()=>{const s=document.getElementById('pres');for(const an of s.getAnimations({subtree:true})){const d=an.effect.getTiming().duration; if(an.animationName&&an.animationName.startsWith('k-')){an.currentTime=d*0.5;an.pause()}}})()""")
            await pg.wait_for_timeout(450)
            await pg.locator('.tv').screenshot(path=f'/home/claude/cena-slova/tests/pose_{a}.png')
        print('errors',errs)
        await b.close()
asyncio.run(main())
