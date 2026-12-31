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
import { NgTemplateOutlet } from '@angular/common';
import { FeatLists } from '../core/party/feat-lists';
import { FieldError, memberPath, sameReason } from '../core/party/party-errors';
import {
  Background,
  Feat,
  FeatList,
  MAX_FEATS,
  RaiseAt,
  backgroundRaise,
  featRaise,
  raisedBefore,
  sentFeats,
} from '../core/party/party-feats';
import { choiceOf } from '../core/party/party-scores';
import { gradeNote } from '../core/party/party-spells';
import { speciesFeat } from '../core/party/party-species';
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
import { barred } from './feat-faults';
import { featName, featRow, featsPart, pickName } from './feats-part';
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
function groupOf({ slug, category }: Feat): string {
  if (slug === 'ability-score-improvement') return 'Improvement';
  return Object.hasOwn(CATEGORIES, category) ? CATEGORIES[category] : 'General';
}

/** The feats that fit at this level, in their groups; `why` not, for those that cannot be taken. */
function groupsOf(list: FeatList, level: number, why: ReadonlyMap<string, string>): PickGroup[] {
  const fitting = list.feats.filter((feat) => feat.fits && feat.minLevel <= level);
  return GROUPS.map((title) => ({
    title,
    options: fitting
      .filter((feat) => groupOf(feat) === title)
      .map((feat) => ({
        value: feat.slug,
        name: feat.name,
        note: gradeNote(feat.grade, feat.text),
        behind: feat.grade === 'not-played',
        needs: feat.needs,
        barred: why.get(feat.slug),
      })),
  })).filter((group) => group.options.length > 0);
}

/** The background and feats of one character, in the editor. */
@Component({
  selector: 'app-feat-choice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FeatDetail, LoadError, NgTemplateOutlet, PickList, Skeleton],
  templateUrl: './feat-choice.html',
  styleUrl: './feat-choice.scss',
})
export class FeatChoice {
  private readonly lists = inject(FeatLists);
  private readonly know = injectKnow();
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly hero = input.required<Hero>();
  /** Why the last fight was not played, where it is about the background or the feats. */
  readonly reported = input<readonly FieldError[]>([]);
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

  /** What the page knows would be refused and what was reported, by the row it stands at. */
  protected readonly refused = computed(() => {
    const rows = new Map<string, string[]>();
    const add = (row: string, line: string) => rows.set(row, [...(rows.get(row) ?? []), line]);
    for (const issue of featsPart.issues(this.hero(), this.know)) {
      if (issue.blocks) add(issue.field!, issue.text);
    }
    for (const { field, message } of this.reported()) {
      const row = featRow(this.hero(), memberPath(field));
      // The simulator may say what the page says already.
      if (!rows.get(row)?.some((line) => sameReason(line, message))) add(row, message);
    }
    return rows;
  });

  /** The list that is open: that of a level, or the one to add from. Another character starts closed. */
  protected readonly open = linkedSignal<string, number | 'add' | null>({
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

  /** The feat that being human gives, by name: it is chosen under Species. */
  protected readonly fromHuman = computed(() => {
    const pick = speciesFeat(this.hero());
    return pick && pickName(pick.feat, pick, this.know);
  });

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
          act: pick ? 'Change' : 'Choose',
          value: pick ? this.valueOf(pick) : this.byTheRules(),
          before: raisedBefore(this.hero(), list, { level, own: pick }),
          // A level without a feat keeps its row only so that the pick can be taken back.
          groups: list.slots.includes(level)
            ? groupsOf(list, level, barred(this.hero(), list, { level, own: pick }))
            : [],
        };
      });
  });

  /** What was taken at a level the character does not have: kept, and not sent. */
  protected readonly kept = computed(() =>
    this.classPicks()
      .filter((pick) => pick.level! > this.level())
      .sort((a, b) => a.level! - b.level!)
      .map((pick) => {
        const name = featName(pick.feat, this.know);
        return { pick, name, line: `Level ${pick.level}: ${name}, from level ${pick.level} on` };
      }),
  );

  /** The feats that did not come from the class or the background. */
  protected readonly others = computed(() => {
    const list = this.list();
    if (!list) return [];
    return (this.hero().feats ?? [])
      .filter((pick) => pick.from === 'other')
      .map((pick) => ({
        pick,
        feat: list.feats.find((f) => f.slug === pick.feat),
        value: this.valueOf(pick),
        before: raisedBefore(this.hero(), list, { own: pick }),
      }));
  });

  protected readonly elsewhere = computed(() => {
    const list = this.list();
    return list ? groupsOf(list, this.level(), barred(this.hero(), list)) : [];
  });
  /** No more feats can be named; those of levels the character does not have are not. */
  protected readonly full = computed(
    () => (sentFeats(this.hero()).feats?.length ?? 0) >= MAX_FEATS,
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

  protected toggle(which: number | 'add'): void {
    this.open.update((open) => (open === which ? null : which));
  }

  /** Adds a feat that somebody, or some other rule, gave them. */
  protected add(slug: string): void {
    this.open.set(null);
    // The list goes away, and the button that was tapped with it.
    focusAfterRender(this.host, `#add-${this.hero().id}`, this.injector);
    const pick = this.pickOf(slug, { from: 'other' });
    this.changed.emit({ feats: [...(this.hero().feats ?? []), pick] });
  }

  protected remove(pick: FeatPick): void {
    const feats = this.hero().feats!.filter((p) => p !== pick);
    // The button that was tapped goes away; with too many feats there is none to add one.
    const id = this.hero().id;
    focusAfterRender(this.host, [`#add-${id}`, `#feats-${id}`], this.injector);
    this.changed.emit({ feats: feats.length ? feats : undefined });
  }

  /** Takes a feat at a level of the class; none leaves it to the rules. */
  protected take(level: number, slug: string): void {
    const feats = this.hero().feats ?? [];
    const before = this.classPicks().find((pick) => pick.level === level);
    this.open.set(null);
    // The list, and the button that was tapped in it, go away.
    focusAfterRender(this.host, `#level-${this.hero().id}-${level} button`, this.injector);
    if ((before?.feat ?? '') === slug) return;
    const next = this.changedAt(feats, level, slug, before);
    this.changed.emit({ feats: next.length ? next : undefined });
  }

  /** The picks with this feat at the level, in the place of the one that stood there. */
  private changedAt(feats: FeatPick[], level: number, slug: string, before?: FeatPick): FeatPick[] {
    if (!slug) return feats.filter((p) => p !== before);
    const pick = this.pickOf(slug, { from: 'class', level }, before);
    return before ? feats.map((p) => (p === before ? pick : p)) : [...feats, pick];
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

  /** A new pick; what it raises stands until somebody says otherwise. `own` is the one it replaces. */
  private pickOf(slug: string, at: Pick<FeatPick, 'from' | 'level'>, own?: FeatPick): FeatPick {
    const list = this.list()!;
    const raise = list.feats.find((f) => f.slug === slug)?.raise;
    if (!raise) return { feat: slug, ...at };
    const place: RaiseAt = { level: at.level, own };
    return {
      feat: slug,
      ...at,
      choices: { raise: featRaise(this.hero(), raise, raisedBefore(this.hero(), list, place)) },
    };
  }

  private valueOf(pick: FeatPick): string {
    // Scores from a sheet raise nothing: an improvement goes by its name then.
    return pickName(pick.feat, this.sheet() ? undefined : pick, this.know);
  }

  private noteOf({ abilities, feat }: Background): string {
    const name = this.list()!.feats.find((f) => f.slug === feat)?.name;
    const scores = listed(abilities.map((key) => nameOf(key)));
    return name ? `${scores}. Feat: ${name}.` : `${scores}.`;
  }
}
