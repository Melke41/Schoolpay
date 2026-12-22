import { build } from 'vite';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const output = await build({
  configFile: false, publicDir: false, define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  build: {
    write: false, cssCodeSplit: false,
    lib: { entry: resolve('src/OfflineDemo.tsx'), name: 'SchoolPayDemo', formats: ['iife'] },
  },
});
const files = (Array.isArray(output) ? output[0] : output).output;
const chunks = files.filter(f => f.type === 'chunk');
if (chunks.length !== 1) throw new Error('Demo requires one self-contained script');
const css = files.filter(f => f.fileName.endsWith('.css')).map(f => f.source).join('').replace(/@font-face\s*\{[^}]*\}/g,'');
if (!css || /url\((?!['"]?data:)/.test(css)) throw new Error('Unexpected external stylesheet asset');
const js = chunks[0].code.replace(/<\/script/gi,'<\\/script');
const page = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>SchoolPay offline demo</title><style>${css}</style></head>
<body><div id="root"></div><script>${js}</script></body></html>`;
await mkdir('dist-demo',{recursive:true});
await writeFile('dist-demo/SchoolPay-demo.html',page);
