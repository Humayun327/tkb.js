#!/usr/bin/env node
'use strict';
// npx add-mongoose | npx add-sqlite | npx add-mysql | npx add-mariadb | npx add-postgresql

const path  = require('path');
const fs    = require('fs-extra');
const chalk = require('chalk');
const ora   = require('ora');
const execa = require('execa');
const boxen = require('boxen');

const DB_MAP = { 'add-mongoose':'mongoose','add-sqlite':'sqlite','add-mysql':'mysql','add-mariadb':'mariadb','add-postgresql':'postgresql','add-postgres':'postgresql' };
const dbType = DB_MAP[path.basename(process.argv[1],'.js')] || process.argv[2];

const DB_PACKAGES = {
  mongoose:   { deps:['mongoose'],              display:'MongoDB (Mongoose)',       envVars:'MONGO_URI=mongodb://localhost:27017/myapp',                                                             configFile:'db/mongoose.js',   configFn: mongooseConfig   },
  sqlite:     { deps:['sql.js'],                display:'SQLite (sql.js)',          envVars:'SQLITE_PATH=./data/app.db',                                                                            configFile:'db/sqlite.js',     configFn: sqliteConfig     },
  mysql:      { deps:['mysql2','sequelize'],    display:'MySQL (Sequelize)',        envVars:'MYSQL_HOST=localhost\nMYSQL_PORT=3306\nMYSQL_USER=root\nMYSQL_PASS=\nMYSQL_DB=myapp',                  configFile:'db/mysql.js',      configFn: mysqlConfig      },
  mariadb:    { deps:['mariadb'],               display:'MariaDB (mariadb)',        envVars:'MARIADB_HOST=localhost\nMARIADB_PORT=3306\nMARIADB_USER=root\nMARIADB_PASS=\nMARIADB_DB=myapp',       configFile:'db/mariadb.js',    configFn: mariadbConfig    },
  postgresql: { deps:['pg','pg-hstore','sequelize'], display:'PostgreSQL (Sequelize + pg)', envVars:'PG_HOST=localhost\nPG_PORT=5432\nPG_USER=postgres\nPG_PASS=\nPG_DB=myapp\nPG_SSL=false',    configFile:'db/postgresql.js', configFn: postgresqlConfig },
};

async function main() {
  const cwd = process.cwd();
  if (!fs.existsSync(path.join(cwd,'package.json'))) { console.error(chalk.red('\n  ✖  No package.json found.\n')); process.exit(1); }
  if (!dbType || !DB_PACKAGES[dbType]) {
    console.error(chalk.red(`\n  ✖  Unknown database: "${dbType}"`));
    console.log(chalk.yellow('\n  Usage: npx add-mongoose | add-sqlite | add-mysql | add-mariadb | add-postgresql\n'));
    process.exit(1);
  }

  const db = DB_PACKAGES[dbType];
  const dbFile = path.basename(db.configFile, '.js');
  console.log('\n' + chalk.bold.cyan(`  ⚡ Tkbjs — Adding ${db.display}`) + '\n');

  const s1 = ora({ text:`Installing ${db.deps.join(', ')}...`, color:'cyan' }).start();
  try { await execa('npm',['install',...db.deps],{cwd}); s1.succeed(chalk.green(`${db.deps.join(', ')} installed`)); }
  catch (err) { s1.fail(chalk.red('npm install failed')); console.error(err.stderr||err.message); process.exit(1); }

  const s2 = ora({ text:'Writing database config...', color:'cyan' }).start();
  fs.mkdirSync(path.join(cwd,'db'),{recursive:true});
  fs.writeFileSync(path.join(cwd, db.configFile), db.configFn());
  s2.succeed(chalk.green(`db/${dbFile}.js created (auto-connects on require)`));

  const s3 = ora({ text:'Updating .env...', color:'cyan' }).start();
  const envPath = path.join(cwd,'.env');
  const envBlock = `\n# ── ${db.display} ──\n${db.envVars}\n`;
  if (fs.existsSync(envPath)) { const e=fs.readFileSync(envPath,'utf8'); if(!e.includes(db.envVars.split('\n')[0])) fs.appendFileSync(envPath,envBlock); }
  else fs.writeFileSync(envPath, envBlock.trim()+'\n');
  s3.succeed(chalk.green('.env updated'));

  const s4 = ora({ text:'Patching src/index.js...', color:'cyan' }).start();
  const indexPath = path.join(cwd,'src','index.js');
  if (fs.existsSync(indexPath)) {
    let src = fs.readFileSync(indexPath,'utf8');
    const line = `require('../db/${dbFile}'); // ← ${db.display} auto-connects`;
    if (!src.includes(`require('../db/${dbFile}')`)) {
      src = src.includes("require('dotenv').config()")
        ? src.replace("require('dotenv').config();", `require('dotenv').config();\n${line}`)
        : line + '\n' + src;
      fs.writeFileSync(indexPath, src);
      s4.succeed(chalk.green('src/index.js patched — DB connects on npm start'));
    } else s4.succeed(chalk.green('src/index.js already wired'));
  } else s4.warn(chalk.yellow('src/index.js not found'));

  // Update config
  const cfgPath = path.join(cwd,'tkbjs.config.js');
  if (fs.existsSync(cfgPath)) { let c=fs.readFileSync(cfgPath,'utf8'); c=c.replace(/database:\s*(null|'[^']*')/,`database:'${dbType}'`); fs.writeFileSync(cfgPath,c); }
  const pkgPath = path.join(cwd,'package.json');
  const pkg = fs.readJsonSync(pkgPath); if(!pkg.tkbjs)pkg.tkbjs={}; pkg.tkbjs.database=dbType; fs.writeJsonSync(pkgPath,pkg,{spaces:2});

  const usage = { mongoose:"const { mongoose } = require('../db/mongoose');", sqlite:"const { query, run } = require('../db/sqlite');", mysql:"const { sequelize, Sequelize } = require('../db/mysql');", mariadb:"const { pool, query } = require('../db/mariadb');", postgresql:"const { sequelize, Sequelize } = require('../db/postgresql');" }[dbType];

  console.log('\n' + boxen(
    chalk.bold.green(`✔  ${db.display} connected!\n\n`) +
    chalk.gray('  How it works:\n') +
    chalk.white('  1. ') + chalk.cyan(`db/${dbFile}.js`) + chalk.gray(' auto-connects when required\n') +
    chalk.white('  2. ') + chalk.cyan('src/index.js') + chalk.gray(' already has the require injected\n') +
    chalk.white('  3. ') + chalk.cyan('.env') + chalk.gray(' has your connection variables\n\n') +
    chalk.gray('  Just run:\n') + chalk.cyan('    npm start tkbjs') + chalk.gray('  ← DB connects automatically\n\n') +
    chalk.gray('  Use your DB:\n') + chalk.cyan(`    ${usage}`),
    { padding:1, margin:{top:1,bottom:1}, borderStyle:'round', borderColor:'green' }
  ));
}

function mongooseConfig() { return `require('dotenv').config();\nconst mongoose = require('mongoose');\n\n(async () => {\n  try {\n    await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/myapp', { serverSelectionTimeoutMS:5000 });\n    console.log('  ✔  MongoDB connected →', mongoose.connection.host);\n  } catch (err) {\n    console.error('  ✖  MongoDB connection failed:', err.message);\n    console.error('     Check MONGO_URI in your .env file');\n  }\n})();\n\nmongoose.connection.on('disconnected', () => console.warn('  ⚠  MongoDB disconnected'));\nmongoose.connection.on('reconnected',  () => console.log('  ✔  MongoDB reconnected'));\nprocess.on('SIGINT',  async () => { await mongoose.disconnect(); process.exit(0); });\nprocess.on('SIGTERM', async () => { await mongoose.disconnect(); process.exit(0); });\n\nmodule.exports = { mongoose };\n`; }

function sqliteConfig() { return `require('dotenv').config();\nconst path = require('path');\nconst fs   = require('fs');\n\nconst dbPath = process.env.SQLITE_PATH || path.join(__dirname,'..','data','app.db');\nfs.mkdirSync(path.dirname(dbPath), { recursive:true });\n\nlet _db = null;\n\nconst _init = (async () => {\n  try {\n    const initSqlJs = require('sql.js');\n    const SQL = await initSqlJs();\n    _db = fs.existsSync(dbPath) ? new SQL.Database(fs.readFileSync(dbPath)) : new SQL.Database();\n    if (!fs.existsSync(dbPath)) _save();\n    console.log('  ✔  SQLite connected →', dbPath);\n  } catch (err) {\n    console.error('  ✖  SQLite connection failed:', err.message);\n  }\n})();\n\nfunction getDb() { if (!_db) throw new Error('SQLite not ready'); return _db; }\nfunction _save() { if (!_db) return; fs.writeFileSync(dbPath, Buffer.from(_db.export())); }\n\nsetInterval(_save, 30_000).unref();\nprocess.on('exit', _save);\nprocess.on('SIGINT',  () => { _save(); process.exit(0); });\nprocess.on('SIGTERM', () => { _save(); process.exit(0); });\n\nmodule.exports = {\n  ready: _init,\n  getDb,\n  save: _save,\n  query(sql, params=[]) { const stmt=getDb().prepare(sql),rows=[]; stmt.bind(params); while(stmt.step()) rows.push(stmt.getAsObject()); stmt.free(); return rows; },\n  run(sql, params=[]) { getDb().run(sql,params); _save(); },\n};\n`; }

function mysqlConfig() { return `require('dotenv').config();\nconst { Sequelize } = require('sequelize');\n\nconst sequelize = new Sequelize(\n  process.env.MYSQL_DB   || 'myapp',\n  process.env.MYSQL_USER || 'root',\n  process.env.MYSQL_PASS || '',\n  {\n    host:    process.env.MYSQL_HOST || 'localhost',\n    port:    parseInt(process.env.MYSQL_PORT) || 3306,\n    dialect: 'mysql',\n    logging: false,\n    pool: { max:10, min:0, acquire:30000, idle:10000 },\n    dialectOptions: { supportBigNumbers:true },\n  }\n);\n\n(async () => {\n  try {\n    await sequelize.authenticate();\n    console.log('  ✔  MySQL connected →', process.env.MYSQL_HOST || 'localhost');\n    await sequelize.sync({ alter:true });\n    console.log('  ✔  MySQL models synced');\n  } catch (err) {\n    console.error('  ✖  MySQL connection failed:', err.message);\n    console.error('     Check MYSQL_* variables in your .env file');\n  }\n})();\n\nprocess.on('SIGINT',  async () => { await sequelize.close(); process.exit(0); });\nprocess.on('SIGTERM', async () => { await sequelize.close(); process.exit(0); });\n\nmodule.exports = { sequelize, Sequelize };\n`; }

function mariadbConfig() { return `require('dotenv').config();\nconst mariadb = require('mariadb');\n\nconst pool = mariadb.createPool({\n  host:            process.env.MARIADB_HOST || 'localhost',\n  port:            parseInt(process.env.MARIADB_PORT) || 3306,\n  user:            process.env.MARIADB_USER || 'root',\n  password:        process.env.MARIADB_PASS || '',\n  database:        process.env.MARIADB_DB   || 'myapp',\n  connectionLimit: 10,\n  connectTimeout:  10000,\n  allowPublicKeyRetrieval: true,\n});\n\n(async () => {\n  let conn;\n  try {\n    conn = await pool.getConnection();\n    const rows = await conn.query('SELECT VERSION() as version');\n    console.log('  ✔  MariaDB connected →', process.env.MARIADB_HOST || 'localhost');\n    console.log('  ✔  MariaDB version   →', rows[0].version);\n  } catch (err) {\n    console.error('  ✖  MariaDB connection failed:', err.message);\n    console.error('     Check MARIADB_* variables in your .env file');\n  } finally { if (conn) conn.release(); }\n})();\n\nasync function query(sql, params=[]) {\n  let conn;\n  try { conn = await pool.getConnection(); return await conn.query(sql,params); }\n  finally { if (conn) conn.release(); }\n}\n\nasync function insert(sql, params=[]) {\n  let conn;\n  try { conn = await pool.getConnection(); const r=await conn.query(sql,params); return r.insertId; }\n  finally { if (conn) conn.release(); }\n}\n\nprocess.on('SIGINT',  async () => { await pool.end(); process.exit(0); });\nprocess.on('SIGTERM', async () => { await pool.end(); process.exit(0); });\n\nmodule.exports = { pool, query, insert };\n`; }

function postgresqlConfig() { return `require('dotenv').config();\nconst { Sequelize } = require('sequelize');\n\nconst sequelize = new Sequelize(\n  process.env.PG_DB   || 'myapp',\n  process.env.PG_USER || 'postgres',\n  process.env.PG_PASS || '',\n  {\n    host:    process.env.PG_HOST || 'localhost',\n    port:    parseInt(process.env.PG_PORT) || 5432,\n    dialect: 'postgres',\n    logging: false,\n    pool: { max:10, min:0, acquire:30000, idle:10000 },\n    dialectOptions: {\n      ssl: process.env.PG_SSL === 'true' ? { require:true, rejectUnauthorized:false } : false,\n    },\n  }\n);\n\n(async () => {\n  try {\n    await sequelize.authenticate();\n    console.log('  ✔  PostgreSQL connected →', process.env.PG_HOST || 'localhost');\n    await sequelize.sync({ alter:true });\n    console.log('  ✔  PostgreSQL models synced');\n  } catch (err) {\n    console.error('  ✖  PostgreSQL connection failed:', err.message);\n    console.error('     Check PG_* variables in your .env file');\n  }\n})();\n\nprocess.on('SIGINT',  async () => { await sequelize.close(); process.exit(0); });\nprocess.on('SIGTERM', async () => { await sequelize.close(); process.exit(0); });\n\nmodule.exports = { sequelize, Sequelize };\n`; }

main().catch(err => { console.error(chalk.red('\n  ✖  Error:'), err.message); process.exit(1); });
