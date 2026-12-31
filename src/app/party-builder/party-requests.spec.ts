import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { itemList, spellList } from '../../dev/party.fixture';
import { ITEMS_URL } from '../core/party/item-lists';
import { classOf, DEFAULT_FIGHT, FightSettings, Hero } from '../core/party/party.model';
import { SIMULATE_URL } from '../core/party/party.service';
import { SPELLS_URL } from '../core/party/spell-lists';
import { mountSimulator, simulatorRoutes } from '../../dev/simulator.harness';

// What the page sends for a party, byte for byte. A change to the page's form must not change it.
describe('the request the Encounter Simulator sends', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(simulatorRoutes()),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  const hero = (id: number, classSlug: string, more: Partial<Hero> = {}): Hero => ({
    id,
    name: `Hero ${id}`,
    classSlug,
    role: classOf(classSlug).roles[0],
    level: 5,
    ...more,
  });

  /** Puts the party on the page, plays it and hands out the body of the request. */
  async function send(heroes: Hero[], fight: Partial<FightSettings> = {}): Promise<string> {
    const fixture = await mountSimulator();
    fixture.editing.heroes.set(heroes);
    fixture.editing.fight.set({ ...DEFAULT_FIGHT, ...fight });
    fixture.detectChanges();
    for (const request of http.match((r) => r.url === SPELLS_URL)) {
      const { params } = request.request;
      request.flush(spellList(params.get('class')!, Number(params.get('level'))));
    }
    for (const request of http.match((r) => r.url === ITEMS_URL)) {
      const { params } = request.request;
      request.flush(itemList(params.get('class')!, Number(params.get('level'))));
    }
    fixture.detectChanges();
    const buttons = [...fixture.nativeElement.querySelectorAll('button')];
    buttons.find((b) => b.textContent!.trim().startsWith('Play'))!.click();
    const [request] = http.match(SIMULATE_URL);
    const body = JSON.stringify(request.request.body);
    fixture.destroy();
    return body;
  }

  it('is the same for six characters nobody changed', async () => {
    const classes = ['barbarian', 'bard', 'cleric', 'fighter', 'rogue', 'wizard'];
    expect(await send(classes.map((slug, i) => hero(i + 1, slug)))).toBe(
      '{"party":[{"type":"build","level":5,"name":"Hero 1","role":"tank","genome":{"classSlug":"barbarian"}},{"type":"build","level":5,"name":"Hero 2","role":"buffer","genome":{"classSlug":"bard"}},{"type":"build","level":5,"name":"Hero 3","role":"healer","genome":{"classSlug":"cleric"}},{"type":"build","level":5,"name":"Hero 4","role":"tank","genome":{"classSlug":"fighter"}},{"type":"build","level":5,"name":"Hero 5","role":"burst","genome":{"classSlug":"rogue"}},{"type":"build","level":5,"name":"Hero 6","role":"controller","genome":{"classSlug":"wizard"}}],"runs":50,"seed":1,"story":true,"challenge":{"difficulty":"moderate","percent":0,"shape":"mixed"}}',
    );
  });

  it('is the same for every way of giving scores, a weapon, a padded name and monsters', async () => {
    const order = { places: [1, 0, 2, 3, 4, 5] as const, classSlug: 'fighter', role: 'tank' };
    const dice = [
      [6, 5, 4, 1],
      [5, 5, 3, 2],
      [4, 4, 4, 4],
      [3, 3, 3, 3],
      [6, 6, 6, 1],
      [2, 2, 2, 2],
    ];
    const heroes: Hero[] = [
      hero(1, 'fighter', {
        name: '  Brannoch Vale  ',
        level: 20,
        scores: { way: 'array', sheet: [], order: order as never },
      }),
      hero(2, 'fighter', {
        scores: { way: 'rolled', sheet: [], dice, rolledOrder: order as never },
      }),
      hero(3, 'fighter', {
        scores: {
          way: 'rolled',
          sheet: [],
          dice,
          typed: true,
          own: ['18', '12', '1e1', '14', '8', '9'],
          ownOrder: order as never,
        },
      }),
      hero(4, 'fighter', { scores: { way: 'sheet', sheet: ['18', '14', '1e1', '8', '12', '10'] } }),
      hero(5, 'fighter', { weapon: 'Longsword', level: 1 }),
      hero(6, 'rogue', { scores: { way: 'role', sheet: ['', '', '', '', '', ''] } }),
    ];
    const picks = [
      { slug: 'ogre', name: 'Ogre', cr: 2, count: 3 },
      { slug: 'hill-giant', name: 'Hill Giant', cr: 5, count: 1 },
    ];
    expect(await send(heroes, { mode: 'monsters', picks })).toBe(
      '{"party":[{"type":"build","level":20,"name":"Brannoch Vale","role":"tank","genome":{"classSlug":"fighter","abilityAssignment":[1,0,2,3,4,5]}},{"type":"build","level":5,"name":"Hero 2","role":"tank","genome":{"classSlug":"fighter"},"baseScores":{"str":15,"dex":18,"con":13,"int":12,"wis":9,"cha":6}},{"type":"build","level":5,"name":"Hero 3","role":"tank","genome":{"classSlug":"fighter"},"baseScores":{"str":14,"dex":18,"con":12,"int":10,"wis":9,"cha":8}},{"type":"build","level":5,"name":"Hero 4","role":"tank","genome":{"classSlug":"fighter"},"abilityScores":{"str":18,"dex":14,"con":10,"int":8,"wis":12,"cha":10}},{"type":"build","level":1,"name":"Hero 5","role":"tank","genome":{"classSlug":"fighter","weaponName":"Longsword"}},{"type":"build","level":5,"name":"Hero 6","role":"burst","genome":{"classSlug":"rogue"}}],"runs":50,"seed":1,"story":true,"enemies":[{"monsterSlug":"ogre","count":3},{"monsterSlug":"hill-giant","count":1}]}',
    );
  });

  it('is the same for casters with their own spells, none, and the standard list', async () => {
    const wizard = spellList('wizard', 5)!.standard;
    const druid = spellList('druid', 7)!;
    const heroes = [
      hero(1, 'wizard', {
        role: 'burst',
        spells: {
          cantrips: wizard['cantrips'].slice(0, 2),
          prepared: wizard['prepared'].slice(0, 3),
        },
      }),
      hero(2, 'cleric', { role: 'healer', spells: { prepared: [] } }),
      hero(3, 'sorcerer', { role: 'burst' }),
      hero(4, 'druid', {
        role: 'healer',
        level: 7,
        spells: { prepared: [...druid.alwaysPrepared, ...druid.standard['prepared'].slice(0, 2)] },
      }),
    ];
    expect(await send(heroes, { mode: 'cr', cr: 8, crShape: 'swarm' })).toBe(
      '{"party":[{"type":"build","level":5,"name":"Hero 1","role":"burst","genome":{"classSlug":"wizard"},"spells":[{"prepared":["burning-hands","scorching-ray","fireball"],"cantrips":["fire-bolt","ray-of-frost"]}]},{"type":"build","level":5,"name":"Hero 2","role":"healer","genome":{"classSlug":"cleric"},"spells":[{"prepared":[],"cantrips":["sacred-flame"]}]},{"type":"build","level":5,"name":"Hero 3","role":"burst","genome":{"classSlug":"sorcerer"}},{"type":"build","level":7,"name":"Hero 4","role":"healer","genome":{"classSlug":"druid"},"spells":[{"prepared":["cure-wounds","moonbeam"],"cantrips":["produce-flame"]}]}],"runs":50,"seed":1,"story":true,"challenge":{"cr":8,"shape":"swarm"}}',
    );
  });

  it('names background and feats after everything else, as they were picked', async () => {
    const fighter = hero(1, 'fighter', {
      background: { slug: 'criminal', raise: ['dex', 'dex', 'con'] },
      feats: [
        { feat: 'alert', from: 'background', choices: { swap: 'never' } },
        {
          feat: 'ability-score-improvement',
          from: 'class',
          level: 4,
          choices: { raise: ['str', 'con'] },
        },
        { feat: 'magic-initiate', from: 'other', choices: { list: 'cleric' } },
      ],
    });

    expect(await send([fighter])).toBe(
      '{"party":[{"type":"build","level":5,"name":"Hero 1","role":"tank","genome":{"classSlug":"fighter"},"background":{"slug":"criminal","raise":["dex","dex","con"]},"feats":[{"feat":"alert","from":"background","choices":{"swap":"never"}},{"feat":"ability-score-improvement","from":"class","level":4,"choices":{"raise":["str","con"]}},{"feat":"magic-initiate","from":"other","choices":{"list":"cleric"}}]}],"runs":50,"seed":1,"story":true,"challenge":{"difficulty":"moderate","percent":0,"shape":"mixed"}}',
    );
  });

  it('names magic items last, without those the list says this class cannot use', async () => {
    const items = [
      { item: 'holy-avenger' },
      { item: 'weapon-2', choices: { on: 'second' as const } },
      { item: 'elven-chain', choices: { base: 'Chain Mail' } },
    ];
    // With a bow the fighter carries a second weapon for the magic one.
    const archer = hero(1, 'fighter', { weapon: 'Longbow', items });
    expect(await send([archer, hero(2, 'wizard', { items: [items[0]] })])).toBe(
      '{"party":[{"type":"build","level":5,"name":"Hero 1","role":"tank","genome":{"classSlug":"fighter","weaponName":"Longbow"},"items":[{"item":"weapon-2","choices":{"on":"second"}},{"item":"elven-chain","choices":{"base":"Chain Mail"}}]},{"type":"build","level":5,"name":"Hero 2","role":"controller","genome":{"classSlug":"wizard"}}],"runs":50,"seed":1,"story":true,"challenge":{"difficulty":"moderate","percent":0,"shape":"mixed"}}',
    );
  });

  it('has no word of a Mystic Arcanum for a warlock who names none', async () => {
    const prepared = ['hex', 'mind-spike'];
    const heroes = [
      hero(1, 'warlock', { level: 17, spells: { prepared } }),
      hero(2, 'warlock', { level: 17, spells: { prepared, mysticArcanum: [] } }),
    ];
    const member = (id: number) =>
      `{"type":"build","level":17,"name":"Hero ${id}","role":"${classOf('warlock').roles[0]}","genome":{"classSlug":"warlock"},"spells":[{"prepared":["hex","mind-spike"],"cantrips":["eldritch-blast"]}]}`;
    expect(await send(heroes)).toBe(
      `{"party":[${member(1)},${member(2)}],"runs":50,"seed":1,"story":true,"challenge":{"difficulty":"moderate","percent":0,"shape":"mixed"}}`,
    );
  });
});
