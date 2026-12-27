from pathlib import Path
from lxml import html as H,etree as E
from urllib.parse import urlsplit,unquote
from zipfile import ZipFile,ZIP_DEFLATED
import re,hashlib
root=Path.cwd();source=Path('/home/manjil/Documents/Codex/2026-12-26/act-as-a-top-tier-highly/outputs')
files=[x for x in root.glob('*.html') if x.name!='mathnote.html']
for p in files:
 s=p.read_text()
 if '<aside class="side"><h2>Chapters</h2>' in s:
  s=s.replace('<aside class="side"><h2>Chapters</h2>','<aside class="side"><details class="chaptermenu" open><summary>Chapters</summary>').replace('</aside>','</details></aside>')
 p.write_text(s)
with Path('assets/site.js').open('a') as f:f.write("\nconst phone=matchMedia('(max-width:650px)');function setMenus(){document.querySelectorAll('.chaptermenu').forEach(el=>el.open=!phone.matches)}setMenus();phone.addEventListener('change',setMenus);")
with Path('assets/site.css').open('a') as f:f.write('\n.chaptermenu summary{font:normal 22px Georgia,serif;margin:0 0 8px}.chaptermenu:not([open]) summary{margin:0}.hero img{object-fit:contain;background:#ece9e0}')
def norm(s):return re.sub(r'\s+','',s)
for i in range(411,416):
 pages=[p for p in files if p.name.startswith(f'bit{i}')]
 body=norm(''.join(H.fromstring(p.read_bytes()).text_content() for p in pages))
 doc=next(source.glob(f'BIT{i}*.docx'))
 n={'w':'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
 with ZipFile(doc) as z:
  xml=E.fromstring(z.read('word/document.xml'))
  for p in xml.xpath('//w:body//w:p',namespaces=n):
   t=norm(''.join(p.xpath('.//w:t/text()',namespaces=n)))
   if not t or re.match(r'^Unit\d+•',t):continue
   assert t in body,(i,t[:160])
 assert hashlib.sha256(next(source.glob(f'BIT{i}*.pdf')).read_bytes()).digest()==hashlib.sha256(Path(f'downloads/BIT{i}.pdf').read_bytes()).digest()
for p in files:
 h=H.fromstring(p.read_bytes())
 assert h.xpath('//main//a[@download]')
 for loc in h.xpath('//@href|//@src'):
  url=urlsplit(loc)
  if url.scheme:continue
  dest=(p.parent/unquote(url.path)) if url.path else p
  assert dest.is_file(),(p,loc)
  if url.fragment:assert H.fromstring(dest.read_bytes()).xpath('//*[@id=$id]',id=url.fragment),(p,loc)
 if 'chapter' in p.name:assert len(h.xpath('//*[@id="solo"]//li'))==2
 if p.name.startswith('bit414-chapter'):assert len(h.xpath('//ol[@class="working"]'))==9
print('Verified original guide paragraphs, unchanged source PDFs, all local links and images, 54 mathematics walkthroughs and 72 independent questions.')
with ZipFile('outputs/BIT Study Atlas.zip','w',ZIP_DEFLATED) as z:
 for p in sorted(files+list(Path('assets').glob('*'))+list(Path('downloads').glob('*'))):
  z.write(p,'Study Atlas/'+str(p.relative_to(root) if p.is_absolute() else p))
 print('Packaged',len(z.namelist()),'files including',len(files),'pages')
