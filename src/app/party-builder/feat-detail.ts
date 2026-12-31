import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { Before, Feat, proposed } from '../core/party/party-feats';
import { choiceOf } from '../core/party/party-scores';
import { ABILITIES, AbilityKey, FeatChoices, Hero, MAGIC_LISTS } from '../core/party/party.model';
import { nameOfSlug } from '../core/party/party-spells';
import { listed } from './old-result';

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
  /** The scores before this feat raises them, as far as the page knows. */
  readonly before = input.required<Before>();
  readonly changed = output<FeatChoices | undefined>();

  protected readonly sheet = computed(() => choiceOf(this.hero()).way === 'sheet');
  protected readonly swaps = computed(() => this.choices()?.swap !== 'never');
  protected readonly lists = MAGIC_LISTS.map((slug) => ({ slug, name: nameOfSlug(slug) }));

  /** It gives less than the increase of the rules: nothing that is played, or one point. */
  protected readonly warns = computed(() => {
    const { grade, raise } = this.feat();
    if (!this.forIncrease() || this.sheet()) return false;
    return grade === 'not-played' || grade === 'no-effect' || raise?.points === 1;
  });

  /** What no score can take: said always where the page does not know the scores. */
  protected readonly over = computed(() => {
    const raise = this.feat().raise;
    if (!raise || this.sheet()) return '';
    const { scores, exact } = this.before();
    const limit = `No score goes above ${raise.most}`;
    if (!exact) return `${limit}. What is over is lost.`;
    const chosen = this.choices()?.raise ?? [];
    let lost = 0;
    const full = ABILITIES.flatMap(({ key, name }, i) => {
      const over = scores[i] + chosen.filter((c) => c === key).length - raise.most;
      if (over <= 0) return [];
      lost += over;
      return [`${name} is ${scores[i]}`];
    });
    if (!lost) return '';
    const points = lost === 1 ? '1 point is' : `${lost} points are`;
    return `${limit}: ${listed(full)} before this, so ${points} lost.`;
  });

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
    const [first, second] = proposed(this.hero(), raise, this.before());
    const one = new Array<AbilityKey>(raise.points).fill(first);
    this.set({ raise: shape === 'two' ? [first, second] : one });
  }

  /** Gives the first or the second ability; the two change places when it has the other. */
  protected give(place: 0 | 1, key: AbilityKey): void {
    const { points, first, second } = this.raise()!;
    if (!second) return this.set({ raise: new Array<AbilityKey>(points).fill(key) });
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
