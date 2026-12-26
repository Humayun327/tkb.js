#!/usr/bin/env node

'use strict';

const path    = require('path');
const fs      = require('fs-extra');
const chalk   = require('chalk');
const ora     = require('ora');
const execa   = require('execa');
const boxen   = require('boxen');

const calledAs = path.basename(process.argv[1], '.js');
const BACKEND_MAP = {
  'add-express': 'express',
  'add-django':  'django',
  'add-flask':   'flask',
};
const backendType = BACKEND_MAP[calledAs] || process.argv[2];

const BACKENDS = {
  express: { display: 'Node.js / Express', language: 'node',   npm: ['express','cors','dotenv','helmet','morgan'], setup: setupExpress },
  django:  { display: 'Python / Django',   language: 'python', pip: ['django','djangorestframework','django-cors-headers','python-dotenv'], setup: setupDjango },
  flask:   { display: 'Python / Flask',    language: 'python', pip: ['flask','flask-cors','flask-restful','python-dotenv'], setup: setupFlask },
};

async function main() {
  const cwd = process.cwd();

  if (!backendType || !BACKENDS[backendType]) {
    console.error(chalk.red(`\n  ✖  Unknown backend: "${backendType}"`));
    console.log(chalk.yellow('  Usage: npx add-express | npx add-django | npx add-flask\n'));
    process.exit(1);
  }

  const backend = BACKENDS[backendType];
  console.log('\n' + chalk.bold.cyan(`  ⚡ Tkbjs — Adding backend: ${backend.display}`) + '\n');

  await backend.setup(cwd, backend);

  const cfgPath = path.join(cwd, 'tkbjs.config.js');
  if (fs.existsSync(cfgPath)) {
    let cfg = fs.readFileSync(cfgPath, 'utf8');
    cfg = cfg.replace(/backend:\s*'[^']*'/, `backend: '${backendType}'`);
    fs.writeFileSync(cfgPath, cfg);
  }

  const pkgPath = path.join(cwd, 'package.json');
  if (fs.existsSync(pkgPath)) {
    const pkg = fs.readJsonSync(pkgPath);
    if (!pkg.tkbjs) pkg.tkbjs = {};
    pkg.tkbjs.backend = backendType;
    fs.writeJsonSync(pkgPath, pkg, { spaces: 2 });
  }

  console.log('\n' + boxen(
    chalk.green.bold(`✔  ${backend.display} backend added!\n\n`) +
    (backendType === 'express'
      ? chalk.white('  Start: ') + chalk.cyan('npm run dev\n')
      : backendType === 'django'
        ? chalk.white('  Start: ') + chalk.cyan('cd backend && python manage.py runserver\n')
        : chalk.white('  Start: ') + chalk.cyan('cd backend && python app.py\n')) +
    chalk.gray('\n  Backend files in: ') + chalk.cyan('./backend/'),
    { padding: 1, margin: { top: 0, bottom: 1 }, borderStyle: 'round', borderColor: 'green' }
  ));
}

async function setupExpress(cwd, backend) {
  const spin = ora({ text: `Installing ${backend.npm.join(', ')}...`, color: 'cyan' }).start();
  try {
    await execa('npm', ['install', ...backend.npm], { cwd });
    spin.succeed(chalk.green('Express packages installed'));
  } catch (err) { spin.fail('npm install failed'); console.error(err.message); process.exit(1); }

  const backendDir = path.join(cwd, 'backend');
  ['routes','controllers','middleware'].forEach(d => fs.mkdirSync(path.join(backendDir, d), { recursive: true }));

  fs.writeFileSync(path.join(backendDir, 'server.js'), expressServer());
  fs.writeFileSync(path.join(backendDir, 'routes', 'index.js'), expressRoutes());
  fs.writeFileSync(path.join(backendDir, 'controllers', 'health.js'), expressHealthController());
  fs.writeFileSync(path.join(backendDir, 'middleware', 'errorHandler.js'), expressErrorMiddleware());

  const pkgPath = path.join(cwd, 'package.json');
  if (fs.existsSync(pkgPath)) {
    const pkg = fs.readJsonSync(pkgPath);
    pkg.scripts = pkg.scripts || {};
    pkg.scripts['backend'] = 'node backend/server.js';
    pkg.scripts['backend:dev'] = 'nodemon backend/server.js';
    fs.writeJsonSync(pkgPath, pkg, { spaces: 2 });
  }
  ora().succeed(chalk.green('Express backend scaffolded'));
}

async function setupDjango(cwd, backend) {
  const spin = ora({ text: 'Checking Python...', color: 'cyan' }).start();
  try { await execa('python3', ['--version']); spin.succeed(chalk.green('Python found')); }
  catch { spin.fail(chalk.red('Python 3 not found.')); process.exit(1); }

  const spin2 = ora({ text: `Installing Django packages...`, color: 'cyan' }).start();
  try { await execa('pip3', ['install', ...backend.pip]); spin2.succeed(chalk.green('Django packages installed')); }
  catch { spin2.warn(chalk.yellow(`Run: pip3 install ${backend.pip.join(' ')}`)); }

  const backendDir = path.join(cwd, 'backend');
  const appDir = path.join(backendDir, 'api');
  [backendDir, appDir, path.join(backendDir, 'config')].forEach(d => fs.mkdirSync(d, { recursive: true }));

  fs.writeFileSync(path.join(backendDir, 'manage.py'), djangoManage());
  fs.writeFileSync(path.join(backendDir, 'config', '__init__.py'), '');
  fs.writeFileSync(path.join(backendDir, 'config', 'settings.py'), djangoSettings());
  fs.writeFileSync(path.join(backendDir, 'config', 'urls.py'), djangoUrls());
  fs.writeFileSync(path.join(backendDir, 'config', 'wsgi.py'), djangoWsgi());
  fs.writeFileSync(path.join(backendDir, 'api', '__init__.py'), '');
  fs.writeFileSync(path.join(backendDir, 'api', 'views.py'), djangoViews());
  fs.writeFileSync(path.join(backendDir, 'api', 'urls.py'), djangoApiUrls());
  fs.writeFileSync(path.join(backendDir, 'requirements.txt'), backend.pip.join('\n') + '\n');
  ora().succeed(chalk.green('Django backend scaffolded'));
}

async function setupFlask(cwd, backend) {
  const spin = ora({ text: 'Checking Python...', color: 'cyan' }).start();
  try { await execa('python3', ['--version']); spin.succeed(chalk.green('Python found')); }
  catch { spin.fail(chalk.red('Python 3 not found.')); process.exit(1); }

  const spin2 = ora({ text: 'Installing Flask packages...', color: 'cyan' }).start();
  try { await execa('pip3', ['install', ...backend.pip]); spin2.succeed(chalk.green('Flask packages installed')); }
  catch { spin2.warn(chalk.yellow(`Run: pip3 install ${backend.pip.join(' ')}`)); }

  const backendDir = path.join(cwd, 'backend');
  fs.mkdirSync(path.join(backendDir, 'routes'), { recursive: true });
  fs.writeFileSync(path.join(backendDir, 'app.py'), flaskApp());
  fs.writeFileSync(path.join(backendDir, 'routes', 'api.py'), flaskRoutes());
  fs.writeFileSync(path.join(backendDir, 'config.py'), flaskConfig());
  fs.writeFileSync(path.join(backendDir, 'requirements.txt'), backend.pip.join('\n') + '\n');
  fs.writeFileSync(path.join(backendDir, '.flaskenv'), 'FLASK_APP=app.py\nFLASK_ENV=development\n');
  ora().succeed(chalk.green('Flask backend scaffolded'));
}

function expressServer() {
  return `require('dotenv').config();
const express = require('express');
const cors    = require('cors');
const helmet  = require('helmet');
const morgan  = require('morgan');
const path    = require('path');
const routes  = require('./routes');
const errorHandler = require('./middleware/errorHandler');

const app  = express();
const PORT = process.env.PORT || 4000;

app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_URL || '*' }));
app.use(morgan('dev'));
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: true, limit: '10kb' }));
app.use(express.static(path.join(__dirname, '..', 'public')));
app.use('/api', routes);
app.use(errorHandler);

app.listen(PORT, () => console.log(\`  ⚡ Express running at http://localhost:\${PORT}\`));
`;
}

function expressRoutes() {
  return `const router = require('express').Router();
const health = require('../controllers/health');
router.get('/health', health.check);
router.get('/version', health.version);
module.exports = router;
`;
}

function expressHealthController() {
  return `exports.check   = (req, res) => res.json({ status: 'ok', uptime: process.uptime() });
exports.version = (req, res) => res.json({ framework: 'tkbjs', backend: 'express', version: '1.0.0' });
`;
}

function expressErrorMiddleware() {
  return `module.exports = (err, req, res, next) => {
  console.error('[ERROR]', err.message);
  res.status(err.statusCode || 500).json({ success: false, message: err.message || 'Internal server error' });
};
`;
}

function djangoManage() {
  return `#!/usr/bin/env python
import os, sys
def main():
    os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
    from django.core.management import execute_from_command_line
    execute_from_command_line(sys.argv)
if __name__ == '__main__':
    main()
`;
}

function djangoSettings() {
  return `import os
from pathlib import Path
from dotenv import load_dotenv
load_dotenv()
BASE_DIR = Path(__file__).resolve().parent.parent
SECRET_KEY = os.environ.get('SECRET_KEY', 'tkbjs-dev-secret')
DEBUG = True
ALLOWED_HOSTS = ['*']
INSTALLED_APPS = ['django.contrib.admin','django.contrib.auth','django.contrib.contenttypes',
  'django.contrib.sessions','django.contrib.messages','django.contrib.staticfiles',
  'rest_framework','corsheaders','api']
MIDDLEWARE = ['corsheaders.middleware.CorsMiddleware','django.middleware.security.SecurityMiddleware',
  'django.contrib.sessions.middleware.SessionMiddleware','django.middleware.common.CommonMiddleware',
  'django.middleware.csrf.CsrfViewMiddleware','django.contrib.auth.middleware.AuthenticationMiddleware',
  'django.contrib.messages.middleware.MessageMiddleware']
ROOT_URLCONF = 'config.urls'
WSGI_APPLICATION = 'config.wsgi.application'
DATABASES = {'default': {'ENGINE': 'django.db.backends.sqlite3','NAME': BASE_DIR / 'db.sqlite3'}}
CORS_ALLOW_ALL_ORIGINS = True
STATIC_URL = '/static/'
DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'
`;
}

function djangoUrls() {
  return `from django.contrib import admin
from django.urls import path, include
urlpatterns = [path('admin/', admin.site.urls), path('api/', include('api.urls'))]
`;
}

function djangoWsgi() {
  return `import os
from django.core.wsgi import get_wsgi_application
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
application = get_wsgi_application()
`;
}

function djangoViews() {
  return `from rest_framework.decorators import api_view
from rest_framework.response import Response
@api_view(['GET'])
def health(request):
    return Response({'status': 'ok', 'framework': 'tkbjs', 'backend': 'django'})
`;
}

function djangoApiUrls() {
  return `from django.urls import path
from . import views
urlpatterns = [path('health/', views.health)]
`;
}

function flaskApp() {
  return `from flask import Flask
from flask_cors import CORS
from routes.api import api_bp
from config import Config
app = Flask(__name__)
app.config.from_object(Config)
CORS(app)
app.register_blueprint(api_bp, url_prefix='/api')
if __name__ == '__main__':
    app.run(host='0.0.0.0', port=int(app.config.get('PORT', 4000)), debug=app.config['DEBUG'])
`;
}

function flaskRoutes() {
  return `from flask import Blueprint, jsonify
api_bp = Blueprint('api', __name__)
@api_bp.route('/health')
def health():
    return jsonify({'status': 'ok', 'framework': 'tkbjs', 'backend': 'flask'})
`;
}

function flaskConfig() {
  return `import os
from dotenv import load_dotenv
load_dotenv()
class Config:
    SECRET_KEY = os.environ.get('SECRET_KEY', 'tkbjs-dev-secret')
    DEBUG = os.environ.get('FLASK_ENV', 'development') == 'development'
    PORT = int(os.environ.get('PORT', 4000))
`;
}

main().catch(err => { console.error(chalk.red('\n  ✖  Error:'), err.message); process.exit(1); });
