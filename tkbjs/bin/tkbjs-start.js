#!/usr/bin/env node
'use strict';
// Accepts: npm start tkbjs | npm start | npm run tkbjs | npx tkbjs

const http    = require('http');
const path    = require('path');
const fs      = require('fs');
const url     = require('url');
const { execSync, spawn } = require('child_process');

const c = {
  cyan:  s => `\x1b[36m${s}\x1b[0m`,
  green: s => `\x1b[32m${s}\x1b[0m`,
  red:   s => `\x1b[31m${s}\x1b[0m`,
  white: s => `\x1b[97m${s}\x1b[0m`,
  dim:   s => `\x1b[2m${s}\x1b[0m`,
  bold:  s => `\x1b[1m${s}\x1b[0m`,
};

function spinner(text) {
  const frames = ['⠋','⠙','⠹','⠸','⠼','⠴','⠦','⠧','⠇','⠏'];
  let i = 0;
  process.stdout.write(`\r${c.cyan(frames[0])} ${text}`);
  const iv = setInterval(() => process.stdout.write(`\r${c.cyan(frames[i++%frames.length])} ${text}`), 80);
  return {
    succeed: m => { clearInterval(iv); process.stdout.write(`\r${c.green('✔')} ${m}\n`); },
    fail:    m => { clearInterval(iv); process.stdout.write(`\r${c.red('✖')} ${m}\n`); },
  };
}

const PORT      = parseInt(process.env.PORT) || 3000;
const cwd       = process.cwd();
const publicDir = path.join(cwd, 'public');
const srcEntry  = path.join(cwd, 'src', 'index.js');

const MIME = {
  '.html':'text/html; charset=utf-8', '.css':'text/css',
  '.js':'application/javascript', '.json':'application/json',
  '.png':'image/png', '.jpg':'image/jpeg', '.svg':'image/svg+xml', '.ico':'image/x-icon',
};

function banner(port) {
  console.clear();
  console.log(c.cyan(`
  ████████╗██╗  ██╗██████╗      ██╗███████╗
     ██╔══╝██║ ██╔╝██╔══██╗     ██║██╔════╝
     ██║   █████╔╝ ██████╔╝     ██║███████╗
     ██║   ██╔═██╗ ██╔══██╗██   ██║╚════██║
     ██║   ██║  ██╗██████╔╝╚█████╔╝███████║
     ╚═╝   ╚═╝  ╚═╝╚═════╝  ╚════╝ ╚══════╝`));
  console.log('');
  console.log('  ╭──────────────────────────────────────────╮');
  console.log(`  │  ${c.green(c.bold('✔  Server running!'))}                    │`);
  console.log(`  │                                          │`);
  console.log(`  │  ${c.white('Local:')}   ${c.cyan(`http://localhost:${port}`)}        │`);
  console.log(`  │  ${c.white('Network:')} ${c.cyan(`http://0.0.0.0:${port}`)}          │`);
  console.log(`  │                                          │`);
  console.log(`  │  ${c.dim('Press Ctrl+C to stop')}                   │`);
  console.log('  ╰──────────────────────────────────────────╯\n');
}

function openBrowser(targetUrl) {
  try {
    const p = process.platform;
    if (p === 'win32') spawn('cmd',['/c','start','',targetUrl],{detached:true,stdio:'ignore'});
    else if (p === 'darwin') spawn('open',[targetUrl],{detached:true,stdio:'ignore'});
    else {
      for (const o of ['xdg-open','sensible-browser','gnome-open']) {
        try { execSync(`which ${o}`,{stdio:'ignore'}); spawn(o,[targetUrl],{detached:true,stdio:'ignore'}); break; } catch(_){}
      }
    }
  } catch(_){}
}

function detectProjectName() {
  try { return JSON.parse(fs.readFileSync(path.join(cwd,'package.json'),'utf8')).name || path.basename(cwd); } catch(_){ return path.basename(cwd); }
}

function welcomePage(name, port) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/><title>${name}</title>
<style>
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;900&display=swap');
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
:root{--bg:#04040f;--surface:#0d0d1f;--border:rgba(255,255,255,0.07);--p1:#6366f1;--p2:#8b5cf6;--p3:#06b6d4;--text:#e2e8f0;--muted:#64748b}
html{scroll-behavior:smooth}body{font-family:'Inter',system-ui,sans-serif;background:var(--bg);color:var(--text);min-height:100vh;overflow-x:hidden}
#stars-canvas{position:fixed;inset:0;z-index:0;pointer-events:none}
.orb{position:fixed;border-radius:50%;filter:blur(120px);pointer-events:none;z-index:0}
.orb-1{width:700px;height:700px;background:rgba(99,102,241,.18);top:-200px;left:-200px;animation:orb1 14s ease-in-out infinite}
.orb-2{width:500px;height:500px;background:rgba(6,182,212,.14);bottom:-100px;right:-100px;animation:orb2 18s ease-in-out infinite}
@keyframes orb1{0%,100%{transform:translate(0,0)}50%{transform:translate(60px,40px)}}
@keyframes orb2{0%,100%{transform:translate(0,0)}50%{transform:translate(-50px,-30px)}}
.container{max-width:1100px;margin:0 auto;padding:0 2rem;position:relative;z-index:1}
nav{position:fixed;top:0;width:100%;z-index:100;background:rgba(4,4,15,.75);backdrop-filter:blur(16px);border-bottom:1px solid var(--border)}
.nav-inner{max-width:1100px;margin:0 auto;padding:1.1rem 2rem;display:flex;align-items:center;justify-content:space-between}
.nav-logo{font-size:1.2rem;font-weight:900;background:linear-gradient(90deg,var(--p1),var(--p3));-webkit-background-clip:text;-webkit-text-fill-color:transparent}
.nav-links{display:flex;gap:2rem;list-style:none}.nav-links a{color:var(--muted);text-decoration:none;font-size:.9rem;font-weight:500;transition:color .2s}.nav-links a:hover{color:var(--text)}
.nav-badge{font-size:.75rem;font-weight:700;padding:.3rem .9rem;border-radius:100px;background:rgba(99,102,241,.15);border:1px solid rgba(99,102,241,.35);color:#a5b4fc}
.hero{min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:6rem 2rem 4rem;position:relative;z-index:1}
.hero-tag{display:inline-flex;align-items:center;gap:.5rem;font-size:.8rem;font-weight:600;letter-spacing:.8px;text-transform:uppercase;color:#a5b4fc;border:1px solid rgba(99,102,241,.3);background:rgba(99,102,241,.08);padding:.4rem 1.1rem;border-radius:100px;margin-bottom:2.5rem;animation:fadeDown .8s ease both}
.hero-tag span{width:6px;height:6px;border-radius:50%;background:#6366f1;animation:pulse 2s infinite;display:inline-block}
.hero h1{font-size:clamp(2.8rem,7vw,6rem);font-weight:900;line-height:1.05;letter-spacing:-2px;margin-bottom:1.5rem;animation:fadeUp .8s .1s ease both}
.grad{background:linear-gradient(135deg,#6366f1 0%,#8b5cf6 40%,#06b6d4 80%,#f59e0b 100%);-webkit-background-clip:text;-webkit-text-fill-color:transparent;background-clip:text}
.hero p{font-size:clamp(1rem,2.5vw,1.25rem);color:var(--muted);max-width:640px;line-height:1.7;margin-bottom:3rem;animation:fadeUp .8s .2s ease both}
.hero-ctas{display:flex;gap:1rem;flex-wrap:wrap;justify-content:center;animation:fadeUp .8s .3s ease both}
.btn{display:inline-flex;align-items:center;gap:.5rem;padding:.85rem 2rem;border-radius:12px;font-weight:600;font-size:.95rem;cursor:pointer;text-decoration:none;border:none;transition:all .25s}
.btn-primary{background:linear-gradient(135deg,var(--p1),var(--p2));color:#fff;box-shadow:0 0 30px rgba(99,102,241,.35)}.btn-primary:hover{transform:translateY(-2px);box-shadow:0 0 50px rgba(99,102,241,.5)}
.btn-ghost{background:rgba(255,255,255,.05);color:var(--text);border:1px solid var(--border)}.btn-ghost:hover{background:rgba(255,255,255,.09);transform:translateY(-2px)}
.scroll-hint{position:absolute;bottom:2.5rem;left:50%;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:.5rem;color:var(--muted);font-size:.75rem;animation:fadeIn 1s 1.2s ease both;opacity:0}
.scroll-line{width:1px;height:40px;background:linear-gradient(to bottom,var(--p1),transparent);animation:scrollPulse 2s infinite}
.stats-row{display:flex;gap:2rem;justify-content:center;flex-wrap:wrap;margin:0 0 6rem;position:relative;z-index:1}
.stat{text-align:center;padding:1.5rem 2.5rem;background:var(--surface);border:1px solid var(--border);border-radius:16px}
.stat-num{font-size:2rem;font-weight:900;background:linear-gradient(135deg,var(--p1),var(--p3));-webkit-background-clip:text;-webkit-text-fill-color:transparent}
.stat-label{font-size:.8rem;color:var(--muted);margin-top:.25rem}
.section{padding:6rem 0;position:relative;z-index:1}
.section-label{text-align:center;font-size:.75rem;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:var(--p1);margin-bottom:1rem}
.section-title{text-align:center;font-size:clamp(1.8rem,4vw,2.8rem);font-weight:900;letter-spacing:-1px;margin-bottom:1rem}
.section-sub{text-align:center;color:var(--muted);max-width:560px;margin:0 auto 4rem;line-height:1.7}
.features-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:1.5rem}
.feature-card{background:var(--surface);border:1px solid var(--border);border-radius:20px;padding:2rem;transition:transform .3s,border-color .3s,box-shadow .3s}
.feature-card:hover{transform:translateY(-6px);border-color:rgba(99,102,241,.4);box-shadow:0 20px 60px rgba(0,0,0,.4)}
.feature-icon{width:52px;height:52px;border-radius:14px;margin-bottom:1.5rem;display:flex;align-items:center;justify-content:center;font-size:1.5rem}
.feature-card h3{font-size:1.1rem;font-weight:700;margin-bottom:.75rem}.feature-card p{color:var(--muted);font-size:.9rem;line-height:1.6}
.commands-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:1rem}
.cmd-card{background:var(--surface);border:1px solid var(--border);border-radius:16px;overflow:hidden}
.cmd-header{padding:.75rem 1.25rem;border-bottom:1px solid var(--border);display:flex;align-items:center;gap:.5rem;background:rgba(255,255,255,.02)}
.cmd-dot{width:10px;height:10px;border-radius:50%}.cmd-title{font-size:.75rem;font-weight:600;color:var(--muted);margin-left:.5rem}
.cmd-body{padding:1.25rem}.cmd-line{display:flex;align-items:baseline;gap:.75rem;margin-bottom:.6rem}.cmd-line:last-child{margin-bottom:0}
.cmd-prompt{color:var(--p1);font-family:monospace;font-size:.85rem}.cmd-text{color:#a5b4fc;font-family:monospace;font-size:.85rem}.cmd-comment{color:var(--muted);font-family:monospace;font-size:.8rem}
.cta-section{margin:4rem 0;padding:5rem 2rem;text-align:center;background:radial-gradient(ellipse at center,rgba(99,102,241,.1) 0%,transparent 70%);border:1px solid var(--border);border-radius:32px;position:relative;z-index:1}
.cta-section h2{font-size:clamp(1.8rem,4vw,2.5rem);font-weight:900;margin-bottom:1rem;letter-spacing:-1px}
.cta-section p{color:var(--muted);margin-bottom:2.5rem;font-size:1.05rem}
code{color:#a5b4fc;background:rgba(99,102,241,.1);padding:.2rem .5rem;border-radius:6px}
footer{border-top:1px solid var(--border);padding:2.5rem 0;text-align:center;color:var(--muted);font-size:.85rem;position:relative;z-index:1}
footer strong{color:var(--p1)}
@keyframes fadeUp{from{opacity:0;transform:translateY(24px)}to{opacity:1;transform:translateY(0)}}
@keyframes fadeDown{from{opacity:0;transform:translateY(-16px)}to{opacity:1;transform:translateY(0)}}
@keyframes fadeIn{from{opacity:0}to{opacity:1}}
@keyframes pulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.5;transform:scale(.7)}}
@keyframes scrollPulse{0%,100%{opacity:1}50%{opacity:.3}}
.reveal{opacity:0;transform:translateY(30px);transition:opacity .6s ease,transform .6s ease}.reveal.visible{opacity:1;transform:translateY(0)}
</style></head><body>
<canvas id="stars-canvas"></canvas>
<div class="orb orb-1"></div><div class="orb orb-2"></div>
<nav><div class="nav-inner">
  <span class="nav-logo">⚡ ${name}</span>
  <ul class="nav-links"><li><a href="#features">Features</a></li><li><a href="#commands">Commands</a></li></ul>
  <span class="nav-badge">Tkbjs v1.0</span>
</div></nav>
<section class="hero">
  <div class="hero-tag"><span></span> Tkbjs Framework &bull; localhost:${port}</div>
  <h1>Welcome to your<br/><span class="grad">Digital World</span></h1>
  <p>Your full-stack development environment is live. Databases, backends, and security are all one command away.</p>
  <div class="hero-ctas">
    <a href="#features" class="btn btn-primary">🚀 Explore Features</a>
    <a href="#commands" class="btn btn-ghost">📦 View Commands</a>
  </div>
  <div class="scroll-hint"><div class="scroll-line"></div>scroll</div>
</section>
<div class="container">
  <div class="stats-row reveal">
    <div class="stat"><div class="stat-num">1</div><div class="stat-label">Command to scaffold</div></div>
    <div class="stat"><div class="stat-num">5</div><div class="stat-label">Database options</div></div>
    <div class="stat"><div class="stat-num">3</div><div class="stat-label">Backend frameworks</div></div>
    <div class="stat"><div class="stat-num">12</div><div class="stat-label">Security layers</div></div>
  </div>
</div>
<section class="section" id="features"><div class="container">
  <div class="section-label">Why Tkbjs</div>
  <h2 class="section-title">Everything you need.<br/>Nothing you don't.</h2>
  <p class="section-sub">A carefully designed CLI that handles the boring parts so you can focus on building.</p>
  <div class="features-grid" id="features-grid"></div>
</div></section>
<section class="section" id="commands"><div class="container">
  <div class="section-label">CLI Commands</div>
  <h2 class="section-title">One command.<br/>Infinite possibilities.</h2>
  <p class="section-sub">Every part of your stack installed and configured in seconds.</p>
  <div class="commands-grid reveal">
    <div class="cmd-card"><div class="cmd-header"><div class="cmd-dot" style="background:#ef4444"></div><div class="cmd-dot" style="background:#f59e0b"></div><div class="cmd-dot" style="background:#22c55e"></div><span class="cmd-title">Create Project</span></div><div class="cmd-body">
      <div class="cmd-line"><span class="cmd-prompt">$</span><span class="cmd-text">npx create-bootstrap myapp tkbjs</span></div>
      <div class="cmd-line"><span class="cmd-prompt">$</span><span class="cmd-text">npx create-tailwind myapp tkbjs</span></div>
    </div></div>
    <div class="cmd-card"><div class="cmd-header"><div class="cmd-dot" style="background:#ef4444"></div><div class="cmd-dot" style="background:#f59e0b"></div><div class="cmd-dot" style="background:#22c55e"></div><span class="cmd-title">Start Server</span></div><div class="cmd-body">
      <div class="cmd-line"><span class="cmd-prompt">$</span><span class="cmd-text">npm start tkbjs</span></div>
      <div class="cmd-line"><span class="cmd-comment"># Opens browser automatically</span></div>
    </div></div>
    <div class="cmd-card"><div class="cmd-header"><div class="cmd-dot" style="background:#ef4444"></div><div class="cmd-dot" style="background:#f59e0b"></div><div class="cmd-dot" style="background:#22c55e"></div><span class="cmd-title">Add Security</span></div><div class="cmd-body">
      <div class="cmd-line"><span class="cmd-prompt">$</span><span class="cmd-text">npx add-security</span></div>
      <div class="cmd-line"><span class="cmd-comment"># 12 layers auto-configured</span></div>
    </div></div>
    <div class="cmd-card"><div class="cmd-header"><div class="cmd-dot" style="background:#ef4444"></div><div class="cmd-dot" style="background:#f59e0b"></div><div class="cmd-dot" style="background:#22c55e"></div><span class="cmd-title">Add Database</span></div><div class="cmd-body">
      <div class="cmd-line"><span class="cmd-prompt">$</span><span class="cmd-text">npx add-mongoose</span><span class="cmd-comment"> # MongoDB</span></div>
      <div class="cmd-line"><span class="cmd-prompt">$</span><span class="cmd-text">npx add-mysql</span><span class="cmd-comment">    # MySQL</span></div>
      <div class="cmd-line"><span class="cmd-prompt">$</span><span class="cmd-text">npx add-mariadb</span><span class="cmd-comment">  # MariaDB</span></div>
      <div class="cmd-line"><span class="cmd-prompt">$</span><span class="cmd-text">npx add-postgresql</span><span class="cmd-comment"># PostgreSQL</span></div>
      <div class="cmd-line"><span class="cmd-prompt">$</span><span class="cmd-text">npx add-sqlite</span><span class="cmd-comment">   # SQLite</span></div>
    </div></div>
    <div class="cmd-card"><div class="cmd-header"><div class="cmd-dot" style="background:#ef4444"></div><div class="cmd-dot" style="background:#f59e0b"></div><div class="cmd-dot" style="background:#22c55e"></div><span class="cmd-title">Add Backend</span></div><div class="cmd-body">
      <div class="cmd-line"><span class="cmd-prompt">$</span><span class="cmd-text">npx add-express</span><span class="cmd-comment"> # Node.js</span></div>
      <div class="cmd-line"><span class="cmd-prompt">$</span><span class="cmd-text">npx add-django</span><span class="cmd-comment">  # Python</span></div>
      <div class="cmd-line"><span class="cmd-prompt">$</span><span class="cmd-text">npx add-flask</span><span class="cmd-comment">   # Flask</span></div>
    </div></div>
  </div>
</div></section>
<div class="container" id="start"><div class="cta-section reveal">
  <h2>Your world starts <span class="grad">right here.</span></h2>
  <p>Replace this page by editing <code>public/index.html</code></p>
  <div class="hero-ctas" style="justify-content:center"><a href="#features" class="btn btn-primary">✨ Start Building</a></div>
</div></div>
<footer><div class="container"><p>Running on <strong>localhost:${port}</strong> &bull; Powered by <strong>Tkbjs v1.0.0</strong></p></div></footer>
<script>
const canvas=document.getElementById('stars-canvas'),ctx=canvas.getContext('2d');let stars=[];
function resize(){canvas.width=window.innerWidth;canvas.height=window.innerHeight}
function initStars(){stars=Array.from({length:200},()=>({x:Math.random()*canvas.width,y:Math.random()*canvas.height,r:Math.random()*1.3+.2,alpha:Math.random(),speed:Math.random()*.4+.1,twinkle:Math.random()*.02+.005,dir:Math.random()>.5?1:-1}))}
function drawStars(){ctx.clearRect(0,0,canvas.width,canvas.height);stars.forEach(s=>{s.alpha+=s.twinkle*s.dir;if(s.alpha>=1||s.alpha<=0)s.dir*=-1;ctx.beginPath();ctx.arc(s.x,s.y,s.r,0,Math.PI*2);ctx.fillStyle='rgba(165,180,252,'+Math.max(0,Math.min(1,s.alpha))+')';ctx.fill();s.y-=s.speed*.04;if(s.y<0){s.y=canvas.height;s.x=Math.random()*canvas.width}});requestAnimationFrame(drawStars)}
window.addEventListener('resize',()=>{resize();initStars()});resize();initStars();drawStars();
const features=[
  {icon:'⚡',color:'#6366f1',bg:'rgba(99,102,241,.12)',title:'Instant Scaffold',desc:'One command generates your full project — HTML, CSS, JS, server, config, git-ready.'},
  {icon:'🔒',color:'#22c55e',bg:'rgba(34,197,94,.12)',title:'12-Layer Security',desc:'Helmet, Rate Limiting, JWT, Bcrypt, XSS, NoSQL injection — all auto-configured.'},
  {icon:'🗄️',color:'#06b6d4',bg:'rgba(6,182,212,.12)',title:'5 Databases',desc:'MongoDB, MySQL, MariaDB, PostgreSQL, SQLite — auto-connect on require.'},
  {icon:'🛠️',color:'#8b5cf6',bg:'rgba(139,92,246,.12)',title:'Any Backend',desc:'Express, Django, Flask — installs deps and scaffolds routes instantly.'},
  {icon:'🎨',color:'#f59e0b',bg:'rgba(245,158,11,.12)',title:'Beautiful Templates',desc:'Bootstrap 5 and Tailwind CSS with responsive navbars and heroes.'},
  {icon:'🚀',color:'#ef4444',bg:'rgba(239,68,68,.12)',title:'npm start tkbjs',desc:'Starts server and auto-opens browser. Hot-reload with nodemon built in.'},
];
const grid=document.getElementById('features-grid');
features.forEach((f,i)=>{const card=document.createElement('div');card.className='feature-card reveal';card.style.transitionDelay=(i*.08)+'s';card.innerHTML='<div class="feature-icon" style="background:'+f.bg+';color:'+f.color+'">'+f.icon+'</div><h3>'+f.title+'</h3><p>'+f.desc+'</p>';grid.appendChild(card)});
const obs=new IntersectionObserver(e=>e.forEach(x=>{if(x.isIntersecting)x.target.classList.add('visible')}),{threshold:.12});
document.querySelectorAll('.reveal').forEach(el=>obs.observe(el));
</script></body></html>`;
}

function serveStatic(req, res) {
  const parsed = url.parse(req.url);
  let filePath = path.join(publicDir, parsed.pathname === '/' ? 'index.html' : parsed.pathname);
  if (!fs.existsSync(filePath)) filePath = path.join(publicDir, 'index.html');
  const ext  = path.extname(filePath).toLowerCase();
  const mime = MIME[ext] || 'application/octet-stream';
  if (!fs.existsSync(filePath)) { res.writeHead(404); res.end('Not found'); return; }
  res.writeHead(200, { 'Content-Type': mime });
  fs.createReadStream(filePath).pipe(res);
}

function detectProjectName() {
  try { return JSON.parse(fs.readFileSync(path.join(cwd,'package.json'),'utf8')).name || path.basename(cwd); } catch(_){ return path.basename(cwd); }
}

async function main() {
  const projectName = detectProjectName();
  const spin = spinner('Starting Tkbjs server...');

  if (fs.existsSync(srcEntry)) {
    spin.succeed(c.green('Detected Express project — starting src/index.js'));
    const nodemonBin = path.join(cwd, 'node_modules', '.bin', 'nodemon');
    const runner = fs.existsSync(nodemonBin) ? nodemonBin : 'node';
    const child = spawn(runner, [srcEntry], { cwd, env: { ...process.env, PORT: PORT.toString(), FORCE_COLOR: '1' }, stdio: 'inherit' });
    child.on('error', err => console.error(c.red('\n  ✖  Failed to start:'), err.message));
    setTimeout(() => { banner(PORT); setTimeout(() => openBrowser(`http://localhost:${PORT}`), 700); }, 1300);
    process.on('SIGINT',  () => { child.kill(); process.exit(0); });
    process.on('SIGTERM', () => { child.kill(); process.exit(0); });
    return;
  }

  const server = http.createServer((req, res) => {
    if (req.url === '/api/health') { res.writeHead(200,{'Content-Type':'application/json'}); res.end(JSON.stringify({status:'ok',framework:'tkbjs'})); return; }
    const hasIndex = fs.existsSync(path.join(publicDir, 'index.html'));
    if (hasIndex) { serveStatic(req, res); }
    else { res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}); res.end(welcomePage(projectName, PORT)); }
  });

  server.listen(PORT, () => {
    spin.succeed(c.green(`Server started on port ${PORT}`));
    banner(PORT);
    setTimeout(() => openBrowser(`http://localhost:${PORT}`), 400);
  });

  server.on('error', err => {
    if (err.code === 'EADDRINUSE') spin.fail(c.red(`Port ${PORT} is in use. Try: PORT=3001 npm start`));
    else spin.fail(c.red('Server error: ' + err.message));
    process.exit(1);
  });

  process.on('SIGINT',  () => { console.log(c.dim('\n\n  Stopping...')); server.close(() => process.exit(0)); });
  process.on('SIGTERM', () => { server.close(() => process.exit(0)); });
}

main().catch(err => { console.error(c.red('Fatal:'), err.message); process.exit(1); });
