# Prüfstand: dasselbe Modell wie auf dem Handy, als kleiner lokaler Dienst für tools/ki-test.mjs
import json, sys, time, threading
from http.server import BaseHTTPRequestHandler, HTTPServer
import litert_lm as L
import os; os.makedirs('/tmp/ki-cache', exist_ok=True)
E = L.Engine(sys.argv[1], backend=L.Backend.CPU(), max_num_tokens=16384, cache_dir='/tmp/ki-cache')
E.__enter__()
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_POST(self):
        q = json.loads(self.rfile.read(int(self.headers['content-length']))); t0 = time.time(); out = ''; first = None; n = 0
        try:
            with E.create_conversation(system_message=q['system'], sampler_config=L.SamplerConfig(top_k=64, top_p=0.95, temperature=q['temperature'])) as c:
                for m in c.send_message_async(q['user'], max_output_tokens=q['maxTokens']):
                    first = first or time.time(); n += 1
                    out += ''.join(p.get('text', '') for p in m.get('content', []) if p.get('type') == 'text') if isinstance(m, dict) else str(m)
            r = {'text': out, 'first': round((first or t0) - t0, 1), 'secs': round(time.time() - t0, 1), 'n': n}
        except Exception as e: r = {'error': repr(e)}
        b = json.dumps(r).encode(); self.send_response(200); self.end_headers(); self.wfile.write(b)
print('bereit', flush=True); HTTPServer(('127.0.0.1', 8777), H).serve_forever()
