import { Injector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { keepAboveBar } from './keep-above-bar';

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
