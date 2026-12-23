// @ts-check
import { defineConfig } from 'astro/config';
import { workspaceStyles } from './scripts/workspace-css.mjs';
import svelte from '@astrojs/svelte';
import tailwindcss from '@tailwindcss/vite';

// NOTE: vite-plugin-monaco-editor was removed. EditorTab.svelte already
// loads Monaco's workers via Vite's native `?worker` import syntax
// (search for "monaco-editor/esm/vs/.../worker?worker" in EditorTab),
// which produces worker chunks at build time without needing the plugin.
// The plugin also had a Windows path-joining bug that broke `tauri build`
// on windows-latest (it would mkdir a path like
// "D:\a\repo\repo\D:\a\repo\repo\dist\monacoeditorwork" and crash).

export default defineConfig({
  site: 'https://convertflow.live',
  integrations: [svelte(), workspaceStyles()],
  output: 'static',
  // Section apps (scripts/build-flavor.mjs) build into their own folder.
  outDir: process.env.APP_OUT_DIR || './dist',
  vite: {
    // A worktree sharing node_modules keeps its own pre-bundle cache, so two dev servers never invalidate each other's deps.
    ...(process.env.CF_DEV_FS_ALLOW ? { cacheDir: 'node_modules.vite-worktree' } : {}),
    plugins: [
      tailwindcss(),
    ],
    optimizeDeps: {
      // monaco-editor is excluded because Vite's pre-bundling chokes on
      // its dynamic worker/language imports. We let it load uncompiled in
      // dev (EditorTab.svelte's `await import('monaco-editor')` + the
      // `?worker` imports handle this), and Rollup's prod build chunks
      // it via the manualChunks() function below.
      //
      // @huggingface/transformers + onnxruntime-node: the transformers
      // package ships with an `onnxruntime-node` Node fallback that tries
      // to require a platform-specific native binding (.node file).
      // On Apple Silicon this points at darwin-x64 and crashes.
      // We only ever use the BROWSER backend (WebGPU/WASM) anyway, so
      // excluding these from Vite's pre-bundle keeps it from walking
      // into the Node-only path.
      // Tool libraries are loaded lazily; pre-bundling them up front stops the dev server
      // from re-optimising (and reloading the page) the first time a tool needs one.
      include: ['apache-arrow', 'katex', 'yaml', 'pdf-lib', '@cantoo/pdf-lib', 'qrcode', 'jsqr', 'jszip', 'gifenc', 'gifuct-js', 'xlsx', 'mammoth', 'docx', 'pptxgenjs', 'heic-to', 'lottie-web/build/player/lottie_svg', 'figlet', 'graphql', 'imagetracerjs', '@pdf-lib/fontkit', 'three', 'three/addons/controls/OrbitControls.js', 'three/addons/loaders/STLLoader.js', 'three/addons/loaders/OBJLoader.js', 'three/addons/loaders/GLTFLoader.js', 'three/addons/loaders/3MFLoader.js', 'three/addons/loaders/PLYLoader.js', 'three/addons/exporters/STLExporter.js', 'three/addons/exporters/OBJExporter.js', 'three/addons/exporters/GLTFExporter.js', 'three/addons/exporters/PLYExporter.js', 'roughjs', 'perfect-freehand'],
      exclude: ['7z-wasm', 'brotli-wasm', '@bokuweb/zstd-wasm', '@ffmpeg/ffmpeg', '@ffmpeg/util', 'pdfjs-dist', 'parquet-wasm', 'monaco-editor', '@huggingface/transformers', 'onnxruntime-node'],
    },
    ssr: {
      // Don't try to externalize / evaluate transformers.js or its Node
      // fallback during SSR — the browser-only modules can't load in Node
      // and we don't actually render embedding UI on the server.
      external: ['@huggingface/transformers', 'onnxruntime-node'],
      noExternal: [],
    },
    // Build outputs (flavor bundles, Tauri/Android targets) change constantly during app builds; watching them reloads the dev page.
    server: {
      watch: { ignored: ['**/dist-flavor/**', '**/src-tauri/target/**', '**/src-tauri/gen/**'] },
      // A git worktree that links node_modules from the main checkout sets CF_DEV_FS_ALLOW to that checkout.
      ...(process.env.CF_DEV_FS_ALLOW ? { fs: { allow: [process.cwd(), process.env.CF_DEV_FS_ALLOW] } } : {}),
    },
    worker: {
      format: 'es',
    },
    build: {
      chunkSizeWarningLimit: 3000,
      rollupOptions: {
        output: {
          manualChunks(id) {
            // Rollup's preload helper is imported by every component; left alone it lands inside the first manual
            // chunk (Monaco, ~1 MB), which would then load on every page. Keep it in its own tiny chunk.
            if (id.includes('vite/preload-helper') || id.includes('vite/modulepreload-polyfill') || id.includes('commonjsHelpers')) return 'preload';
            if (id.includes('node_modules/js-tiktoken')) {
              return 'tiktoken';
            }
            if (id.includes('node_modules/@codemirror') || id.includes('node_modules/@lezer')) {
              return 'codemirror';
            }
            if (id.includes('node_modules/monaco-editor')) {
              return 'monaco';
            }
          },
        },
      },
    },
  },
});
