import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { Feat, bestFirst, featRaise } from '../core/party/party-feats';
import { choiceOf } from '../core/party/party-scores';
import { ABILITIES, AbilityKey, FeatChoices, Hero, MAGIC_LISTS } from '../core/party/party.model';
import { nameOfSlug } from '../core/party/party-spells';

const nameOf = (key: AbilityKey) => ABILITIES.find((a) => a.key === key)!.name;

/** What a feat that was taken says, and what is chosen with it. */
@Component({
  selector: 'app-feat-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './feat-detail.html',
  styleUrl: './feat-detail.scss',
})
export class FeatDetail {
  readonly hero = input.required<Hero>();
  readonly feat = input.required<Feat>();
  readonly choices = input.required<FeatChoices | undefined>();
  /** Makes the names of the controls unique in the editor. */
  readonly name = input.required<string>();
  /** It stands where the rules would raise the best score. */
  readonly forIncrease = input(false);
  readonly changed = output<FeatChoices | undefined>();

  protected readonly sheet = computed(() => choiceOf(this.hero()).way === 'sheet');
  protected readonly swaps = computed(() => this.choices()?.swap !== 'never');
  protected readonly lists = MAGIC_LISTS.map((slug) => ({ slug, name: nameOfSlug(slug) }));

  protected readonly warns = computed(
    () =>
      this.forIncrease() &&
      !this.sheet() &&
      (this.feat().grade === 'not-played' || this.feat().grade === 'no-effect'),
  );

  /** The abilities the feat raises, and those chosen among them. */
  protected readonly raise = computed(() => {
    const raise = this.feat().raise;
    if (!raise || this.sheet()) return null;
    const chosen = this.choices()?.raise ?? [];
    return {
      points: raise.points,
      abilities: raise.of.map((key) => ({ key, name: nameOf(key) })),
      first: chosen[0],
      /** The other of two abilities that get +1 each. */
      second: chosen[1] === chosen[0] ? undefined : chosen[1],
    };
  });

  protected shareOut(shape: 'one' | 'two'): void {
    const raise = this.feat().raise!;
    const [first, second] = bestFirst(this.hero(), raise.of);
    this.set({ raise: shape === 'two' ? [first, second] : featRaise(this.hero(), raise) });
  }

  /** Gives the first or the second ability; the two change places when it has the other. */
  protected give(place: 0 | 1, key: AbilityKey): void {
    const { points, first, second } = this.raise()!;
    if (!second) return this.set({ raise: Array<AbilityKey>(points).fill(key) });
    const pair = [first!, second];
    if (pair[1 - place] === key) pair[1 - place] = pair[place];
    pair[place] = key;
    this.set({ raise: pair });
  }

  protected swap(on: boolean): void {
    this.set({ swap: on ? undefined : 'never' });
  }

  protected take(slug: string): void {
    this.set({ list: MAGIC_LISTS.find((list) => list === slug) });
  }

  private set(change: FeatChoices): void {
    const next = Object.fromEntries(
      Object.entries({ ...this.choices(), ...change }).filter(([, value]) => value !== undefined),
    ) as FeatChoices;
    this.changed.emit(Object.keys(next).length ? next : undefined);
  }
}
