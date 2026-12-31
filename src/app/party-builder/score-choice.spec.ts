import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { itemList, simulate } from '../../dev/party.fixture';
import { ITEMS_URL, ItemLists } from '../core/party/item-lists';
import { Hero, SimulateRequest } from '../core/party/party.model';
import { SIMULATE_URL } from '../core/party/party.service';
import { Simulator, mountSimulator, simulatorRoutes } from '../../dev/simulator.harness';
import { ScoreChoice } from './score-choice';

describe('ability scores and weapon in the Encounter Simulator', () => {
  let fixture: Simulator;
  let http: HttpTestingController;
  let page: HTMLElement;

  const clean = (element: Element) => element.textContent!.replace(/\s+/g, ' ').trim();
  const card = (index = 0) => page.querySelectorAll<HTMLElement>('app-hero-card')[index];
  const button = (name: string, within: Element = page) => {
    const found = [...within.querySelectorAll('button')].find((b) => clean(b) === name);
    expect(found, `button "${name}"`).toBeTruthy();
    return found!;
  };
  const tap = (name: string, within?: Element) => {
    button(name, within).click();
    fixture.detectChanges();
  };
  const type = (field: HTMLInputElement | HTMLSelectElement, value: string, event = 'input') => {
    field.value = value;
    field.dispatchEvent(new Event(event));
    fixture.detectChanges();
  };
  const add = (className: string) => {
    if (!page.querySelector('.class-choice')) tap('Add a character');
    tap(className);
    http.match((r) => r.url === '/api/party/monsters');
    http.match((r) => r.url.startsWith('/api/party/content'));
  };

  const editor = () => page.querySelector<HTMLDialogElement>('dialog.editor')!;
  const row = (part: string, index = 0) => {
    const toggle = card(index).querySelector<HTMLButtonElement>('.card__toggle')!;
    if (toggle.getAttribute('aria-expanded') !== 'true') {
      toggle.click();
      fixture.detectChanges();
    }
    return card(index).querySelector<HTMLButtonElement>(`.row[data-part="${part}"]`);
  };
  // The editor on one part of one character, opened from its row where it shows something else.
  const edit = (part: string, index = 0) => {
    const at = fixture.desk.editAt();
    if (at?.id !== Number(card(index).dataset['hero']) || at.part !== part) {
      row(part, index)?.click();
      fixture.detectChanges();
    }
    return editor();
  };

  const scores = (index = 0) =>
    edit('scores', index).querySelector<HTMLElement>('app-score-choice')!;
  const line = (index = 0) => clean(row('scores', index)!.querySelector('.row__value')!);
  const open = (index = 0) => edit('scores', index);
  // The buttons of a card are there while it is open.
  const act = (name: string, index = 0) => {
    row('basics', index);
    tap(name, card(index));
  };
  const way = (label: string, index = 0) => {
    const option = [...scores(index).querySelectorAll('.scores__way')].find(
      (o) => clean(o) === label,
    );
    option!.querySelector('input')!.click();
    fixture.detectChanges();
  };
  const sheetFields = (index = 0) => [
    ...scores(index).querySelectorAll<HTMLInputElement>('input[type="number"]'),
  ];
  const fill = (values: string[], index = 0) => {
    values.forEach((value, i) => {
      type(sheetFields(index)[i], value);
      sheetFields(index)[i].dispatchEvent(new Event('blur'));
      fixture.detectChanges();
    });
  };
  const numbers = (index = 0) => [...scores(index).querySelectorAll('select')];
  const shown = (index = 0) => numbers(index).map((s) => clean(s.selectedOptions[0]));
  const arrange = (ability: number, value: string, index = 0) => {
    const select = numbers(index)[ability];
    const place = [...select.options].find((o) => clean(o) === value)!.value;
    type(select, place, 'change');
  };
  const kept = (index = 0) => clean(scores(index).querySelector('.hint[role="status"]')!);
  const faults = (index = 0) =>
    [...scores(index).querySelectorAll('.scores__notices')].map(clean).filter(Boolean).join(' ');
  const weapon = (index = 0) =>
    edit('weapon', index).querySelector<HTMLSelectElement>('app-weapon-choice select');
  const weaponHint = (index = 0) =>
    edit('weapon', index).querySelector('app-weapon-choice .weapon .hint');
  const said = () => clean(editor().querySelector('.editor__said')!);
  const changeClass = (slug: string, index = 0) =>
    type(edit('basics', index).querySelector<HTMLSelectElement>('.hero-class')!, slug, 'change');
  const changeRole = (role: string, index = 0) => {
    edit('basics', index).querySelector<HTMLInputElement>(`input[value="${role}"]`)!.click();
    fixture.detectChanges();
  };
  const setLevel = (level: string, index = 0) =>
    type(edit('basics', index).querySelector<HTMLSelectElement>('.hero-level')!, level, 'change');
  const partyErrors = () => [...page.querySelectorAll('.blocks li')].map((li) => clean(li));
  // What became of a fight is shown on the results' own sub-page.
  const results = async () => {
    // Who did what is shown once the whole fight is played: the two steps that are left.
    answer();
    answer();
    await fixture.go('results');
    return page.querySelector('app-fight-result')!;
  };
  // "Play" leads to the results; the test goes on at the party.
  const play = async () => {
    page.querySelector<HTMLButtonElement>('.bar__play')!.click();
    fixture.detectChanges();
    await fixture.go('party');
  };
  const answer = () => {
    const request = http.expectOne(SIMULATE_URL);
    const body = request.request.body as SimulateRequest;
    request.flush(simulate(body));
    fixture.detectChanges();
    return body;
  };
  const refuse = (field: string, message: string) => {
    http
      .expectOne(SIMULATE_URL)
      .flush({ errors: [{ field, message }] }, { status: 422, statusText: 'Unprocessable' });
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [
        provideRouter(simulatorRoutes()),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
    fixture = await mountSimulator();
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    page = fixture.nativeElement;
    add('Fighter');
    // The picked monsters need no search.
    fixture.editing.fight.update((settings) => ({
      ...settings,
      kind: 'monsters',
      picks: [{ slug: 'ogre', name: 'Ogre', cr: 2, count: 1 }],
    }));
    fixture.detectChanges();
  });

  afterEach(() => fixture.destroy());

  it('starts with the role and offers four ways, named as one group', async () => {
    expect(line()).toBe('By the role');
    expect(editor().open).toBe(false);
    open();
    expect(editor().open).toBe(true);
    const group = scores().querySelector('fieldset')!;
    expect(clean(group.querySelector('legend')!)).toBe(
      'How the ability scores of Fighter 1 are chosen',
    );
    expect([...group.querySelectorAll('label')].map(clean)).toEqual([
      'By the role',
      'Standard array',
      'Rolled',
      'From my sheet',
    ]);
    expect(group.querySelector<HTMLInputElement>('input:checked')!.value).toBe('role');
    await play();
    expect(answer().party[0]).not.toHaveProperty('abilityScores');
  });

  it('takes the six scores of a sheet, with their modifiers, and sends them', async () => {
    open();
    way('From my sheet');
    expect(sheetFields().map((f) => f.value)).toEqual(['', '', '', '', '', '']);
    expect([...scores().querySelectorAll('.score label')].map(clean)).toEqual([
      'Strength',
      'Dexterity',
      'Constitution',
      'Intelligence',
      'Wisdom',
      'Charisma',
    ]);
    expect(clean(scores())).toContain(
      'as they stand on the sheet at level 5, without magic items.',
    );
    fill(['8', '18', '14', '10', '12', '10']);
    const [, dexterity] = sheetFields();
    expect(clean(document.getElementById(dexterity.getAttribute('aria-describedby')!)!)).toBe(
      'Modifier +4',
    );
    expect(line()).toBe('From the sheet, STR 8, DEX 18, CON 14, INT 10, WIS 12, CHA 10');
    await play();
    const member = answer().party[0];
    expect(member.abilityScores).toEqual({ str: 8, dex: 18, con: 14, int: 10, wis: 12, cha: 10 });
    expect(member.genome).toEqual({ classSlug: 'fighter' });
    expect(clean(await results())).toContain(
      'As you gave them: STR 8, DEX 18, CON 14, INT 10, WIS 12, CHA 10.',
    );
  });

  it('says a wrong number once the field is left, and a missing one when asked to play', async () => {
    open();
    way('From my sheet');
    const [strength] = sheetFields();
    type(strength, '31');
    expect(faults()).toBe('');
    strength.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    expect(faults()).toBe('Strength must be a whole number from 1 to 30.');
    expect(strength.getAttribute('aria-invalid')).toBe('true');

    type(strength, '8');
    strength.dispatchEvent(new Event('blur'));
    fill(['8', '18', '14', '10', '12']);
    expect(faults()).toBe('');
    await play();
    http.expectNone(SIMULATE_URL);
    expect(partyErrors()).toEqual(['Fighter 1, ability scores: Charisma is missing.']);
    type(sheetFields()[5], '10');
    expect(partyErrors()).toEqual([]);
  });

  it('keeps what was typed while other ways are tried, and goes back to the role', async () => {
    open();
    way('From my sheet');
    fill(['8', '18', '14', '10', '12', '10']);
    way('Standard array');
    arrange(0, '8');
    way('From my sheet');
    expect(sheetFields().map((f) => f.value)).toEqual(['8', '18', '14', '10', '12', '10']);
    way('Standard array');
    expect(shown()).toEqual(['8', '13', '14', '15', '12', '10']);

    way('By the role');
    await fixture.whenStable();
    expect(line()).toBe('By the role');
    await play();
    expect(answer().party[0].genome).toEqual({ classSlug: 'fighter' });
  });

  it('starts the standard array as the role would, and exchanges two numbers', async () => {
    open();
    way('Standard array');
    expect(shown()).toEqual(['15', '13', '14', '8', '12', '10']);
    expect(clean(scores())).toContain(
      'The +2 and +1 of a background, the increases of the levels and what some classes gain at level 20 are added by the rules, or as you choose them under Background and feats.',
    );
    arrange(0, '14');
    expect(shown()).toEqual(['14', '13', '15', '8', '12', '10']);
    expect(clean(scores().querySelector('.scores__swap')!)).toBe('Constitution now has 15.');
    expect(line()).toBe('Standard array, STR 14, DEX 13, CON 15, INT 8, WIS 12, CHA 10');
    await play();
    expect(answer().party[0].genome.abilityAssignment).toEqual([1, 2, 0, 5, 3, 4]);
    expect(clean(await results())).toContain(
      'Your order of the standard array, with what the rules add: STR 14, DEX 13, CON 15',
    );
  });

  it('calls the array the role’s where nobody touched it', async () => {
    open();
    way('Standard array');
    await play();
    answer();
    expect(clean(await results())).toContain(
      'The standard array in the role’s order, with what the rules add: STR 15, DEX 13, CON 14',
    );
  });

  const KEPT = 'The numbers stay in the order you set; they were not arranged again.';
  // The fighter's order, with Strength and Wisdom exchanged.
  const setByHand = () => {
    open();
    way('Standard array');
    arrange(0, '12');
    expect(shown()).toEqual(['12', '13', '14', '8', '15', '10']);
  };

  it.each([
    [
      'arranged as the role would again, then another class',
      () => {
        tap('Arrange as the role would', scores());
        changeClass('barbarian');
      },
    ],
    [
      'another class under "By the role"',
      () => {
        way('By the role');
        changeClass('barbarian');
      },
    ],
    [
      'another class under "From my sheet"',
      () => {
        way('From my sheet');
        changeClass('barbarian');
      },
    ],
    [
      'another role under "By the role"',
      () => {
        way('By the role');
        changeRole('sustained-dps');
      },
    ],
  ])('forgets an order that was not on screen: %s', async (_, leave) => {
    setByHand();
    leave();
    way('Standard array');
    expect(shown()[0]).toBe('15');
    expect(kept()).toBe('');
    await play();
    expect(answer().party[0].genome.abilityAssignment![0]).toBe(0);
  });

  it('forgets the order with "Arrange as the role would", for the same class too', async () => {
    setByHand();
    tap('Arrange as the role would', scores());
    way('By the role');
    way('Standard array');
    expect(shown()).toEqual(['15', '13', '14', '8', '12', '10']);
  });

  it('keeps an order that was on screen, and says so for every other class', async () => {
    setByHand();
    changeClass('barbarian');
    expect(kept()).toBe(KEPT);
    way('From my sheet');
    expect(kept()).toBe('');
    way('Standard array');
    expect(kept()).toBe(KEPT);
    expect(shown()[0]).toBe('12');
    // Back to the class it was set for, it is simply theirs.
    changeClass('fighter');
    expect(kept()).toBe('');
    expect(shown()[0]).toBe('12');
  });

  it('keeps an order that goes back to its own class unseen, and no other', async () => {
    setByHand();
    changeClass('barbarian');
    way('By the role');
    changeClass('wizard');
    way('Standard array');
    expect(shown()).toEqual(['8', '13', '14', '15', '12', '10']);
  });

  it('has nothing to say where the new role arranges the same', async () => {
    open();
    way('Standard array');
    arrange(0, '14');
    arrange(0, '15');
    changeRole('sustained-dps');
    expect(kept()).toBe('');
  });

  it('has nothing more to say once the order is set for the new class', async () => {
    setByHand();
    changeClass('barbarian');
    expect(kept()).toBe(KEPT);
    arrange(0, '10');
    expect(kept()).toBe('');
  });

  it('reads out again that it arranged as the role would', async () => {
    open();
    way('Standard array');
    const words = () => scores().querySelector('.scores__swap span')!;
    tap('Arrange as the role would', scores());
    const first = words();
    expect(clean(first)).toBe('Arranged as the role would.');
    tap('Arrange as the role would', scores());
    // A new element in the live region, with the same words.
    expect(words()).not.toBe(first);
    expect(clean(words())).toBe('Arranged as the role would.');
  });

  it('marks the field of a missing number and of a refused one, with the words for it', async () => {
    const tied = (field: HTMLInputElement) =>
      field
        .getAttribute('aria-describedby')!
        .split(' ')
        .map((id) => clean(document.getElementById(id)!));
    open();
    way('From my sheet');
    fill(['8', '18', '14', '10', '12']);
    await play();
    const charisma = sheetFields()[5];
    expect(charisma.getAttribute('aria-invalid')).toBe('true');
    expect(tied(charisma)).toEqual(['', 'Charisma is missing.']);
    expect(sheetFields()[0].getAttribute('aria-invalid')).toBeNull();
    type(charisma, '10');
    expect(charisma.getAttribute('aria-invalid')).toBeNull();

    await play();
    refuse('party[0].abilityScores.str', 'must be between 1 and 30');
    const [strength] = sheetFields();
    expect(strength.getAttribute('aria-invalid')).toBe('true');
    expect(tied(strength)).toEqual(['Modifier −1', 'Strength: must be between 1 and 30']);
    type(strength, '9');
    expect(strength.getAttribute('aria-invalid')).toBeNull();
    expect(faults()).toBe('');
  });

  it('arranges again for another class until somebody set the order by hand', async () => {
    open();
    way('Standard array');
    changeClass('wizard');
    expect(shown()).toEqual(['8', '13', '14', '15', '12', '10']);
    expect(kept()).toBe('');

    arrange(0, '15');
    changeClass('monk');
    expect(shown()).toEqual(['15', '13', '14', '8', '12', '10']);
    expect(kept()).toBe('The numbers stay in the order you set; they were not arranged again.');
    changeRole('controller');
    setLevel('9');
    expect(kept()).toBe('The numbers stay in the order you set; they were not arranged again.');

    tap('Arrange as the role would', scores());
    expect(shown()).toEqual(['12', '15', '13', '10', '14', '8']);
    expect(kept()).toBe('');
  });

  it('keeps everything through another level and role, and takes it into copies', async () => {
    open();
    way('From my sheet');
    fill(['8', '18', '14', '10', '12', '10']);
    type(weapon()!, 'Rapier', 'change');
    setLevel('9');
    changeRole('sustained-dps');
    expect(clean(scores())).toContain('on the sheet at level 9');
    expect(weapon()!.value).toBe('Rapier');
    act('Copy Fighter 1');
    expect(line(1)).toBe(line(0));
    expect(weapon(1)!.value).toBe('Rapier');
    await play();
    const [first, second] = answer().party;
    expect({ ...second, name: first.name }).toEqual(first);
    expect(first.genome).toEqual({ classSlug: 'fighter', weaponName: 'Rapier' });
    expect(first.level).toBe(9);
  });

  it('offers the weapon of those classes that take one', async () => {
    expect([...weapon()!.options].map((o) => o.text)).toEqual([
      'By the role',
      'Greataxe',
      'Greatsword',
      'Longsword',
      'Rapier',
      'Shortsword',
      'Handaxe',
      'Longbow',
      'Shortbow',
    ]);
    expect(editor().querySelector(`label[for="${weapon()!.id}"]`)!.textContent).toBe('Weapon');
    changeClass('rogue');
    expect([...weapon()!.options].map((o) => o.text)).toEqual([
      'By the role',
      'Rapier',
      'Shortsword',
      'Handaxe',
      'Shortbow',
    ]);
    changeClass('monk');
    expect(weapon()).toBeNull();
  });

  it('hints at the weapon only while scores are chosen and the role picks it', async () => {
    expect(weaponHint()).toBeNull();
    open();
    way('Standard array');
    expect(clean(weaponHint()!)).toBe(
      'The role picks this without looking at the scores. If another weapon suits them better, choose it.',
    );
    expect(weapon()!.getAttribute('aria-describedby')).toBe(weaponHint()!.id);
    type(weapon()!, 'Longbow', 'change');
    expect(weaponHint()).toBeNull();
    expect(weapon()!.getAttribute('aria-describedby')).toBeNull();
    type(weapon()!, '', 'change');
    await play();
    expect(answer().party[0].genome).not.toHaveProperty('weaponName');
  });

  it('says it when another class cannot use the weapon', async () => {
    type(weapon()!, 'Longsword', 'change');
    changeClass('paladin');
    expect(said()).toBe('Paladin 1 is now a paladin.');
    expect(weapon()!.value).toBe('Longsword');
    changeClass('rogue');
    expect(said()).toBe(
      'Rogue 1 is now a rogue. A rogue cannot use the Longsword, so the weapon is chosen by the role again.',
    );
    expect(weapon()!.value).toBe('');
    changeClass('wizard');
    expect(said()).toBe('Wizard 1 is now a wizard.');
    // A class without the choice keeps none, and says which weapon went.
    changeClass('fighter');
    type(weapon()!, 'Greataxe', 'change');
    changeClass('wizard');
    expect(said()).toBe(
      'Wizard 1 is now a wizard. The weapon of a wizard is chosen by the role, so the Greataxe is no longer picked.',
    );
  });

  it('shows a refusal of a score or weapon at that character, until it changes', async () => {
    act('Copy Fighter 1');
    open(1);
    way('From my sheet', 1);
    fill(['8', '18', '14', '10', '12', '10'], 1);
    await play();
    refuse('party[1].abilityScores.str', 'must be between 1 and 30');
    expect(partyErrors()).toEqual([
      'Fighter 2, ability scores, Strength: must be between 1 and 30',
    ]);
    type(sheetFields(1)[0], '9');
    expect(partyErrors()).toEqual([]);
    await play();
    refuse('party[1].genome.weaponName', 'a fighter cannot use that');
    expect(partyErrors()).toEqual(['Fighter 2, weapon: a fighter cannot use that']);
  });

  describe('rolled', () => {
    // Totals 14, 6, 18, 10, 3 and 14; then six times 15.
    const faces = [6, 5, 3, 1, 2, 2, 2, 2, 6, 6, 6, 1, 4, 3, 3, 2, 1, 1, 1, 1, 5, 5, 4, 4];
    const again = Array.from({ length: 24 }, () => 5);
    const own = () => sheetFields();
    const rows = () => [...scores().querySelectorAll('.throw')].map(clean);
    const press = (name: string) =>
      tap(name === 'Arrange as the role would' ? name : `${name} for Fighter 1`, scores());

    beforeEach(() => {
      const source = [...faces, ...again];
      let next = 0;
      vi.spyOn(crypto, 'getRandomValues').mockImplementation((array) => {
        (array as Uint8Array)[0] = source[next++] - 1;
        return array;
      });
      open();
      way('Rolled');
    });
    afterEach(() => vi.restoreAllMocks());

    it('shows the four dice of each number, the one left out in words, and the sum', async () => {
      expect(rows()).toEqual([]);
      expect(numbers()).toHaveLength(0);
      expect(line()).toBe('Rolled, no six numbers yet');
      press('Roll');
      expect(rows()[0]).toBe('6531 6, 5, 3, and 1 left out sum 14');
      expect(rows()).toHaveLength(6);
      const dice = scores().querySelector('.throw__dice')!;
      expect(dice.getAttribute('aria-hidden')).toBe('true');
      expect(clean(dice.querySelector('.die--left')!)).toBe('1');
      expect(clean(scores().querySelector('.roll__said')!)).toBe('Rolled 14, 6, 18, 10, 3, 14.');
    });

    it('arranges them as the role would, exchanges two and sends them as base scores', async () => {
      press('Roll');
      expect(shown()).toEqual(['18', '14', '14', '3', '10', '6']);
      arrange(3, '18');
      expect(shown()).toEqual(['3', '14', '14', '18', '10', '6']);
      expect(clean(scores().querySelector('.scores__swap')!)).toBe('Strength now has 3.');
      expect(line()).toBe('Rolled, STR 3, DEX 14, CON 14, INT 18, WIS 10, CHA 6');
      expect(clean(scores())).toContain('The +2 and +1 of a background');
      expect(clean(weaponHint()!)).toContain('without looking at the scores');
      await play();
      const member = answer().party[0];
      expect(member.baseScores).toEqual({ str: 3, dex: 14, con: 14, int: 18, wis: 10, cha: 6 });
      expect(member).not.toHaveProperty('abilityScores');
      expect(member.genome).toEqual({ classSlug: 'fighter' });
      expect(clean(await results())).toContain(
        'Your own numbers, with what the rules add: STR 3, DEX 14, CON 14, INT 18, WIS 10, CHA 6.',
      );
    });

    it('arranges a new roll as the role would, and another class until set by hand', async () => {
      press('Roll');
      changeClass('wizard');
      expect(shown()).toEqual(['3', '14', '14', '18', '10', '6']);
      arrange(0, '10');
      changeClass('fighter');
      expect(kept()).toBe('The numbers stay in the order you set; they were not arranged again.');
      tap('Arrange as the role would', scores());
      expect(shown()).toEqual(['18', '14', '14', '3', '10', '6']);
      expect(kept()).toBe('');

      arrange(0, '3');
      press('Roll again');
      expect(shown()).toEqual(['15', '15', '15', '15', '15', '15']);
      expect(rows()[0]).toBe('5555 5, 5, 5, and 5 left out sum 15');
      // Nothing is set by hand any more, so another class arranges without a word.
      changeClass('monk');
      expect(kept()).toBe('');
    });

    it('takes numbers typed in instead, and comes back to the dice', async () => {
      press('Roll');
      press('Type in my own numbers');
      expect(button('Type in my own numbers for Fighter 1').getAttribute('aria-pressed')).toBe(
        'true',
      );
      expect(rows()).toEqual([]);
      expect(numbers()).toHaveLength(0);
      fill(['9', '16', '19', '11', '12']);
      expect(faults()).toBe('Number 3 must be a whole number from 3 to 18.');
      expect(own()[2].getAttribute('aria-invalid')).toBe('true');
      type(own()[2], '14');
      await play();
      http.expectNone(SIMULATE_URL);
      expect(partyErrors()).toEqual(['Fighter 1, ability scores: Number 6 is missing.']);

      type(own()[5], '7');
      expect(shown()).toEqual(['16', '12', '14', '7', '11', '9']);
      await play();
      expect(answer().party[0].baseScores).toEqual({
        str: 16,
        dex: 12,
        con: 14,
        int: 7,
        wis: 11,
        cha: 9,
      });

      press('Type in my own numbers');
      expect(rows()).toHaveLength(6);
      way('From my sheet');
      way('Rolled');
      press('Type in my own numbers');
      expect(own().map((f) => f.value)).toEqual(['9', '16', '14', '11', '12', '7']);
    });

    it('asks for numbers before playing, and takes dice and copies along', async () => {
      await play();
      http.expectNone(SIMULATE_URL);
      expect(partyErrors()).toEqual([
        'Fighter 1, ability scores: Roll the dice or type in six numbers.',
      ]);
      press('Roll');
      expect(partyErrors()).toEqual([]);
      act('Copy Fighter 1');
      expect(line(1)).toBe(line(0));
      await play();
      refuse('party[1].baseScores.str', 'must be between 3 and 18');
      expect(partyErrors()).toEqual([
        'Fighter 2, ability scores, Strength: must be between 3 and 18',
      ]);
    });

    const KEPT = 'The numbers stay in the order you set; they were not arranged again.';
    // Rolled 18, 14, 14, 3, 10, 6 as arranged for a fighter; Strength and Intelligence exchanged.
    const setByHand = () => {
      press('Roll');
      arrange(3, '18');
      expect(shown()).toEqual(['3', '14', '14', '18', '10', '6']);
    };
    it('forgets the order of the dice with "Arrange as the role would"', async () => {
      setByHand();
      press('Arrange as the role would');
      way('By the role');
      way('Rolled');
      expect(shown()).toEqual(['18', '14', '14', '3', '10', '6']);
    });

    it.each(['By the role', 'From my sheet', 'Standard array'])(
      'forgets an order of the dice that was not on screen: %s',
      async (other) => {
        setByHand();
        way(other);
        changeClass('barbarian');
        changeClass('fighter');
        way('Rolled');
        expect(kept()).toBe('');
        expect(shown()).toEqual(['18', '14', '14', '3', '10', '6']);
      },
    );

    it('keeps an order of the dice that was on screen, and says so', async () => {
      setByHand();
      changeClass('barbarian');
      expect(kept()).toBe(KEPT);
      way('From my sheet');
      way('Rolled');
      expect(kept()).toBe(KEPT);
      expect(shown()).toEqual(['3', '14', '14', '18', '10', '6']);
    });

    it('starts typed numbers in the role’s order, and keeps their order apart', async () => {
      setByHand();
      press('Type in my own numbers');
      fill(['14', '14', '14', '10', '10', '3']);
      // The fighter's Strength takes the highest.
      expect(shown()[0]).toBe('14');
      arrange(0, '3');
      press('Type in my own numbers');
      expect(shown()).toEqual(['3', '14', '14', '18', '10', '6']);
      press('Type in my own numbers');
      expect(shown()[0]).toBe('3');
      // Not on screen when the role changes: forgotten, unlike the one on screen.
      press('Type in my own numbers');
      changeRole('sustained-dps');
      expect(kept()).toBe(KEPT);
      press('Type in my own numbers');
      expect(shown()[0]).toBe('14');
      expect(kept()).toBe('');
    });

    it('speaks of a kept order only once there are numbers to see it on', async () => {
      press('Type in my own numbers');
      fill(['14', '14', '14', '10', '10', '3']);
      arrange(0, '3');
      type(own()[0], '');
      changeRole('sustained-dps');
      expect(kept()).toBe('');
      type(own()[0], '14');
      expect(kept()).toBe(KEPT);
    });

    it('forgets the order of the dice once typed numbers are on screen', async () => {
      setByHand();
      press('Type in my own numbers');
      changeClass('barbarian');
      changeClass('fighter');
      press('Type in my own numbers');
      expect(shown()).toEqual(['18', '14', '14', '3', '10', '6']);
    });

    it('keeps one order for the standard array and another for the dice', async () => {
      way('Standard array');
      arrange(0, '8');
      way('Rolled');
      press('Roll');
      expect(shown()).toEqual(['18', '14', '14', '3', '10', '6']);
      arrange(0, '6');
      way('Standard array');
      expect(shown()[0]).toBe('8');
      press('Arrange as the role would');
      expect(shown()[0]).toBe('15');
      way('Rolled');
      expect(shown()[0]).toBe('6');
    });

    it('goes back to the dice on "Roll" while own numbers are shown', async () => {
      press('Type in my own numbers');
      press('Roll');
      expect(rows()).toHaveLength(6);
      expect(button('Type in my own numbers for Fighter 1').getAttribute('aria-pressed')).toBe(
        'false',
      );
    });

    const tied = (element: Element) =>
      element
        .getAttribute('aria-describedby')!
        .split(' ')
        .map((id) => clean(document.getElementById(id)!));

    it('ties the reason for not playing to the buttons, or to the field it names', async () => {
      await play();
      const why = 'Roll the dice or type in six numbers.';
      expect(tied(button('Roll for Fighter 1'))).toEqual([why]);
      expect(tied(button('Type in my own numbers for Fighter 1'))).toEqual([why]);

      press('Type in my own numbers');
      fill(['9', '16']);
      await play();
      expect(own()[2].getAttribute('aria-invalid')).toBe('true');
      expect(tied(own()[2])).toEqual(['Number 3 is missing.']);
      expect(own()[3].getAttribute('aria-invalid')).toBeNull();
      expect(button('Roll for Fighter 1').getAttribute('aria-describedby')).toBeNull();
    });

    it('marks the arranged number that the simulator refuses', async () => {
      press('Roll');
      await play();
      refuse('party[0].baseScores.str', 'must be between 3 and 18');
      const [strength, dexterity] = numbers();
      expect(strength.getAttribute('aria-invalid')).toBe('true');
      expect(tied(strength)).toEqual(['Strength: must be between 3 and 18']);
      expect(dexterity.getAttribute('aria-invalid')).toBeNull();
      arrange(0, '14');
      expect(numbers()[0].getAttribute('aria-invalid')).toBeNull();
    });
  });
});

describe('the scores of a sheet beside magic items', () => {
  const hero: Hero = {
    id: 1,
    name: 'Ash',
    classSlug: 'fighter',
    role: 'tank',
    level: 5,
    scores: { way: 'sheet', sheet: ['', '', '', '', '', ''] },
  };
  const said = (who: Hero) => {
    const fixture = TestBed.createComponent(ScoreChoice);
    fixture.componentRef.setInput('hero', who);
    fixture.detectChanges();
    const text = fixture.nativeElement.querySelector('.sheet-scores').textContent;
    return text.replace(/\s+/g, ' ').trim();
  };
  const without =
    'The six scores as they stand on the sheet at level 5, without magic items. Nothing is added to them.';
  const worn =
    'Give the scores without worn items. Belts, gauntlets, headbands and amulets are added here; manuals and tomes are already in your scores.';

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    TestBed.inject(ItemLists).want('fighter', 5);
    TestBed.tick();
    TestBed.inject(HttpTestingController)
      .expectOne((r) => r.url === ITEMS_URL)
      .flush(itemList('fighter', 5));
  });

  it('says that belts and their like are added only where one of them is picked', async () => {
    expect(said(hero)).toBe(without);
    expect(said({ ...hero, items: [{ item: 'cloak-of-protection' }] })).toBe(without);
    expect(said({ ...hero, items: [{ item: 'belt-of-giant-strength-fire' }] })).toBe(worn);
    expect(said({ ...hero, items: [{ item: 'manual-of-bodily-health' }] })).toBe(worn);
  });
});
