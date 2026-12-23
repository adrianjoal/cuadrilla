// Compila src/ -> docs/index.html (un solo archivo con todo adentro)
import * as esbuild from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
const js = await esbuild.build({ entryPoints: ['src/main.jsx'], bundle: true, minify: true, write: false, format: 'iife', target: 'es2020', jsx: 'automatic', jsxImportSource: 'preact', charset: 'utf8', loader: { '.png': 'dataurl' } });
const css = await esbuild.build({ entryPoints: ['src/styles.css'], bundle: true, minify: true, write: false, loader: { '.woff2': 'dataurl', '.woff': 'empty' } });
const code = js.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const page = (config) => readFileSync('src/index.html', 'utf8').replace('/*CSS*/', () => css.outputFiles[0].text).replace('<!--CONFIG-->', () => config).replace('/*JS*/', () => code);
writeFileSync('docs/index.html', page('<link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icon-192.png"><link rel="apple-touch-icon" href="icon-192.png"><script src="firebase-config.js"></script>'));
writeFileSync('demo.html', page('<meta name="claude:search" content="Demostración de Cuadrilla, una app de tareas para equipos con tablero kanban, lista, calendario y avance por persona. Se entra como administradora, supervisor, miembro o solo lectura con datos ficticios, se mueven tareas y se adjuntan evidencias. Alternativa a Trello."><script>window.CUADRILLA_CONFIG={}</script>'));
await import('./rules.mjs');
console.log('listo', (page('').length / 1024).toFixed(0) + ' KB');
