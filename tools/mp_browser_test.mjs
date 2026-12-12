
import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader']
});
const page = await browser.newPage();
await page.setViewport({ width: 1100, height: 700 });
page.on('console', function(m){ console.log('PAGE:', m.type(), m.text().slice(0, 220)); });
page.on('pageerror', function(e){ console.log('PAGEERROR:', e.message); });
await page.goto('http://127.0.0.1:4173/?mpauto=create', { waitUntil: 'domcontentloaded', timeout: 60000 });
await new Promise(function(r){ setTimeout(r, 14000); });
const state = await page.evaluate(function(){
  var el = function(id){ return document.getElementById(id); };
  return {
    status: el('mp-status') ? el('mp-status').textContent : '(sin elemento)',
    hudHidden: el('hud') ? el('hud').classList.contains('hidden') : null,
    menuHidden: el('menu') ? el('menu').classList.contains('hidden') : null,
    leader: el('hud-leader') ? el('hud-leader').textContent : null,
    score: el('scoreboard') ? el('scoreboard').textContent.slice(0, 120) : null
  };
});
console.log('ESTADO:', JSON.stringify(state));
await page.screenshot({ path: 'test-shots/mp2.png' });
await browser.close();
console.log('TEST_DONE');
