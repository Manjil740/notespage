document.querySelectorAll('.copy').forEach(btn=>btn.addEventListener('click',async()=>{const el=btn.previousElementSibling;try{await navigator.clipboard.writeText(el.textContent);btn.textContent='Copied ✓'}catch{const r=document.createRange();r.selectNodeContents(el);const s=getSelection();s.removeAllRanges();s.addRange(r);btn.textContent='Selected — use your copy command'}}));
document.querySelectorAll('.demo').forEach(d=>{
 const out=d.querySelector('output'),inputs=[...d.querySelectorAll('input,button')];
 function update(){const v=inputs.map(el=>el.tagName==='BUTTON'?Number(el.getAttribute('aria-pressed')==='true'):Number(el.value));
 switch(d.dataset.kind){
 case 'byte':out.textContent=v.join('')+'₂  =  '+v.reduce((a,b)=>a*2+b,0)+' decimal';break;
 case 'pointer':out.textContent='p = &a['+v[0]+']     →     *p = '+[12,8,21,6][v[0]];break;
 case 'gate':out.textContent='A = '+v[0]+'    B = '+v[1]+'    A XOR B = '+(v[0]^v[1]);break;
 case 'tangent':{const h=v[0]/100;out.textContent='h = '+h.toFixed(2)+'    slope = ((2+h)² − 4)/h = '+(4+h).toFixed(2);break;}
 case 'cost':out.textContent=v[0]+' accounts   ·   revenue Rs '+120*v[0]+'   ·   profit Rs '+(60*v[0]-6000);break;
 }}
 inputs.forEach(el=>{if(el.tagName==='BUTTON')el.addEventListener('click',()=>{const val=el.getAttribute('aria-pressed')!=='true';el.setAttribute('aria-pressed',String(val));el.textContent=el.dataset.name+' · '+Number(val);update()});else el.addEventListener('input',update)});update()
});

const phone=matchMedia('(max-width:650px)');function setMenus(){document.querySelectorAll('.chaptermenu').forEach(el=>el.open=!phone.matches)}setMenus();phone.addEventListener('change',setMenus);