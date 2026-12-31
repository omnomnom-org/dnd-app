import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { featList, speciesList } from '../../dev/party.fixture';
import { FEATS_URL } from '../core/party/feat-lists';
import { Hero } from '../core/party/party.model';
import { SPECIES_URL } from '../core/party/species-lists';
import { FieldError } from '../core/party/party-errors';
import { SpeciesChoice } from './species-choice';

const fighter: Hero = { id: 1, name: 'Ash', classSlug: 'fighter', role: 'tank', level: 5 };
const human: Hero = {
  ...fighter,
  species: { species: 'human' },
  feats: [{ feat: 'alert', from: 'species' }],
};

describe('choosing a species', () => {
  let fixture: ComponentFixture<SpeciesChoice>;
  let http: HttpTestingController;
  let page: HTMLElement;
  let hero: Hero;
  let changes: Partial<Hero>[];

  const clean = (element: Element) => element.textContent!.replace(/\s+/g, ' ').trim();
  const all = (selector: string) => [...page.querySelectorAll<HTMLElement>(selector)];
  const find = <T extends HTMLElement = HTMLElement>(selector: string) =>
    page.querySelector<T>(selector)!;
  const click = (selector: string) => {
    find(selector).click();
    fixture.detectChanges();
  };
  const head = (slug: string) => `#species-1-${slug}`;
  const names = () => all('.one__name').map(clean);
  const openOnes = () => all('.one__head[aria-expanded="true"]').map((b) => b.id);

  // What the page does with each change.
  const set = (next: Hero) => {
    hero = next;
    fixture.componentRef.setInput('hero', next);
    fixture.detectChanges();
  };
  const asked = (url: string) => http.match((r) => r.url === url);
  const serve = () => {
    for (const request of asked(SPECIES_URL)) {
      const { params } = request.request;
      request.flush(speciesList(params.get('class')!, Number(params.get('level'))));
    }
    for (const request of asked(FEATS_URL)) {
      const { params } = request.request;
      request.flush(featList(params.get('class')!, Number(params.get('level'))));
    }
    fixture.detectChanges();
  };
  const show = (who: Hero, reported: FieldError[] = []) => {
    fixture = TestBed.createComponent(SpeciesChoice);
    page = fixture.nativeElement;
    changes = [];
    fixture.componentInstance.changed.subscribe((change) => {
      changes.push(change);
      set({ ...hero, ...change });
    });
    fixture.componentRef.setInput('reported', reported);
    set(who);
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  it('asks for the species of their class and level, and shows the nine shut', () => {
    show(fighter);
    expect(page.querySelector('app-skeleton')).toBeTruthy();
    expect(clean(find('[role="status"]'))).toBe('Looking for species.');
    const [request] = asked(SPECIES_URL);
    expect(request.request.params.toString()).toBe('class=fighter&level=5');
    request.flush(speciesList('fighter', 5));
    fixture.detectChanges();

    expect(clean(find('[role="status"]'))).toBe('9 species to choose from.');
    expect(names()).toHaveLength(9);
    expect(openOnes()).toEqual([]);
    expect(page.querySelector('.one__body')).toBeNull();
    expect(clean(find(head('goliath')))).toContain('Speed 35 feet');
    expect(clean(find(head('human')))).toContain('an Origin feat');
    // Nothing of the feats is read before there is a human.
    expect(asked(FEATS_URL)).toEqual([]);
  });

  it('opens one species at a time, with what it does and the rest folded', () => {
    show(fighter);
    serve();
    click(head('dwarf'));
    expect(openOnes()).toEqual(['species-1-dwarf']);
    click(head('elf'));
    expect(openOnes()).toEqual(['species-1-elf']);
    expect(clean(find('.one__body'))).toContain('Elven Lineage: Drow, High Elf and Wood Elf.');
    const shown = all('.one__body .traits li').length;
    const more = find('.one__body .more');
    expect(clean(more)).toContain('nothing in a fight');
    expect(more.getAttribute('aria-expanded')).toBe('false');
    click('.one__body .more');
    expect(all('.one__body .traits li').length).toBeGreaterThan(shown);
    click(head('elf'));
    expect(openOnes()).toEqual([]);
  });

  it('keeps a space between a trait, its mark and its text', () => {
    show(fighter);
    serve();
    click(head('human'));

    const lines = all('.traits li').map(clean);
    expect(lines).toContainEqual(
      expect.stringMatching(/^Resourceful\. Partly played\. Once between Long Rests /),
    );
  });

  it('takes a species, asks for its option right there, and takes that', () => {
    show(fighter);
    serve();
    click(head('elf'));
    click('.choose');
    expect(changes).toEqual([{ species: { species: 'elf' } }]);
    expect(clean(find('fieldset legend'))).toBe('Elven Lineage');
    expect(all('fieldset input:checked')).toEqual([]);
    expect(clean(find('#option-1-faults'))).toBe('Choose a lineage.');
    expect(find('fieldset').getAttribute('aria-describedby')).toBe('option-1-faults');

    click('fieldset input[value="elven-lineage-wood-elf"]');
    expect(changes.at(-1)).toEqual({
      species: { species: 'elf', option: 'elven-lineage-wood-elf' },
    });
    expect(page.querySelector('#option-1-faults')).toBeNull();
    expect(clean(find(head('elf')))).toContain('Chosen');
  });

  it('gives a human their feat where the species is chosen, and takes it off there', () => {
    show({ ...fighter, species: { species: 'human' } });
    serve();
    expect(openOnes()).toEqual(['species-1-human']);
    expect(clean(find('.human'))).toContain('They have one more feat to choose.');
    click('.pick-row');
    click('.pick[data-value="alert"]');
    expect(changes).toEqual([{ feats: [{ feat: 'alert', from: 'species' }] }]);
    expect(page.querySelector('app-pick-list')).toBeNull();
    expect(clean(find('.pick-row'))).toContain('Alert');

    click('.pick-row');
    click('app-pick-list .pick:not([data-value])');
    expect(changes.at(-1)).toEqual({ feats: undefined });
  });

  it('shows the feat of the background as taken for the human', () => {
    show({
      ...fighter,
      species: { species: 'human' },
      background: { slug: 'criminal', raise: ['dex', 'dex', 'con'] },
    });
    serve();
    click('.pick-row');
    expect(find('.pick[data-value="alert"]').getAttribute('aria-disabled')).toBe('true');
    click('.pick[data-value="alert"]');
    expect(changes).toEqual([]);
  });

  it('takes the human’s feat off with another species, and keeps the other feats', () => {
    show({ ...human, feats: [...human.feats!, { feat: 'tough', from: 'other' }] });
    serve();
    click(head('dwarf'));
    click('.choose');
    expect(changes).toEqual([
      { species: { species: 'dwarf' }, feats: [{ feat: 'tough', from: 'other' }] },
    ]);
  });

  it('leaves the feats alone where a species gave none', () => {
    show({ ...fighter, species: { species: 'orc' }, feats: [{ feat: 'tough', from: 'other' }] });
    serve();
    click(head('dwarf'));
    click('.choose');
    expect(changes).toEqual([{ species: { species: 'dwarf' } }]);
  });

  it('never shows the late answer of another level for this one', () => {
    show(fighter);
    const [first] = asked(SPECIES_URL);
    set({ ...fighter, level: 6 });
    const [second] = asked(SPECIES_URL);
    second.flush(speciesList('fighter', 6));
    const only = speciesList('fighter', 5);
    first.flush({ ...only, species: only.species.slice(0, 1) });
    fixture.detectChanges();
    expect(names()).toHaveLength(9);
  });

  it('says when the list could not be read, and reads again', () => {
    show(fighter);
    const [request] = asked(SPECIES_URL);
    request.flush(null, { status: 429, statusText: 'Too Many Requests' });
    fixture.detectChanges();
    expect(clean(find('app-load-error'))).toContain('The list could not be read just now.');
    expect(clean(find('[role="status"]'))).toBe('');

    click('app-load-error button');
    serve();
    expect(names()).toHaveLength(9);
  });

  it('puts what the simulator refused at its place, once', () => {
    show({ ...fighter, species: { species: 'elf', option: 'elven-lineage-wood-elf' } }, [
      { field: 'party[0].species.option', message: 'No such lineage.' },
    ]);
    serve();
    expect(clean(find('#option-1-faults'))).toBe('No such lineage.');
  });

  const elf = (option?: string): Hero => ({
    ...fighter,
    species: { species: 'elf', ...(option && { option }) },
  });
  const line = (slug: string) => clean(find(`${head(slug)} .one__line`));
  const aside = (slug: string) => clean(find(`${head(slug)} .one__aside`));
  it('says the speed of the choice where it has its own, and that of the species else', () => {
    show(elf());
    serve();
    expect(aside('elf')).toBe('Chosen, Speed 30 feet');
    set(elf('elven-lineage-wood-elf'));
    expect(aside('elf')).toBe('Chosen, Speed 35 feet');
    set(elf('elven-lineage-drow'));
    expect(aside('elf')).toBe('Chosen, Speed 30 feet');
    expect(aside('dwarf')).toBe('Speed 30 feet');
  });

  it('keeps the kept choice marked, and names in the line what is played of it', () => {
    show(elf());
    serve();
    expect(line('elf')).toBe('In a fight: Fey Ancestry and Elven Lineage.');
    expect(line('dragonborn')).toBe('In a fight: Breath Weapon and Damage Resistance.');
    set(elf('elven-lineage-drow'));
    expect(find<HTMLInputElement>('input[value="elven-lineage-drow"]').checked).toBe(true);
    expect(all('input[type="radio"]:checked')).toHaveLength(1);
    expect(line('elf')).toBe('In a fight: Fey Ancestry.');
  });

  const highElf = (cantrip?: string): Hero => ({
    ...fighter,
    species: { species: 'elf', option: 'elven-lineage-high-elf', ...(cantrip && { cantrip }) },
  });
  const picks = () => all('.cantrip .pick[data-value] > span:first-child').map(clean);
  const theirs = () => clean(find('.cantrip .pick-row'));

  it('offers a high elf their cantrip, the played ones first, each with its grade', () => {
    show(highElf());
    serve();
    expect(theirs()).toBe('Their cantrip, Prestidigitation , No effect in a fight, Change');
    click('.cantrip .pick-row');
    expect(clean(find('.cantrip app-pick-list'))).toContain('Wizard cantrips');
    expect(picks().slice(0, 2)).toEqual(['Fire Bolt', 'Ray of Frost']);
    expect(clean(find('.cantrip .pick[data-value="ray-of-frost"]'))).toContain('Partly played');
    // Those the simulator does not play yet are folded away, as everywhere.
    expect(picks()).not.toContain('Acid Splash');

    click('.cantrip .pick[data-value="fire-bolt"]');
    expect(changes).toEqual([
      { species: { species: 'elf', option: 'elven-lineage-high-elf', cantrip: 'fire-bolt' } },
    ]);
    expect(page.querySelector('app-pick-list')).toBeNull();
    expect(theirs()).toBe('Their cantrip, Fire Bolt , Change');

    // Prestidigitation is what they have where none is named: no cantrip is kept for it.
    click('.cantrip .pick-row');
    click('.cantrip .pick[data-value="prestidigitation"]');
    expect(changes.at(-1)).toStrictEqual({
      species: { species: 'elf', option: 'elven-lineage-high-elf' },
    });
  });

  it('changes nothing with the cantrip that is taken already, and shuts the list', () => {
    show(highElf());
    serve();
    click('.cantrip .pick-row');
    click('.cantrip .pick[data-value="prestidigitation"]');
    expect(changes).toEqual([]);
    expect(page.querySelector('app-pick-list')).toBeNull();
  });

  it('drops the cantrip with another lineage, and shows the choice for a high elf alone', () => {
    show(highElf('fire-bolt'));
    serve();
    click('.cantrip .pick-row');
    click('fieldset input[value="elven-lineage-drow"]');
    expect(changes.at(-1)).toStrictEqual({
      species: { species: 'elf', option: 'elven-lineage-drow' },
    });
    expect(page.querySelector('.cantrip')).toBeNull();
    // Back to the high elf, its list is shut again.
    click('fieldset input[value="elven-lineage-high-elf"]');
    expect(page.querySelector('.cantrip app-pick-list')).toBeNull();
  });

  it('leaves the cantrip behind with another species', () => {
    show(highElf('fire-bolt'));
    serve();
    click(head('dwarf'));
    click('.choose');
    expect(changes).toStrictEqual([{ species: { species: 'dwarf' } }]);
  });

  it('no longer says that theirs is Prestidigitation once they chose another', () => {
    const radio = () => clean(find('input[value="elven-lineage-high-elf"]').parentElement!);
    const usual = 'Their cantrip, Prestidigitation, does nothing in a fight.';
    const elf = () => clean(find(`${head('elf')} .one__line`));
    show(highElf());
    serve();
    expect(radio()).toContain(`Partly played. ${usual} Once between Long Rests`);
    set(highElf('fire-bolt'));
    expect(radio()).not.toContain('Prestidigitation');
    expect(radio()).toContain('High Elf, Partly played. Once between Long Rests');
    expect(elf()).toContain('Elven Lineage');
    set(highElf('prestidigitation'));
    expect(radio()).toContain(usual);
    set(highElf('fire-bolt'));
    // The other lineages read as they did.
    expect(clean(find('input[value="elven-lineage-drow"]').parentElement!)).toContain('Drow,');
  });

  it('shows nothing of the lineage where that sentence was all of it', () => {
    const list = speciesList('fighter', 1);
    const usual = 'Their cantrip, Prestidigitation, does nothing in a fight.';
    const worded = (text: string) => ({
      ...list,
      species: list.species.map((one) => ({
        ...one,
        options: one.options.map((option) =>
          option.slug === 'elven-lineage-high-elf'
            ? { ...option, traits: [{ name: 'Elven Lineage: High Elf', grade: 'no-effect', text }] }
            : option,
        ),
      })),
    });
    const radio = () => clean(find('input[value="elven-lineage-high-elf"]').parentElement!);
    show({ ...highElf('fire-bolt'), level: 1 });
    asked(SPECIES_URL)[0].flush(worded(usual));
    fixture.detectChanges();
    expect(radio()).toBe('High Elf');
  });

  it('keeps the list’s sentence where it is worded another way', () => {
    show(highElf('fire-bolt'));
    const list = speciesList('fighter', 5);
    const text = 'Prestidigitation does nothing in a fight.';
    const species = list.species.map((one) => ({
      ...one,
      options: one.options.map((option) => ({
        ...option,
        traits: option.traits.map((trait) => ({ ...trait, text })),
      })),
    }));
    asked(SPECIES_URL)[0].flush({ ...list, species });
    fixture.detectChanges();
    expect(clean(find('input[value="elven-lineage-high-elf"]').parentElement!)).toContain(text);
  });

  it('shows a kept cantrip that is not offered as the usual one, and says why', () => {
    show(highElf('eldritch-blast'));
    serve();
    expect(theirs()).toContain('Prestidigitation');
    expect(clean(find('.one__body .hint'))).toBe(
      'Eldritch Blast is no cantrip they can choose, so it is not used.',
    );
  });

  it('shows no choice of a cantrip where the list names none', () => {
    show(highElf());
    const list = speciesList('fighter', 5);
    const species = list.species.map((one) => ({
      ...one,
      options: one.options.map((option) => ({ ...option, cantrips: undefined })),
    }));
    asked(SPECIES_URL)[0].flush({ ...list, species });
    fixture.detectChanges();
    expect(page.querySelector('fieldset')).toBeTruthy();
    expect(page.querySelector('.cantrip')).toBeNull();
  });

  it('puts a refused cantrip at its place', () => {
    show(highElf('fire-bolt'), [
      { field: 'party[0].species.cantrip', message: 'No such cantrip.' },
    ]);
    serve();
    expect(clean(find('#cantrip-1-faults'))).toBe('No such cantrip.');
    expect(find('#cantrip-1').getAttribute('aria-describedby')).toBe('cantrip-1-faults');
  });

  it('counts the feat of a human in the line and lists what gave it only while it is open', () => {
    show({ ...fighter, species: { species: 'human' } });
    serve();
    const traits = () => all('.one__body .traits li b').map(clean);
    expect(line('human')).toBe('In a fight: Resourceful and an Origin feat.');
    expect(traits()).toContain('Versatile.');
    set(human);
    expect(line('human')).toBe('In a fight: Resourceful and an Origin feat.');
    expect(traits()).not.toContain('Versatile.');
    set({ ...human, feats: [{ feat: 'skilled', from: 'species' }] });
    expect(line('human')).toBe('In a fight: Resourceful.');
  });

  it('offers a human the Origin feats and no other', () => {
    show({ ...fighter, species: { species: 'human' } });
    serve();
    click('.pick-row');
    const offered = all('.human .pick[data-value]').map((pick) => pick.dataset['value']!);
    const origin = featList('fighter', 5).feats.filter(
      // Those not played yet are folded away, as everywhere.
      (feat) => feat.category === 'origin' && feat.fits && feat.grade !== 'not-played',
    );
    expect(offered.filter(Boolean).sort()).toEqual(origin.map((feat) => feat.slug).sort());
  });

  it('shows a kept feat that is no Origin feat as not chosen, and says why', () => {
    show({
      ...fighter,
      species: { species: 'human' },
      feats: [{ feat: 'grappler', from: 'species' }],
    });
    serve();
    expect(clean(find('.pick-row__value'))).toBe('Not chosen yet');
    expect(clean(find('.pick-row__act'))).toBe('Choose');
    expect(clean(find('.one__body'))).toContain('Grappler is no Origin feat, so it is not used.');
    expect(clean(find('.human'))).toContain('They have one more feat to choose.');
    click('.pick-row');
    click('.human .pick[data-value="alert"]');
    expect(hero.feats).toEqual([{ feat: 'alert', from: 'species' }]);
    expect(page.querySelector('.one__body .hint')).toBeNull();
  });

  it('says of a choice kept on a species without one that it is not used', () => {
    show({ ...fighter, species: { species: 'dwarf', option: 'elven-lineage-drow' } });
    serve();
    expect(clean(find('.one__body .hint'))).toBe(
      'Elven Lineage Drow is no choice of the species Dwarf, so it is not used.',
    );
  });

  it('lets somebody with all the feats change the one they have as a human', () => {
    const others = Array.from({ length: 19 }, () => ({ feat: 'tough', from: 'other' as const }));
    show({ ...human, feats: [{ feat: 'alert', from: 'species' }, ...others] });
    serve();
    expect(clean(find('.pick-row__act'))).toBe('Change');
    set({ ...fighter, species: { species: 'human' }, feats: [...others, others[0]] });
    expect(clean(find('.human'))).toContain('At most 20 feats can be named.');
  });

  it('keeps focus where the choosing goes on', async () => {
    document.body.append((show(fighter), page));
    serve();
    const focused = async () => {
      await fixture.whenStable();
      return document.activeElement as HTMLElement;
    };
    click(head('elf'));
    click('.choose');
    expect((await focused()).getAttribute('name')).toBe('option-1');
    // With the list of feats read, the button of their feat is there at once.
    set({ ...fighter, species: { species: 'human' } });
    serve();
    set(fighter);
    click(head('human'));
    click('.choose');
    expect((await focused()).className).toBe('pick-row');
    click('.pick-row');
    // The focus is on the tapped feat, as in a browser: its list goes away with it.
    document.querySelector<HTMLElement>('.human .pick[data-value="alert"]')!.focus();
    click('.human .pick[data-value="alert"]');
    expect((await focused()).className).toBe('pick-row');
    page.remove();
  });

  it('keeps the focus on the cantrip that was chosen', async () => {
    document.body.append((show(highElf()), page));
    serve();
    click('.cantrip .pick-row');
    document.querySelector<HTMLElement>('.cantrip .pick[data-value="fire-bolt"]')!.focus();
    click('.cantrip .pick[data-value="fire-bolt"]');
    await fixture.whenStable();
    expect(document.activeElement).toBe(find('.cantrip .pick-row'));
    page.remove();
  });

  it('brings the species that opens into sight, as a taller one closes with it', async () => {
    const seen: string[] = [];
    const own = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (this: Element, how?: unknown) {
      seen.push(`${this.id} ${JSON.stringify(how)}`);
    };
    try {
      show(fighter);
      serve();
      click(head('dragonborn'));
      await fixture.whenStable();
      click(head('elf'));
      await fixture.whenStable();
      expect(seen).toEqual(
        ['dragonborn', 'elf'].map((slug) => `species-1-${slug} {"block":"start"}`),
      );
      // Closing moves nothing.
      click(head('elf'));
      await fixture.whenStable();
      expect(seen).toHaveLength(2);
    } finally {
      Element.prototype.scrollIntoView = own;
    }
  });

  it('reads the feats again after they could not be read', () => {
    show(human);
    asked(SPECIES_URL)[0].flush(speciesList('fighter', 5));
    asked(FEATS_URL)[0].flush(null, { status: 502, statusText: 'Bad Gateway' });
    fixture.detectChanges();
    click('.human app-load-error button');
    serve();
    expect(clean(find('.pick-row__value'))).toBe('Alert');
  });

  it('says once what the page and the simulator both say', () => {
    show(elf(), [{ field: 'party[0].species.option', message: 'Choose a lineage' }]);
    serve();
    expect(all('#option-1-faults li').map(clean)).toEqual(['Choose a lineage.']);
  });
});
