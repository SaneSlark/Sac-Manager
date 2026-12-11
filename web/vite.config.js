import { defineConfig, transformWithEsbuild } from 'vite'
import vue from '@vitejs/plugin-vue'

// Format the final bundle, including CSS that dependencies ship on one line.
const formatCss = {
  name: 'format-built-css',
  apply: 'build',
  generateBundle: {
    order: 'post',
    async handler(_, bundle) {
      for (const asset of Object.values(bundle)) {
        if (asset.type !== 'asset' || !asset.fileName.endsWith('.css')) continue
        const source = typeof asset.source === 'string' ? asset.source : new TextDecoder().decode(asset.source)
        const { code } = await transformWithEsbuild(source, asset.fileName, {
          loader: 'css',
          minify: false,
          charset: 'utf8',
          legalComments: 'inline',
          sourcemap: false,
        })
        asset.source = code
      }
    },
  },
}

export default defineConfig({
  plugins: [vue(), formatCss],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    // Keep the emitted JS and CSS readable.
    minify: false,
    cssMinify: false,
    rollupOptions: {
      // Fixed names (no content hash) so deployed asset paths stay stable.
      output: {
        entryFileNames: 'assets/[name].js',
        chunkFileNames: 'assets/[name].js',
        assetFileNames: 'assets/[name][extname]',
      },
    },
  },
})
