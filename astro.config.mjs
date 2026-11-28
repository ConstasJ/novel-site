import { defineConfig } from 'astro/config';
import vue from '@astrojs/vue';
import tailwindcss from '@tailwindcss/vite';
import { wikiArtifactsIntegration } from './src/integrations/wiki-artifacts';

// https://astro.build/config
export default defineConfig({
  site: 'https://novels.constasj.vip',
  trailingSlash: 'always',
  build: {
    format: 'directory'
  },
  integrations: [vue(), wikiArtifactsIntegration()],
  vite: {
    plugins: [tailwindcss()]
  }
});
