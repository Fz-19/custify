// Service worker da demonstração: guarda os arquivos do app para abrir sem internet.
// NÃO guarda dados de negócio (eles ainda nem existem fora da memória). Troque CACHE ao publicar uma versão nova.
const CACHE = 'custify-shell-v5';
const SHELL = ['./', './index.html', './manifest.webmanifest',
  './src/styles/tokens.css', './src/styles/base.css', './src/styles/layout.css', './src/styles/components.css', './src/styles/pages.css', './src/styles/polish.css', './src/styles/print.css',
  './assets/fonts/DMSans-Variable.woff', './assets/brand/custify-logo.png', './assets/brand/custify-logo-slogan.png', './assets/brand/custify-simbolo.png', './assets/icons/icon-192.png',
  './src/main.js', './src/store.js', './src/data/demo.js',
  './src/lib/image.js', './src/ui/logo.js', './src/lib/money.js', './src/lib/units.js', './src/lib/dates.js', './src/lib/finance.js', './src/lib/csv.js', './src/lib/validate.js', './src/lib/html.js',
  './src/ui/icons.js', './src/ui/kit.js', './src/ui/common.js', './src/ui/chart.js',
  './src/pages/auth.js', './src/pages/onboarding.js', './src/pages/dashboard.js', './src/pages/sales.js', './src/pages/products.js', './src/pages/ingredients.js', './src/pages/inventory.js', './src/pages/expenses.js', './src/pages/channels.js', './src/pages/reports.js', './src/pages/businesses.js', './src/pages/settings.js', './src/pages/operation.js', './src/pages/today.js', './src/pages/daily-summary.js', './src/pages/receipts.js', './src/ui/comanda.js'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const req = e.request; if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // Rede primeiro (sempre a versão mais nova); se estiver offline, usa o que foi guardado.
  e.respondWith(fetch(req).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return res; }).catch(() => caches.match(req).then((r) => r || caches.match('./index.html'))));
});
