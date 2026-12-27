import { timingSafeEqual } from 'node:crypto';
import { openDatabase } from '../server/database.mjs';
import { avatarPng, avatarSize, check, digest, HttpError, passwordHash, token, verifyPassword } from '../server/security.mjs';

const OWNER = 'Manjil Timalsina';
const DUMMY = '0'.repeat(32) + '.' + '0'.repeat(64);
const courseLengths = [6,10,7,6,7];
const pages = new Set(courseLengths.flatMap((n,i) => Array.from({length:n},(_,j)=>`bit41${i+1}-chapter-${j+1}`)));
const reads = new Set(['session','chapter','thread','profile','avatar','admin','members','notices']);
const writes = new Set(['signup','login','logout','post','vote','picture','read','moderate','password']);
const lifespan = 7*24*60*60;
let database;
// Shed bursts before contacting Turso. Each warm function has its own bounded window.
const bursts=new Map();
let minute=0;
function visitor(req) {
  if (!process.env.VERCEL) return req.socket.remoteAddress || 'local';
  return String(req.headers['x-vercel-forwarded-for'] || req.headers['x-forwarded-for'] || '').split(',')[0].trim();
}
function limitBurst(req) {
  const window=Math.floor(Date.now()/60000);
  if(window!==minute) {bursts.clear();minute=window;}
  const key=visitor(req), count=bursts.get(key)||0;
  check(count<600 && (count>0 || bursts.size<5000),429,'This connection is busy. Try again in a minute.');
  bursts.set(key,count+1);
}

const authorized = role => role === 'admin' || role === 'owner';
function number(value) {
  const n=Number(value);
  check(Number.isSafeInteger(n) && n>0,400,'Choose a valid record.');
  return n;
}
function plain(value,max,label) {
  check(typeof value==='string' && value.trim().length && value.trim().length<=max,400,label);
  return value.trim();
}
function checkPassword(value) {
  check(typeof value==='string' && value.length>=10 && value.length<=128,400,'Use a password of 10–128 characters.');
}
function cookie(value,seconds) {
  const local = process.env.ATLAS_LOCAL_DB && !process.env.VERCEL && process.env.NODE_ENV !== 'production';
  return (local?'atlas_dev':'__Host-atlas')+'='+value+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+seconds+(local?'':'; Secure');
}
function sessionDigest(req) {
  const name=cookie('',0).split('=')[0];
  const value=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(name+'='))?.slice(name.length+1);
  return /^[a-f0-9]{64}$/.test(value||'') ? digest(value) : '';
}
async function rate(db,key,max,seconds) {
  const bucket=digest(key)+':'+Math.floor(Date.now()/1000/seconds);
  const [row]=await db(`INSERT INTO limits(key,hits,expires) VALUES(?,1,unixepoch()+?)
    ON CONFLICT(key) DO UPDATE SET hits=hits+1 WHERE hits<? RETURNING hits`,bucket,seconds,max);
  check(row,429,'Too many attempts. Please try again later.');
  if (row.hits===1) await db('DELETE FROM limits WHERE expires<unixepoch()');
}
function filterChapter(value) {
  check(pages.has(value),400,'Choose a chapter from the study library.');
  return value;
}
const preview = `SELECT p.id,p.chapter,p.parent,p.kind,p.created,p.removed,p.body,
  CASE WHEN p.removed=0 THEN u.name END AS author,
  CASE WHEN p.removed=0 THEN a.user_id END AS avatar,
  (SELECT count(*) FROM votes WHERE post=p.id) AS likes,
  EXISTS(SELECT 1 FROM votes WHERE post=p.id AND voter=?) AS liked,
  (SELECT count(*) FROM posts WHERE parent=p.id AND removed=0) AS replies
  FROM posts p LEFT JOIN users u ON u.id=p.author LEFT JOIN avatars a ON a.user_id=u.id`;
function page(rows) { return {items:rows.slice(0,20),more:rows.length>20}; }

export default async function handler(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  function json(value,status=200) {
    res.statusCode=status; res.setHeader('Content-Type','application/json; charset=utf-8');res.end(JSON.stringify(value));
  }
  try {
    const url=new URL(req.url,'http://atlas.local'), q=url.searchParams, action=q.get('action');
    check(reads.has(action)||writes.has(action),404,'Unknown action.');
    limitBurst(req);
    const writing=writes.has(action);
    check(req.method===(writing?'POST':'GET'),405,'Unsupported request method.');
    let b={};
    if (writing) {
      const local=process.env.ATLAS_LOCAL_DB && !process.env.VERCEL && process.env.NODE_ENV!=='production';
      check(req.headers.origin===(local?'http://':'https://')+req.headers.host,403,'Open the site again before submitting.');
      check(req.headers['content-type']?.split(';')[0]==='application/json',415,'JSON required.');
      check(Number(req.headers['content-length']||0)<=50000,413,'Submission is too large.');
      try {
        if (req.body===undefined) {
          const chunks=[]; let size=0;
          for await (const chunk of req) {size+=chunk.length;check(size<=50000,413,'Submission is too large.');chunks.push(chunk);}
          b=JSON.parse(Buffer.concat(chunks).toString());
        } else b=typeof req.body==='string'?JSON.parse(req.body):req.body;
      } catch(err) { if (err instanceof HttpError) throw err; throw new HttpError(400,'Invalid form data.'); }
      check(b && typeof b==='object' && !Array.isArray(b) && JSON.stringify(b).length<=50000,400,'Invalid form data.');
    }
    const sid=sessionDigest(req);
    if (action==='session' && !sid) return json({user:null});
    database ||= openDatabase().catch(err=>{database=undefined;throw err;});
    const db=await database;
    const [me]=sid ? await db(`SELECT u.id,u.name,u.role,EXISTS(SELECT 1 FROM avatars WHERE user_id=u.id) AS avatar,
      (SELECT count(*) FROM notices WHERE recipient=u.id AND seen=0) AS unread
      FROM sessions s JOIN users u ON s.user_id=u.id WHERE digest=? AND expires>unixepoch() AND banned=0`,sid) : [];
    const uid=me?.id || 0;
    const cursor=q.has('before')?number(q.get('before')):Number.MAX_SAFE_INTEGER;
    const signed=()=>check(me,401,'Sign in to continue.');
    const staff=()=>{signed();check(authorized(me.role),403,'Administrator access required.');};
    if (action==='session') return json({user:me||null});
    if (action==='signup'||action==='login') {
      const name=plain(b.name,48,'Enter a username of 3–48 characters.').normalize('NFKC').replace(/\s+/g,' ');
      check(/^[A-Za-z0-9][A-Za-z0-9 ._-]{2,47}$/.test(name),400,'Use 3–48 letters, numbers, spaces, dots, dashes or underscores.');
      checkPassword(b.password);
      const ip=visitor(req);
      await rate(db,action+'-ip:'+ip,action==='signup'?40:120,900);
      if (action==='login') await rate(db,'login-name:'+name.toLowerCase(),15,900);
      const owner=name.toLowerCase()===OWNER.toLowerCase();
      let [user]=await db('SELECT * FROM users WHERE name=?',name);
      if (action==='signup') {
        check(!owner && !user,409,'This username is unavailable.');
        [user]=await db('INSERT INTO users(name,password) VALUES(?,?) ON CONFLICT(name) DO NOTHING RETURNING *',name,await passwordHash(b.password));
        check(user,409,'This username is unavailable.');
      } else {
        const secret=process.env.ATLAS_ADMIN_PASSWORD;
        if (owner && !user && secret && timingSafeEqual(Buffer.from(digest(secret)),Buffer.from(digest(b.password)))) {
          await db("INSERT INTO users(name,password,role) VALUES(?,?,'owner') ON CONFLICT(name) DO NOTHING",OWNER,await passwordHash(b.password));
          [user]=await db('SELECT * FROM users WHERE name=?',OWNER);
        }
        const valid=await verifyPassword(b.password,user?.password||DUMMY);
        check(user && valid && !user.banned,401,'Unable to sign in with these details.');
      }
      const raw=token();
      await db('DELETE FROM sessions WHERE expires<=unixepoch()');
      // Recheck the credential and ban state in the write that issues the session.
      const issued=await db(`INSERT INTO sessions(digest,user_id,expires)
        SELECT ?,id,unixepoch()+? FROM users WHERE id=? AND password=? AND banned=0 RETURNING user_id`,digest(raw),lifespan,user.id,user.password);
      check(issued.length,401,'Please sign in again.');
      res.setHeader('Set-Cookie',cookie(raw,lifespan));
      return json({ok:true});
    }
    if (action==='logout') {
      if(sid) await db('DELETE FROM sessions WHERE digest=?',sid);
      res.setHeader('Set-Cookie',cookie('',0)); return json({ok:true});
    }
    if (action==='avatar') {
      const [pic]=await db('SELECT pixels FROM avatars WHERE user_id=?',number(q.get('id')));
      check(pic,404,'Picture unavailable.');
      res.setHeader('Content-Type','image/png'); return res.end(avatarPng(pic.pixels));
    }
    if (action==='chapter') {
      const chapter=filterChapter(q.get('chapter'));
      const rows=await db(preview+` WHERE p.chapter=? AND p.parent IS NULL AND p.id<?
        AND (p.removed=0 OR EXISTS(SELECT 1 FROM posts r WHERE r.parent=p.id AND r.removed=0)) ORDER BY p.id DESC LIMIT 21`,uid,chapter,cursor);
      const [update]=q.has('before')?[]:await db("SELECT id,body FROM posts WHERE chapter=? AND kind='update' AND removed=0 ORDER BY id DESC LIMIT 1",chapter);
      return json({...page(rows),update:update||null});
    }
    if (action==='thread') {
      const [root]=await db(preview+' WHERE p.id=? AND p.parent IS NULL',uid,number(q.get('id')));
      check(root,404,'Thread unavailable.');
      const replies=await db(preview+' WHERE p.parent=? AND p.removed=0 AND p.id<? ORDER BY p.id DESC LIMIT 21',uid,root.id,cursor);
      return json({root,...page(replies)});
    }
    signed();
    if (action==='profile') return json(page(await db(preview+' WHERE p.author=? AND p.removed=0 AND p.id<? ORDER BY p.id DESC LIMIT 21',uid,uid,cursor)));
    if (action==='notices') return json(page(await db('SELECT id,body,seen,created FROM notices WHERE recipient=? AND id<? ORDER BY id DESC LIMIT 21',uid,cursor)));
    if (action==='read') {await db('UPDATE notices SET seen=1 WHERE recipient=? AND id<=?',uid,number(b.through));return json({ok:true});}
    if (action==='password') {
      checkPassword(b.current);checkPassword(b.password);
      await rate(db,'password:'+uid,10,900);
      const [user]=await db('SELECT password FROM users WHERE id=?',uid);
      check(user && await verifyPassword(b.current,user.password),403,'Current password is incorrect.');
      const rows=await db('UPDATE users SET password=? WHERE id=? AND password=? RETURNING id',await passwordHash(b.password),uid,user.password);
      check(rows.length,409,'Please sign in again.');
      res.setHeader('Set-Cookie',cookie('',0));return json({ok:true});
    }
    if (action==='picture') {
      await rate(db,'picture:'+uid,10,600);
      check(typeof b.pixels==='string' && b.pixels.length===avatarSize*avatarSize*4 && /^[A-Za-z0-9+/]+$/.test(b.pixels),400,'Choose a valid profile image.');
      await db('INSERT INTO avatars(user_id,pixels) VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET pixels=excluded.pixels',uid,Buffer.from(b.pixels,'base64'));
      return json({ok:true});
    }
    if (action==='post') {
      const chapter=filterChapter(b.chapter), body=plain(b.body,3000,'Write between 1 and 3,000 characters.');
      const parent=b.parent==null?null:number(b.parent);
      const kind=parent?(authorized(me.role)?'answer':'reply'):(b.kind||'question');
      check(parent || ['question','feedback','update'].includes(kind),400,'Choose a post type.');
      if(kind==='update') staff();
      await rate(db,'post:'+uid,24,600);
      const [post]=await db(`INSERT INTO posts(chapter,author,parent,body,kind)
        SELECT ?,id,?,?,? FROM users WHERE id=? AND banned=0 AND (? NOT IN ('answer','update') OR role IN ('owner','admin'))
        AND (? IS NULL OR EXISTS(SELECT 1 FROM posts WHERE id=? AND chapter=? AND parent IS NULL AND removed=0))
        RETURNING id`,chapter,parent,body,kind,uid,kind,parent,parent,chapter);
      check(post,409,'This thread is no longer open.');return json(post,201);
    }
    if (action==='vote') {
      await rate(db,'vote:'+uid,120,60);
      const id=number(b.id);
      check(typeof b.liked==='boolean',400,'Choose a vote state.');
      if (b.liked) {
        const [post]=await db('SELECT id FROM posts WHERE id=? AND removed=0',id);
        check(post,404,'Comment unavailable.');
        await db('INSERT OR IGNORE INTO votes(post,voter) SELECT id,? FROM posts WHERE id=? AND removed=0',uid,id);
      } else await db('DELETE FROM votes WHERE post=? AND voter=?',id,uid);
      const [result]=await db('SELECT count(*) AS likes,EXISTS(SELECT 1 FROM votes WHERE post=? AND voter=?) AS liked FROM votes WHERE post=?',id,uid,id);
      return json(result);
    }
    staff();
    if (action==='admin') return json(page(await db(preview+' WHERE p.removed=0 AND p.id<? ORDER BY p.id DESC LIMIT 21',uid,cursor)));
    if (action==='members') return json(page(await db('SELECT id,name,role,banned FROM users WHERE id<? ORDER BY id DESC LIMIT 21',cursor)));
    if (action==='moderate') {
      const id=number(b.id);
      const canAct="EXISTS(SELECT 1 FROM users actor WHERE actor.id=? AND actor.banned=0 AND actor.role IN ('owner','admin'))";
      if (b.operation==='remove-post') {
        const rows=await db("UPDATE posts SET body='',removed=1 WHERE id=? AND removed=0 AND "+canAct+' RETURNING id',id,uid);
        check(rows.length,404,'Comment unavailable.');return json({ok:true});
      }
      // Moderators manage students. Only the owner manages another administrator.
      const target="id=? AND id<>? AND role<>'owner' AND (role='student' OR EXISTS(SELECT 1 FROM users owner WHERE owner.id=? AND owner.role='owner')) AND "+canAct;
      const args=[id,uid,uid,uid];
      const operations={
        warn: 'INSERT INTO notices(recipient,body) SELECT id,? FROM users WHERE '+target+' RETURNING id',
        ban: 'UPDATE users SET banned=1 WHERE '+target+' RETURNING id',
        unban: 'UPDATE users SET banned=0 WHERE '+target+' RETURNING id',
        promote: "UPDATE users SET role='admin' WHERE banned=0 AND role='student' AND "+target+' RETURNING id',
        demote: "UPDATE users SET role='student' WHERE role='admin' AND "+target+' RETURNING id',
        delete: 'DELETE FROM users WHERE '+target+' RETURNING id'
      };
      check(Object.hasOwn(operations,b.operation),400,'Unknown moderation action.');
      if(b.operation==='warn') args.unshift(plain(b.body,1000,'Write a warning of 1–1,000 characters.'));
      const rows=await db(operations[b.operation],...args);
      check(rows.length,403,'This action is unavailable for that account.');
      return json({ok:true});
    }
  } catch(err) {
    if (!(err instanceof HttpError)) console.error('Community database or service unavailable',err.name);
    return json({error:err instanceof HttpError?err.message:'The discussion service is unavailable. Please try again later.'},err instanceof HttpError?err.status:503);
  }
}
