import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        pg=await b.new_page(viewport={'width':1366,'height':860})
        errs=[]; pg.on('pageerror',lambda e: errs.append(str(e))); pg.on('console',lambda m: errs.append(m.text) if m.type=='error' else None)
        await pg.goto('http://localhost:8765/'); await pg.wait_for_timeout(1500)
        await pg.screenshot(path='/home/claude/cena-slova/tests/site1.png')
        opts=await pg.evaluate("[...document.querySelectorAll('#ev option')].map(o=>o.textContent)")
        await pg.select_option('#ev', index=1); await pg.wait_for_timeout(600)
        await pg.screenshot(path='/home/claude/cena-slova/tests/site2.png')
        print('options',opts,'errors',errs)
        await b.close()
asyncio.run(main())
