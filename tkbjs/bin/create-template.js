#!/usr/bin/env node
'use strict';
// npx create-bootstrap myapp tkbjs
// npx create-tailwind  myapp tkbjs
// npx create-blank     myapp tkbjs

const path  = require('path');
const fs    = require('fs-extra');
const chalk = require('chalk');
const ora   = require('ora');
const execa = require('execa');
const boxen = require('boxen');

const TEMPLATE_MAP = { 'create-bootstrap':'bootstrap', 'create-tailwind':'tailwind', 'create-blank':'blank' };
const binName  = path.basename(process.argv[1], '.js');
const detected = TEMPLATE_MAP[binName];
const args     = process.argv.slice(2).filter(a => a !== 'tkbjs');
const appName  = args[0];
const template = detected || (args[1] || 'bootstrap').toLowerCase();

function showBanner() {
  console.log(chalk.bold.cyan(`
  ████████╗██╗  ██╗██████╗      ██╗███████╗
     ██╔══╝██║ ██╔╝██╔══██╗     ██║██╔════╝
     ██║   █████╔╝ ██████╔╝     ██║███████╗
     ██║   ██╔═██╗ ██╔══██╗██   ██║╚════██║
     ██║   ██║  ██╗██████╔╝╚█████╔╝███████║
     ╚═╝   ╚═╝  ╚═╝╚═════╝  ╚════╝ ╚══════╝`));
  const label = { bootstrap:'🅱  Bootstrap 5', tailwind:'🌊 Tailwind CSS', blank:'📄 Blank Starter' }[template] || template;
  console.log(boxen(chalk.bold.white('⚡ Tkbjs — Full-Stack CLI Framework\n\n') + chalk.gray('  Template: ') + chalk.cyan(label),
    { padding:1, margin:{top:0,bottom:1}, borderStyle:'round', borderColor:'cyan' }));
}

if (!appName) {
  showBanner();
  console.error(chalk.red('\n  ✖  Please provide a project name.\n'));
  console.log(chalk.yellow('  Usage:'));
  console.log(chalk.white('    npx create-bootstrap <name> tkbjs'));
  console.log(chalk.white('    npx create-tailwind  <name> tkbjs'));
  console.log(chalk.white('    npx create-blank     <name> tkbjs\n'));
  process.exit(1);
}

async function main() {
  showBanner();
  const targetDir = path.resolve(process.cwd(), appName);
  if (fs.existsSync(targetDir)) { console.error(chalk.red(`\n  ✖  Directory "${appName}" already exists.\n`)); process.exit(1); }
  console.log(chalk.cyan(`  Creating `) + chalk.bold.white(appName) + chalk.gray(` with ${template} template...\n`));

  const s1 = ora({ text:'Scaffolding project...', color:'cyan' }).start();
  await scaffold(targetDir, appName, template);
  s1.succeed(chalk.green('Project structure created'));

  const s2 = ora({ text:'Installing dependencies...', color:'cyan' }).start();
  try {
    await execa('npm', ['install'], { cwd: targetDir });
    s2.succeed(chalk.green('Dependencies installed'));
  } catch (err) { s2.fail(chalk.red('npm install failed')); console.error(err.stderr||err.message); process.exit(1); }

  console.log('\n' + boxen(
    chalk.bold.green('✔  Project ready!\n\n') +
    chalk.white(`  cd ${appName}\n`) + chalk.cyan('  npm start tkbjs') + chalk.gray('    ← starts server + opens browser\n\n') +
    chalk.gray('─────────────────────────────\n') +
    chalk.gray('  Add security:\n') + chalk.cyan('    npx add-security\n\n') +
    chalk.gray('  Add a database:\n') +
    chalk.cyan('    npx add-mongoose') + chalk.gray('   # MongoDB\n') +
    chalk.cyan('    npx add-mysql   ') + chalk.gray('   # MySQL\n') +
    chalk.cyan('    npx add-mariadb ') + chalk.gray('   # MariaDB\n') +
    chalk.cyan('    npx add-postgresql') + chalk.gray(' # PostgreSQL\n') +
    chalk.cyan('    npx add-sqlite  ') + chalk.gray('   # SQLite\n\n') +
    chalk.gray('  Add a backend:\n') +
    chalk.cyan('    npx add-express ') + chalk.gray('   # Node/Express\n') +
    chalk.cyan('    npx add-django  ') + chalk.gray('   # Python/Django\n') +
    chalk.cyan('    npx add-flask   ') + chalk.gray('   # Python/Flask'),
    { padding:1, margin:{top:1,bottom:1}, borderStyle:'round', borderColor:'green' }
  ));
}

async function scaffold(targetDir, appName, template) {
  fs.mkdirSync(targetDir, { recursive:true });
  const tkbjsDir = path.join(targetDir, '.tkbjs');
  fs.mkdirSync(tkbjsDir, { recursive:true });
  const startSrc = path.join(__dirname, 'tkbjs-start.js');
  if (fs.existsSync(startSrc)) fs.copyFileSync(startSrc, path.join(tkbjsDir, 'start.js'));

  fs.writeFileSync(path.join(targetDir, 'package.json'), JSON.stringify(buildPkg(appName, template), null, 2));
  fs.writeFileSync(path.join(targetDir, '.gitignore'), `node_modules/\n.env\n.env.*\n!.env.example\ndist/\nbuild/\n*.log\n.DS_Store\n*.pem\n*.key\n`);
  fs.writeFileSync(path.join(targetDir, '.env'), `PORT=3000\nNODE_ENV=development\n`);
  fs.writeFileSync(path.join(targetDir, 'tkbjs.config.js'), `module.exports = { template:'${template}', port:process.env.PORT||3000, database:null, backend:'express', security:false };\n`);
  fs.writeFileSync(path.join(targetDir, 'README.md'), buildReadme(appName, template));

  const pub = path.join(targetDir, 'public');
  fs.mkdirSync(pub, { recursive:true });
  if (template === 'bootstrap') {
    fs.writeFileSync(path.join(pub,'index.html'), bootstrapHtml(appName));
    fs.writeFileSync(path.join(pub,'app.js'),     bootstrapAppJs());
    fs.writeFileSync(path.join(pub,'style.css'),  bootstrapCss());
  } else if (template === 'tailwind') {
    fs.writeFileSync(path.join(pub,'index.html'), tailwindHtml(appName));
    fs.writeFileSync(path.join(pub,'app.js'),     tailwindAppJs());
    fs.writeFileSync(path.join(pub,'style.css'),  tailwindCss());
    fs.writeFileSync(path.join(targetDir,'tailwind.config.js'), `module.exports={content:['./public/**/*.{html,js}'],theme:{extend:{}},plugins:[]};\n`);
  } else {
    fs.writeFileSync(path.join(pub,'index.html'), `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"/><title>${appName}</title><link rel="stylesheet" href="style.css"/></head><body><div id="app"><h1>⚡ ${appName}</h1><p>Your Tkbjs app is ready.</p></div><script src="app.js"></script></body></html>\n`);
    fs.writeFileSync(path.join(pub,'app.js'),    `console.log('${appName} ready.');\n`);
    fs.writeFileSync(path.join(pub,'style.css'), `body{font-family:system-ui,sans-serif;padding:2rem}\n`);
  }

  const src = path.join(targetDir,'src');
  fs.mkdirSync(src, { recursive:true });
  fs.writeFileSync(path.join(src,'index.js'),  serverJs(appName, template));
  fs.writeFileSync(path.join(src,'router.js'), `const router=require('express').Router();\nrouter.get('/health',(req,res)=>res.json({status:'ok',framework:'tkbjs'}));\nmodule.exports=router;\n`);
  fs.writeFileSync(path.join(src,'utils.js'),  `const asyncHandler=fn=>(req,res,next)=>Promise.resolve(fn(req,res,next)).catch(next);\nconst ok=(res,data,code=200)=>res.status(code).json({success:true,data});\nconst fail=(res,msg,code=400)=>res.status(code).json({success:false,message:msg});\nmodule.exports={asyncHandler,ok,fail};\n`);
}

function buildPkg(appName, template) {
  const pkg = {
    name: appName.toLowerCase().replace(/\s+/g,'-'),
    version:'1.0.0',
    description:`${appName} — built with Tkbjs (${template})`,
    main:'src/index.js',
    scripts:{
      'start':       'node .tkbjs/start.js',
      'tkbjs':       'node .tkbjs/start.js',
      'dev':         'nodemon src/index.js',
      'build':       'echo "Configure your bundler here"',
    },
    bin:{ tkbjs:'./.tkbjs/start.js' },
    dependencies:{ express:'^4.19.2', dotenv:'^16.4.5', cors:'^2.8.5' },
    devDependencies:{ nodemon:'^3.1.4' },
    keywords:['tkbjs', template],
    license:'MIT',
    tkbjs:{ template, version:'1.0.0', database:null, backend:'express', security:false },
  };
  if (template==='tailwind') { pkg.devDependencies['tailwindcss']='^3.4.4'; pkg.devDependencies['autoprefixer']='^10.4.19'; pkg.devDependencies['postcss']='^8.4.39'; }
  return pkg;
}

function serverJs(appName, template) {
  return `require('dotenv').config();
const express = require('express');
const cors    = require('cors');
const path    = require('path');
const router  = require('./router');

const app  = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended:true }));
app.use(express.static(path.join(__dirname,'..','public')));
app.use('/api', router);
app.get('*', (req,res) => res.sendFile(path.join(__dirname,'..','public','index.html')));

app.listen(PORT, () => {
  console.log(\`\\n  ⚡  ${appName}  running at http://localhost:\${PORT}\`);
  console.log(\`  Template: ${template} | Tkbjs v1.0.0\\n\`);
});
`;
}

function bootstrapHtml(n) { return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/><title>${n}</title><link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css"/><link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.css"/><link rel="stylesheet" href="style.css"/></head><body><nav class="navbar navbar-expand-lg navbar-dark bg-primary shadow-sm"><div class="container"><a class="navbar-brand fw-bold" href="#"><i class="bi bi-lightning-charge-fill me-1"></i>${n}</a></div></nav><section class="hero-section text-white text-center d-flex align-items-center justify-content-center"><div class="container"><h1 class="display-3 fw-bold mb-3">Welcome to your<br/><span class="text-warning">Digital World</span></h1><p class="lead mb-4">Built with ⚡ Tkbjs &bull; Bootstrap 5</p><a href="#features" class="btn btn-warning btn-lg fw-bold me-2">Get Started</a></div></section><section id="features" class="py-5 bg-light"><div class="container"><h2 class="text-center fw-bold mb-5">Why Tkbjs?</h2><div class="row g-4" id="features-grid"></div></div></section><footer class="bg-dark text-white text-center py-4"><p>&copy; ${new Date().getFullYear()} ${n} &bull; Powered by <strong>Tkbjs</strong></p></footer><script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script><script src="app.js"></script></body></html>`; }
function bootstrapAppJs() { return `const features=[{icon:'bi-lightning-fill',title:'Instant Setup',desc:'npx create-bootstrap myapp tkbjs'},{icon:'bi-shield-check',title:'12-Layer Security',desc:'npx add-security — fully auto-configured'},{icon:'bi-database-fill',title:'5 Databases',desc:'MongoDB, MySQL, MariaDB, PostgreSQL, SQLite'},{icon:'bi-server',title:'Any Backend',desc:'Express, Django, Flask'},{icon:'bi-palette2',title:'Beautiful UI',desc:'Bootstrap 5 & Tailwind CSS templates'},{icon:'bi-gear-wide-connected',title:'npm start tkbjs',desc:'Server + browser auto-open'}];\ndocument.addEventListener('DOMContentLoaded',()=>{const g=document.getElementById('features-grid');features.forEach(f=>{g.innerHTML+=\`<div class="col-md-4"><div class="card h-100 shadow-sm border-0"><div class="card-body text-center p-4"><i class="bi \${f.icon} fs-2 text-primary mb-3 d-block"></i><h5 class="fw-bold">\${f.title}</h5><p class="text-muted">\${f.desc}</p></div></div></div>\`})});\n`; }
function bootstrapCss() { return `:root{--tkb-dark:#1a1a2e}\n*{margin:0;padding:0;box-sizing:border-box}\nbody{font-family:'Segoe UI',system-ui,sans-serif}\n.hero-section{min-height:85vh;background:linear-gradient(135deg,var(--tkb-dark) 0%,#16213e 50%,#0f3460 100%);display:flex;align-items:center;justify-content:center}\n`; }
function tailwindHtml(n) { return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/><title>${n}</title><script src="https://cdn.tailwindcss.com"></script><link rel="stylesheet" href="style.css"/></head><body class="bg-gray-950 text-white antialiased"><nav class="fixed top-0 w-full z-50 bg-gray-950/80 backdrop-blur border-b border-white/10"><div class="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between"><span class="text-xl font-black bg-gradient-to-r from-indigo-400 to-cyan-400 bg-clip-text text-transparent">⚡ ${n}</span><span class="text-sm text-gray-400">Tkbjs v1.0</span></div></nav><section class="min-h-screen flex items-center justify-center text-center px-6 pt-20"><div class="max-w-4xl"><div class="inline-block mb-6 px-4 py-1.5 rounded-full bg-indigo-500/10 border border-indigo-500/30 text-indigo-300 text-sm font-medium">⚡ Tkbjs &bull; Tailwind CSS</div><h1 class="text-6xl md:text-7xl font-black mb-6 leading-tight">Welcome to your<br/><span class="bg-gradient-to-r from-indigo-400 via-purple-400 to-cyan-400 bg-clip-text text-transparent">Digital World</span></h1><p class="text-gray-400 text-xl mb-10 max-w-2xl mx-auto">A blazing-fast full-stack app scaffolded with one command.</p><a href="#features" class="px-8 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 font-semibold transition-all hover:scale-105 inline-block">Get Started →</a></div></section><section id="features" class="py-24 px-6"><div class="max-w-6xl mx-auto"><h2 class="text-4xl font-black text-center mb-16">Everything you need</h2><div class="grid md:grid-cols-3 gap-6" id="features-grid"></div></div></section><footer class="border-t border-white/10 py-8 text-center text-gray-500 text-sm">&copy; ${new Date().getFullYear()} ${n} &bull; Built with <strong class="text-indigo-400">Tkbjs</strong></footer><script src="app.js"></script></body></html>`; }
function tailwindAppJs() { return `const features=[{emoji:'⚡',title:'Instant Scaffold',desc:'One command, full project ready.'},{emoji:'🔒',title:'12-Layer Security',desc:'npx add-security auto-configures everything.'},{emoji:'🗄️',title:'5 Databases',desc:'MongoDB, MySQL, MariaDB, PostgreSQL, SQLite.'},{emoji:'🛠️',title:'Any Backend',desc:'Express, Django, Flask.'},{emoji:'🎨',title:'Tailwind Ready',desc:'Full Tailwind setup included.'},{emoji:'🚀',title:'npm start tkbjs',desc:'Server + browser auto-open.'}];\ndocument.addEventListener('DOMContentLoaded',()=>{const g=document.getElementById('features-grid');features.forEach((f,i)=>{const c=document.createElement('div');c.className='p-6 rounded-2xl bg-white/5 border border-white/10 hover:bg-white/10 transition-all';c.style.animationDelay=(i*.08)+'s';c.innerHTML=\`<div class="text-3xl mb-4">\${f.emoji}</div><h3 class="text-lg font-bold mb-2">\${f.title}</h3><p class="text-gray-400 text-sm">\${f.desc}</p>\`;g.appendChild(c)})});\n`; }
function tailwindCss() { return `@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;700;900&display=swap');\nbody{font-family:'Inter',sans-serif}\n`; }

function buildReadme(appName, template) {
  return `# ${appName}\n\n> Built with [Tkbjs](https://github.com/tkbjs) — ${template} template\n\n## Quick Start\n\n\`\`\`bash\nnpm install\nnpm start tkbjs\n\`\`\`\n\nBrowser opens at **http://localhost:3000**\n\n## Commands\n\n\`\`\`bash\nnpx add-security      # Add 12-layer security\nnpx add-mongoose      # MongoDB\nnpx add-mysql         # MySQL\nnpx add-mariadb       # MariaDB\nnpx add-postgresql    # PostgreSQL\nnpx add-sqlite        # SQLite\nnpx add-express       # Express backend\nnpx add-django        # Django backend\nnpx add-flask         # Flask backend\n\`\`\`\n`;
}

main().catch(err => { console.error(chalk.red('\n  ✖  Error:'), err.message); process.exit(1); });
