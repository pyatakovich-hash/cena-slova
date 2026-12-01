"""Проверка сайта в браузере: все вкладки и виды открываются без ошибок, реплеи и звук запускаются.

    python3 tools/build_preview.py && python3 -m http.server 8766 &
    python3 tests/smoke.py                      # проверка настоящего сайта (index.html) и превью (_preview.html)
    python3 tests/smoke.py --snapshot out.json  # плюс снимок содержимого графиков, чтобы сравнить до и после правок
    python3 tests/smoke.py --shots /tmp/shots   # плюс скриншоты на ПК и телефоне
"""
import asyncio, json, sys
from playwright.async_api import async_playwright

BASE = 'http://127.0.0.1:8766/'
PAGES = ['index.html', '_preview.html']   # сайт грузит данные отдельными запросами, превью — встроенными
VIEWS = ['price', 'stack', 'topics', 'clock', 'week', 'sum', 'wall', 'test']
RANGES = ['День', 'Неделя', 'Месяц', '3 месяца', 'Всё']
TABS = ['overview', 'air', 'rating', 'game', 'words', 'calendar']
# случайность в анимациях Трампа не должна менять картинку графиков, но фиксируем её, чтобы снимки совпадали
SEED = "(()=>{let s=42;Math.random=()=>((s=Math.imul(s^s>>>15,1|s)+0x6D2B79F5|0)>>>0)/4294967296})()"


async def main(snapshot=None, shots=None):
    for page in PAGES:
        await check(BASE + page, snapshot if page == PAGES[-1] else None, shots if page == PAGES[-1] else None)


async def check(URL, snapshot=None, shots=None):
    errors, snap = [], {}
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
        pg = await b.new_page(viewport={'width': 1400, 'height': 900})
        await pg.add_init_script(SEED)
        pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        pg.on('console', lambda m: errors.append('console: ' + m.text) if m.type == 'error' else None)
        await pg.goto(URL + '#/overview'); await pg.wait_for_timeout(1500)

        for v in VIEWS:  # все виды обзора на всех периодах
            await pg.click(f'.vw [data-v="{v}"]')
            for r in RANGES:
                await pg.click(f'.rng [data-r="{r}"]'); await pg.wait_for_timeout(60)
                snap[f'ov/{v}/{r}'] = await pg.evaluate(
                    "[document.getElementById('ovs').innerHTML.replace(/ class=\"en-[plg]\"| pathLength=\"1\"|;?animation-delay:\\d+ms(;animation-duration:[\\d.]+s)?/g,''),"
                    " document.getElementById('ovro').textContent, (document.getElementById('ovx')||{}).textContent||'']")
        for v in ['price', 'clock']:  # реплей обзора: время идёт, звук и музыка включаются
            await pg.click(f'.vw [data-v="{v}"]'); await pg.click('.rng [data-r="Месяц"]'); await pg.click('#ovpl')
            await pg.wait_for_timeout(2500)
            st = await pg.evaluate('CS.sound.state')
            assert st['tone'] and st['want'] == 'ov', ('реплей обзора без музыки', v, st)
            await pg.click('#ovpl')

        for t in TABS[1:]:
            await pg.click(f'[data-tab="{t}"]'); await pg.wait_for_timeout(500)
            sel = {'air': '#ms', 'rating': '#v-rating', 'game': '#v-game', 'words': '#v-words', 'calendar': '#v-calendar'}[t]
            snap['tab/' + t] = await pg.evaluate(f"document.querySelector('{sel}').innerHTML")
            assert len(snap['tab/' + t]) > 200, ('пустая вкладка', t)
        await pg.click('[data-tab="air"]'); await pg.click('#pl'); await pg.wait_for_timeout(3000)
        st = await pg.evaluate('CS.sound.state')
        assert st['tone'] and st['want'] == 'air' and st['bufs'] >= 25, ('реплей эфира без музыки', st)
        await pg.click('#mus'); await pg.wait_for_timeout(300)
        assert (await pg.evaluate('CS.sound.state'))['style'] == 'guitar'
        await pg.click('#mus'); await pg.click('#pl')
        assert await pg.evaluate('CS.puppet.scare()'), 'скример не сработал'
        await pg.click('[data-tab="game"]'); await pg.wait_for_timeout(300); await pg.click('.gu'); await pg.wait_for_timeout(2000)

        if shots:
            import os; os.makedirs(shots, exist_ok=True)
            for w, h, tag in [(1400, 900, 'pc'), (390, 844, 'phone')]:
                await pg.set_viewport_size({'width': w, 'height': h})
                for t in TABS:
                    await pg.click(f'[data-tab="{t}"]'); await pg.wait_for_timeout(700)
                    await pg.screenshot(path=f'{shots}/{tag}-{t}.png', full_page=True)
        await b.close()

    if snapshot:
        json.dump(snap, open(snapshot, 'w'), ensure_ascii=False)
    for e in errors:
        print('ОШИБКА', e)
    assert not errors, f'{len(errors)} ошибок в консоли'
    print(f'ok {URL.rsplit("/", 1)[-1]}: {len(snap)} снимков, ошибок нет')


if __name__ == '__main__':
    a = sys.argv[1:]
    get = lambda k: a[a.index(k) + 1] if k in a else None
    asyncio.run(main(get('--snapshot'), get('--shots')))
