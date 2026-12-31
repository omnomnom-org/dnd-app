// For specs: the Encounter Simulator as the site mounts it, with its own routes.
import { PendingTasks, Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Event, NavigationEnd, Router, Routes, Scroll } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Subject } from 'rxjs';
import { vi } from 'vitest';
import { GameDataService } from '../app/core/game-data/game-data.service';
import { EncounterSimulator } from '../app/party-builder/encounter-simulator';
import { encounterSimulatorRoutes } from '../app/party-builder/encounter-simulator.route';
import { simRoutes } from '../app/party-builder/encounter-simulator.routes';
import { PartyEditing } from '../app/party-builder/party-editing';
import { PartyPlay } from '../app/party-builder/party-play';
import { SimDesk } from '../app/party-builder/sim-desk';
import { SimPage, simLink } from '../app/party-builder/sim-pages';

/**
 * Stands in for the router's scroller, which starts only in a site that is bootstrapped: the
 * page moves its focus once that says it has scrolled, a task after the navigation.
 */
function scrollAfterNavigating(): void {
  const events = TestBed.inject(Router).events as unknown as Subject<Event>;
  const tasks = TestBed.inject(PendingTasks);
  events.subscribe((event) => {
    if (event instanceof NavigationEnd) {
      // Counted, so that `whenStable` waits for it.
      const done = tasks.add();
      setTimeout(() => {
        events.next(new Scroll(event, null, null));
        done();
      });
    }
  });
}

/**
 * The site's list of monsters, not there: the Encounter Builder asks for it, and a test that
 * is not about it would wait for an answer that nobody gives.
 */
const noMonsterList: Provider = {
  provide: GameDataService,
  useValue: { monsters: { hasValue: () => false, error: () => undefined } },
};

/**
 * The site's routes, new for each test: the router keeps what it loads for a route, and the
 * services of the route, on the route object itself. Without `providers` of its own a test has
 * no monster list; with `[]` it has the site's own, and answers for it.
 */
export const simulatorRoutes = (providers: Provider[] = [noMonsterList]): Routes =>
  encounterSimulatorRoutes.map((route) =>
    route.loadChildren
      ? { ...route, providers, loadChildren: () => simRoutes.map((child) => ({ ...child })) }
      : { ...route },
  );

/** Needs `provideRouter(simulatorRoutes())` among the providers of the test. */
export async function mountSimulator(page: SimPage = 'party') {
  scrollAfterNavigating();
  const harness = await RouterTestingHarness.create(simLink(page));
  const { fixture } = harness;
  const shell = harness.routeDebugElement!;
  const nativeElement = shell.nativeElement as HTMLElement;

  // A navigation, what it draws, and what is drawn after that.
  const settle = async () => {
    for (let round = 0; round < 2; round++) {
      const stable = fixture.whenStable();
      // Under a test's own clock the drawing waits for the clock to move a little.
      if (vi.isFakeTimers()) {
        await vi.advanceTimersByTimeAsync(20);
      }
      await stable;
      fixture.detectChanges();
    }
  };
  await settle();

  return {
    harness,
    nativeElement,
    shell: shell.componentInstance as EncounterSimulator,
    editing: shell.injector.get(PartyEditing),
    plays: shell.injector.get(PartyPlay),
    desk: shell.injector.get(SimDesk),
    detectChanges: () => fixture.detectChanges(),
    whenStable: () => fixture.whenStable(),
    destroy: () => fixture.destroy(),
    settle,
    /** Presses one of the three places. */
    async go(to: SimPage) {
      // Not `nativeElement`: a test may have left the simulator and come back to a new one.
      harness
        .routeNativeElement!.querySelector<HTMLAnchorElement>(`nav a[href="${simLink(to)}"]`)!
        .click();
      await settle();
    },
  };
}

export type Simulator = Awaited<ReturnType<typeof mountSimulator>>;
