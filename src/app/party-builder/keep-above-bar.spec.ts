import { Injector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { holdInPlace, keepAboveBar } from './keep-above-bar';

// Nothing is laid out here, so each element says where it stands.
describe('keepAboveBar', () => {
  const at = (element: Element, top: number, bottom: number) =>
    vi.spyOn(element, 'getBoundingClientRect').mockReturnValue({ top, bottom } as DOMRect);
  let scroll: ReturnType<typeof vi.spyOn>;
  let button: HTMLButtonElement;

  beforeEach(() => {
    scroll = vi.spyOn(window, 'scrollBy').mockImplementation(() => undefined);
    button = document.body.appendChild(document.createElement('button'));
  });

  afterEach(() => {
    document.body.textContent = '';
    vi.restoreAllMocks();
  });

  const bar = (top: number) =>
    at(document.body.appendChild(document.createElement('app-party-bar')), top, top + 60);
  const keep = () => {
    keepAboveBar(button, TestBed.inject(Injector));
    TestBed.tick();
  };

  it('scrolls what the bar covers above it', () => {
    at(button, 580, 624);
    bar(600);
    keep();
    expect(scroll).toHaveBeenCalledExactlyOnceWith(0, 32);
  });

  it('measures only once the page is drawn anew', () => {
    at(button, 540, 584);
    const measured = bar(600);
    keepAboveBar(button, TestBed.inject(Injector));
    // The bar grows with what the press brought.
    measured.mockReturnValue({ top: 560, bottom: 660 } as DOMRect);
    TestBed.tick();
    expect(scroll).toHaveBeenCalledExactlyOnceWith(0, 32);
  });

  it('leaves the page where it is for what stands above the bar', () => {
    at(button, 500, 544);
    bar(600);
    keep();
    expect(scroll).not.toHaveBeenCalled();
  });

  it('does nothing where there is no bar', () => {
    at(button, 580, 624);
    keep();
    expect(scroll).not.toHaveBeenCalled();
  });
});

describe('holdInPlace', () => {
  let button: HTMLButtonElement;

  beforeEach(() => {
    const group = document.body.appendChild(document.createElement('div'));
    button = group.appendChild(document.createElement('button'));
  });

  afterEach(() => {
    document.body.textContent = '';
    vi.restoreAllMocks();
  });

  /**
   * A page that scrolls as far as it is long. The button stands `top` down the page, below
   * what `push` adds or takes and below the room kept over its group.
   */
  const layout = (top: number, length: number) => {
    let scrolled = 0;
    let pushed = 0;
    const room = button.parentElement!.style;
    const px = (value: string) => parseFloat(value) || 0;
    const stands = () => top + pushed + px(room.paddingTop) - scrolled;
    vi.spyOn(window, 'scrollBy').mockImplementation(((_: number, by: number) => {
      const end = length + pushed + px(room.paddingTop) + px(room.paddingBottom);
      scrolled = Math.min(Math.max(0, scrolled + by), Math.max(0, end));
    }) as typeof window.scrollBy);
    vi.spyOn(button, 'getBoundingClientRect').mockImplementation(
      () => ({ top: stands(), bottom: stands() + 44 }) as DOMRect,
    );
    return {
      stands,
      scrolled: () => scrolled,
      press: (push: number) => {
        holdInPlace(button, TestBed.inject(Injector));
        pushed += push;
        TestBed.tick();
      },
    };
  };
  const room = () => {
    const { paddingTop, paddingBottom } = button.parentElement!.style;
    return [paddingTop, paddingBottom];
  };

  it('scrolls after the button, so that the same spot is the same button', () => {
    const page = layout(500, 900);
    page.press(116);

    expect(page.stands()).toBe(500);
    expect(page.scrolled()).toBe(116);
    expect(room()).toEqual(['0px', '']);
  });

  it('keeps room under the group where the page is too short to scroll that far', () => {
    const page = layout(500, -76);
    page.press(116);

    expect(page.stands()).toBe(500);
    expect(room()).toEqual(['0px', '76px']);
  });

  it('keeps room over the group that would go up past the top of the page', () => {
    const page = layout(500, 0);
    page.press(-90);

    expect(page.stands()).toBe(500);
    expect(room()).toEqual(['90px', '']);
  });

  it('gives that room up again to what the next press brings', () => {
    const page = layout(500, 0);
    page.press(-90);
    page.press(100);

    expect(page.stands()).toBe(500);
    expect(room()).toEqual(['0px', '']);
    expect(page.scrolled()).toBe(10);
  });

  it('stays clear of a bar that has grown', () => {
    const bar = document.body.appendChild(document.createElement('app-party-bar'));
    vi.spyOn(bar, 'getBoundingClientRect').mockReturnValue({ top: 520 } as DOMRect);
    const page = layout(500, 900);
    page.press(116);

    expect(page.stands()).toBe(520 - 8 - 44);
  });
});
