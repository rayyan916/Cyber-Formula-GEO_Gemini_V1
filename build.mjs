import fs from 'node:fs';
import { build } from 'esbuild';
const read = (p) => fs.readFileSync(p, 'utf8'),
  url = (p, m) => 'data:' + m + ';base64,' + fs.readFileSync('src/' + p).toString('base64');
const frames = fs
  .readdirSync('src/frames')
  .filter((s) => s.endsWith('.webp'))
  .sort();

const frameCode =
  frames.map((s, j) => 'import im' + j + ' from "./frames/' + s + '";').join('\n') +
  '\nexport default {' +
  frames.map((s, j) => s.split('.')[0] + ':im' + j).join(',') +
  '};';
fs.writeFileSync('src/frames.js', frameCode);
const raw = read('src/app.js');
const js = (
  await build({
    stdin: { contents: raw, resolveDir: 'src', sourcefile: 'app.js' },
    bundle: true,
    write: false,
    minify: true,
    charset: "utf8",
    legalComments: 'inline',
    target: 'es2021',
    loader: {
      '.ttf': 'dataurl',
      '.woff2': 'dataurl',
      '.webp': 'dataurl',
      '.png': 'dataurl',
      '.gz': 'dataurl',
    },
  })
).outputFiles[0].text;
let css = read('src/style.css'),
  fonts = [];
for (let [k, p, m] of [
  ['HAN', 'fonts/hk.woff2', 'font/woff2'],
  ['BAR', 'fonts/barlow.ttf', 'font/ttf'],
  ['BODYFONT', 'fonts/body.ttf', 'font/ttf'],
  ['RACE', 'vehicle/fonts/display.woff2', 'font/woff2'],
  ['COVER', 'cover.webp', 'image/webp'],
]) {
  if (k === 'COVER') css = css.replace('url(' + k + ')', () => 'url("' + url(p, m) + '")');
  else
    fonts.push([
      { HAN: 'Han', BAR: 'Dash', RACE: 'Race', BODYFONT: 'Barlow' }[k],
      url(p, m).split(',')[1],
    ]);
}
const lic = fs
  .readdirSync('src/licenses')
  .sort()
  .map((s) => read('src/licenses/' + s))
  .join('\n\n');
const fontScript =
  '<script>for(const [name,encoded] of ' +
  JSON.stringify(fonts) +
  '){try{document.fonts.add(new FontFace(name,Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)),{weight:"100 1000"}))}catch(e){console.warn(e)}}</script>';
const output = read('src/shell.html')
  .replace('<style>', () => fontScript + '<style>')
  .replace('/*STYLE*/', () => css)
  .replace('/*GAME*/', () => js.replace(/<\/script/gi, '<\\/script'))
  .replace('</head>', () => '<script id="licences" type="text/plain">' + lic + '</script></head>');
fs.writeFileSync('index.html', output);
console.log('Single-page game:', (output.length / 1048576).toFixed(2), 'MiB');
