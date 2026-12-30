// Startet die App auf dem Emulator und prüft Start, eingebaute Stimme und Vorlesen (über die WebView-Entwicklerschnittstelle).
import { execSync } from 'node:child_process';
const sh = (c) => execSync(c, { encoding: 'utf8' }).trim(); const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pend = new Map();
const connect = async () => { ws = null; for (let k = 0; k < 60 && !ws; k++) { await wait(1500); try { const pid = sh('adb shell pidof de.bioniksoftware.mbyou'); sh(`adb forward tcp:9222 localabstract:webview_devtools_remote_${pid}`); const l = await (await fetch('http://127.0.0.1:9222/json')).json(); const p = l.find((x) => x.url.startsWith('https://localhost')); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; }); } } catch (e) { ws = null; } }
  if (!ws) throw new Error('WebView nicht erreichbar'); ws.onmessage = (m) => { const j = JSON.parse(m.data); if (pend.has(j.id)) { pend.get(j.id)(j); pend.delete(j.id); } }; };
await connect();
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
// Hörbuch-Datei: zwei Sekunden Ton kodieren und wieder einlesen
ok('Hörbuch-Datei', JSON.stringify(await ev(`(async()=>{const V=Capacitor.Plugins.MBVoice;await V.audioBegin({path:'t.m4a',sampleRate:44100});for(let n=0;n<4;n++){const a=new Int16Array(22050);for(let i=0;i<a.length;i++)a[i]=9000*Math.sin((i+n*22050)*.06);const u=new Uint8Array(a.buffer);let s='';for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode.apply(null,u.subarray(i,i+8192));await V.audioAppend({data:btoa(s)})}const r=await V.audioEnd();return r})()`)));
const mm = sh("adb exec-out run-as de.bioniksoftware.mbyou cat cache/export/t.m4a | head -c 12 | xxd -p"); if (!mm.includes('66747970')) throw new Error('keine gültige m4a: ' + mm);
// Dauerlauf mit langem Buch
const long = Array.from({ length: 60 }, (_, i) => (i % 3 === 0 ? `„Das ist Satz ${i + 1}, hörst du?“, fragte Klara und sah aus dem Fenster.` : i % 3 === 1 ? '„Ja, ich höre dich gut“, antwortete Jonas leise. „Lies ruhig weiter.“' : 'Draußen zog der Abend über die Dächer, und in der Küche roch es nach Lavendel und frischem Brot.'));
st.chapters = [0, 1, 2].map((n) => ({ ...st.chapters[0], title: 'Teil ' + (n + 1), paras: long.map((text) => ({ text, sfx: [], img: null })) }));
await ev(`localStorage.setItem('mbyou.stories', ${JSON.stringify(JSON.stringify([st]))}); localStorage.setItem('mbyou.pos','{}'); localStorage.setItem('mbyou.settings', '{"viewMode":"book","autoMusic":true}'); location.reload(); 1`).catch(() => {}); await wait(4000);
await until("!!document.querySelector('[data-open]') && !document.querySelector('#splash')"); await ev("document.querySelector('[data-open]').click()"); await wait(2500); await ev("document.querySelector('[data-act=read]').click()");
const pos = async () => { const p = JSON.parse((await ev("localStorage.getItem('mbyou.pos')")) || '{}').t || { ci: 0, pi: 0, a: 0 }; return p.ci * 1000 + p.pi + p.a / 1000; };
const app = () => sh('adb shell pidof de.bioniksoftware.mbyou'); const pid0 = app();
const mem = () => { const a = sh("adb shell dumpsys meminfo de.bioniksoftware.mbyou | grep -m1 'TOTAL PSS' || true").match(/PSS:\s+(\d+)/)?.[1] / 1024 | 0; const r = [...sh("adb shell dumpsys meminfo | grep -i 'sandboxed_process\\|webview' | head -4 || true").matchAll(/([\d,]+)K/g)].map((x) => +x[1].replace(/,/g, '') / 1024 | 0)[0] || 0; return `App ${a} MB, Anzeige ${r} MB`; };
for (let k = 0; k < 8; k++) { await wait(30000); console.log(`   ${(k + 1) * 30} s: Stelle ${await pos()}, ${mem()}`); }
if (app() !== pid0) throw new Error('App wurde beendet'); ok('Dauerlauf vier Minuten');
if (!sh('adb shell dumpsys activity services de.bioniksoftware.mbyou').includes('isForeground=true')) throw new Error('Vordergrunddienst fehlt'); ok('Vordergrunddienst aktiv');
const a1 = await pos(); sh('adb shell input keyevent KEYCODE_SLEEP'); await wait(75000); const a2 = await pos(); if (!(a2 > a1)) throw new Error('liest bei ausgeschaltetem Bildschirm nicht weiter'); ok('Bildschirm aus, liest weiter', `${a1} → ${a2}`); sh('adb shell input keyevent KEYCODE_WAKEUP'); sh('adb shell wm dismiss-keyguard'); await wait(3000);
const b1 = await pos(); ws.send(JSON.stringify({ id: ++id, method: 'Page.crash' })); await wait(9000); if (!app()) throw new Error('App nach Anzeige-Absturz weg'); await connect(); await until("!!document.querySelector('#spk')", 60); await wait(20000); const b2 = await pos(); ok('Anzeige-Absturz überstanden, liest weiter', `${b1} → ${b2}`); if (b2 < b1) throw new Error('Lesestelle verloren');
ws.close(); console.log('ALLES BESTANDEN'); process.exit(0);
