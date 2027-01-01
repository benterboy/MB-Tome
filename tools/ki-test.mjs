// Lässt das Handy-Modell mit den echten App-Aufträgen ein kurzes Buch schreiben und danach ändern („Der Besen kann nicht sprechen“).
import { request } from 'node:http';
import { setLocalAI, aiPlan, aiChapter, aiRevisePlan, aiReviseChapter, applyEdits } from '../www/js/ai.js';
const post = (o) => new Promise((res, rej) => { const r = request({ host: '127.0.0.1', port: 8777, method: 'POST' }, (x) => { let t = ''; x.setEncoding('utf8'); x.on('data', (d) => (t += d)); x.on('end', () => res(JSON.parse(t))); }); r.on('error', rej); r.end(JSON.stringify(o)); });
let tag = ''; setLocalAI(async ({ system, user, maxTokens, temperature }) => { const r = await post({ system, user, maxTokens, temperature }); if (r.error) throw new Error(r.error); console.log(`   [${tag}] Auftrag ${user.length} Zeichen → ${r.text.length} Zeichen in ${r.secs} s (erste Antwort ${r.first} s, ${(r.n / Math.max(.1, r.secs - r.first)).toFixed(1)} Stücke/s)`); if (/@@|^\s*[{`]/.test(r.text)) console.log('      roh: ' + r.text.slice(0, 700).replace(/\n/g, ' ⏎ ')); return r.text; });
const cfg = { provider: 'local', models: { local: 'test' }, _onStatus: (t) => console.log('   Hinweis:', t) };
const show = (s) => s.chapters.forEach((c, i) => { console.log(`\n### ${i + 1}. ${c.title}`); c.paras.forEach((p, k) => console.log(`[${k + 1}] ${p.text}`)); });
const inp = { hero: { name: 'Bibi', gender: 'f', place: 'Harz', age: '12' }, idea: 'Die junge Hexe Bibi findet einen magischen Besen, der sprechen kann. Er verrät ihr den Weg zu einem verlorenen Wunschstein.', genres: ['fantasy', 'kids'], style: 'classic', length: 'short', pov: 'er' };
tag = 'Plan'; const plan = await aiPlan(cfg, inp); console.log(JSON.stringify(plan, null, 1).slice(0, 5000));
const s = { title: plan.title, plan, chapters: [], hero: inp.hero };
for (let i = 0; i < 2; i++) { tag = 'Kapitel ' + (i + 1); s.chapters.push(await aiChapter(cfg, plan, i, s.chapters[i - 1]?.paras.map((p) => p.text).join('\n\n') || '')); } show(s);
console.log('\n================ ÄNDERUNG ================'); const wish = 'Der magische Besen kann nicht sprechen.'; tag = 'Änderungsplan';
const job = { wish, ...(await aiRevisePlan(cfg, s, wish)) }; console.log(JSON.stringify({ u: job.understood, r: job.rules, t: job.todo }, null, 1));
for (let i = 0; i < 2; i++) { tag = 'Ändern ' + (i + 1); const e = await aiReviseChapter(cfg, s, job, i); console.log('   geändert:', applyEdits(s.chapters[i], e)); } show(s); console.log('offen', JSON.stringify(job.open || [])); console.log('FERTIG');
