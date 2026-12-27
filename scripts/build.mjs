// Only these reader-facing files belong in the static deployment.
import { cp, mkdir, readdir } from 'node:fs/promises';
const pages = (await readdir('.')).filter(name => name.endsWith('.html') && name !== 'mathnote.html');
await mkdir('dist', {recursive:true});
for (const name of [...pages, 'assets', 'downloads']) {
  await cp(name, 'dist/' + name, {recursive:true});
}
console.log('Built', pages.length, 'pages plus illustrations and PDF downloads.');
