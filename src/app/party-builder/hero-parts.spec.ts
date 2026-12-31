import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { spellList } from '../../dev/party.fixture';
import { effectivePicks, readSpellList } from '../core/party/party-spells';
import { Hero } from '../core/party/party.model';
import { HeroCard } from './hero-card';
import { HeroEditor } from './hero-editor';
import {
  HERO_PARTS,
  HeroPart,
  Know,
  OTHER_FAULTS,
  PARTS,
  PartId,
  droppedWeapon,
  partAt,
  partsOf,
} from './hero-parts';

const hero: Hero = { id: 1, name: 'Ash', classSlug: 'fighter', role: 'tank', level: 5 };
const wizard: Hero = { ...hero, classSlug: 'wizard', role: 'controller' };
const list = readSpellList(spellList('wizard', 5))!;
const noFeats: Know['feats'] = {
  listOf: () => null,
  feat: () => undefined,
  background: () => undefined,
};
const noItems: Know['items'] = { listOf: () => null, item: () => undefined };
const noSpecies: Know['species'] = { listOf: () => null, species: () => undefined };
const loaded: Know = {
  items: noItems,
  species: noSpecies,
  listOf: () => list,
  spell: (slug) => list.spells.find((s) => s.slug === slug),
  feats: noFeats,
};
const unloaded: Know = {
  listOf: () => null,
  spell: () => undefined,
  feats: noFeats,
  items: noItems,
  species: noSpecies,
};
const part = (id: PartId) => PARTS.find((p) => p.id === id)!;
const clean = (element: Element) => element.textContent!.replace(/\s+/g, ' ').trim();

const standard = effectivePicks(list);
const [first] = standard.prepared;
const without = { ...standard, prepared: standard.prepared.slice(1) };

describe('the parts of a character', () => {
  it('are those of the class, in the order of the card', () => {
    const ids = (who: Hero) => partsOf(PARTS, who).map((p) => p.id);
    expect(ids(hero)).toEqual(['basics', 'species', 'feats', 'scores', 'weapon', 'items']);
    expect(ids(wizard)).toEqual(['basics', 'species', 'feats', 'scores', 'spells', 'items']);
    const monk: Hero = { ...hero, classSlug: 'monk' };
    expect(ids(monk)).toEqual(['basics', 'species', 'feats', 'scores', 'items']);
  });

  it('claim the paths of the simulator’s errors, and leave the rest with the name', () => {
    const id = (who: Hero, path: string) => partAt(PARTS, who, path).id;
    for (const path of ['name', 'level', 'role', 'classSlug', 'type', '', 'surprise']) {
      expect(id(hero, path), path).toBe('basics');
    }
    for (const path of ['abilityScores.str', 'abilityAssignment', 'baseScores.cha']) {
      expect(id(hero, path), path).toBe('scores');
    }
    expect(id(hero, 'weaponName')).toBe('weapon');
    expect(id(wizard, 'spells[0].prepared[2]')).toBe('spells');
    // A part that this class does not have is not one to send somebody to.
    expect(id(wizard, 'weaponName')).toBe('basics');
    expect(id(hero, 'spells')).toBe('basics');
  });

  it('name the field that a path of an error is about', () => {
    const at = (id: PartId, who: Hero, path: string) => part(id).control!(who, path);
    expect(at('basics', hero, 'name')).toBe('hero-name');
    expect(at('basics', hero, 'level')).toBe('hero-level');
    expect(at('basics', hero, 'role')).toBe('hero-role-tank');
    expect(at('basics', hero, 'classSlug')).toBe('hero-class');
    expect(at('basics', hero, 'type')).toBe('hero-class');
    expect(at('basics', hero, 'surprise')).toBe(OTHER_FAULTS);
    expect(at('weapon', hero, 'weaponName')).toBe('weapon-1');
    expect(at('spells', wizard, 'spells[0]')).toBe('spells-1');

    const scored = (scores: Partial<NonNullable<Hero['scores']>>, path: string) =>
      at('scores', { ...hero, scores: { way: 'role', sheet: [], ...scores } }, path);
    const dice = [16, 14, 13, 12, 10, 8].map(() => [6, 5, 4, 1]);
    expect(scored({ way: 'sheet' }, 'abilityScores.wis')).toBe('sheet-1-wis');
    expect(scored({ way: 'sheet' }, 'abilityScores')).toBe('unplaced-1');
    expect(scored({ way: 'array' }, 'abilityAssignment.dex')).toBe('place-1-dex');
    expect(scored({ way: 'array' }, 'abilityAssignment')).toBe('unplaced-1');
    expect(scored({ way: 'rolled', dice }, 'abilityAssignment')).toBe('unplaced-1');
    expect(scored({ way: 'rolled' }, 'baseScores')).toBe('roll-1');
    expect(scored({ way: 'rolled', dice }, 'baseScores')).toBe('roll-1');
    expect(scored({ way: 'rolled', dice }, 'baseScores.con')).toBe('place-1-con');
    const own = ['16', '14', '99', '12', '', '8'];
    expect(scored({ way: 'rolled', typed: true, own }, 'baseScores')).toBe('own-1-2');
    const fine = ['16', '14', '13', '12', '10', '8'];
    expect(scored({ way: 'rolled', typed: true, own: fine }, 'baseScores')).toBe('roll-1');
  });

  it('say who somebody is, and that the name is missing', () => {
    const basics = part('basics');
    expect(basics.line(hero, unloaded)).toEqual({ text: 'Fighter, level 5, tank', yours: false });
    expect(basics.issues(hero, unloaded)).toEqual([]);
    expect(basics.issues({ ...hero, name: ' ' }, unloaded)).toEqual([
      { text: 'Every character needs a name.', blocks: true, field: 'hero-name' },
    ]);
    const said = (change: Partial<Hero>) => basics.said(hero, { ...hero, ...change }, unloaded);
    expect(said({ name: 'Bo' })).toBe('The name is changed.');
    expect(said({ level: 7 })).toBe('Ash is level 7.');
    expect(said({ role: 'sustained-dps' })).toBe('Ash: steady damage.');
    expect(basics.typing!(hero, { ...hero, name: 'Bo' })).toBe('name 1');
    expect(basics.typing!(hero, { ...hero, level: 7 })).toBeUndefined();
  });

  it('say how the scores are chosen, and which number is missing', () => {
    const scores = part('scores');
    expect(scores.line(hero, unloaded)).toEqual({ text: 'By the role', yours: false });
    const sheet: Hero = {
      ...hero,
      scores: { way: 'sheet', sheet: ['8', '18', '14', '10', '12', ''] },
    };
    expect(scores.line(sheet, unloaded)).toEqual({
      text: 'From the sheet, not all filled in',
      yours: true,
      short: 'scores from the sheet',
    });
    expect(scores.issues(hero, unloaded)).toEqual([]);
    expect(scores.issues(sheet, unloaded)).toEqual([
      { text: 'Charisma is missing.', blocks: true, field: 'sheet-1-cha' },
    ]);
    expect(scores.back).toBeUndefined();
  });

  it('say each change of the scores in words, and count what is typed as one step', () => {
    const scores = part('scores');
    const sheet = ['', '', '', '', '', ''];
    const at = (choice: object): Hero => ({ ...hero, scores: { way: 'sheet', sheet, ...choice } });
    const said = (before: Hero, after: Hero) => scores.said(before, after, unloaded);
    expect(said(hero, at({}))).toBe('The scores from the sheet.');
    expect(said(at({}), at({ sheet: ['9', '', '', '', '', ''] }))).toBe('Strength is 9.');
    expect(said(at({ sheet: ['9', '', '', '', '', ''] }), at({}))).toBe('Strength is empty.');
    expect(said(at({}), at({ way: 'role' }))).toBe('The scores are the role’s again.');
    const dice = [[1, 2, 3, 4]];
    expect(said(at({ way: 'rolled' }), at({ way: 'rolled', dice }))).toBe('Rolled.');
    expect(said(at({ way: 'rolled', dice }), at({ way: 'rolled', dice: [[6, 6, 6, 6]] }))).toBe(
      'Rolled again.',
    );
    expect(scores.typing!(at({}), at({ sheet: ['9', '', '', '', '', ''] }))).toBe('sheet 1');
    expect(scores.typing!(hero, at({}))).toBeUndefined();
  });

  it('say which weapon, and offer the way back to the role’s', () => {
    const weapon = part('weapon');
    const chosen: Hero = { ...hero, weapon: 'Longsword' };
    expect(weapon.line(hero, unloaded)).toMatchObject({ text: 'By the role', yours: false });
    expect(weapon.line(chosen, unloaded)).toEqual({
      text: 'Longsword',
      yours: true,
      short: 'Longsword',
    });
    expect(weapon.issues(chosen, unloaded)).toEqual([]);
    expect(weapon.back!.apply(chosen)).toEqual({ weapon: undefined });
    expect(weapon.said(hero, chosen, unloaded)).toBe('Longsword is chosen.');
    expect(weapon.said(chosen, hero, unloaded)).toBe('The weapon is the role’s again.');
  });

  it('say what another class takes from the weapon', () => {
    const chosen: Hero = { ...hero, weapon: 'Longsword' };
    expect(droppedWeapon(chosen, { ...hero, classSlug: 'rogue' })).toBe(
      'A rogue cannot use the Longsword, so the weapon is chosen by the role again.',
    );
    expect(droppedWeapon(chosen, wizard)).toBe(
      'The weapon of a wizard is chosen by the role, so the Longsword is no longer picked.',
    );
    expect(droppedWeapon(chosen, chosen)).toBe('');
    expect(droppedWeapon(hero, wizard)).toBe('');
  });

  it('count picked spells, and know nothing of a list that is not there', () => {
    const spells = part('spells');
    expect(spells.line(wizard, loaded)).toEqual({
      text: 'The class’s standard list',
      yours: false,
    });
    const picked: Hero = { ...wizard, spells: without };
    expect(spells.line(picked, unloaded)).toEqual({
      text: 'Your own list',
      yours: true,
      short: 'own spells',
    });
    expect(spells.issues(picked, unloaded)).toEqual([]);
    expect(spells.notPlayed!(picked, unloaded)).toEqual({ n: 0, of: 0 });
    const cantrips = without.cantrips!.length;
    const prepared = without.prepared.length;
    expect(spells.line(picked, loaded)).toEqual({
      text: `Your own list: ${cantrips} cantrips, ${prepared} prepared spells`,
      yours: true,
      short: `${cantrips + prepared} spells`,
    });
  });

  it('count a Mystic Arcanum with the other spells', () => {
    const eleven = readSpellList(spellList('warlock', 11))!;
    const spells = { cantrips: [], prepared: ['fly'], mysticArcanum: ['circle-of-death'] };
    const warlock: Hero = { ...wizard, classSlug: 'warlock', level: 11, spells };
    expect(part('spells').line(warlock, { ...loaded, listOf: () => eleven }).short).toBe(
      '2 spells',
    );
  });

  it('name the picks that are too many or not played', () => {
    const spells = part('spells');
    // Two cantrips picked where there is one place.
    const tight: Know = {
      ...loaded,
      listOf: () => ({ ...list, allowed: { ...list.allowed, cantrips: 1 } }),
    };
    const two = list.spells.filter((s) => s.level === 0).slice(0, 2);
    const crowded: Hero = { ...wizard, spells: { ...standard, cantrips: two.map((s) => s.slug) } };
    expect(spells.issues(crowded, tight)).toEqual([
      { text: '2 cantrips chosen, there is 1 place.', blocks: true, field: 'spells-1' },
    ]);
    const unplayed = list.spells.find((s) => s.grade === 'not-played' && s.level > 0)!;
    const odd: Hero = { ...wizard, spells: { ...without, prepared: [unplayed.slug] } };
    expect(spells.notPlayed!(odd, loaded).n).toBeGreaterThanOrEqual(1);
  });

  it('say which spell came or went, and the way back to the standard list', () => {
    const spells = part('spells');
    const name = list.spells.find((s) => s.slug === first)!.name;
    const picked: Hero = { ...wizard, spells: without };
    expect(spells.said(wizard, picked, loaded)).toBe(`${name} is removed.`);
    expect(spells.said(picked, { ...wizard, spells: standard }, loaded)).toBe(`${name} is chosen.`);
    expect(spells.said(picked, wizard, loaded)).toBe('The spells are the standard list again.');
    expect(spells.back!.apply(picked)).toEqual({ spells: undefined });
  });
});

// A part that nobody has built yet: what the card and the editor do with it.
describe('a new part', () => {
  const pet: HeroPart = {
    id: 'pet' as PartId,
    title: 'Pet',
    paths: ['pet'],
    line: () => ({ text: 'A made-up owl', yours: true }),
    issues: () => [{ text: 'The owl is asleep.', blocks: false }],
    back: {
      label: 'Back to no pet',
      decided: 'None.',
      apply: () => ({ weapon: undefined, name: 'Empty-handed' }),
    },
    said: () => 'An owl.',
  };

  const create = async <T>(component: Type<T>): Promise<ComponentFixture<T>> => {
    await TestBed.configureTestingModule({
      imports: [component],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: HERO_PARTS, useValue: [...PARTS, pet] },
      ],
    }).compileComponents();
    return TestBed.createComponent(component);
  };

  it('has its row on the card, with its value and its problem', async () => {
    const fixture = await create(HeroCard);
    fixture.componentRef.setInput('hero', hero);
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    const page: HTMLElement = fixture.nativeElement;
    const row = page.querySelector('[data-part="pet"]')!;
    expect(clean(row.querySelector('.row__title')!)).toBe('Pet');
    expect(clean(row.querySelector('.row__value')!)).toBe('A made-up owl');
    expect(clean(row.querySelector('.row__issue')!)).toBe('The owl is asleep.');
    expect(row.querySelector('.row__issue--blocks')).toBeNull();
    expect(row.querySelector('.row__yours')).not.toBeNull();
  });

  it('counts to the two problems of a closed card like any other', async () => {
    const fixture = await create(HeroCard);
    const sheet = { way: 'sheet', sheet: ['', '', '', '', '', ''] } as const;
    fixture.componentRef.setInput('hero', { ...hero, name: '', scores: sheet });
    fixture.detectChanges();
    const boxes = () => [...fixture.nativeElement.querySelectorAll('.bad')] as HTMLElement[];
    expect(boxes().map((box) => box.dataset['part'])).toEqual(['basics', 'scores']);
    fixture.componentRef.setInput('hero', hero);
    fixture.detectChanges();
    expect(boxes().map((box) => box.dataset['part'])).toEqual(['pet']);
    expect(boxes()[0].classList).not.toContain('bad--blocks');
  });

  it('has its editor, the next button of the part before it, and a way back', async () => {
    const fixture = await create(HeroEditor);
    const changes: Partial<Hero>[] = [];
    fixture.componentInstance.changed.subscribe((change) => changes.push(change));
    fixture.componentRef.setInput('hero', hero);
    fixture.componentRef.setInput('part', 'items');
    fixture.detectChanges();
    const page: HTMLElement = fixture.nativeElement;
    expect(clean(page.querySelector('.editor__next')!)).toContain('Pet');
    fixture.componentRef.setInput('part', 'pet');
    fixture.detectChanges();
    expect(clean(page.querySelector('#ed-title')!)).toBe('Pet');
    expect(clean(page.querySelector('.editor__state')!)).toContain('You chose this.');
    const back = page.querySelector<HTMLButtonElement>('.editor__back')!;
    expect(clean(back)).toBe('Back to no pet');
    back.click();
    expect(changes).toEqual([{ weapon: undefined, name: 'Empty-handed' }]);
  });
});
