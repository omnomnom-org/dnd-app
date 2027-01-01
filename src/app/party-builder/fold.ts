import { DestroyRef, Directive, ElementRef, OnInit, inject, input } from '@angular/core';

/**
 * Calls these before and after a print, for as long as who asks for it lives. Not as host
 * listeners on the window: what Angular needs for those would be in what every page loads first.
 */
export function aroundPrint(before: () => void, after: () => void = () => undefined): void {
  window.addEventListener('beforeprint', before);
  window.addEventListener('afterprint', after);
  inject(DestroyRef).onDestroy(() => {
    window.removeEventListener('beforeprint', before);
    window.removeEventListener('afterprint', after);
  });
}

// How each fold of something was left; gone with what it belongs to.
const LEFT = new WeakMap<object, Map<string, boolean>>();

/**
 * A fold that stands as somebody left it when they come back to it, and that is open in a
 * print.
 */
@Directive({
  selector: 'details[appFold]',
  host: { '(toggle)': 'keep()' },
})
export class Fold implements OnInit {
  private readonly fold = inject<ElementRef<HTMLDetailsElement>>(ElementRef).nativeElement;
  /** What the fold belongs to, and which of its folds this is. */
  readonly appFold = input.required<object>();
  readonly foldKey = input.required<string>();
  /** Whether it stood open before the print; `null` while nothing is printed. */
  private was: boolean | null = null;

  constructor() {
    aroundPrint(
      () => this.unfold(),
      () => this.refold(),
    );
  }

  ngOnInit(): void {
    const left = LEFT.get(this.appFold())?.get(this.foldKey());
    if (left !== undefined) this.fold.open = left;
  }

  protected keep(): void {
    const of = LEFT.get(this.appFold()) ?? new Map<string, boolean>();
    LEFT.set(this.appFold(), of.set(this.foldKey(), this.fold.open));
  }

  private unfold(): void {
    this.was ??= this.fold.open;
    this.fold.open = true;
  }

  private refold(): void {
    this.fold.open = this.was ?? this.fold.open;
    this.was = null;
  }
}
