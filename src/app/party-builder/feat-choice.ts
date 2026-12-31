import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { FeatLists } from '../core/party/feat-lists';
import { Background, Feat, backgroundRaise, featRaise, sentFeats } from '../core/party/party-feats';
import { choiceOf } from '../core/party/party-scores';
import { gradeNote } from '../core/party/party-spells';
import {
  ABILITIES,
  AbilityKey,
  BackgroundPick,
  FeatChoices,
  FeatPick,
  Hero,
} from '../core/party/party.model';
import { LoadError } from '../shared/browse/load-error';
import { Skeleton } from '../shared/skeleton/skeleton';
import { FeatDetail } from './feat-detail';
import { featName, pickName } from './feats-part';
import { focusAfterRender } from './focus-after-render';
import { injectKnow } from './hero-parts';
import { listed } from './old-result';
import { PickGroup, PickList } from './pick-list';

const nameOf = (key: AbilityKey) => ABILITIES.find((a) => a.key === key)!.name;

/** The groups of the list, in the order they are shown; an unknown category is General. */
const GROUPS = ['Improvement', 'General', 'Origin', 'Fighting Style', 'Epic Boon'];
const CATEGORIES: Record<string, string> = {
  origin: 'Origin',
  fighting_style: 'Fighting Style',
  epic_boon: 'Epic Boon',
};
const groupOf = (feat: Feat) =>
  feat.slug === 'ability-score-improvement'
    ? 'Improvement'
    : Object.hasOwn(CATEGORIES, feat.category)
      ? CATEGORIES[feat.category]
      : 'General';

/** The feats that fit, in their groups. */
function groupsOf(feats: readonly Feat[], level: number): PickGroup[] {
  const fitting = feats.filter((feat) => feat.fits && feat.minLevel <= level);
  return GROUPS.map((title) => ({
    title,
    options: fitting
      .filter((feat) => groupOf(feat) === title)
      .map((feat) => ({
        value: feat.slug,
        name: feat.name,
        note: gradeNote(feat.grade, feat.text),
        behind: feat.grade === 'not-played',
      })),
  })).filter((group) => group.options.length > 0);
}

/** The background and feats of one character, in the editor. */
@Component({
  selector: 'app-feat-choice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FeatDetail, LoadError, PickList, Skeleton],
  templateUrl: './feat-choice.html',
  styleUrl: './feat-choice.scss',
})
export class FeatChoice {
  private readonly lists = inject(FeatLists);
  private readonly know = injectKnow();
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

  /** The level whose list is open; another character starts closed. */
  protected readonly open = linkedSignal<string, number | null>({
    source: () => `${this.hero().id} ${this.classSlug()}`,
    computation: () => null,
  });

  private readonly classPicks = computed(() =>
    (this.hero().feats ?? []).filter((pick) => pick.from === 'class'),
  );

  protected readonly byTheRules = computed(() =>
    this.sheet()
      ? 'By the rules: your scores stay as they are'
      : 'By the rules: raises the best score',
  );

  /** A row for each level at which the class has given a feat by now. */
  protected readonly levels = computed(() => {
    const list = this.list();
    if (!list) return [];
    const picks = this.classPicks();
    // A pick of a level the list does not name has its row too: it can be taken back there.
    const named = [...list.slots, ...picks.map((pick) => pick.level!)];
    return [...new Set(named)]
      .filter((level) => level <= this.level())
      .sort((a, b) => a - b)
      .map((level) => {
        const pick = picks.find((p) => p.level === level);
        const feat = pick && list.feats.find((f) => f.slug === pick.feat);
        return {
          level,
          pick,
          feat,
          value: pick ? this.valueOf(pick) : this.byTheRules(),
          groups: groupsOf(list.feats, level),
        };
      });
  });

  /** What was taken at a level the character does not have: kept, and not sent. */
  protected readonly kept = computed(() =>
    this.classPicks()
      .filter((pick) => pick.level! > this.level())
      .sort((a, b) => a.level! - b.level!)
      .map(
        (pick) =>
          `Level ${pick.level}: ${featName(pick.feat, this.know)}, from level ${pick.level} on`,
      ),
  );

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

  protected toggle(level: number): void {
    this.open.update((open) => (open === level ? null : level));
  }

  /** Takes a feat at a level of the class; none leaves it to the rules. */
  protected take(level: number, slug: string): void {
    const feats = this.hero().feats ?? [];
    const before = this.classPicks().find((pick) => pick.level === level);
    this.open.set(null);
    // The list, and the button that was tapped in it, go away.
    focusAfterRender(this.host, `#level-${this.hero().id}-${level} button`, this.injector);
    if ((before?.feat ?? '') === slug) return;
    const raise = this.list()!.feats.find((f) => f.slug === slug)?.raise;
    const pick: FeatPick = {
      feat: slug,
      from: 'class',
      level,
      ...(raise && { choices: { raise: featRaise(this.hero(), raise) } }),
    };
    const next = !slug
      ? feats.filter((p) => p !== before)
      : before
        ? feats.map((p) => (p === before ? pick : p))
        : [...feats, pick];
    this.changed.emit({ feats: next.length ? next : undefined });
  }

  protected chooseWith(pick: FeatPick, choices: FeatChoices | undefined): void {
    const feats = this.hero().feats!.map((p) => (p === pick ? { ...pick, choices } : p));
    this.changed.emit({ feats });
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

  private valueOf(pick: FeatPick): string {
    // Scores from a sheet raise nothing: an improvement goes by its name then.
    const sent = sentFeats(this.hero()).feats?.find(
      (p) => p.from === 'class' && p.level === pick.level,
    );
    return pickName(pick.feat, sent, this.know);
  }

  private noteOf({ abilities, feat }: Background): string {
    const name = this.list()!.feats.find((f) => f.slug === feat)?.name;
    const scores = listed(abilities.map(nameOf));
    return name ? `${scores}. Feat: ${name}.` : `${scores}.`;
  }
}
