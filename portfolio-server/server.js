'use strict';
/*
  Portfolio server: serves the site and keeps its content + view counts in Postgres (Neon).
  Environment variables (set them in Railway, never in the code):
    DATABASE_URL    Neon connection string
    ADMIN_EMAIL     admin login email
    ADMIN_PASSWORD  admin login password
    SESSION_SECRET  long random text used to sign admin sessions
*/
const express = require('express');
const compression = require('compression');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const RESET = ':root{color-scheme:light;box-sizing:border-box;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}html{scroll-padding-top:env(safe-area-inset-top,0px)}body{margin:0;padding:0;font:14px -apple-system,BlinkMacSystemFont,sans-serif;background:#fff;color:#000}img{max-width:100%}[hidden]:not([hidden=until-found i]){display:none!important}';
const escHtml = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dayStr = off => { const d = new Date(); d.setUTCDate(d.getUTCDate() + off); return d.toISOString().slice(0, 10); };
const sha = x => crypto.createHash('sha256').update(String(x)).digest();
const same = (a, b) => crypto.timingSafeEqual(sha(a), sha(b));

function validCfg(c) {
  return !!c && typeof c === 'object' && !Array.isArray(c) &&
    typeof c.name === 'string' && c.name.trim() &&
    Array.isArray(c.work) && c.work.length > 0 && c.work.length <= 40 &&
    Array.isArray(c.steps) && Array.isArray(c.socials) && Array.isArray(c.experience) &&
    Array.isArray(c.stats) && Array.isArray(c.worldNames) && c.worldNames.length === 5;
}

function createApp({ pool, env = process.env, templatePath = path.join(__dirname, 'index.html') }) {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  const TEMPLATE = fs.readFileSync(templatePath, 'utf8');
  const EMAIL = (env.ADMIN_EMAIL || '').trim().toLowerCase();
  const PASS = env.ADMIN_PASSWORD || '';
  let SECRET = env.SESSION_SECRET;
  if (!SECRET) { SECRET = crypto.randomBytes(32).toString('hex'); console.warn('SESSION_SECRET is not set: admin sessions will reset on every restart.'); }
  if (!EMAIL || !PASS) console.warn('ADMIN_EMAIL / ADMIN_PASSWORD are not set: admin login is disabled.');

  /* ---- database ---- */
  let cfg = null, html = null, loaded = false, loading = null;
  async function ensure() {
    if (loaded) return true;
    if (!loading) loading = (async () => {
      try {
        await pool.query('create table if not exists site_config (id int primary key, data jsonb not null, updated_at timestamptz not null default now())');
        await pool.query('create table if not exists views (day text primary key, total int not null default 0, uniq int not null default 0)');
        const r = await pool.query('select data from site_config where id = 1');
        cfg = r.rows[0] ? r.rows[0].data : null;
        html = null; loaded = true;
      } catch (e) { console.error('database:', e.message); }
      loading = null;
    })();
    await loading;
    return loaded;
  }
  async function saveCfg(c) {
    const json = JSON.stringify(c);
    const u = await pool.query('update site_config set data = $1::jsonb, updated_at = now() where id = 1', [json]);
    if (!u.rowCount) {
      await pool.query('insert into site_config (id, data) values (1, $1::jsonb) on conflict (id) do nothing', [json]);
      await pool.query('update site_config set data = $1::jsonb, updated_at = now() where id = 1', [json]);
    }
    cfg = c; html = null;
  }

  /* ---- page ---- */
  function page() {
    if (html) return html;
    let src = TEMPLATE;
    if (cfg) {
      const json = JSON.stringify(cfg).replace(/</g, '\\u003c');
      src = src.replace(/(<script type="application\/json" id="cfg">)[\s\S]*?(<\/script>)/, (m, a, b) => a + json + b);
      src = src.replace(/^\s*<title>[\s\S]*?<\/title>/, () => '<title>' + escHtml(cfg.name) + ' Worlds</title>');
    }
    const out = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="hv-api" content="1"><style>' + RESET + '</style></head><body>\n' + src + '\n</body></html>';
    if (loaded) html = out;
    return out;
  }

  /* ---- auth ---- */
  const b64 = s => Buffer.from(s).toString('base64url');
  const sign = b => crypto.createHmac('sha256', SECRET).update(b).digest('base64url');
  function makeToken() { const b = b64(JSON.stringify({ exp: Date.now() + 12 * 3600e3 })); return b + '.' + sign(b); }
  function okToken(t) {
    if (typeof t !== 'string') return false;
    const [b, s] = t.split('.');
    if (!b || !s) return false;
    const e = sign(b);
    if (e.length !== s.length || !crypto.timingSafeEqual(Buffer.from(e), Buffer.from(s))) return false;
    try { return JSON.parse(Buffer.from(b, 'base64url').toString()).exp > Date.now(); } catch (x) { return false; }
  }
  const auth = (req, res, next) => {
    const h = req.headers.authorization || '';
    if (h.startsWith('Bearer ') && okToken(h.slice(7))) return next();
    res.status(401).json({ error: 'unauthorized' });
  };
  const fails = new Map(), hits = new Map();
  setInterval(() => { const n = Date.now(); for (const [k, v] of fails) if (v.until < n && !v.n) fails.delete(k); hits.clear(); }, 60e3).unref();

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });
  app.use(compression());

  app.get(['/', '/index.html'], async (req, res) => {
    await ensure();
    res.setHeader('Cache-Control', 'no-cache');
    res.type('html').send(page());
  });
  app.get('/favicon.ico', (req, res) => res.status(204).end());
  app.get('/healthz', (req, res) => res.json({ ok: true, db: loaded }));

  const json = express.json({ limit: '12mb' });

  app.post('/api/login', json, (req, res) => {
    if (!EMAIL || !PASS) return res.status(503).json({ error: 'login disabled' });
    const ip = req.ip, f = fails.get(ip) || { n: 0, until: 0 };
    if (f.until > Date.now()) return res.status(429).json({ error: 'locked' });
    const b = req.body || {};
    const a = same(String(b.email || '').trim().toLowerCase(), EMAIL), p = same(b.password || '', PASS);
    if (a && p) { fails.delete(ip); return res.json({ token: makeToken() }); }
    f.n++; if (f.n >= 5) { f.until = Date.now() + 15 * 60e3; f.n = 0; }
    fails.set(ip, f);
    res.status(401).json({ error: 'invalid' });
  });
  app.get('/api/me', auth, (req, res) => res.json({ ok: true }));

  app.put('/api/config', auth, json, async (req, res) => {
    if (!validCfg(req.body)) return res.status(400).json({ error: 'invalid config' });
    if (!(await ensure())) return res.status(503).json({ error: 'database unavailable' });
    try { await saveCfg(req.body); res.json({ ok: true }); }
    catch (e) { console.error('save:', e.message); res.status(500).json({ error: 'save failed' }); }
  });

  app.post('/api/view', json, async (req, res) => {
    const ip = req.ip, n = (hits.get(ip) || 0) + 1; hits.set(ip, n);
    if (n > 30) return res.status(429).end();
    res.status(204).end();
    try {
      if (!(await ensure())) return;
      const day = dayStr(0), u = req.body && req.body.u ? 1 : 0;
      const up = async () => (await pool.query('update views set total = total + 1, uniq = uniq + $2 where day = $1', [day, u])).rowCount;
      if (!(await up())) { await pool.query('insert into views (day, total, uniq) values ($1, 0, 0) on conflict (day) do nothing', [day]); await up(); }
    } catch (e) { console.error('view:', e.message); }
  });

  app.get('/api/stats', auth, async (req, res) => {
    if (!(await ensure())) return res.status(503).json({ error: 'database unavailable' });
    try {
      const t = (await pool.query('select coalesce(sum(total), 0) as t, coalesce(sum(uniq), 0) as u from views')).rows[0];
      const rows = (await pool.query('select day, total from views where day >= $1', [dayStr(-6)])).rows;
      const m = {}; rows.forEach(r => { m[r.day] = Number(r.total); });
      res.json({ total: Number(t.t), unique: Number(t.u), days: [0, 1, 2, 3, 4, 5, 6].map(i => { const d = dayStr(i - 6); return { d, n: m[d] || 0 }; }) });
    } catch (e) { console.error('stats:', e.message); res.status(500).json({ error: 'failed' }); }
  });

  app.use('/api', (req, res) => res.status(404).json({ error: 'not found' }));
  app.use((req, res) => res.status(404).type('text').send('Not found'));
  app.use((err, req, res, next) => {
    if (err && err.type === 'entity.too.large') return res.status(413).json({ error: 'too large' });
    if (err && err.type === 'entity.parse.failed') return res.status(400).json({ error: 'bad json' });
    console.error(err); res.status(500).json({ error: 'server error' });
  });

  app.ensure = ensure;
  return app;
}

module.exports = { createApp };

if (require.main === module) {
  const { Pool } = require('pg');
  const url = process.env.DATABASE_URL;
  if (!url) { console.error('DATABASE_URL is missing. Add it in Railway > Variables.'); process.exit(1); }
  const pool = new Pool({
    connectionString: url,
    ssl: /sslmode=/.test(url) || !/neon\.tech/.test(url) ? undefined : { rejectUnauthorized: true },
    max: 5, connectionTimeoutMillis: 15000, idleTimeoutMillis: 30000
  });
  pool.on('error', e => console.error('pool:', e.message));
  const app = createApp({ pool });
  const port = process.env.PORT || 3000;
  app.listen(port, '0.0.0.0', () => { console.log('Portfolio running on port ' + port); app.ensure(); });
}
