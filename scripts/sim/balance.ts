// Headless economy simulation: plays the shop loop for N days with a few player strategies and
// prints gold over time. Run: npm run sim  (bundles this file with rolldown, then runs it in Node).
import { generateBuyer, generateSeller, type Customer } from '../../src/game/customers';
import { buyerRespond, sellerRespond } from '../../src/game/haggle';
import { checksFor, estimateValue, genuineValue } from '../../src/game/items';
import { COMMISSION, isFairNight, makeBidders, MAX_LOTS, valueLot } from '../../src/game/market';
import { chance, pick, randInt, weighted } from '../../src/game/rng';
import { lootItem } from '../../src/game/expedition';
import { gainXp, shopLevel, unlocked, upgradeUnlocked, XP } from '../../src/game/progression';
import { changeRep, newGame, startNextDay, type GameState } from '../../src/game/state';
import {
  buyerBonus, buyerChanceBonus, buyUpgrade, customersPerDay, extraPatience, hasApprentice, SHOP_UPGRADES, shelfCapacity, tools, upkeep,
} from '../../src/game/upgrades';
import { recordSale } from '../../src/game/charter';
import { newGamePlus } from '../../src/game/legacy';
import { nextInstalment, schedule } from '../../src/game/story';

interface Strategy {
  name: string;
  /** Chance the player runs every check on a seller's item (otherwise none). */
  diligence: number;
  /** Opening offer, as a fraction of the estimate. */
  open: number;
  /** Highest they'll pay, as a fraction of the estimate. */
  maxPay: number;
  /** Opening quote to a buyer, as a fraction of the estimate. */
  quote: number;
  upgrades: boolean;
  fairs: boolean;
  /** Delve the Undercroft on nights without a fair (the shop opens late next day). */
  delves: boolean;
}

const STRATEGIES: Strategy[] = [
  { name: 'shrewd+delves', diligence: 1, open: 0.3, maxPay: 0.6, quote: 1.45, upgrades: true, fairs: true, delves: true },
  { name: 'shrewd', diligence: 1, open: 0.3, maxPay: 0.6, quote: 1.45, upgrades: true, fairs: true, delves: false },
  { name: 'shrewd-shop-only', diligence: 1, open: 0.3, maxPay: 0.6, quote: 1.45, upgrades: false, fairs: false, delves: false },
  { name: 'careful+delves', diligence: 1, open: 0.4, maxPay: 0.7, quote: 1.3, upgrades: true, fairs: true, delves: true },
  { name: 'careful', diligence: 1, open: 0.4, maxPay: 0.7, quote: 1.3, upgrades: true, fairs: true, delves: false },
  { name: 'casual+delves', diligence: 0.5, open: 0.5, maxPay: 0.8, quote: 1.2, upgrades: true, fairs: true, delves: true },
  { name: 'sloppy', diligence: 0.15, open: 0.7, maxPay: 1.0, quote: 1.05, upgrades: true, fairs: false, delves: false },
];

function seller(s: GameState, st: Strategy, c: Customer): void {
  const item = c.item;
  if (hasApprentice(s)) item.known.mark = !item.badChecks.includes('mark');
  if (chance(st.diligence)) {
    for (const id of checksFor(item, tools(s))) {
      if (item.known[id] !== undefined) continue;
      item.known[id] = !item.badChecks.includes(id);
      if (c.personality === 'conartist' || c.personality === 'shrewd') {
        c.patience -= 1;
        if (c.patience <= 0) { changeRep(s, -1); return; }
      }
    }
  }
  if (Object.values(item.known).some((v) => v === false)) { s.log.fakesSpotted++; if (item.isFake) gainXp(s, XP.forgery); return; }
  if (s.inventory.length >= shelfCapacity(s)) return;
  const est = estimateValue(item);
  let offer = Math.round(est * st.open);
  const cap = Math.min(s.gold, Math.round(est * st.maxPay));
  for (let round = 0; round < 8; round++) {
    if (offer > cap) return;
    if (c.ask <= cap && c.ask <= offer * 1.15) { offer = c.ask; }
    const r = sellerRespond(c, offer);
    if (r.kind === 'accept') {
      s.gold -= r.price;
      item.paid = r.price;
      s.inventory.push(item);
      gainXp(s, XP.buy);
      s.log.bought++;
      s.log.spent += r.price;
      if (item.isFake) s.log.fakesBought++;
      return;
    }
    if (r.kind === 'leave') { changeRep(s, -1); return; }
    offer = Math.round(offer + (Math.min(cap, c.ask) - offer) * 0.5) + 1;
  }
}

function buyer(s: GameState, st: Strategy, c: Customer): void {
  const item = c.item;
  const floor = Math.max(item.paid ?? 0, Math.round(estimateValue(item) * 0.9));
  let quote = Math.round(estimateValue(item) * st.quote);
  for (let round = 0; round < 8; round++) {
    const r = buyerRespond(c, quote);
    let price = 0;
    if (r.kind === 'accept') price = r.price;
    else if (r.kind === 'counter' && r.price >= floor && (r.price >= quote * 0.9 || c.patience <= 1)) price = r.price;
    else if (r.kind === 'leave') { changeRep(s, -1); return; }
    if (price) {
      if (item.isFake && chance(c.savvy)) { changeRep(s, -8); return; }
      s.gold += price;
      recordSale(s, price);
      gainXp(s, XP.sale(price));
      s.inventory = s.inventory.filter((i) => i.id !== item.id);
      s.log.sold++;
      s.log.earned += price;
      changeRep(s, item.isFake ? -2 : 1);
      return;
    }
    quote = Math.max(floor, Math.round(quote * 0.93));
  }
}

function fair(s: GameState): number {
  const lots = [...s.inventory].filter((i) => !Object.values(i.known).some((v) => v === false))
    .sort((a, b) => estimateValue(b) - estimateValue(a)).slice(0, MAX_LOTS);
  let total = 0;
  for (const item of lots) {
    const bidders = makeBidders(6);
    valueLot(bidders, item, s.reputation);
    const limits = bidders.map((b) => b.limit).sort((a, b) => b - a);
    if (item.isFake && chance(0.35)) { s.inventory = s.inventory.filter((i) => i !== item); changeRep(s, -12); continue; }
    const price = Math.round(limits[1] * (1 - COMMISSION));
    if (price < estimateValue(item)) continue;
    s.gold += price;
    recordSale(s, price);
    gainXp(s, XP.lot(price));
    total += price;
    s.inventory = s.inventory.filter((i) => i !== item);
  }
  s.fairs.lastDay = s.day;
  return total;
}

/** A rough model of one delve: a few relics (fewer on a defeat) and some coin. */
function delve(s: GameState): void {
  const depth = weighted([[0, 40], [1, 35], [2, 20], [3, 5]]);
  let n = weighted([[1, 30], [2, 40], [3, 22], [4, 8]]);
  if (chance(0.2)) n = 1;
  s.gold += randInt(20, 60) * (depth + 1);
  gainXp(s, XP.delve(depth + 1));
  for (let i = 0; i < n; i++) {
    const it = lootItem(depth);
    if (s.inventory.length < shelfCapacity(s)) s.inventory.push(it);
    else s.gold += Math.round(estimateValue(it) * 0.5);
  }
}

function buyUpgrades(s: GameState): void {
  for (;;) {
    const options = SHOP_UPGRADES.map((u) => ({ u, next: (s.upgrades[u.id] ?? 0) + 1 }))
      .filter(({ u, next }) => next <= u.max && upgradeUnlocked(s, u.id))
      .map(({ u, next }) => ({ u, cost: u.cost(next) }))
      .sort((a, b) => a.cost - b.cost);
    const o = options[0];
    // Keep a cushion for buying stock and paying the debt.
    const n = nextInstalment(s);
    const cushion = 300 + (n && n.day - s.day <= 7 ? n.amount : 0);
    if (!o || s.gold - o.cost < cushion) return;
    buyUpgrade(s, o.u);
  }
}

interface Result { took: number[]; gold: number[]; net: number[]; rep: number[]; lvl: number[]; stock: number[]; ruined: number; won: boolean; fakes: number }

function run(st: Strategy, days: number): Result {
  let s = newGame();
  if (PLUS) {
    s.progress.xp = 3100;
    s.plus = PLUS - 1;
    s = newGamePlus(s);
  }
  const r: Result = { took: [], gold: [], net: [], rep: [], lvl: [], stock: [], ruined: 0, won: false, fakes: 0 };
  for (let d = 0; d < days; d++) {
    for (let i = 0; i < s.customersPerDay; i++) {
      const full = s.inventory.length >= shelfCapacity(s);
      const wantsBuy = s.inventory.length > 0 && (full || chance(0.38 + s.reputation / 400 + buyerChanceBonus(s)));
      const c = wantsBuy ? generateBuyer(s.reputation, pick(s.inventory), buyerBonus(s)) : generateSeller(s.reputation);
      c.patience += extraPatience(s);
      c.maxPatience += extraPatience(s);
      if (wantsBuy) buyer(s, st, c); else seller(s, st, c);
    }
    r.fakes += s.log.fakesBought;
    let late = false;
    if (st.fairs && unlocked(s, 'fair') && isFairNight(s) && s.inventory.length) fair(s);
    else if (st.delves && unlocked(s, 'delve')) { delve(s); late = true; }
    if (st.upgrades) buyUpgrades(s);
    const stockValue = s.inventory.reduce((a, i) => a + genuineValue(i) * (i.isFake ? 0 : 1), 0);
    r.took.push(s.stats.earned);
    r.gold.push(s.gold);
    r.net.push(s.gold + stockValue);
    r.rep.push(s.reputation);
    r.lvl.push(shopLevel(s));
    r.stock.push(s.inventory.length);
    startNextDay(s, { late });
    if (s.story.foreclosed) { r.ruined = s.day - 1; break; }
    if (s.story.cleared) r.won = true;
  }
  return r;
}

/** Third argument: simulate New Game+ n. */
const PLUS = Number(process.argv[4] ?? 0);
const DAYS = Number(process.argv[2] ?? 40);
const RUNS = Number(process.argv[3] ?? 200);
console.log(`Upkeep day 1 ${upkeep(newGame())}g. Debt schedule: ${schedule({ plus: PLUS }).map((d) => `day ${d.day}: ${d.amount}g`).join(', ')}\n`);
for (const st of STRATEGIES) {
  const results = Array.from({ length: RUNS }, () => run(st, DAYS));
  const at = (d: number, k: 'took' | 'gold' | 'net' | 'rep' | 'lvl') => {
    const vals = results.map((r) => r[k][d - 1]).filter((v) => v !== undefined).sort((a, b) => a - b);
    return vals.length ? `${vals[Math.floor(vals.length / 2)]}` : '—';
  };
  const ruined = results.filter((r) => r.ruined);
  const won = results.filter((r) => r.won).length;
  const ruinDays = ruined.map((r) => r.ruined).sort((a, b) => a - b);
  console.log(`${st.name.padEnd(20)} ruined ${((ruined.length / RUNS) * 100).toFixed(0).padStart(3)}%` +
    (ruinDays.length ? ` (median day ${ruinDays[Math.floor(ruinDays.length / 2)]})` : '') +
    `  debt cleared ${((won / RUNS) * 100).toFixed(0)}%  fakes bought/run ${(results.reduce((a, r) => a + r.fakes, 0) / RUNS).toFixed(1)}`);
  console.log('   day      ' + [1, 3, 5, 10, 15, 20, 25, 30, 40, 50, 60].filter((d) => d <= DAYS).map((d) => `${d}`.padStart(7)).join(''));
  for (const k of ['gold', 'net', 'took', 'rep', 'lvl'] as const) {
    console.log(`   ${k.padEnd(9)}` + [1, 3, 5, 10, 15, 20, 25, 30, 40, 50, 60].filter((d) => d <= DAYS).map((d) => at(d, k).padStart(7)).join(''));
  }
}
