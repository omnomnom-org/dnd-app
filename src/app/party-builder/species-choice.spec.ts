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
    expect(lines).toContainEqual(expect.stringMatching(/^Resourceful\. Partly played\. After /));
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
    click('.human__row');
    click('.pick[data-value="alert"]');
    expect(changes).toEqual([{ feats: [{ feat: 'alert', from: 'species' }] }]);
    expect(page.querySelector('app-pick-list')).toBeNull();
    expect(clean(find('.human__row'))).toContain('Alert');

    click('.human__row');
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
    click('.human__row');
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
});
