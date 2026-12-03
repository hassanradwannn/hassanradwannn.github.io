import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://hassanradwan.me',
  output: 'static',
  trailingSlash: 'always',
  build: { format: 'directory' },
});
