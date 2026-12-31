import { DOCUMENT, Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';

/** A heading of the page that can be jumped to; it takes the focus, with `tabindex="-1"`. */
export interface PageLink {
  id: string;
  text: string;
}

/**
 * "On this page". A bare `#id` would lead to the site's first page, and the router's own
 * jump does not stop below what sticks at the top, so the jump is made here.
 */
@Component({
  selector: 'app-page-links',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nav aria-label="On this page">
      @for (link of links(); track link.id) {
        <a [href]="here + '#' + link.id" (click)="jump($event, link.id)">{{ link.text }}</a>
      }
    </nav>
  `,
  styles: `
    nav {
      display: flex;
      flex-wrap: wrap;
      gap: 0 var(--space-4);
    }
    a {
      display: inline-flex;
      align-items: center;
      min-width: 2.75rem;
      min-height: 2.75rem;
      font-weight: 600;
    }
  `,
})
export class PageLinks {
  private readonly document = inject(DOCUMENT);
  private readonly location = inject(Location);
  readonly links = input.required<readonly PageLink[]>();

  protected readonly here = this.location.prepareExternalUrl(this.location.path());

  protected jump(event: MouseEvent, id: string): void {
    // With a key held, the browser does with a link what it always does.
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    const target = this.document.getElementById(id);
    target?.focus({ preventScroll: true });
    target?.scrollIntoView?.({ block: 'start' });
  }
}
