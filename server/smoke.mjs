
import WebSocket from 'ws';
const URL = 'ws://127.0.0.1:8787';
function client(name) {
  return new Promise(function(resolve, reject) {
    const ws = new WebSocket(URL);
    const c = { ws: ws, name: name, welcome: null, snaps: 0, lastAgents: null, events: 0, errors: [] };
    ws.on('message', function(raw) {
      const m = JSON.parse(raw.toString());
      if (m.type === 'welcome') { c.welcome = m; resolve(c); }
      if (m.type === 'snap') { c.snaps++; c.lastAgents = m.agents; if (m.events && m.events.length) c.events += m.events.length; }
      if (m.type === 'error') c.errors.push(m.message);
      if (m.type === 'event') c.events++;
    });
    ws.on('open', function(){ resolve(c); });
    ws.on('error', reject);
  });
}
function input(ws, o) { ws.send(JSON.stringify(Object.assign({ t: 'in', yaw: 0, pitch: 0, mx: 0, mz: 0, sprint: false, crouch: false, ads: false, jump: false, fire: false, reload: false, q: false, e: false }, o))); }
const A = await client('A');
A.ws.send(JSON.stringify({ t: 'create', leaderId: 'trump', target: 15 }));
await new Promise(function(r){ const i = setInterval(function(){ if (A.welcome) { clearInterval(i); r(); } }, 100); });
console.log('A welcome:', JSON.stringify(A.welcome));
const B = await client('B');
B.ws.send(JSON.stringify({ t: 'join', code: A.welcome.code }));
await new Promise(function(r){ const i = setInterval(function(){ if (B.welcome) { clearInterval(i); r(); } }, 100); });
console.log('B welcome:', JSON.stringify(B.welcome));
console.log('errors:', A.errors, B.errors);
const t0 = Date.now();
const iv = setInterval(function(){
  input(A.ws, { yaw: 0.6, mz: 1, sprint: true, fire: Date.now() - t0 > 2500 && Date.now() - t0 < 4500 });
  input(B.ws, { yaw: 3.0, mz: 1 });
}, 50);
await new Promise(function(r){ setTimeout(r, 6000); });
clearInterval(iv);
function findMine(c) { return c.lastAgents ? c.lastAgents.find(function(a){ return a.id === c.welcome.id; }) : null; }
const aPos = findMine(A), bPos = findMine(B);
console.log('A snaps', A.snaps, 'B snaps', B.snaps, 'eventsTotal', A.events + B.events);
console.log('A agent:', aPos);
console.log('B agent:', bPos);
console.log('bots sample:', A.lastAgents ? A.lastAgents.filter(function(x){ return x.isBot; }).map(function(x){ return x.leaderId + '@' + x.x + ',' + x.z; }).join(' | ') : 'none');
const ok = A.snaps > 20 && B.snaps > 20 && aPos && bPos && A.welcome.code === B.welcome.code;
console.log(ok ? 'SMOKE_PASS' : 'SMOKE_FAIL');
A.ws.close(); B.ws.close();
process.exit(ok ? 0 : 1);
