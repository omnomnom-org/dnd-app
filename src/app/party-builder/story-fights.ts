// The panel "Fights to look at": it asks for the fights of a result once more, and shows one
// of them at a time. Loads when it comes near the view.

import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Retelling, RetellService, Retold } from '../core/party/party-retell';
import { PartyResult } from '../core/party/party-result';
import { aboutSaid, tabName } from './fight-words';
import { StoryFight } from './story-fight';
import { Card } from './story-say';

@Component({
  selector: 'app-story-fights',
  imports: [StoryFight],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './story-fights.html',
  styleUrl: './story-fights.scss',
})
export class StoryFights {
  private readonly service = inject(RetellService);

  readonly retelling = input.required<Retelling>();
  readonly ladder = input.required<readonly number[]>();
  readonly runs = input.required<number>();
  readonly cards = input.required<readonly Card[]>();
  /** The height to hold while the fights are fetched. */
  readonly height = input(0);
  /** The simulator does not tell fights: there is no panel for this result. */
  readonly gone = output<PartyResult>();

  private readonly box = viewChild.required<ElementRef<HTMLElement>>('box');
  private readonly result = computed(() => this.retelling().result);
  private readonly tries = signal(0);
  // The answer, beside the result it is of.
  private readonly answer = signal<{ of: PartyResult; told: Retold } | null>(null);
  /** What was told of the result shown; `null` while it is fetched. */
  protected readonly told = computed(() => {
    const answer = this.answer();
    return answer?.of === this.result() ? answer.told : null;
  });

  protected readonly at = linkedSignal({
    source: () => this.retelling().result,
    computation: () => 0,
  });

  protected readonly tabs = computed(() => {
    const value = this.told();
    if (!Array.isArray(value)) return [];
    const [ladder, runs] = [this.ladder(), this.runs()];
    return value.map((fight) => {
      const { step } = fight.example;
      return {
        fight,
        step,
        name: `${tabName(step, ladder)} · ${ladder[step]} of ${runs}`,
        about: aboutSaid(fight.example, ladder, runs),
      };
    });
  });

  protected readonly failed = computed(() => this.told() === 'failed');

  protected readonly said = computed(() => {
    const told = this.told();
    if (told === null) return 'Fetching the fights…';
    if (told === 'failed') return 'The fights could not be fetched just now.';
    // Only where the rules have moved on does playing again help.
    if (told === 'changed') return 'These fights can no longer be shown. Play again.';
    return told.length ? '' : 'These fights cannot be shown.';
  });

  constructor() {
    // Asked once for a result; what is still under way for another is given up.
    effect((onCleanup) => {
      const of = this.result();
      this.tries();
      const asked = untracked(() => this.service.retell(this.retelling())).subscribe((told) =>
        this.answer.set({ of, told }),
      );
      onCleanup(() => asked.unsubscribe());
    });
    effect(() => {
      if (this.told() === 'absent') this.gone.emit(this.result());
    });
  }

  protected again(): void {
    // The button goes while the fights are fetched; the focus must not go with it.
    this.box().nativeElement.focus();
    this.answer.set(null);
    this.tries.update((tries) => tries + 1);
  }

  // The arrow keys of a list of tabs: the tab moved to is the one shown.
  protected key(event: KeyboardEvent, tabs: HTMLElement): void {
    const last = this.tabs().length - 1;
    const to: Record<string, number> = {
      ArrowLeft: this.at() ? this.at() - 1 : last,
      ArrowRight: this.at() === last ? 0 : this.at() + 1,
      Home: 0,
      End: last,
    };
    if (!(event.key in to)) return;
    event.preventDefault();
    this.at.set(to[event.key]);
    (tabs.children[to[event.key]] as HTMLElement).focus();
  }
}
