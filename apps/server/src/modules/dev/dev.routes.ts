import { Router } from "express";

// Development-only test page so the backend can be exercised before the React app exists.
// Not mounted in production.
export const devRouter = Router();

const page = `<!doctype html>
<meta charset="utf-8"><title>Scheduler dev tools</title>
<body style="font-family:system-ui;max-width:760px;margin:24px auto;padding:0 12px">
<h2>Scheduler dev tools</h2>
<p>Logged in as: <b id="me">...</b> (if "not logged in", open <a href="/auth/google">/auth/google</a>)</p>
<fieldset><legend>Schedule a test campaign</legend>
  Recipients <input id="n" type="number" value="3" min="1" max="2000" style="width:70px">
  Start in (sec) <input id="start" type="number" value="60" min="0" style="width:70px">
  Delay between (sec) <input id="delay" type="number" value="5" min="0" style="width:70px">
  Hourly limit <input id="limit" type="number" value="100" min="1" style="width:70px">
  <button onclick="schedule()">Schedule</button>
</fieldset>
<p>
  <button onclick="show('/api/senders')">Senders</button>
  <button onclick="show('/api/emails/counts')">Counts</button>
  <button onclick="show('/api/emails?status=scheduled&pageSize=50')">Scheduled</button>
  <button onclick="show('/api/emails?status=sent&pageSize=50')">Sent</button>
  | Slack: <a href="/integrations/slack/install"><button>Connect</button></a>
  <button onclick="show('/api/integrations/slack')">Status</button>
  <button onclick="call('/api/integrations/slack/test','POST')">Send test</button>
  <button onclick="call('/api/integrations/slack','DELETE')">Disconnect</button>
</p>
<p><input id="q" placeholder="search text (subject, body, recipient)" style="width:300px">
  <button onclick="show('/api/search?q=' + encodeURIComponent(document.getElementById('q').value))">Search</button></p>
<pre id="out" style="background:#111;color:#0f0;padding:12px;white-space:pre-wrap;min-height:200px"></pre>
<script>
const out = document.getElementById('out');
async function show(url){ const r = await fetch(url); out.textContent = r.status + '\\n' + JSON.stringify(await r.json(), null, 2); }
async function call(url, method){ const r = await fetch(url, {method}); out.textContent = r.status + '\\n' + (r.status === 204 ? '(done)' : JSON.stringify(await r.json(), null, 2)); }
async function schedule(){
  const senders = await (await fetch('/api/senders')).json();
  if(!Array.isArray(senders) || !senders.length){ out.textContent = 'No senders: ' + JSON.stringify(senders); return; }
  const n = +document.getElementById('n').value;
  const recipients = Array.from({length:n}, (_, i) => 'lead' + (i+1) + '@example.com');
  const body = { senderId: senders[0].id, subject: 'Test ' + new Date().toLocaleTimeString(), bodyHtml: '<p>Hello from the scheduler</p>',
    recipients, startAt: new Date(Date.now() + (+document.getElementById('start').value)*1000).toISOString(),
    delaySeconds: +document.getElementById('delay').value, hourlyLimit: +document.getElementById('limit').value };
  const r = await fetch('/api/campaigns', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body)});
  out.textContent = r.status + '\\n' + JSON.stringify(await r.json(), null, 2);
}
fetch('/api/me').then(r => r.json()).then(u => document.getElementById('me').textContent = u.email || 'not logged in');
</script></body>`;

devRouter.get("/dev", (_req, res) => {
  res.type("html").send(page);
});
