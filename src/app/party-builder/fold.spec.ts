import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { Fold } from './fold';

@Component({
  imports: [Fold],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (of(); as owner) {
      <details [appFold]="owner" foldKey="first"><summary>First</summary></details>
      <details [appFold]="owner" foldKey="second"><summary>Second</summary></details>
    }
  `,
})
class Host {
  readonly of = signal<object | null>({});
}

describe('a fold that is kept', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<Host>>;
  const owner = () => fixture.componentInstance.of()!;

  const folds = () => [
    ...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLDetailsElement>('details'),
  ];
  const open = () => folds().map((fold) => fold.open);
  const leave = (fold: number, state: boolean) => {
    folds()[fold].open = state;
    folds()[fold].dispatchEvent(new Event('toggle'));
  };
  const show = (of: object | null) => {
    fixture.componentInstance.of.set(of);
    fixture.detectChanges();
  };
  const print = (moment: 'beforeprint' | 'afterprint') => {
    window.dispatchEvent(new Event(moment));
    // The browser tells of a fold that was opened or closed by the print too.
    for (const fold of folds()) fold.dispatchEvent(new Event('toggle'));
  };

  beforeEach(() => {
    fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
  });

  it('stands as it was left when what it belongs to is shown again', () => {
    const first = owner();
    leave(1, true);

    show(null);
    show(first);
    expect(open()).toEqual([false, true]);

    leave(1, false);
    show(null);
    show(first);
    expect(open()).toEqual([false, false]);
  });

  it('does not open for something else', () => {
    leave(0, true);

    show(null);
    show({});
    expect(open()).toEqual([false, false]);
  });

  it('is open in a print, and stands as it did afterwards', () => {
    const first = owner();
    leave(0, true);

    print('beforeprint');
    // A second notice of the same print changes nothing.
    print('beforeprint');
    expect(open()).toEqual([true, true]);
    print('afterprint');
    expect(open()).toEqual([true, false]);

    // The print is not what somebody left.
    show(null);
    show(first);
    expect(open()).toEqual([true, false]);
  });

  it('stops listening for prints once it is gone', () => {
    const [fold] = folds();

    show(null);
    window.dispatchEvent(new Event('beforeprint'));

    expect(fold.open).toBe(false);
  });
});
