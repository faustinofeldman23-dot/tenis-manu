// Arma la carpeta .amplify-hosting que espera AWS Amplify Hosting:
// static/ (la página) + compute/default/ (las funciones de /api) + deploy-manifest.json
import { cpSync, mkdirSync, rmSync, writeFileSync, readdirSync } from 'node:fs';

const out = '.amplify-hosting';
rmSync(out, { recursive: true, force: true });
mkdirSync(`${out}/static`, { recursive: true });
mkdirSync(`${out}/compute/default`, { recursive: true });

for (const f of ['index.html', 'style.css', 'app.js', 'data.js', 'sky.json', 'manifest.json', 'icons']) {
  cpSync(f, `${out}/static/${f}`, { recursive: true });
}
cpSync('api', `${out}/compute/default/api`, { recursive: true });
cpSync('amplify/server.mjs', `${out}/compute/default/server.mjs`);
writeFileSync(`${out}/compute/default/package.json`, JSON.stringify({ type: 'module', private: true }));

writeFileSync(`${out}/deploy-manifest.json`, JSON.stringify({
  version: 1,
  framework: { name: 'planeta-en-vivo', version: '1.0.0' },
  routes: [
    { path: '/api/*', target: { kind: 'Compute', src: 'default' } },
    { path: '/*', target: { kind: 'Static', cacheControl: 'public, max-age=0, must-revalidate' } },
  ],
  computeResources: [{ name: 'default', runtime: 'nodejs20.x', entrypoint: 'server.mjs' }],
}, null, 2));

console.log('Listo:', readdirSync(`${out}/compute/default/api`).length, 'funciones');
