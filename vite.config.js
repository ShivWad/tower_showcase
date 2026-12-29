import { defineConfig } from 'vite';

// Relative asset paths so the built site works from any sub-path (e.g. GitHub Pages project sites).
export default defineConfig({
  base: './',
  // index.html is the start page; static hosts serve the other two at /tower and /house
  build: { rolldownOptions: { input: ['index.html', 'tower.html', 'house.html'] } },
});
