import { ViewTransitionInfo } from '@angular/router';

/**
 * No view transition between the sub-pages of a route that says `oneView`: the focus and the
 * lines that stick to the window would be faded under the visitor.
 */
export function skipWithinOneView({ transition, from, to }: ViewTransitionInfo): void {
  const route = to.firstChild?.routeConfig;
  if (route?.data?.['oneView'] && from.firstChild?.routeConfig === route) {
    transition.skipTransition();
  }
}
