import { ViewTransitionInfo } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { encounterSimulatorRoutes } from './party-builder/encounter-simulator.route';
import { routes } from './app.routes';
import { skipWithinOneView } from './view-transitions';

describe('the view transition', () => {
  const simulator = encounterSimulatorRoutes[0];
  const spells = routes.find((route) => route.path === 'spells')!;

  const skipped = (from: unknown, to: unknown) => {
    const skipTransition = vi.fn();
    const at = (routeConfig: unknown) => ({ firstChild: { routeConfig } });
    skipWithinOneView({
      transition: { skipTransition },
      from: at(from),
      to: at(to),
    } as unknown as ViewTransitionInfo);
    return skipTransition.mock.calls.length > 0;
  };

  it('is skipped between the sub-pages of the Encounter Simulator', () => {
    expect(skipped(simulator, simulator)).toBe(true);
  });

  it.each([
    ['to the Encounter Simulator', spells, simulator],
    ['from it', simulator, spells],
    ['within another page', spells, spells],
  ])('stays %s', (_, from, to) => {
    expect(skipped(from, to)).toBe(false);
  });
});
