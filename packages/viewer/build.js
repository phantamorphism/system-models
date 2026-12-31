import { page, write } from '../../tools/bundle.mjs';
write(new URL('dist/index.html', import.meta.url), page(new URL('index.html', import.meta.url)));
