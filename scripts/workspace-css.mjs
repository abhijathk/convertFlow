import { readFile, writeFile, readdir } from 'node:fs/promises';

// Astro also links the styles of lazy Svelte islands into the route HTML.
// Only omit a feature sheet if Vite lists the exact hash in its dynamic preload
// table. Global styles, inline CSS and unrecognised output stay untouched.
export function workspaceStyles() {
  return {
    name: 'workspace-styles',
    hooks: {
      'astro:build:done': async ({ dir }) => {
        const assets = new URL('_astro/', dir);
        const lazy = new Set();
        const modules = (await readdir(assets)).filter(file => /^(workspace-loaders|WorkspacePanel|TabStrip|HomeSettings|ToolView|ToolkitTab|SheetEditorTab|ConvertTab)\.[\w-]+\.js$/.test(file));
        for (const file of modules) {
          const code = await readFile(new URL(file, assets), 'utf8');
          const preload = code.split('\n', 1)[0];
          if (!preload.includes('__vite__mapDeps')) continue;
          for (const [, css] of preload.matchAll(/"(_astro\/[\w-]+\.[\w-]+\.css)"/g)) lazy.add(css);
        }
        for (const page of ['index.html', 'app/index.html']) {
          const target = new URL(page, dir);
          const html = await readFile(target, 'utf8');
          const updated = html.replace(/<link rel="stylesheet" href="\/(\_astro\/(?:[\w-]+(?:View|Tab|Dialog|Panel)|SettingsWindow)\.[\w-]+\.css)">/g,
            (link, name) => lazy.has(name) && (page.startsWith('app/') || name.startsWith('_astro/SettingsWindow.')) ? '' : link);
          if (updated !== html) await writeFile(target, updated);
        }
      }
    }
  };
}
