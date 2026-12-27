// Flies in real browsers, with a server of its own.
//
//   pnpm build
//   pnpm drive journey [folder]   from the search to the seat in the air; two want one seat, the network goes, a flight is cancelled
//   pnpm drive pages              every page in eight widths, with axe
//   pnpm drive weight             what a phone has to load before it shows the start page
//
// The server is the one in ../sama-api and serves `dist`. Between it and the browsers there is a plug. When it is out,
// nothing answers any more: no page, no file, no API.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { connect, createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import puppeteer from 'puppeteer-core';

const [, , what = 'journey', folder] = process.argv;
const here = resolve(import.meta.dirname, '..');
const PLUG = Number(process.env.PORT ?? 4200);
const SERVER = PLUG + 1;
const web = `http://localhost:${PLUG}`;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

let bad = 0;
setTimeout(() => (check(false, 'this takes too long'), process.exit(1)), 200_000).unref();
const check = (good, text) => {
  if (!good) bad++;
  console.log(`${good ? 'ok  ' : 'FAIL'} ${text}`);
};

// ---- the server and its plug ----------------------------------------------------------------------------------

const program = [process.env.SAMA, '../sama-api/target/release/sama.exe', '../sama-api/target/release/sama']
  .filter(Boolean)
  .map((p) => resolve(here, p))
  .find(existsSync);
if (!program) throw new Error('Build the server first: cargo build --release in ../sama-api, or say where it is in SAMA.');
const data = await mkdtemp(join(tmpdir(), 'sama-drive-'));
const server = spawn(program, {
  env: { ...process.env, PORT: SERVER, DATA: data, WEB_DIR: join(here, 'dist'), BANK_SLOW: 200, RUST_LOG: 'warn' },
  stdio: 'inherit',
});

const wires = new Set();
const socket = createServer((near) => {
  const far = connect(SERVER, '127.0.0.1');
  const pair = [near, far];
  for (const end of pair) {
    wires.add(end);
    end.on('error', () => {});
    end.on('close', () => (wires.delete(end), pair.forEach((e) => e.destroy())));
  }
  near.pipe(far).pipe(near);
});
const plug = {
  put: () => new Promise((r) => socket.listen(PLUG, r)),
  async pull() {
    socket.close();
    for (const end of wires) end.destroy();
    const answers = await fetch(`${web}/api/health`).then(
      () => true,
      () => false,
    );
    check(!answers, 'no network: nothing answers any more');
  },
};
await plug.put();
for (let i = 0; !(await fetch(`${web}/api/health`).catch(() => null))?.ok; i++) {
  if (i > 100) throw new Error('The server does not start.');
  await pause(100);
}

// ---- people in front of screens -------------------------------------------------------------------------------

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: [
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    ...(process.env.CI ? ['--no-sandbox'] : []),
  ],
});

/** A window. `context` is the browser it belongs to, and so the visitor that the server sees. */
async function look(name, path, { width = 1280, height = 860, phone = false, context } = {}) {
  const own = context ?? (await browser.createBrowserContext());
  const page = await own.newPage();
  page.setDefaultTimeout(20_000);
  await page.setViewport({ width, height, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 2 : 1 });
  page.on('pageerror', (e) => check(false, `${name}: ${e.stack ?? e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/net::ERR|Failed to load/.test(m.text())) check(false, `${name}: ${m.text()}`);
  });
  await page.evaluateOnNewDocument(() => {
    /** The time on the wall, the same for all windows of this computer. */
    window.wall = () => performance.timeOrigin + performance.now();
    window.find = (text, part) =>
      [...document.querySelectorAll(part)].find((e) => {
        const names = [e.textContent.trim(), e.getAttribute('aria-label') ?? ''];
        return !e.disabled && e.checkVisibility() && names.some((n) => n.startsWith(text));
      });
  });
  await page.goto(web + path, { waitUntil: 'load' });
  /** Waits for something and leaves a picture when it does not happen. */
  const until = (what, test, ...about) =>
    page.waitForFunction(test, { polling: 20 }, ...about).catch(async () => {
      const file = join(tmpdir(), `sama-${name}.png`);
      await page.screenshot({ path: file });
      throw new Error(`${name} waits for ${what}. See ${file}`);
    });
  return {
    page,
    context: own,
    until,
    /** Presses what begins with this text, and says when. */
    async press(text, part = 'button, a, label') {
      await until(`“${text}”`, (t, p) => window.find(t, p), text, part);
      return page.evaluate((t, p) => (window.find(t, p).click(), window.wall()), text, part);
    },
    /** Waits for a text and says when it was there. */
    async sees(text, part = 'body') {
      await until(
        `“${text}” in ${part}`,
        (t, p) => [...document.querySelectorAll(p)].some((e) => e.innerText.includes(t)),
        text,
        part,
      );
      return page.evaluate(() => window.wall());
    },
    text: (part) => page.$eval(part, (e) => e.innerText.replace(/\s+/g, ' ').trim()),
    async type(label, text) {
      await until(`the field “${label}”`, (t) => window.find(t, 'label'), label);
      await page.evaluate((t) => window.find(t, 'label').querySelector('input').focus(), label);
      await page.keyboard.type(text);
    },
    escape: () => page.keyboard.press('Escape'),
    async picture(file) {
      if (!folder) return;
      await mkdir(folder, { recursive: true });
      await page.screenshot({ path: join(folder, `${file}.png`) });
    },
  };
}
const day = (n) => new Date(Date.now() + 4 * 3_600_000 + n * 86_400_000).toISOString().slice(0, 10);

/** Takes the first flight that the search shows, and says which one it is. */
async function choose(me, path, family) {
  await me.page.goto(web + path, { waitUntil: 'load' });
  await me.press('Economy', '.trips .prices button');
  await me.until(
    family,
    (f) =>
      [...document.querySelectorAll('.families article')]
        .find((a) => a.querySelector('h2').textContent.trim() === f)
        ?.querySelector('.btn'),
    family,
  );
  return me.page.evaluate((f) => {
    const first = document.querySelector('.trips li:has(.families)');
    const all = [...first.querySelectorAll('.families article')];
    all
      .find((a) => a.querySelector('h2').textContent.trim() === f)
      .querySelector('.btn')
      .click();
    return first.querySelector('.times .quiet').textContent.trim().split(',')[0];
  }, family);
}
/** Types the names without looking up, from field to field with the tab key, and says under which reference the seats are kept. */
const names = (me, people) =>
  me
    .until('the names', () => document.querySelector('fieldset input'))
    .then(async () => {
      await me.page.focus('fieldset input');
      for (const text of [...people.flat(), 'guest@example.com']) {
        await me.page.keyboard.type(text);
        await me.page.keyboard.press('Tab');
      }
      await me.press('Keep these seats');
      await me.until('the seats', () => /\/book\/\w{6}$/.test(location.pathname) && document.querySelector('.seat.me'));
      return me.page.evaluate(() => location.pathname.slice(-6));
    });
async function pay(me, kind) {
  await me.press(kind, '.trials button');
  await me.press('Pay', '.pay button[type=submit]');
}

// ---- the journey ----------------------------------------------------------------------------------------------

async function journey() {
  const noor = await look('noor', '/');
  await noor.press('Show flights');
  await noor.sees('Dubai to London', 'h1');
  const flight = await choose(noor, `/flights?from=DXB&to=LHR&out=${day(24)}&people=2-1-0`, 'Classic');
  const booking = await names(noor, [
    ['Noor', 'Rahman'],
    ['Sami', 'Rahman'],
    ['Lina', 'Rahman'],
  ]);
  check(booking.length === 6, `three seats side by side are kept under ${booking}: ${await noor.text('.people')}`);

  // Somebody else looks at the same aircraft. What one of them takes, the other one cannot have any more.
  const omar = await look('omar', '/');
  const same = await choose(omar, `/flights?from=DXB&to=LHR&out=${day(24)}&people=1-0-0`, 'Classic');
  await names(omar, [['Omar', 'Haddad']]);
  const wanted = await noor.page.evaluate(
    () =>
      [...document.querySelectorAll('.seat:not(:disabled):not(.mine)')]
        .map((e) => e.getAttribute('aria-label').match(/^Seat (\w+), window, included$/)?.[1])
        .filter(Boolean)[0],
  );
  const free = (me) => me.page.evaluate((s) => !!window.find(`Seat ${s},`, '.seat'), wanted);
  check(same === flight && (await free(omar)), `on ${flight} the seat ${wanted} is free for both`);
  await noor.press(`Seat ${wanted},`, '.seat');
  await noor.sees(`Noor ${wanted}`, '.people');
  await omar.page.reload({ waitUntil: 'load' });
  await omar.until('the seats', () => document.querySelector('.seat.me'));
  check(!(await free(omar)), `Noor has ${wanted}, and Omar sees that it is taken`);
  await omar.page.close();

  await noor.press('Bags and meals', 'ol button');
  await noor.page.waitForSelector('.bags select');
  await noor.page.select('.bags li:nth-child(4) select', 'child');
  await noor.press('Payment', 'ol button');
  await pay(noor, 'An empty one');
  check(await noor.sees('There is not enough', '.wrong').then(Boolean), 'an empty card buys nothing');
  await pay(noor, 'One that asks for a code');
  await noor.sees('Your bank wants to know');
  await noor.page.type('.bank input', await noor.text('.bank .mono'));
  await noor.press('Yes, it is me');
  await noor.until('the ticket', () => location.pathname.startsWith('/trip/'));
  await noor.sees('It is booked');
  check(true, `paid with a code from the bank: ${await noor.text('.paid')}`);
  await noor.picture('1-booked');

  // A day before departure, a second later.
  await noor.press('Check-in opens', '.jumps button');
  await noor.press('Check in', 'article button');
  await noor.press('Fill in made-up ones');
  await noor.press('Check in', 'dialog button[type=submit]');
  await noor.sees('3 boarding passes', 'dialog h2');
  const codes = await noor.page.$$eval('.pass svg path', (all) => all.map((p) => p.getAttribute('d').length));
  const holders = (await noor.page.$$eval('.pass h3', (all) => all.map((h) => h.textContent))).join(', ');
  check(
    codes.length === 3 && codes.every((n) => n > 500) && holders === 'Noor Rahman, Sami Rahman, Lina Rahman',
    `three boarding passes with a code for the gate: ${holders}`,
  );
  await noor.picture('2-passes');
  await noor.escape();
  await noor.until('a copy of the app', () =>
    navigator.serviceWorker.getRegistration().then((r) => r?.active?.state === 'activated'),
  );

  await plug.pull();
  await noor.page.reload({ waitUntil: 'load' });
  await noor.sees('No network');
  await noor.page.goto(`${web}/trips`, { waitUntil: 'load' });
  await noor.sees('Dubai to London');
  check(true, 'without a network the trip and its passes still open');
  await noor.picture('3-tunnel');
  await plug.put();

  await noor.page.goto(`${web}/trip/${booking}`, { waitUntil: 'load' });
  await noor.press('Take-off', '.jumps button');
  await noor.sees('to London', 'h1');
  await noor.sees('feet,', '.under');
  check(true, `in the air: ${await noor.text('.under')}`);
  await noor.picture('4-air');
  await noor.page.goto(`${web}/map`, { waitUntil: 'load' });
  await noor.sees('DXB–LHR', '.list');
  await noor.picture('5-map');

  // The airline lets somebody down.
  const asha = await look('asha', '/');
  await choose(asha, `/flights?from=DXB&to=BOM&out=${day(1)}&people=1-0-0`, 'Light');
  const other = await names(asha, [['Asha', 'Pillai']]);
  await asha.press('Payment', 'ol button');
  await pay(asha, 'One that works');
  await asha.sees('It is booked');
  await asha.press('Boarding', '.jumps button');
  await asha.sees('Boarding', 'article dl');
  const number = await asha.text('article dl a');
  // A browser opens six connections to one server. Eight windows of the same browser have to share the line for news.
  const windows = await Promise.all(
    [1, 2, 3, 4, 5, 6].map((n) => look(`window ${n}`, `/trip/${other}`, { context: asha.context })),
  );
  const desk = await look('desk', '/desk', { context: asha.context });
  await desk.until(
    `the strip of ${number}`,
    (n) => [...document.querySelectorAll('.bays button')].some((b) => b.innerText.includes(n)),
    number,
  );
  await desk.page.evaluate(
    (n) => [...document.querySelectorAll('.bays button')].find((b) => b.innerText.includes(n)).click(),
    number,
  );
  await desk.press('Cancel the flight', 'dialog label');
  await desk.type('What do we tell', 'Fog over the runway.');
  const heard = Promise.all([asha, ...windows].map((w) => w.sees('is cancelled', 'h1')));
  const said = await desk.press('Decide', 'dialog button');
  const last = Math.max(...(await heard));
  check(true, `the desk cancels ${number}, and all windows of the passenger know it ${Math.round(last - said)} ms later`);
  await Promise.all(windows.map((w) => w.page.close()));
  await asha.picture('6-cancelled');
  await asha.press('Another flight, for nothing');
  await asha.page.waitForSelector('.change li button');
  check((await asha.text('.change li strong')) === 'Costs nothing', 'another flight costs nothing');
  await asha.page.evaluate(() => document.querySelector('.change li button').click());
  await asha.until(
    'the new flight',
    (n) => {
      const now = document.querySelector('article dl a')?.textContent;
      return (
        !document.querySelector('dialog[open]') && now && now !== n && !/cancelled/.test(document.querySelector('h1').textContent)
      );
    },
    number,
  );
  check(true, `${other} flies with ${await asha.text('article dl a')} now, ${await asha.text('article .times')}`);

  // Whoever waits for the same aircraft is late as well.
  await desk.page.goto(`${web}/fleet`, { waitUntil: 'load' });
  await desk.page.waitForSelector('.plan li');
  const [first, then] = await desk.page.evaluate(() => {
    const [left, wide] = ['left', 'width'].map((k) => (e) => parseFloat(e.style[k]));
    const soon = left(document.querySelector('.grid .now')) + 5;
    const pairs = [...document.querySelectorAll('.plan li')].flatMap((li) => {
      const bars = [...li.querySelectorAll('button')];
      return bars.slice(1).map((next, i) => ({ bar: bars[i], next, ground: left(next) - left(bars[i]) - wide(bars[i]) }));
    });
    const onTime = (b) => b.ariaLabel.endsWith('on time');
    const best = pairs
      .filter(({ bar, next }) => left(bar) > soon && onTime(bar) && onTime(next))
      .sort((a, b) => a.ground - b.ground)[0];
    best.bar.click();
    window.next = best.next;
    return [best.bar, best.next].map((b) => b.ariaLabel.match(/SX \d+/)[0]);
  });
  await desk.press('4 h', 'dialog .chips button');
  await desk.press('Decide', 'dialog button');
  await desk.sees(`${then} from`, '.said');
  await desk.until(`${then} to be late`, () => window.next.ariaLabel.endsWith(' late'));
  const label = await desk.page.evaluate(() => window.next.ariaLabel);
  check(true, `${first} leaves 4 h later, and with the same aircraft ${label}`);
  await desk.picture('7-fleet');

  // And the sales desk moves a price, for whoever moved it. The neighbour lives in the same hour.
  const neighbour = await look('neighbour', '/');
  const hour = await asha.page.evaluate(() => localStorage.getItem('sama.ahead'));
  await neighbour.page.evaluate((h) => localStorage.setItem('sama.ahead', h), hour);
  const price = (me) =>
    me.page
      .goto(`${web}/flights?from=DXB&to=FCO&out=${day(40)}&people=1-0-0`, { waitUntil: 'load' })
      .then(() => me.until('a price', () => document.querySelector('.prices b')))
      .then(() => me.text('.prices b'))
      .then((t) => Number(t.replace(/\D/g, '')));
  const before = await price(asha);
  await desk.page.goto(`${web}/sales`, { waitUntil: 'load' });
  await desk.press('Rome', '.map button');
  await desk.page.focus('input[type=range]');
  for (let i = 0; i < 5; i++) await desk.page.keyboard.press('ArrowRight');
  await desk.sees('+25%', '.map tr.on');
  const [mine, hers] = [await price(asha), await price(neighbour)];
  check(mine > before * 1.15 && hers === before, `Rome costs ${before}, then ${mine}, and still ${hers} for everybody else`);
}

// ---- every page ---------------------------------------------------------------------------------------------------

async function pages() {
  const visitor = await look('visitor', '/');
  const search = `/flights?from=MAA&to=LHR&out=${day(24)}&people=2-1-0`;
  await choose(visitor, search, 'Classic');
  const people = [
    ['Noor', 'Rahman'],
    ['Sami', 'Rahman'],
    ['Lina', 'Rahman'],
  ];
  const paid = await names(visitor, people);
  await visitor.press('Payment', 'ol button');
  await pay(visitor, 'One that works');
  await visitor.sees('It is booked');
  const flight = await visitor.page.$eval('article dl a', (a) => a.getAttribute('href'));
  await choose(visitor, search, 'Light');
  await visitor.sees('Who is flying?', 'h1');
  const held = await names(visitor, people);
  await choose(visitor, search, 'Light');
  const all = {
    '/': '/',
    '/flights': search,
    '/book': '/book',
    '/book/…': `/book/${held}`,
    '/trips': '/trips',
    '/trip/…': `/trip/${paid}`,
    '/board': '/board',
    '/map': '/map',
    '/map?to=anywhere': '/map?to=anywhere',
    '/flight/…': flight,
    '/desk': '/desk',
    '/fleet': '/fleet',
    '/sales': '/sales',
    '/nowhere': '/nowhere',
  };
  const axe = await readFile(join(here, 'node_modules/axe-core/axe.min.js'), 'utf8');
  // Four windows share the pages between them.
  const left = Object.entries(all);
  const work = async (n) => {
    const me = await look(`window ${n}`, '/robots.txt', { context: visitor.context });
    for (let next = left.shift(); next; next = left.shift()) {
      const [name, path] = next;
      const [wide, wrong] = [[], []];
      for (const width of [320, 360, 390, 768, 1024, 1280, 1440, 1920]) {
        await me.page.setViewport({ width, height: width < 700 ? 800 : 900 });
        if (width === 320 || width === 768) await me.page.goto(web + path, { waitUntil: 'load' });
        await me.until(`the page ${name}`, () => document.querySelector('h1') && !document.querySelector('.waiting'));
        await pause(width === 320 || width === 768 ? 1200 : 200);
        const over = await me.page.evaluate(() => {
          const by = document.documentElement.scrollWidth - innerWidth;
          const out = [...document.querySelectorAll('main *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 0.5);
          const cabin = document.querySelector('.scroller')?.getBoundingClientRect().right;
          const cut = [...document.querySelectorAll('.seat')].filter((e) => e.getBoundingClientRect().right > cabin);
          if (cut.length) return `cuts ${cut.length} seats`;
          return by > 0 && `by ${by}: ${[...new Set(out.map((e) => e.className || e.localName))].slice(0, 6).join(', ')}`;
        });
        if (over) wide.push(`${width} ${over}`);
        if (width !== 390 && width !== 1440) continue;
        await me.page.evaluate(axe);
        const { violations } = await me.page.evaluate(() =>
          window.axe.run({ runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }),
        );
        for (const v of violations) {
          const [node] = v.nodes;
          wrong.push(`${width}: ${v.id}, ${v.nodes.length}×, ${node.target.join(' ')} ${node.any[0]?.message ?? ''}`);
        }
      }
      check(!wide.length, `${name} fits into every width${wide.length ? `, but not ${wide.join(', ')}` : ''}`);
      check(!wrong.length, `${name} has ${wrong.length} axe findings${wrong.map((w) => `\n       ${w}`).join('')}`);
    }
  };
  await Promise.all([1, 2, 3, 4].map(work));
}

// ---- the first visit on a phone -----------------------------------------------------------------------------------

async function weight() {
  const phone = await look('phone', '/robots.txt', { width: 390, height: 844, phone: true });
  const devtools = await phone.page.createCDPSession();
  await devtools.send('Network.enable');
  await devtools.send('Network.setBypassServiceWorker', { bypass: true });
  const [kinds, sums] = [new Map(), new Map()];
  devtools.on('Network.responseReceived', ({ requestId, type }) => kinds.set(requestId, type));
  devtools.on('Network.loadingFinished', ({ requestId, encodedDataLength: n }) => {
    const kind = kinds.get(requestId);
    const [files, bytes] = sums.get(kind) ?? [0, 0];
    sums.set(kind, [files + 1, bytes + n]);
  });
  await phone.page.goto(`${web}/`, { waitUntil: 'load' });
  await phone.sees('Show flights');
  await pause(2500);
  const kb = (n) => `${Math.round(n / 1024)} KB`;
  for (const [kind, [files, bytes]] of sums) console.log(`     ${kind}: ${files} files, ${kb(bytes)}`);
  const all = [...sums.values()].reduce((sum, [, bytes]) => sum + bytes, 0);
  check(all < 500 * 1024, `the start page weighs ${kb(all)}`);
}

try {
  const run = { journey, pages, weight }[what];
  if (!run) throw new Error(`There is no “${what}”.`);
  await run();
} catch (e) {
  check(false, e.stack);
}
await browser.close();
server.kill();
socket.close();
await pause(300);
await rm(data, { recursive: true, force: true }).catch(() => {});
console.log(bad ? `${bad} things are wrong` : 'All good');
process.exit(bad ? 1 : 0);
