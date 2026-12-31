import { Location } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Event as RouterEvent, NavigationEnd, Router, Scroll } from '@angular/router';
import { Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { itemList, speciesList } from '../../dev/party.fixture';
import { ITEMS_URL } from '../core/party/item-lists';
import { SPECIES_URL } from '../core/party/species-lists';
import { PartyBuilder } from './party-builder';

describe('the editor of one part of a character', () => {
  let fixture: ComponentFixture<PartyBuilder>;
  let page: HTMLElement;

  const clean = (element: Element) => element.textContent!.replace(/\s+/g, ' ').trim();
  const find = <T extends HTMLElement = HTMLElement>(selector: string) =>
    page.querySelector<T>(selector)!;
  const click = (selector: string) => {
    find(selector).click();
    fixture.detectChanges();
    TestBed.tick();
  };
  const editor = () => find<HTMLDialogElement>('dialog.editor');
  const title = () => clean(find('#ed-title'));
  const row = (part: string) => find(`[data-part="${part}"]`);
  const state = () => TestBed.inject(Location).getState() as { partyEditor?: boolean } | null;
  const settle = async () => {
    await fixture.whenStable();
    fixture.detectChanges();
    TestBed.tick();
  };
  const openOn = async (part: string) => {
    if (!page.querySelector(`[data-part="${part}"]`)) click('.card__toggle');
    click(`[data-part="${part}"]`);
    await settle();
  };
  const choose = (selector: string, value: string) => {
    const field = find<HTMLSelectElement>(selector);
    field.value = value;
    field.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    TestBed.tick();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PartyBuilder],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    fixture = TestBed.createComponent(PartyBuilder);
    page = fixture.nativeElement;
    document.body.append(page);
    fixture.detectChanges();
    click('.add-hero');
    TestBed.inject(HttpTestingController).match(() => true);
    [...page.querySelectorAll('button')].find((b) => clean(b) === 'Fighter')!.click();
    fixture.detectChanges();
    await settle();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    fixture.destroy();
    page.remove();
  });

  it('opens on the part of the row, names it and whose it is, and takes the focus', async () => {
    expect(editor().open).toBe(false);
    await openOn('weapon');
    expect(editor().open).toBe(true);
    expect(editor().getAttribute('aria-labelledby')).toBe('ed-title');
    expect(title()).toBe('Weapon');
    expect(clean(find('.editor__who'))).toBe('Fighter 1, fighter, level 5');
    expect(document.activeElement).toBe(find('#ed-title'));
    // A step of its own in the history, for the Back button.
    expect(state()?.partyEditor).toBe(true);
  });

  it('closes on the Back button and returns to the row', async () => {
    await openOn('scores');
    TestBed.inject(Location).back();
    await settle();
    expect(editor().open).toBe(false);
    expect(document.activeElement).toBe(row('scores'));
    expect(state()?.partyEditor).toBeFalsy();
  });

  it.each([
    ['Done', () => click('.editor__done')],
    ['the cross', () => click('.editor__x')],
    [
      'Escape',
      () => {
        const cancel = new Event('cancel', { cancelable: true });
        editor().dispatchEvent(cancel);
        expect(cancel.defaultPrevented).toBe(true);
        fixture.detectChanges();
        TestBed.tick();
      },
    ],
    [
      'the browser closing it by itself',
      () => {
        editor().close();
        editor().dispatchEvent(new Event('close'));
        fixture.detectChanges();
        TestBed.tick();
      },
    ],
    [
      'a tap beside it',
      () => {
        editor().dispatchEvent(
          new MouseEvent('click', { bubbles: true, detail: 1, clientX: 5, clientY: 5 }),
        );
        fixture.detectChanges();
        TestBed.tick();
      },
    ],
  ])('closes with %s, and takes its step out of the history', async (_, leave) => {
    await openOn('weapon');
    const back = vi.spyOn(TestBed.inject(Location), 'back');
    leave();
    await settle();
    expect(back).toHaveBeenCalledTimes(1);
    expect(editor().open).toBe(false);
    expect(document.activeElement).toBe(row('weapon'));
    expect(state()?.partyEditor).toBeFalsy();
  });

  it('stays open for a tap inside it', async () => {
    await openOn('weapon');
    editor().dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    find('.editor__body').click();
    fixture.detectChanges();
    expect(editor().open).toBe(true);
  });

  const beside = { bubbles: true, detail: 1, clientX: 5, clientY: 5 };

  it('stays open when a press that began inside is let go beside it', async () => {
    await openOn('basics');
    find('#hero-name').dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    editor().dispatchEvent(new MouseEvent('click', beside));
    await settle();
    expect(editor().open).toBe(true);

    editor().dispatchEvent(new MouseEvent('pointerdown', beside));
    editor().dispatchEvent(new MouseEvent('click', beside));
    await settle();
    expect(editor().open).toBe(false);
  });

  // The keyboard's click on a button has no place, and reads as beside the sheet.
  it('stays open for a click that no pointer made', async () => {
    await openOn('weapon');
    editor().dispatchEvent(new MouseEvent('click', { ...beside, detail: 0 }));
    await settle();
    expect(editor().open).toBe(true);
  });

  it('closes a second time as it did the first', async () => {
    await openOn('weapon');
    click('.editor__done');
    await settle();
    await openOn('scores');
    click('.editor__done');
    await settle();
    expect(editor().open).toBe(false);
  });

  // Two steps back would leave the page.
  it('takes one step back when asked to close twice at once', async () => {
    await openOn('weapon');
    const back = vi.spyOn(TestBed.inject(Location), 'back').mockImplementation(() => undefined);
    find('.editor__done').click();
    editor().dispatchEvent(new Event('cancel', { cancelable: true }));
    expect(back).toHaveBeenCalledTimes(1);
  });

  it('puts the page back where it was after the router has scrolled', async () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    vi.spyOn(window, 'scrollY', 'get').mockReturnValue(300);
    await openOn('weapon');
    click('.editor__done');
    // What the router does with any step back, when it restores positions.
    const events = TestBed.inject(Router).events as Subject<RouterEvent>;
    events.next(new Scroll(new NavigationEnd(1, '/', '/'), null, null));
    await settle();
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 300, behavior: 'instant' });
  });

  it('goes from part to part, with the focus on each title', async () => {
    await openOn('basics');
    expect(page.querySelector('.editor__previous')).toBeNull();
    expect(clean(find('.editor__next'))).toBe('Next: Species');
    click('.editor__next');
    await settle();
    expect(title()).toBe('Species');
    expect(clean(find('.editor__next'))).toBe('Next: Background and feats');
    click('.editor__next');
    await settle();
    expect(title()).toBe('Background and feats');
    expect(clean(find('.editor__next'))).toBe('Next: Ability scores');
    click('.editor__next');
    await settle();
    expect(title()).toBe('Ability scores');
    expect(document.activeElement).toBe(find('#ed-title'));
    click('.editor__next');
    expect(title()).toBe('Weapon');
    expect(clean(find('.editor__next'))).toBe('Next: Magic items');
    click('.editor__next');
    expect(title()).toBe('Magic items');
    expect(page.querySelector('.editor__next')).toBeNull();
    click('.editor__previous');
    click('.editor__previous');
    expect(title()).toBe('Ability scores');
    // Back to the card, not to the part before.
    click('.editor__done');
    await settle();
    expect(document.activeElement).toBe(row('scores'));
  });

  it('leads from a shield among the items to the weapon', async () => {
    await openOn('weapon');
    choose('.editor app-weapon-choice select', 'Greatsword');
    click('.editor__next');
    const http = TestBed.inject(HttpTestingController);
    const [request] = http.match((r) => r.url === ITEMS_URL);
    request.flush(itemList('fighter', 1));
    await settle();
    click('.editor app-item-choice .add');
    click('.pick[data-value="shield"]');
    click('.pick[data-value="shield-1"]');
    await settle();
    click('.editor app-item-choice .to-weapon');
    await settle();
    expect(title()).toBe('Weapon');
    expect(document.activeElement).toBe(find('#ed-title'));
  });

  it('leaves the focus at the species after “No species” and after Undo', async () => {
    const http = TestBed.inject(HttpTestingController);
    await openOn('species');
    for (const request of http.match((r) => r.url === SPECIES_URL)) {
      request.flush(speciesList('fighter', 1));
    }
    await settle();
    const elf = () => find('.editor [id$="-elf"]');
    click('.editor [id$="-elf"]');
    click('.editor app-species-choice .choose');
    await settle();

    click('.editor__back');
    await settle();
    expect(document.activeElement).toBe(elf());

    click('.editor__undo');
    await settle();
    expect(clean(elf())).toContain('Chosen');
    expect(document.activeElement).toBe(elf());
  });

  it('says whether it is chosen, goes back in one touch, and undoes that', async () => {
    await openOn('weapon');
    expect(clean(find('.editor__state'))).toBe('By the role.');
    expect(page.querySelector('.editor__undo')).toBeNull();

    choose('.editor app-weapon-choice select', 'Rapier');
    expect(clean(find('.editor__state'))).toContain('You chose this.');
    expect(clean(find('.editor__last'))).toContain('Fighter 1: Rapier is chosen.');
    expect(clean(find('.editor__said'))).toBe('Rapier is chosen.');

    click('.editor__back');
    await settle();
    expect(clean(find('.editor__state'))).toBe('By the role.');
    expect(document.activeElement).toBe(find('#ed-title'));

    click('.editor__undo');
    await settle();
    expect(find<HTMLSelectElement>('.editor app-weapon-choice select').value).toBe('Rapier');
    expect(clean(find('.editor__said'))).toBe('Undone.');
    expect(document.activeElement).toBe(find('#ed-title'));
  });

  it('offers to undo only what was done in the part on screen', async () => {
    await openOn('weapon');
    choose('.editor app-weapon-choice select', 'Rapier');
    click('.editor__previous');
    expect(page.querySelector('.editor__undo')).toBeNull();
    click('.editor__next');
    expect(page.querySelector('.editor__undo')).not.toBeNull();
  });

  it('has no bar of its own where the way back is one of the choices', async () => {
    await openOn('scores');
    expect(page.querySelector('.editor__state')).toBeNull();
  });

  it('goes to the first part when another class has taken this one away', async () => {
    await openOn('weapon');
    fixture.componentInstance['changeClass']('monk');
    fixture.detectChanges();
    await settle();
    expect(title()).toBe('Name, class, level and role');
    expect(editor().open).toBe(true);
  });
});
