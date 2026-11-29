// Rules tests for the game logic (no browser needed). Run: npm test
// Uses Node's built-in test runner; the file is bundled with rolldown first (see package.json).
import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

// ---- a tiny in-memory localStorage, so saving and loading can be tested in Node
const store = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
  },
});

import { exportSave, importSave, load, newGame, save, startNextDay } from '../src/game/state';
import { collectDebt, DEBT_SCHEDULE, LATE_INTEREST, nextInstalment } from '../src/game/story';
import { FEATURE_LEVEL, LEVEL_XP, gainXp, maxTier, newLevels, shopLevel, unlocked, upgradeUnlocked } from '../src/game/progression';
import { SHOP_UPGRADES, buyUpgrade, upkeep } from '../src/game/upgrades';
import { checksFor, forgeItem, gearTeeth, generateItem, MECHANICAL, ITEM_TYPES } from '../src/game/items';
import { generateBuyer, generateLingerer, generateSeller } from '../src/game/customers';
import { applyWatch, callWatch, postWanted, wantedOpen, WANTED_STANDING } from '../src/game/watch';
import { activeEvent, eventBuyerMult, eventCustomers, rollEvent } from '../src/game/events';
import { buyerRespond, sellerRespond } from '../src/game/haggle';
import { aOrAn, say } from '../src/game/dialogue';
import { awardSeals, OBJECTIVES } from '../src/game/charter';

type State = ReturnType<typeof newGame>;
const fresh = (tweak?: (s: State) => void): State => {
  const s = newGame();
  s.story.introSeen = true;
  s.tutorialDone = true;
  tweak?.(s);
  return s;
};

beforeEach(() => store.clear());

describe('saving', () => {
  test('a new game saves and loads back unchanged', () => {
    const s = fresh((x) => { x.gold = 1234; x.day = 9; });
    save(s);
    assert.deepEqual(load(), s);
  });

  test('a save from before the newer systems loads with sensible defaults', () => {
    // Roughly what a v0.5 save looked like: no story, progress, Watch, hints...
    const old = {
      version: 1, player: newGame().player, day: 12, gold: 900, reputation: 55, inventory: [], customersPerDay: 9, customerIndex: 0,
      log: newGame().log, materials: { cogs: 3 }, raids: { fought: 1, won: 0 }, gear: {}, upgrades: { lamps: 1 }, kit: {},
      expeditions: { delves: 2, deepest: 2 }, fairs: { attended: 1, best: 400, lastDay: 10 },
    };
    store.set('gilded-gear-save-v1', JSON.stringify(old));
    const s = load()!;
    assert.ok(s, 'old save loads');
    assert.equal(s.story.cleared, true, 'established shops start debt-free');
    assert.equal(shopLevel(s), 4, 'and keep every mode they had');
    assert.deepEqual(s.hints, []);
    assert.equal(s.watch.standing, 10);
    assert.equal(s.stats.bestSale, 400);
  });

  test('a save code round-trips, and junk is rejected', () => {
    const s = fresh((x) => { x.gold = 4321; x.player.name = 'Ünïcødé Shopkeeper'; });
    const code = exportSave(s);
    assert.match(code, /^GG1\./);
    assert.deepEqual(importSave(code), s);
    assert.deepEqual(importSave(JSON.stringify(s)), s, 'raw save JSON works too');
    assert.equal(importSave('GG1.not-base64!!'), null);
    assert.equal(importSave('hello'), null);
    assert.equal(importSave(JSON.stringify({ version: 2 })), null);
  });
});

describe('the debt', () => {
  test('an instalment is paid when there is enough gold', () => {
    const s = fresh((x) => { x.day = DEBT_SCHEDULE[0].day; x.gold = 5000; });
    const ev = collectDebt(s);
    assert.equal(ev?.kind, 'paid');
    assert.equal(s.gold, 5000 - DEBT_SCHEDULE[0].amount);
    assert.equal(nextInstalment(s)?.day, DEBT_SCHEDULE[1].day);
  });

  test('a missed instalment rolls over with interest; a second miss forecloses', () => {
    const s = fresh((x) => { x.day = DEBT_SCHEDULE[0].day; x.gold = 100; });
    assert.equal(collectDebt(s)?.kind, 'missed');
    assert.equal(s.gold, 0);
    const short = DEBT_SCHEDULE[0].amount - 100;
    assert.equal(nextInstalment(s)?.amount, DEBT_SCHEDULE[1].amount + Math.round(short * (1 + LATE_INTEREST)));
    s.day = DEBT_SCHEDULE[1].day;
    assert.equal(collectDebt(s)?.kind, 'foreclosed');
  });

  test('paying every instalment clears the debt', () => {
    const s = fresh((x) => { x.gold = 1_000_000; });
    for (const d of DEBT_SCHEDULE) {
      s.day = d.day;
      collectDebt(s);
    }
    assert.equal(s.story.cleared, true);
    assert.equal(nextInstalment(s), null);
  });

  test('nothing is collected on other days', () => {
    const s = fresh((x) => { x.day = 3; x.gold = 900; });
    assert.equal(collectDebt(s), undefined);
    assert.equal(s.gold, 900);
  });
});

describe('the night', () => {
  test('upkeep is paid and the next day opens', () => {
    const s = fresh((x) => { x.day = 2; x.gold = 500; });
    const cost = upkeep(s);
    startNextDay(s);
    assert.equal(s.day, 3);
    assert.equal(s.gold, 500 - cost);
    assert.equal(s.customerIndex, 0);
  });

  test('a night out opens the shop late', () => {
    const a = fresh((x) => { x.day = 2; });
    const b = fresh((x) => { x.day = 2; });
    startNextDay(a);
    startNextDay(b, { late: true });
    assert.equal(b.customersPerDay, a.customersPerDay - 3);
  });
});

describe('shop levels', () => {
  test('levels follow the experience table', () => {
    const s = fresh();
    assert.equal(shopLevel(s), 1);
    gainXp(s, LEVEL_XP[1]);
    assert.equal(shopLevel(s), 2);
    assert.deepEqual(newLevels(s), [2]);
    assert.deepEqual(newLevels(s), [], 'announced only once');
  });

  test('modes unlock at their levels', () => {
    for (const [f, lv] of Object.entries(FEATURE_LEVEL)) {
      const s = fresh((x) => { x.progress.xp = LEVEL_XP[lv - 1]; });
      assert.equal(unlocked(s, f as never), true, `${f} open at ${lv}`);
      if (lv > 1) {
        const t = fresh((x) => { x.progress.xp = LEVEL_XP[lv - 2]; });
        assert.equal(unlocked(t, f as never), false, `${f} closed below ${lv}`);
      }
    }
  });

  test('locked improvements cannot be bought, even with gold', () => {
    const s = fresh((x) => { x.gold = 99999; });
    const fork = SHOP_UPGRADES.find((u) => u.id === 'fork')!;
    assert.equal(upgradeUnlocked(s, 'fork'), false);
    assert.equal(buyUpgrade(s, fork), false);
    s.progress.xp = LEVEL_XP[4];
    assert.equal(buyUpgrade(s, fork), true);
  });

  test('danger tiers open at levels 6 and 8', () => {
    assert.equal(maxTier(fresh()), 0);
    assert.equal(maxTier(fresh((x) => { x.progress.xp = LEVEL_XP[5]; })), 1);
    assert.equal(maxTier(fresh((x) => { x.progress.xp = LEVEL_XP[7]; })), 2);
  });
});

describe('items and forgeries', () => {
  test('every forgery fails at least one test you can run with every tool', () => {
    for (let i = 0; i < 3000; i++) {
      const it = generateItem(50, { fake: true });
      assert.ok(it.badChecks.length > 0, 'a fake always has a tell');
      for (const c of it.badChecks) assert.ok(checksFor(it, { fork: true, gauge: true }).includes(c), `${c} is testable on ${it.typeId}`);
    }
  });

  test('genuine pieces never fail a test', () => {
    for (let i = 0; i < 500; i++) assert.deepEqual(generateItem(50).badChecks, []);
  });

  test('the Gear Gauge only reads clockwork, and agrees with genuine pieces', () => {
    for (const t of Object.keys(ITEM_TYPES) as (keyof typeof ITEM_TYPES)[]) {
      const it = generateItem(50);
      it.typeId = t;
      assert.equal(checksFor(it, { fork: false, gauge: true }).includes('gears'), MECHANICAL.includes(t));
      const g = gearTeeth(it);
      assert.equal(g.counted, g.spec);
    }
  });

  test('Workshop pieces are genuine and fully known', () => {
    const it = forgeItem('watch', 3, 'Test', 'The Gilded Gear');
    assert.equal(it.isFake, false);
    assert.equal(it.known.mark && it.known.weight && it.known.craft && it.known.tone && it.known.gears, true);
  });
});

describe('the City Watch', () => {
  test('reporting a forger pays and raises standing', () => {
    const s = fresh();
    const c = generateSeller(50, { personality: 'conartist', fake: true });
    const r = callWatch(s, c);
    assert.equal(r.kind, 'forger');
    const gold = s.gold, standing = s.watch.standing;
    applyWatch(s, r);
    assert.ok(s.gold > gold);
    assert.ok(s.watch.standing > standing);
  });

  test('accusing an honest seller backfires', () => {
    const s = fresh();
    const c = generateSeller(50, { personality: 'honest', fake: false, stolen: false });
    const r = callWatch(s, c);
    assert.equal(r.kind, 'innocent');
    const rep = s.reputation;
    applyWatch(s, r);
    assert.ok(s.reputation < rep);
    assert.equal(r.reward, 0);
  });

  test('fences and pickpockets are caught; honest browsers are not', () => {
    const s = fresh();
    assert.equal(callWatch(s, generateSeller(50, { personality: 'desperate', fake: false, stolen: true })).kind, 'fence');
    const it = generateItem(50);
    assert.equal(callWatch(s, generateLingerer(true, it)).kind, 'pickpocket');
    assert.equal(callWatch(s, generateLingerer(false, it)).kind, 'innocent');
  });

  test('the Wanted board opens with standing and shop level, and bounties are claimed once', () => {
    const s = fresh((x) => { x.watch.standing = WANTED_STANDING; });
    assert.equal(wantedOpen(s), false, 'needs shop level too');
    s.progress.xp = LEVEL_XP[5];
    assert.equal(wantedOpen(s), true);
    postWanted(s);
    assert.equal(s.wanted.thieves.length, 3);
    const t = s.wanted.thieves[0];
    const c = generateSeller(50, { fake: false, stolen: true });
    c.wantedId = t.id;
    const r = callWatch(s, c);
    assert.equal(r.kind, 'wanted');
    assert.equal(r.reward, t.bounty);
    assert.notEqual(callWatch(s, c).kind, 'wanted', 'no second bounty');
  });
});

describe('city events', () => {
  test('no events in the first days', () => {
    const s = fresh((x) => { x.day = 3; });
    for (let i = 0; i < 200; i++) rollEvent(s);
    assert.equal(activeEvent(s), undefined);
  });

  test('a craze only lifts its own kind of item', () => {
    const s = fresh((x) => { x.day = 6; x.cityEvent = { id: 'craze', until: 7, typeId: 'watch', announced: true }; });
    const w = generateItem(50); w.typeId = 'watch';
    const d = generateItem(50); d.typeId = 'dagger';
    assert.equal(eventBuyerMult(s, w), 1.35);
    assert.equal(eventBuyerMult(s, d), 1);
    s.day = 8;
    assert.equal(eventBuyerMult(s, w), 1, 'over after its last day');
  });

  test('festivals bring more customers, fog fewer', () => {
    assert.equal(eventCustomers(fresh((x) => { x.day = 5; x.cityEvent = { id: 'festival', until: 6, announced: true }; })), 3);
    assert.equal(eventCustomers(fresh((x) => { x.day = 5; x.cityEvent = { id: 'fog', until: 6, announced: true }; })), -2);
  });
});

describe('haggling', () => {
  test('sellers accept their asking price, buyers accept within their means', () => {
    const c = generateSeller(50);
    assert.equal(sellerRespond(c, c.ask).kind, 'accept');
    const b = generateBuyer(50, generateItem(50));
    assert.equal(buyerRespond(b, b.willingness).kind, 'accept');
  });

  test('an insulting offer costs patience', () => {
    const c = generateSeller(50);
    const p = c.patience;
    sellerRespond(c, 1);
    assert.ok(c.patience < p);
  });
});

describe('the Guild Charter', () => {
  test('seals are only awarded once the debt is paid, and pay a stipend', () => {
    const s = fresh((x) => { x.reputation = 90; });
    assert.deepEqual(awardSeals(s), []);
    s.story.cleared = true;
    const gold = s.gold;
    const got = awardSeals(s);
    assert.ok(got.some((o) => o.id === 'rep'));
    assert.ok(s.gold > gold);
    assert.deepEqual(awardSeals(s), [], 'not twice');
    assert.equal(OBJECTIVES.length, 7);
  });
});

describe('words', () => {
  test('a / an / a pair of', () => {
    assert.equal(aOrAn('aether lantern'), 'an aether lantern');
    assert.equal(aOrAn('rune dagger'), 'a rune dagger');
    assert.equal(aOrAn('aviator goggles'), 'a pair of aviator goggles');
    assert.match(say('greet.clueless', { item: 'Everyday Glyphblade' }), /^(?!.*\ba Everyday)/);
  });
});
