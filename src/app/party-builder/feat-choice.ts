import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  computed,
  effect,
  inject,
  input,
  output,
} from '@angular/core';
import { FeatLists } from '../core/party/feat-lists';
import { Background, backgroundRaise } from '../core/party/party-feats';
import { choiceOf } from '../core/party/party-scores';
import { gradeNote } from '../core/party/party-spells';
import { ABILITIES, AbilityKey, BackgroundPick, FeatPick, Hero } from '../core/party/party.model';
import { LoadError } from '../shared/browse/load-error';
import { Skeleton } from '../shared/skeleton/skeleton';
import { focusAfterRender } from './focus-after-render';
import { listed } from './old-result';

const nameOf = (key: AbilityKey) => ABILITIES.find((a) => a.key === key)!.name;

/** The background and feats of one character, in the editor. */
@Component({
  selector: 'app-feat-choice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LoadError, Skeleton],
  templateUrl: './feat-choice.html',
  styleUrl: './feat-choice.scss',
})
export class FeatChoice {
  private readonly lists = inject(FeatLists);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly hero = input.required<Hero>();
  readonly changed = output<Partial<Hero>>();

  private readonly classSlug = computed(() => this.hero().classSlug);
  private readonly level = computed(() => this.hero().level);

  protected readonly state = computed(() => this.lists.state(this.classSlug(), this.level()));
  protected readonly list = computed(() => this.lists.list(this.classSlug(), this.level()));
  protected readonly failure = computed(() => {
    const state = this.state();
    return state?.status === 'failed' ? state.message : '';
  });

  /** Scores from a sheet hold what the background raised: nothing is chosen here then. */
  protected readonly sheet = computed(() => choiceOf(this.hero()).way === 'sheet');

  protected readonly backgrounds = computed(() =>
    (this.list()?.backgrounds ?? []).map((background) => ({
      ...background,
      note: this.noteOf(background),
    })),
  );
  protected readonly chosen = computed(() =>
    this.list()?.backgrounds.find((b) => b.slug === this.hero().background?.slug),
  );
  /** The feat that comes with the background. */
  protected readonly feat = computed(() => {
    const slug = this.chosen()?.feat;
    const feat = this.list()?.feats.find((f) => f.slug === slug);
    return feat && { ...feat, note: gradeNote(feat.grade, feat.text) };
  });
  protected readonly swaps = computed(
    () =>
      !this.hero().feats?.some(
        (pick) => pick.from === 'background' && pick.choices?.swap === 'never',
      ),
  );

  /** How the background's three points are shared out. */
  protected readonly raise = computed(() => {
    const raise = this.hero().background?.raise;
    const background = this.chosen();
    if (!raise || !background) return null;
    const two = raise.find((key, i) => raise.indexOf(key) !== i);
    return {
      abilities: background.abilities.map((key) => ({ key, name: nameOf(key) })),
      two,
      one: two && raise.find((key) => key !== two),
    };
  });

  /** For screen readers: the wait for the list, and its arrival. */
  protected readonly news = computed(() => {
    if (this.state()?.status === 'failed') return '';
    const list = this.list();
    return list ? `${list.backgrounds.length} backgrounds to choose from.` : 'Looking for feats.';
  });

  constructor() {
    effect(() => this.lists.want(this.classSlug(), this.level()));
  }

  protected choose(slug: string): void {
    const background = this.list()!.backgrounds.find((b) => b.slug === slug);
    this.changed.emit({
      background: background && {
        slug,
        raise: backgroundRaise(this.hero(), background.abilities),
      },
      // What was chosen with the old background's feat went with it.
      feats: this.ownFeats(),
    });
  }

  protected shareOut(shape: 'two' | 'all'): void {
    const background = this.chosen()!;
    this.raiseBy(
      shape === 'all'
        ? [...background.abilities]
        : backgroundRaise(this.hero(), background.abilities),
    );
  }

  /** Gives the +2 or the +1 to an ability; the two change places when it has the other. */
  protected give(points: 1 | 2, key: AbilityKey): void {
    let { two, one } = this.raise()!;
    if (points === 2) [two, one] = [key, key === one ? two : one];
    else [two, one] = [key === two ? one : two, key];
    this.raiseBy([two!, two!, one!]);
  }

  protected swap(on: boolean): void {
    const others = this.ownFeats() ?? [];
    const kept: FeatPick = {
      feat: this.chosen()!.feat,
      from: 'background',
      choices: { swap: 'never' },
    };
    const feats = on ? others : [...others, kept];
    this.changed.emit({ feats: feats.length ? feats : undefined });
  }

  protected retry(): void {
    this.lists.retry(this.classSlug(), this.level());
    // The button that was tapped goes away.
    focusAfterRender(this.host, '.feats', this.injector);
  }

  private raiseBy(raise: AbilityKey[]): void {
    const background: BackgroundPick = { slug: this.hero().background!.slug, raise };
    this.changed.emit({ background });
  }

  /** The picks that do not hang on the background. */
  private ownFeats(): FeatPick[] | undefined {
    const feats = this.hero().feats?.filter((pick) => pick.from !== 'background');
    return feats?.length ? feats : undefined;
  }

  private noteOf({ abilities, feat }: Background): string {
    const name = this.list()!.feats.find((f) => f.slug === feat)?.name;
    const scores = listed(abilities.map(nameOf));
    return name ? `${scores}. Feat: ${name}.` : `${scores}.`;
  }
}
