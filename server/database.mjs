// Local development uses SQLite. Production uses Turso's parameterized SQL over HTTPS.
const tables = [
  `CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'student', banned INTEGER NOT NULL DEFAULT 0,
    joined INTEGER NOT NULL DEFAULT (unixepoch()))`,
  `CREATE TABLE IF NOT EXISTS sessions (
    digest TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE,
    expires INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT, chapter TEXT NOT NULL,
    author INTEGER REFERENCES users ON DELETE SET NULL,
    parent INTEGER REFERENCES posts, body TEXT NOT NULL, kind TEXT NOT NULL,
    created INTEGER NOT NULL DEFAULT (unixepoch()), removed INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS votes (
    post INTEGER REFERENCES posts ON DELETE CASCADE, voter INTEGER REFERENCES users ON DELETE CASCADE,
    PRIMARY KEY(post,voter))`,
  `CREATE TABLE IF NOT EXISTS notices (
    id INTEGER PRIMARY KEY AUTOINCREMENT, recipient INTEGER NOT NULL REFERENCES users ON DELETE CASCADE,
    body TEXT NOT NULL, seen INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL DEFAULT (unixepoch()))`,
  `CREATE TABLE IF NOT EXISTS avatars (
    user_id INTEGER PRIMARY KEY REFERENCES users ON DELETE CASCADE, pixels BLOB NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS limits (key TEXT PRIMARY KEY, hits INTEGER NOT NULL, expires INTEGER NOT NULL)`,
  'CREATE INDEX IF NOT EXISTS threads ON posts(chapter,parent,id)',
  'CREATE INDEX IF NOT EXISTS replies ON posts(parent,id)',
  'CREATE INDEX IF NOT EXISTS authors ON posts(author,id)',
  'CREATE INDEX IF NOT EXISTS inbox ON notices(recipient,id)',
  'CREATE INDEX IF NOT EXISTS session_users ON sessions(user_id)',
  'CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires)',
  'CREATE INDEX IF NOT EXISTS limit_expiry ON limits(expires)',
  `CREATE TRIGGER IF NOT EXISTS revoke_password AFTER UPDATE OF password ON users
   BEGIN DELETE FROM sessions WHERE user_id=NEW.id; END`,
  `CREATE TRIGGER IF NOT EXISTS revoke_banned AFTER UPDATE OF banned ON users WHEN NEW.banned=1
   BEGIN DELETE FROM sessions WHERE user_id=NEW.id; END`,
  `CREATE TRIGGER IF NOT EXISTS erase_author BEFORE DELETE ON users BEGIN
    UPDATE posts SET body='',removed=1 WHERE author=OLD.id; END`
];

function bind(value) {
  if (value === null) return {type:'null'};
  if (typeof value === 'number') return {type:'integer',value:String(value)};
  if (Buffer.isBuffer(value)) return {type:'blob',base64:value.toString('base64')};
  return {type:'text',value};
}
function decode(cell) {
  if (cell.type === 'null') return null;
  if (cell.type === 'integer') return Number(cell.value);
  if (cell.type === 'blob') return Buffer.from(cell.base64,'base64');
  return cell.value;
}

export async function openDatabase() {
  let query;
  if (process.env.ATLAS_LOCAL_DB && !process.env.VERCEL && process.env.NODE_ENV !== 'production') {
    const {DatabaseSync} = await import('node:sqlite');
    const db = new DatabaseSync(process.env.ATLAS_LOCAL_DB);
    db.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000');
    for (const statement of tables) db.exec(statement);
    query = async (sql, ...args) => db.prepare(sql).all(...args);
  } else {
    const url = process.env.TURSO_DATABASE_URL?.replace(/^(?:libsql|turso):/, 'https:');
    const token = process.env.TURSO_AUTH_TOKEN;
    if (!url?.startsWith('https://') || !token) throw new Error('Database configuration missing');
    const endpoint = new URL('/v2/pipeline', url);
    async function run(statements) {
      const requests = [['PRAGMA foreign_keys=ON'], ...statements].map(([sql,...args]) =>
        ({type:'execute',stmt:{sql,args:args.map(bind)}}));
      requests.push({type:'close'});
      const response = await fetch(endpoint, {method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
        headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({requests})});
      if (!response.ok) throw new Error('Database transport failed');
      const {results} = await response.json();
      if (results.some(r=>r.type!=='ok')) throw new Error('Database statement failed');
      return results.at(-2).response.result;
    }
    await run(tables.map(sql=>[sql]));
    query = async (sql,...args) => {
      const result = await run([[sql,...args]]);
      return result.rows.map(row=>Object.fromEntries(row.map((cell,i)=>[result.cols[i].name,decode(cell)])));
    };
  }
  return query;
}
