// Startet die App auf dem Emulator und prüft Start, eingebaute Stimme und Vorlesen (über die WebView-Entwicklerschnittstelle).
import { execSync } from 'node:child_process';
const sh = (c) => execSync(c, { encoding: 'utf8' }).trim(); const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pend = new Map();
for (let k = 0; k < 60 && !ws; k++) { await wait(2000); try { const pid = sh('adb shell pidof de.bioniksoftware.mbyou'); sh(`adb forward tcp:9222 localabstract:webview_devtools_remote_${pid}`); const l = await (await fetch('http://127.0.0.1:9222/json')).json(); const p = l.find((x) => x.url.startsWith('https://localhost')); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; }); } } catch (e) { ws = null; } }
if (!ws) throw new Error('WebView nicht erreichbar');
ws.onmessage = (m) => { const j = JSON.parse(m.data); if (pend.has(j.id)) { pend.get(j.id)(j); pend.delete(j.id); } };
const ev = (expression) => new Promise((res, rej) => { const i = ++id; pend.set(i, (j) => { const r = j.result; r?.exceptionDetails ? rej(new Error(r.exceptionDetails.exception?.description || 'Fehler')) : res(r.result.value); }); ws.send(JSON.stringify({ id: i, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true, userGesture: true } })); });
const until = async (x, n = 60) => { for (let i = 0; i < n; i++) { if (await ev(x)) return; await wait(1000); } throw new Error('Zeitüberschreitung: ' + x); };
const ok = (n, v) => console.log('✔', n, v ?? '');
await until('!!window.__mbStarted'); ok('App gestartet', await ev("document.querySelector('#bootErr')?.textContent || 'ohne Fehler'"));
ok('Stimme geladen', JSON.stringify(await ev("Capacitor.Plugins.MBVoice.prepare()")));
ok('Satz gesprochen', JSON.stringify(await ev("Capacitor.Plugins.MBVoice.synth({text:'Der Nebel hing tief über dem Hafen, als sie leise seinen Namen rief.',sid:9,speed:0.94,steps:12}).then(r=>{const b=atob(r.wav);let p=0;for(let i=44;i<b.length;i+=2){let v=b.charCodeAt(i)|b.charCodeAt(i+1)<<8;if(v>32767)v-=65536;p=Math.max(p,Math.abs(v))}return{rechenzeit_ms:r.ms,ton_s:(b.length-44)/88200,spitze:p}})")));
const paras = ['„Bleib stehen!“, rief Klara.', '„Ich habe Angst“, flüsterte Jonas.', 'Dann war es still.'];
const st = { id: 't', created: 1, updated: 2, seed: 't', mode: 'offline', hero: { name: 'Jonas', gender: 'm', place: '', keywords: '' }, genres: ['mystery'], style: 'classic', length: 'short', title: 'Test', chapters: [{ title: 'Der Brief', genres: ['mystery'], paras: paras.map((text) => ({ text, sfx: [], img: null })) }], author: { name: 'M' }, design: { bg: 'parchment', font: 'EB Garamond', headFont: 'Cinzel', textColor: 'auto', accent: 'auto', size: 18, lh: 1.7, frame: 'baroque', tone: 'gold', dropcap: true, pageBg: 'ivory' }, cover: {} };
await ev(`localStorage.setItem('mbyou.stories', ${JSON.stringify(JSON.stringify([st]))}); localStorage.setItem('mbyou.settings', '{"viewMode":"book","autoMusic":false}'); location.reload(); 1`).catch(() => {}); await wait(4000);
await until("!!document.querySelector('[data-open]') && !document.querySelector('#splash')"); await ev("document.querySelector('[data-open]').click()"); await wait(2500);
await ev("window.__s=[];new MutationObserver(()=>{const t=document.querySelector('#spk')?.textContent;if(t&&__s.at(-1)!==t)__s.push(t)}).observe(document.body,{childList:true,subtree:true,characterData:true});document.querySelector('[data-act=read]').click()");
await until("/Ende der Geschichte/.test(document.querySelector('#toast').textContent)", 180); ok('Buch vorgelesen', JSON.stringify(await ev('__s')));
const s = await ev('__s'); if (!s.some((x) => /Klara/.test(x)) || !s.some((x) => /Jonas/.test(x))) throw new Error('Rollen fehlen'); 
ok('Datei-Zwischenspeicher', JSON.stringify(await ev("Capacitor.Plugins.MBSpeech.writeChunk({path:'t.bin',data:btoa('x'.repeat(300000)),append:false})")));
ws.close(); console.log('ALLES BESTANDEN'); process.exit(0);
