import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  input,
  signal,
  viewChild,
} from '@angular/core';
import type { Flows, Story } from '../core/party/party-story';
import { chartOf } from './hp-layout';
import { HpPanel, SIDES, hpPanels, left } from './hp-words';
import { textZoom, watchSizes } from './watch-sizes';

const NAMES = { party: 'Party', monsters: 'Monsters' } as const;
const rounds = (panel: HpPanel) => Array.from({ length: panel.rounds + 1 }, (_, round) => round);

/**
 * The Hit Points each side had left at the end of each round: a picture for the fights won, one
 * for the fights lost and, where there were any, one for those undecided. The table repeats them.
 */
@Component({
  selector: 'app-story-hp',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './story-hp.html',
  styleUrl: './story-hp.scss',
})
export class StoryHp {
  readonly flows = input.required<Flows>();
  readonly endedIn = input.required<Story['endedIn']>();

  private readonly list = viewChild.required<ElementRef<HTMLElement>>('list');
  /** The room one picture has; every panel is as wide as the others. */
  private readonly room = signal(
    { width: 360, zoom: 1 },
    { equal: (a, b) => a.width === b.width && a.zoom === b.zoom },
  );

  private readonly counted = computed(() => hpPanels(this.flows(), this.endedIn()));

  protected readonly pictures = computed(() => {
    const { width, zoom } = this.room();
    return this.counted().map((panel) => {
      const lines = SIDES.map((side) => {
        const shares = rounds(panel).map((round) => left(panel, side, round));
        const end = `${NAMES[side]} ${shares[panel.rounds].said}`;
        return { at: shares.map((share) => share.at), end, shares };
      });
      const when = (round: number) => (round ? `end of round ${round}` : 'start');
      const tips = lines.map((line, i) =>
        line.shares.map(({ said }, round) => `${NAMES[SIDES[i]]}, ${when(round)}: ${said} left.`),
      );
      const chart = chartOf([lines[0], lines[1]], width, zoom);
      return { ...panel, chart, tips, last: lines.map((line) => line.end) };
    });
  });

  /** As far as the longest picture: a shorter one's fights have their last value from then on. */
  protected readonly table = computed(() => {
    const panels = this.counted();
    const longest = Math.max(0, ...panels.map((panel) => panel.rounds));
    return {
      heads: panels.flatMap((panel) =>
        SIDES.map((side) => `${panel.title}: ${NAMES[side].toLowerCase()}`),
      ),
      rows: Array.from({ length: longest + 1 }, (_, round) => ({
        round: round ? String(round) : 'Start',
        cells: panels.flatMap((panel) => SIDES.map((side) => left(panel, side, round).said)),
      })),
    };
  });

  constructor() {
    watchSizes(
      () => [this.list().nativeElement],
      () => this.measure(),
    );
  }

  private measure(): void {
    const room = this.list().nativeElement.querySelector('.one__chart');
    // Nothing to measure while it is not shown.
    if (room?.clientWidth) this.room.set({ width: room.clientWidth, zoom: textZoom() });
  }
}
