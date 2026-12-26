// Baut die Webseite: node build.mjs  ->  dist/
// Alle Firmendaten stehen in site.config.json.
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';

const root = new URL('.', import.meta.url);
const at = p => new URL(p, root);
const cfg = JSON.parse(readFileSync(at('site.config.json'), 'utf8'));
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

const offen = '<span class="offen">wird nach der Gründung ergänzt</span>';
const werte = { ...cfg, name: `${cfg.marke} ${cfg.zusatz}`, jahr: new Date().getFullYear() };
const schalter = {
  geplant: !cfg.gegruendet,
  gegruendet: cfg.gegruendet,
  gesperrt: !cfg.suchmaschinen,
  email: !!cfg.email, keineEmail: !cfg.email,
  telefon: !!cfg.telefon, url: !!cfg.url,
};

const fuellen = t => t
  .replace(/\{\{#(\w+)\}\}([\s\S]*?)\{\{\/\1\}\}/g, (_, k, inhalt) => {
    if (!(k in schalter)) throw new Error(`Unbekannter Schalter: ${k}`);
    return schalter[k] ? inhalt : '';
  })
  .replace(/\{\{(\w+)\}\}/g, (_, k) => {
    if (!(k in werte)) throw new Error(`Unbekannter Platzhalter: ${k}`);
    return werte[k] === '' ? offen : esc(werte[k]);
  });

if (cfg.gegruendet) {
  const fehlt = ['adresse', 'email', 'firmenbuchnummer', 'firmenbuchgericht', 'geschaeftsfuehrung'].filter(k => !cfg[k]);
  if (fehlt.length) throw new Error(`Für das Impressum fehlen in site.config.json: ${fehlt.join(', ')}`);
}

rmSync(at('dist'), { recursive: true, force: true });
mkdirSync(at('dist'));
for (const f of readdirSync(at('src'))) {
  if (f.endsWith('.html')) writeFileSync(at(`dist/${f}`), fuellen(readFileSync(at(`src/${f}`), 'utf8')));
  else cpSync(at(`src/${f}`), at(`dist/${f}`), { recursive: true });
}
writeFileSync(at('dist/robots.txt'), `User-agent: *\n${cfg.suchmaschinen ? 'Allow' : 'Disallow'}: /\n`);
console.log('dist/ gebaut für', werte.name);
