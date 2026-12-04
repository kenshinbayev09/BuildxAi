import { build } from 'esbuild';
import fs from 'fs';
const root = new URL('.', import.meta.url).pathname.replace(/\/$/, '');
const r = await build({
  entryPoints: [root + '/js/app.js'], bundle: true, format: 'esm', minify: true, write: false, target: 'es2020',
  alias: { 'three': root + '/vendor/three/three.module.js' },
  plugins: [{ name: 'addons', setup(b) { b.onResolve({ filter: /^three\/addons\// }, a => ({ path: root + '/vendor/three/addons/' + a.path.slice('three/addons/'.length) })); } }],
});
let js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const css = fs.readFileSync(root + '/css/style.css', 'utf8');
let html = fs.readFileSync(root + '/dev.html', 'utf8');
html = html.replace('<link rel="stylesheet" href="css/style.css">', '<style>\n' + css + '\n</style>');
html = html.replace(/<script type="importmap">[\s\S]*?<\/script>\n/, '');
html = html.replace('<script src="vendor/qrcode/qrcode.js"></script>', () => '<script>\n' + fs.readFileSync(root + '/vendor/qrcode/qrcode.js', 'utf8').replace(/<\/script/gi, '<\\/script') + '\n</script>');
html = html.replace('<script type="module" src="js/app.js"></script>', () => '<script type="module">\n' + js + '\n</script>');
fs.writeFileSync(root + '/index.html', html);
console.log('bytes', html.length);
