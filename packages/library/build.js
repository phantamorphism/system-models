import fs from 'node:fs';
import { bundle, write } from '../../tools/bundle.mjs';
const here = new URL('.', import.meta.url), at = f => new URL(f, here), { version } = JSON.parse(fs.readFileSync(at('package.json'), 'utf8'));
const banner = `/*! system-models ${version}. MIT licence. ${fs.readFileSync(at('../../LICENSE'), 'utf8').match(/^Copyright.*$/m)[0]} */\n`;
write(at('dist/system-models.js'), banner + bundle(at('src/index.js')));
write(at('dist/system-models.global.js'), banner + bundle(at('src/index.js'), { global: 'SystemModels' }));
write(at('dist/parse.js'), banner + bundle(at('src/parse.js')));
write(at('dist/drawing.css'), fs.readFileSync(at('src/drawing.css')));
