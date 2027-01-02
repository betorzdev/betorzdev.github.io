#!/usr/bin/env node
/* Writes one real page (HTTP 200) per old address of the two sites, each an instant redirect to its
   new one: meta refresh and canonical for the search engines and for a browser without JavaScript,
   and a script that keeps what follows ? and # (a #view=map link still opens the Map); the <template>
   it writes swallows the refresh, which would otherwise race it and lose them.
   404.html, written by hand, sends any other path to the right domain.

     node tools/make.js            writes the pages
     node tools/make.js --check    asks the live addresses: each one 200, its target the right one and 200

   The lists are closed: the old addresses stopped growing when the sites moved to their own domains.
   Only a target changes, if a site renames a page. Needs Node 22, no dependencies. */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OLD = 'https://betorzdev.github.io/';

const same = (...pages) => Object.fromEntries(pages.map((p) => [p, p]));

// The boss pages Pharloom Calculator had from 28 September to 2 October 2026: a boss's page is now the Journal.
const BOSSES = ['bell-beast', 'bell-eater', 'broodmother', 'choir-clapper', 'clover-dancers', 'cogwork-clapper',
  'cogwork-dancers', 'corrcrust-karaka', 'covetous-pilgrim', 'crawfather', 'crust-king-khann',
  'disgraced-chef-lugoli', 'father-of-the-flame', 'first-sinner', 'flintbeetle', 'forebrothers-signis-and-gron',
  'fourth-chorus', 'garmond-and-zaza', 'grand-mother-silk', 'groal-the-great', 'gurr-the-outcast', 'karak-gor',
  'lace', 'last-claw', 'last-judge', 'lost-garmond', 'lost-lace', 'moorwing', 'moss-mother', 'nyleth', 'palestag',
  'phantom', 'pinstress', 'plasmified-zango', 'raging-conchfly', 'rhinogrund', 'savage-beastfly',
  'second-sentinel', 'shakra', 'shrine-guardian-seth', 'sister-splinter', 'skarrgard', 'skarrsinger-karmelita',
  'skull-tyrant', 'summoned-saviour', 'the-unravelled', 'tormented-trobbio', 'trobbio', 'voltvyrm',
  'watcher-at-the-edge', 'widow'];

// Each site's old folder: { its page there: its page on the new domain }
const SITES = {
  'pharloom-calculator': { to: 'https://pharloomcalculator.com/', pages: {
    ...same('', 'save-analyzer/', '100-percent-checklist/', 'map/', 'hunters-journal/', 'tools-and-crests/',
      'sea-of-sorrow/', 'reelbugs/', 'es/', 'es/analizador-partida/', 'es/guia-100/', 'es/mapa/',
      'es/diario-de-caza/', 'es/herramientas-y-blasones/', 'es/sea-of-sorrow/', 'es/bichos-capturables/'),
    'damage-calculator/': 'tools-and-crests/',
    'es/calculadora-de-danio/': 'es/herramientas-y-blasones/',
    ...Object.fromEntries(BOSSES.flatMap((b) => [[`bosses/${b}/`, 'hunters-journal/'], [`es/jefes/${b}/`, 'es/diario-de-caza/']])),
  } },
  'hallownest-calculator': { to: 'https://hallownestcalculator.com/', pages: same('', 'save-analyzer/', '112-checklist/',
    'achievements/', 'charm-calculator/', 'map/', 'hunters-journal/', 'godhome/', 'boss-damage-calculator/', 'es/',
    'es/analizador-de-partida/', 'es/checklist-112/', 'es/logros/', 'es/calculadora-de-amuletos/', 'es/mapa/',
    'es/diario-del-cazador/', 'es/hogar-de-dioses/', 'es/calculadora-de-danio/') },
};

const LINKS = Object.entries(SITES).flatMap(([folder, { to, pages }]) =>
  Object.entries(pages).map(([from, page]) => ({ from: `${folder}/${from}`, to: to + page })));

const html = ({ from, to }) => {
  const es = /^[^/]+\/es\//.test(from);
  const name = to.replace(/^https:\/\/|\/$/g, '');
  return `<!DOCTYPE html>
<html lang="${es ? 'es' : 'en'}"><head><meta charset="utf-8"><title>${name}</title>
<meta name="viewport" content="width=device-width">
<link rel="canonical" href="${to}">
<script>if (location.search || location.hash) { location.replace('${to}' + location.search + location.hash); document.write('<template>'); }</script>
<meta http-equiv="refresh" content="0; url=${to}"></head>
<body><p>${es ? 'Esta página está ahora en' : 'This page is now at'} <a href="${to}">${name}</a>.</p></body></html>
`;
};

function write() {
  for (const folder of Object.keys(SITES)) fs.rmSync(path.join(ROOT, folder), { recursive: true, force: true });
  for (const l of LINKS) {
    const dir = path.join(ROOT, l.from);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'index.html'), html(l));
  }
  console.log(`${LINKS.length} pages written`);
}

async function check() {
  const targets = new Map();
  let bad = 0;
  for (const l of LINKS) {
    const r = await fetch(OLD + l.from, { redirect: 'manual', cache: 'no-store' });
    const body = await r.text();
    const to = (/http-equiv="refresh" content="0; url=([^"]+)"/.exec(body) || [])[1];
    const canon = (/rel="canonical" href="([^"]+)"/.exec(body) || [])[1];
    if (!targets.has(l.to)) targets.set(l.to, (await fetch(l.to, { redirect: 'manual' })).status);
    const ok = r.status === 200 && to === l.to && canon === l.to && targets.get(l.to) === 200;
    if (!ok) bad++;
    console.log(`${ok ? 'ok ' : 'BAD'} ${r.status} /${l.from} -> ${to || '?'} ${targets.get(l.to)}`);
  }
  console.log(`${LINKS.length - bad} of ${LINKS.length} right, ${targets.size} targets`);
  process.exitCode = bad ? 1 : 0;
}

if (process.argv.includes('--check')) check(); else write();
