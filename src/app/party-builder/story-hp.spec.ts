import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CLOSE_500 } from '../core/party/party-flows.fixture';
import { readStory } from '../core/party/party-story';
import { StoryHp } from './story-hp';

const story = readStory(CLOSE_500, 500, 273)!;

describe('StoryHp', () => {
  let fixture: ComponentFixture<StoryHp>;
  let page: HTMLElement;
  let measure: () => void;
  const watched = new Set<Element>();

  function show(): void {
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
    fixture = TestBed.createComponent(StoryHp);
    fixture.componentRef.setInput('flows', story.flows);
    fixture.componentRef.setInput('endedIn', story.endedIn);
    fixture.detectChanges();
    TestBed.tick();
    page = fixture.nativeElement;
  }
  afterEach(() => vi.unstubAllGlobals());

  function laidOut(width: number): void {
    for (const room of page.querySelectorAll('.one__chart')) {
      Object.defineProperty(room, 'clientWidth', { configurable: true, value: width });
    }
    measure();
    fixture.detectChanges();
  }
  const all = (selector: string) =>
    [...page.querySelectorAll(selector)].map((e) => e.textContent!.replace(/\s+/g, ' ').trim());
  const widths = () => [...page.querySelectorAll('.chart')].map((svg) => svg.getAttribute('width'));

  it('heads each picture with its fights, and says when half were over', () => {
    show();
    expect(all('h4, h5')).toEqual([
      'Hit Points left, round by round',
      'Fights won (273)',
      'Fights lost (227)',
    ]);
    expect(all('.one .hint')).toEqual([
      'More than half of these fights were over by the end of round 7.',
      'More than half of these fights were over by the end of round 5.',
    ]);
    expect(all('.chart .end')).toEqual(['Party 61%', 'Monsters 1%', 'Party 1%', 'Monsters 38%']);
    expect(page.querySelectorAll('.one rect.point--monsters')).toHaveLength(18);
    expect(page.querySelectorAll('.one circle.point--party')).toHaveLength(18);
  });

  it('hides the pictures from a screen reader, and repeats them in a table', () => {
    show();
    const pictures = [...page.querySelectorAll('svg')];
    expect(pictures.length).toBeGreaterThan(3);
    expect(pictures.every((svg) => svg.closest('[aria-hidden="true"]'))).toBe(true);
    expect(all('th[scope="col"]')).toEqual([
      'End of round',
      'Fights won: party',
      'Fights won: monsters',
      'Fights lost: party',
      'Fights lost: monsters',
    ]);
    const rows = [...page.querySelectorAll('tbody tr')].map((row) =>
      [...row.children].map((cell) => cell.textContent!.trim()),
    );
    expect(rows).toHaveLength(9);
    expect(rows[0]).toEqual(['Start', '100%', '100%', '100%', '100%']);
    expect(rows[8]).toEqual(['8', '61%', '1%', '1%', '38%']);
    const labels = [...page.querySelectorAll('tbody tr:first-child td')];
    expect(labels[3].getAttribute('data-label')).toBe('Fights lost: monsters');
  });

  it('draws as wide as a picture’s room', () => {
    show();
    expect([...watched]).toEqual([page.querySelector('.panels')]);
    laidOut(300);
    expect(widths()).toEqual(['300', '300']);
    laidOut(0);
    expect(widths()).toEqual(['300', '300']);
  });

  it('says the ends in words where they have no room beside the picture', () => {
    show();
    laidOut(220);
    expect(page.querySelectorAll('.chart .end')).toHaveLength(0);
    expect(all('.one .hint')[0]).toBe('At the end of round 8: party 61%, monsters 1%.');
  });
});
