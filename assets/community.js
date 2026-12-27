(() => {
  'use strict';
  const view=document.querySelector('[data-view]'), nav=document.querySelector('.account-link'), inbox=document.querySelector('.inbox-link');
  const online=location.protocol!=='file:', api='/api/community';
  const typeNames={question:'Question',feedback:'Correction or feedback',answer:'Admin answer',reply:'Reply',update:'Chapter update'};
  let user=null;
  function el(tag,cls,text) {
    const node=document.createElement(tag);
    if(cls) node.className=cls;
    if(text!==undefined) node.textContent=text;
    return node;
  }
  function link(text,href,cls='route') {
    const a=el('a',cls,text);a.href=href;return a;
  }
  function status(parent) {
    const msg=el('p','message');msg.setAttribute('role','status');parent.append(msg);return msg;
  }
  function button(parent,label,fn,cls='btn light',msg=null) {
    const btn=el('button',cls,label);btn.type='button';
    btn.onclick=async()=>{
      btn.disabled=true;
      try {await fn(btn);} catch(err) {(msg||status(parent)).textContent=err.message;}
      finally {btn.disabled=false;}
    };
    parent.append(btn);return btn;
  }
  async function request(action,body=null,params={}) {
    const query=new URLSearchParams({action,...params});
    let res,data;
    try {
      res=await fetch(api+'?'+query,{credentials:'same-origin',cache:'no-store',
        ...(body===null?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});
      data=await res.json();
    } catch {throw Error('Could not reach the discussion service. Check your connection and try again.');}
    if(!res.ok) throw Error(data.error||'The request could not be completed.');
    return data;
  }
  const fmt=seconds=>new Date(seconds*1000).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});
  const chapterName=id=>id.toUpperCase().replace('-CHAPTER-',' · Chapter ');
  const threadUrl=p=>p.chapter+'.html?thread='+(p.parent||p.id)+'#discussion';
  function loginUrl() {return 'login.html?next='+encodeURIComponent(location.pathname+location.search+(view?.dataset.view==='chapter'?'#discussion':location.hash));}
  function destination() {
    const raw=new URLSearchParams(location.search).get('next');
    if(!raw) return 'profile.html';
    const url=new URL(raw,location.origin);
    return url.origin===location.origin && /^\/(?:bit41[1-5](?:-chapter-\d+)?|profile|admin|index)\.html$/.test(url.pathname)?url.pathname+url.search+url.hash:'profile.html';
  }
  function paintNav() {
    nav.textContent=user?'My profile':'Sign in';nav.href=user?'profile.html':loginUrl();
    inbox.hidden=!user;inbox.textContent='Notifications'+(user?.unread?' ('+user.unread+')':'');
  }
  async function session() {user=(await request('session')).user;paintNav();}
  function avatar(name,id,large=false) {
    const cls='avatar'+(large?' large':'');
    if(!id) return el('span',cls,(name||'–').split(' ').slice(0,2).map(x=>x[0]).join('').toUpperCase());
    const img=el('img',cls);img.alt='';img.loading='lazy';img.src=api+'?action=avatar&id='+id;return img;
  }
  function field(form,label,type,attrs={}) {
    const wrap=el('label','',label),input=el(type==='textarea'?'textarea':'input');
    if(type!=='textarea') input.type=type;
    Object.assign(input,attrs);wrap.append(input);form.append(wrap);return input;
  }
  function submit(form,label,fn) {
    const btn=el('button','btn',label);btn.type='submit';
    const row=el('div','row');row.append(btn);form.append(row);
    const msg=status(form);
    form.onsubmit=async event=>{
      event.preventDefault();if(btn.disabled)return;btn.disabled=true;msg.textContent='';
      try{await fn(msg);}catch(err){msg.textContent=err.message;}finally{btn.disabled=false;}
    };
  }
  function signInPrompt(parent) {parent.append(link('Sign in to participate',loginUrl(),'btn light'));}
  function login() {
    view.replaceChildren();
    if(user){view.append(el('p','','Signed in as '+user.name+'.'),link('Open my profile','profile.html','btn'));return;}
    const box=el('section','box authbox');view.append(box);
    function render(create) {
      box.replaceChildren(el('h2','',create?'Create an account':'Sign in'));
      const form=el('form','form');box.append(form);
      const name=field(form,'Username','text',{required:true,minLength:3,maxLength:48,autoComplete:'username'});
      const pw=field(form,'Password','password',{required:true,minLength:10,maxLength:128,autoComplete:create?'new-password':'current-password'});
      if(create) form.append(el('small','quiet','Choose a public username and a password of at least 10 characters.'));
      submit(form,create?'Create account':'Sign in',async()=>{
        await request(create?'signup':'login',{name:name.value,password:pw.value});
        location.assign(destination());
      });
      button(box,create?'Already registered? Sign in':'New here? Create an account',()=>render(!create),'text-action');
    }
    render(false);
  }
  async function listing(parent,action,params,render,empty,first=null) {
    let cursor;
    const items=el('div'),controls=el('div','row');parent.append(items,controls);
    async function load(data) {
      data ||= await request(action,null,{...params,...(cursor?{before:cursor}:{})});
      if(!cursor && !data.items.length) items.append(el('p','quiet',empty));
      for(const item of data.items) items.append(render(item));
      cursor=data.items.at(-1)?.id;
      controls.replaceChildren();
      if(data.more) button(controls,'Load older entries',()=>load(),'btn light');
    }
    await load(first);
  }
  function postCard(p,context) {
    const official=!p.removed && ['answer','update'].includes(p.kind);
    const card=el('article','post'+(official?' official':''));
    const top=el('div','row spread'),who=el('div','row');
    who.append(avatar(p.author,p.avatar),el('strong','',p.author||'Removed'),el('span','stamp',fmt(p.created)));
    top.append(who,el('span','pill',p.removed?'Removed':typeNames[p.kind]));
    card.append(top);
    if(context==='profile'||context==='admin') card.append(el('small','quiet',chapterName(p.chapter)));
    card.append(el('p','post-body',p.removed?'This comment was removed.':p.body));
    const tools=el('div','row');card.append(tools);
    if(!p.removed && user) {
      const label=()=> (p.liked?'Liked':'Like')+' · '+p.likes;
      const vote=button(tools,label(),async btn=>{
        Object.assign(p,await request('vote',{id:p.id,liked:!p.liked}));
        btn.textContent=label();btn.setAttribute('aria-pressed',String(Boolean(p.liked)));
      },'btn light vote');
      vote.setAttribute('aria-pressed',String(Boolean(p.liked)));
    } else if(!p.removed) tools.append(el('span','quiet',p.likes+' likes'));
    if(context!=='thread') tools.append(link(p.parent?'Open thread':'View thread · '+p.replies+' '+(p.replies===1?'reply':'replies'),threadUrl(p)));
    if(context==='admin') button(tools,'Remove comment',async()=>{
      if(!confirm('Remove this comment? Other students’ replies will stay visible.')) return;
      await request('moderate',{operation:'remove-post',id:p.id});card.replaceWith(el('p','quiet','Comment removed.'));
    },'text-action danger');
    return card;
  }
  function composer(parent,chapter,thread,done) {
    const box=el('div','box');parent.append(box);
    if(!user){signInPrompt(box);return;}
    const form=el('form','form');box.append(form);
    form.append(el('h3','',thread?(user.role==='student'?'Reply to this thread':'Post an admin answer'):'Start a discussion'));
    let kind;
    if(!thread) {
      const label=el('label','','Post type');kind=el('select');
      const types=user.role==='student'?['question','feedback']:['question','feedback','update'];
      for(const k of types) kind.append(new Option(typeNames[k],k));
      label.append(kind);form.append(label);
    }
    const body=field(form,thread?'Your reply':'Your message','textarea',{required:true,maxLength:3000});
    submit(form,thread?'Post reply':'Publish post',async()=>{
      const post=await request('post',{chapter,parent:thread||null,kind:kind?.value,body:body.value});
      await done(post.id);
    });
  }
  async function chapter() {
    const feed=view.querySelector('.discussion-feed'),id=view.dataset.chapter;
    const thread=new URLSearchParams(location.search).get('thread');
    feed.replaceChildren();
    if(thread) {
      feed.append(link('← All chapter discussions',id+'.html#discussion'));
      const data=await request('thread',null,{id:thread});
      if(data.root.chapter!==id) throw Error('This thread belongs to a different chapter.');
      feed.append(postCard(data.root,'thread'));
      if(!data.root.removed) composer(feed,id,data.root.id,()=>chapter());
      const replies=el('section','reply-list');replies.append(el('h3','','Replies'));feed.append(replies);
      await listing(replies,'thread',{id:thread},p=>postCard(p,'thread'),'No replies yet.',data);
    } else {
      composer(feed,id,null,postId=>location.assign(threadUrl({id:postId,chapter:id})));
      const data=await request('chapter',null,{chapter:id});
      if(data.update) {
        const update=el('aside','community');
        const note=el('div','post official');
        note.append(el('strong','','Latest chapter update'),el('p','post-body',data.update.body),link('Discuss this update',threadUrl({...data.update,chapter:id})));
        update.append(note);document.querySelector('.article .jump').after(update);
      }
      await listing(feed,'chapter',{chapter:id},p=>postCard(p,'chapter'),'No posts yet. You can start the first discussion.',data);
    }
  }
  async function imagePixels(file) {
    if(!file || !['image/jpeg','image/png','image/webp'].includes(file.type) || file.size>5*1024*1024) throw Error('Choose a JPG, PNG or WebP file under 5 MiB.');
    const bitmap=await createImageBitmap(file);
    try {
      const size=96,canvas=document.createElement('canvas');canvas.width=canvas.height=size;
      const ctx=canvas.getContext('2d'),side=Math.min(bitmap.width,bitmap.height);
      ctx.fillStyle='#fff';ctx.fillRect(0,0,size,size);
      ctx.drawImage(bitmap,(bitmap.width-side)/2,(bitmap.height-side)/2,side,side,0,0,size,size);
      const bytes=ctx.getImageData(0,0,size,size).data, rgb=[];
      for(let i=0;i<bytes.length;i+=4)rgb.push(bytes[i],bytes[i+1],bytes[i+2]);
      return btoa(String.fromCharCode(...rgb));
    } finally {bitmap.close();}
  }
  async function profile() {
    view.replaceChildren();
    if(!user){signInPrompt(view);return;}
    const box=el('section','box'),identity=el('div','row');
    identity.append(avatar(user.name,user.avatar?user.id:null,true),el('h2','',user.name),el('span','pill',user.role));
    box.append(identity);view.append(box);
    const tools=el('div','row');box.append(tools);
    if(user.role!=='student') tools.append(link('Open moderation desk','admin.html','btn'));
    button(tools,'Sign out',async()=>{await request('logout',{});location.assign('index.html');});
    const edit=el('details','box');edit.append(el('summary','','Profile picture and password'));view.append(edit);
    const image=el('form','form');edit.append(image);
    const file=field(image,'Profile picture · JPG, PNG or WebP','file',{accept:'image/jpeg,image/png,image/webp',required:true});
    submit(image,'Save picture',async msg=>{
      await request('picture',{pixels:await imagePixels(file.files[0])});user.avatar=1;
      identity.firstChild.replaceWith(avatar(user.name,user.id,true));msg.textContent='Profile picture saved.';file.value='';
    });
    const pw=el('form','form');edit.append(pw);
    const current=field(pw,'Current password','password',{autoComplete:'current-password',required:true,maxLength:128});
    const next=field(pw,'New password','password',{autoComplete:'new-password',minLength:10,maxLength:128,required:true});
    submit(pw,'Change password and sign out',async()=>{await request('password',{current:current.value,password:next.value});location.assign('login.html');});
    const notes=el('section','box');notes.id='notifications';notes.tabIndex=-1;notes.append(el('h2','','Notifications'));
    view.append(notes);
    const data=await request('notices');
    if(user.unread && data.items.length) button(notes,'Mark all as read',async()=>{await request('read',{through:data.items[0].id});await session();await profile();});
    await listing(notes,'notices',{},n=>{
      const item=el('div','notice');item.append(el('strong','',(n.seen?'Warning':'Unread warning')+' · '+fmt(n.created)),el('p','',n.body));return item;
    },'You have no notifications.',data);
    const posts=el('section');posts.append(el('h2','','Your comments'));view.append(posts);
    await listing(posts,'profile',{},p=>postCard(p,'profile'),'Your chapter questions and replies will appear here.');
    if(location.hash==='#notifications') notes.focus();
  }
  function memberCard(member) {
    const card=el('section','post');
    card.append(el('strong','',member.name),el('p','quiet',member.role+(member.banned?' · banned':' · active')));
    if(member.id===user.id || member.role==='owner' || (member.role==='admin' && user.role!=='owner')) return card;
    const form=el('form','form'),choice=el('select'),label=el('label','','Account action');
    const opts=[['warn','Send warning'],[member.banned?'unban':'ban',member.banned?'Restore access':'Ban account']];
    if(!member.banned && member.role==='student')opts.push(['promote','Make administrator']);
    if(member.role==='admin')opts.push(['demote','Remove administrator privileges']);
    opts.push(['delete','Delete account']);
    for(const [v,t] of opts)choice.append(new Option(t,v));
    label.append(choice);form.append(label);card.append(form);
    const reason=field(form,'Private warning message','textarea',{required:true,maxLength:1000});
    choice.onchange=()=>{reason.parentElement.hidden=choice.value!=='warn';reason.required=choice.value==='warn';};
    submit(form,'Apply action',async msg=>{
      const op=choice.value;
      if(op!=='warn' && !confirm(choice.selectedOptions[0].text+' for '+member.name+'?'+(op==='delete'?' This permanently removes their data.':'')))return;
      await request('moderate',{id:member.id,operation:op,body:reason.value});
      if(op==='warn'){msg.textContent='Warning delivered.';reason.value='';return;}
      if(op==='delete'){card.replaceWith(el('p','quiet','Account deleted.'));return;}
      if(op==='ban'||op==='unban')member.banned=op==='ban';
      if(op==='promote'||op==='demote')member.role=op==='promote'?'admin':'student';
      card.replaceWith(memberCard(member));
    });
    return card;
  }
  async function admin() {
    view.replaceChildren();
    if(!user){signInPrompt(view);return;}
    if(user.role==='student'){view.append(el('p','','Administrator access required.'));return;}
    const nav=el('div','row'),panel=el('section');view.append(nav,panel);
    nav.append(link('All comments','admin.html','btn light'),link('Accounts','admin.html?tab=accounts','btn light'));
    const accounts=new URLSearchParams(location.search).get('tab')==='accounts';
    panel.append(el('h2','',accounts?'Community accounts':'Comments across all chapters'));
    if(!accounts) panel.append(el('p','quiet','Open a thread to publish a highlighted answer. Use “Chapter update” in a chapter to publish a correction.'));
    await listing(panel,accounts?'members':'admin',{},accounts?memberCard:p=>postCard(p,'admin'),accounts?'No accounts.':'No comments to review.');
  }
  async function start() {
    if(!online) {
      if(view) {
        const panel=view.querySelector('.discussion-feed')||view;
        const page=location.pathname.split('/').pop()||'index.html';
        panel.replaceChildren(link('Open the live study community ↗','https://notespage.vercel.app/'+encodeURIComponent(page)+(view.dataset.view==='chapter'?'#discussion':''),'btn light'));
      }
      return;
    }
    await session();
    const render={login,profile,chapter,admin}[view?.dataset.view];
    if(render) await render();
  }
  start().catch(err=>{
    if(!view)return;
    const panel=view.querySelector('.discussion-feed')||view;
    const msg=el('p','message',err.message);msg.setAttribute('role','alert');
    panel.querySelector('.loading')?.remove();panel.append(msg);button(panel,'Try again',()=>location.reload(),'text-action');
  });
  if(online) {
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)session().catch(()=>{});});
    setInterval(()=>{if(user && !document.hidden)session().catch(()=>{});},60000);
  }
})();
