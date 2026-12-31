import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { build as esbuild, type Plugin as EsbuildPlugin } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { readdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { words } from './vite.words';

/*
 * 2026-11-01 — KaTeX (Wzory, `ui/tex/`) bringt jede seiner 20 Schriften dreimal: woff2, woff, ttf. Jeder
 * Browser, der die App trägt (auch die WebView der Android-App), liest woff2 — die anderen beiden lägen nur
 * als 900 kB totes Gewicht in `docs/`. Hier fallen sie aus dem CSS, bevor Vite ihre Dateien sucht.
 */
const katexWoff2: Plugin = {
  name: 'katex-woff2',
  enforce: 'pre',
  transform(code, id) {
    if (!/[\\/]katex[\\/]dist[\\/]katex(?:\.min)?\.css$/.test(id.split('?')[0] ?? '')) return null;
    return {
      code: code.replace(/,\s*url\([^)]*\.woff\)\s*format\("woff"\)/g, '').replace(/,\s*url\([^)]*\.ttf\)\s*format\("truetype"\)/g, ''),
      map: null
    };
  }
};

/*
 * 2026-12-11 — DER SERVICE WORKER DER MEDIEN (`src/mediaSw.ts` → `media-sw.js`, documentation/cogita-layers/DESIGN.md §5):
 * EINE Datei ohne Importe unter festem Namen an der Wurzel (ein Service Worker als Modul geht nicht in jedem Browser, und
 * sein Name darf sich nicht mit jedem Bau ändern). esbuild bündelt ihn mit dem Kernel (`core/crypto.ts`); die Sprachen der
 * App braucht er nicht — `./i18n` des Kernels wird durch einen Platzhalter ersetzt (sonst käme React mit).
 */
const noI18n: EsbuildPlugin = {
  name: 'media-sw-no-i18n',
  setup(b) {
    b.onResolve({ filter: /^\.\/i18n$/ }, () => ({ path: 'i18n', namespace: 'media-sw-i18n' }));
    b.onLoad({ filter: /.*/, namespace: 'media-sw-i18n' }, () => ({ contents: 'export const t = (k) => k;', loader: 'js' }));
  }
};
async function mediaWorkerCode(minify: boolean): Promise<string> {
  const out = await esbuild({
    entryPoints: [fileURLToPath(new URL('./src/mediaSw.ts', import.meta.url))],
    bundle: true, write: false, format: 'iife', target: 'es2020', minify, plugins: [noI18n], logLevel: 'error'
  });
  return out.outputFiles[0]?.text ?? '';
}
const mediaWorker: Plugin = {
  name: 'media-sw',
  configureServer(server) {
    server.middlewares.use('/media-sw.js', (_req, res) => {
      void mediaWorkerCode(false).then((code) => {
        res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.end(code);
      }, (error: unknown) => { res.statusCode = 500; res.end(String(error)); });
    });
  },
  async generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'media-sw.js', source: await mediaWorkerCode(true) });
  }
};

/*
 * 2026-12-25 — DIE MODELLE DES CANTORIUMS (documentation/CANTORIUM.md "Models and licences"): `public/cantorium/models/` hält,
 * was `scripts/cantorium-models.mjs` geholt hat (git-ignoriert, bis zu Hunderten MB). Vite kopierte es sonst in jeden Bau —
 * und damit in `docs/`, das in git liegt. Nur mit `CANTORIUM_MODELS=1` gehen sie mit; ohne sie arbeitet das Cantorium mit
 * seinen eigenen Wegen (pYIN, Stufen A/B), und ein Modell lässt sich aus einer Datei einsetzen.
 */
const cantoriumModelsOut = (): Plugin => {
  let outDir = '';
  return {
    name: 'cantorium-models-out',
    apply: 'build',
    configResolved(config) { outDir = resolve(config.root, config.build.outDir); },
    closeBundle() {
      if (process.env.CANTORIUM_MODELS === '1' || outDir === '') return;
      rmSync(join(outDir, 'cantorium', 'models'), { recursive: true, force: true });
      /* public/cantorium holds nothing else: no empty folder in the build either. */
      try { if (readdirSync(join(outDir, 'cantorium')).length === 0) rmSync(join(outDir, 'cantorium'), { recursive: true, force: true }); } catch { /* not there */ }
    }
  };
};

/*
 * 2026-12-30 — THE STATIC PAGES IN DEVELOPMENT: `/regulamin/` is a folder in `public/` with an `index.html`. The web server and
 * `vite preview` answer it with that file; the development server would answer with the app.
 */
const staticPages: Plugin = {
  name: 'static-pages',
  configureServer(server) {
    server.middlewares.use((req, _res, next) => {
      req.url = req.url?.replace(/^\/(prywatnosc|regulamin|ochrona-dzieci|usun-konto)\/(?=$|\?)/, '/$1/index.html');
      next();
    });
  }
};

export default defineConfig({
  plugins: [staticPages, katexWoff2, mediaWorker, cantoriumModelsOut(), react(), words()],
  base: '/',
  server: {
    proxy: {
      // Die Plattform (backend/Api) in der Entwicklung unter demselben Ursprung.
      //
      // Ohne diesen Umweg läge der Entwicklungsserver auf :5173 und die API auf
      // einem eigenen Port — das ist seitenübergreifend, und ein SameSite=Lax-
      // Cookie käme nie zurück: ein Ursprung, kein CORS, und das Sitzungskeks
      // kommt zurück. Seine Routen liegen an der Wurzel, deshalb wird /api
      // abgeschnitten. (Der Umweg `/rc` des Altbestands ist mit ihm gegangen.)
      //
      // 0109 — auch der WebSocket der Sitzungen (SignalR, `/api/cogita/hub`).
      '/api': {
        target: process.env.VITE_APP_API_ORIGIN ?? 'http://localhost:50994',
        changeOrigin: false,
        ws: true,
        rewrite: (path) => path.replace(/^\/api/, '')
      }
    }
  },
  worker: {
    format: 'es'
  },
  build: {
    rollupOptions: {
      /*
       * 0076 — zwei Einstiege: die Seite, und der Läufer der App
       * (`runner.html`), den die App im Hintergrund in eine unsichtbare
       * WebView lädt, um Meldungen mit Inhalt zu füllen. Er teilt die Bündel
       * des Neubaus und lädt nichts vom Altbestand.
       */
      input: {
        main: 'index.html',
        runner: 'runner.html',
        /* 2026-10-19 — das Partikel-Labor in einer eigenen Karte mit allen Kernen (public/lab-sw.js setzt seine Kopfzeilen). */
        lab: 'lab.html',
        /* 2026-10-27 — die Vorschau eines Dokuments der Seite (Assistenten über frontend/mcp/, Menschen zum Einfügen). */
        preview: 'preview.html'
      },
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            // hash-wasm (Argon2 der Anmeldung) in einem eigenen Bündel: eine
            // öffentliche Seite lädt das WebAssembly nicht mit.
            if (id.includes('/hash-wasm/')) return 'vendor-rc-crypto';

            // reactflow nur für die Ansichten, die Kästchen und Pfeile zeichnen
            // (Karten, Logik, Pfade) — nicht für jede Seite.
            if (id.includes('/reactflow/') || id.includes('/@reactflow/')) return 'vendor-flow';

            // ZXing liest Strichcodes nur, wo der Browser es nicht selbst kann
            // (`barcode.ts`) — und erst, wenn jemand scannt. Im gemeinsamen
            // Bündel lüde jede Seite 300 kB für einen Knopf in der Bibliothek.
            if (id.includes('/@zxing/')) return 'vendor-barcode';

            // Ziehen und Ablegen braucht nur der Seitenbaukasten.
            if (id.includes('/@dnd-kit/')) return 'vendor-dnd';

            // 2026-10-17 — EIN gemeinsames Bündel nur für React: was sonst aus
            // node_modules kommt (KaTeX, Monaco, QR-Codes …), geht mit der
            // Ansicht, die es braucht. Vorher lag alles in `vendor`, und jede
            // öffentliche Seite lud es vorab.
            if (/[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return 'vendor';
            return undefined;
          }
          return undefined;
        }
      }
    }
  }
});
