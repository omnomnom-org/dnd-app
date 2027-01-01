import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Band } from './flow-words';
import { Card, Cast } from './story-say';
import { StoryGraph } from './story-graph';

const card = (id: string, hero: boolean, title: string): Card => ({
  id,
  hero,
  ids: [id],
  count: 1,
  title,
  name: title,
  sub: hero ? 'Fighter 5' : '1.0 of 1 brought down',
  who: title,
  ends: [{ mark: 'up', share: 1 }],
  label: `${title}.`,
});
const cards = [card('hero', true, 'Ash'), card('ogre', false, 'Ogre')];
const cast: Cast = { runs: 10, cards, all: cards, rest: [] };
const band = (from: string, to: string, kind: Band['kind'], value: number): Band => ({
  from,
  to,
  kind,
  party: from === 'hero',
  value,
  zero: 0,
});

describe('StoryGraph', () => {
  let fixture: ComponentFixture<StoryGraph>;
  let graph: HTMLElement;
  let measure: () => void;
  const watched = new Set<Element>();

  function show(bands: Band[] = [band('hero', 'ogre', 'damage', 40)]): void {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          measure = callback;
        }
        observe = (element: Element) => watched.add(element);
        disconnect = () => watched.clear();
      },
    );
    fixture = TestBed.createComponent(StoryGraph);
    fixture.componentRef.setInput('cast', cast);
    fixture.componentRef.setInput('bands', bands);
    fixture.componentRef.setInput('show', 'all');
    fixture.componentRef.setInput('selected', null);
    fixture.componentRef.setInput('leftOut', false);
    fixture.detectChanges();
    TestBed.tick();
    graph = fixture.nativeElement.querySelector('.graph');
  }
  afterEach(() => vi.unstubAllGlobals());

  /** jsdom lays nothing out: the sizes are given by hand. */
  function laidOut(width: number, words: number): void {
    Object.defineProperty(graph, 'clientWidth', { configurable: true, value: width });
    for (const inner of graph.querySelectorAll('.card__inner')) {
      Object.defineProperty(inner, 'offsetHeight', { configurable: true, value: words });
    }
    measure();
    fixture.detectChanges();
  }
  const cardsNow = () => [...graph.querySelectorAll<HTMLElement>('.card')];
  const viewBox = () => graph.querySelector('svg')!.getAttribute('viewBox');

  it('watches its own width and the words of every card', () => {
    show();
    expect([...watched]).toEqual([graph, ...graph.querySelectorAll('.card__inner')]);
  });

  it('draws for the room it has, and makes each card as high as its words ask', () => {
    show();
    expect(viewBox()).toMatch(/^0 0 600 /);
    laidOut(900, 200);
    expect(viewBox()).toMatch(/^0 0 900 /);
    expect(cardsNow().map((each) => each.style.height)).toEqual(['210px', '210px']);
    expect(graph.style.height).toBe('210px');
  });

  it('gives the padding of a card more room where the text is larger', () => {
    document.documentElement.style.fontSize = '32px';
    show();
    laidOut(900, 200);
    document.documentElement.style.fontSize = '';
    expect(cardsNow().map((each) => each.style.height)).toEqual(['220px', '220px']);
  });

  it('keeps what it had while it is not shown', () => {
    show();
    laidOut(900, 200);
    laidOut(0, 0);
    expect(viewBox()).toMatch(/^0 0 900 /);
    expect(cardsNow()[0].style.height).toBe('210px');
  });

  it('keys the arcs and the dotted lines only where there are any', () => {
    const key = () => fixture.nativeElement.querySelector('.legend').textContent;
    show();
    expect(key()).not.toContain('given back');
    expect(key()).not.toContain('Turns the other side lost');
    show([
      band('hero', 'ogre', 'damage', 40),
      band('hero', 'ogre', 'turns', 0.5),
      band('hero', 'hero', 'heal', 20),
    ]);
    expect(key()).toContain('Hit Points given back');
    expect(key()).toContain('Turns the other side lost to them');
    expect(graph.querySelector('.turns__end')).not.toBeNull();
    expect(graph.querySelector('.arc__line')!.getAttribute('stroke-width')).not.toBeNull();
    expect(graph.querySelector('.number')).not.toBeNull();
  });
});
