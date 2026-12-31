import { NgTemplateOutlet } from '@angular/common';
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
  untracked,
} from '@angular/core';
import { FeatLists } from '../core/party/feat-lists';
import { FieldError, memberPath, sameReason } from '../core/party/party-errors';
import { MAX_FEATS, raisedBefore, sentFeats } from '../core/party/party-feats';
import { gradeMark } from '../core/party/party-items';
import {
  HUMAN,
  Species,
  Trait,
  inFight,
  sortedTraits,
  speciesFeat,
  withoutSpeciesFeat,
} from '../core/party/party-species';
import { gradeNote } from '../core/party/party-spells';
import { FeatChoices, FeatPick, Hero } from '../core/party/party.model';
import { SpeciesLists } from '../core/party/species-lists';
import { LoadError } from '../shared/browse/load-error';
import { Skeleton } from '../shared/skeleton/skeleton';
import { FeatDetail } from './feat-detail';
import { barred } from './feat-faults';
import { pickName } from './feats-part';
import { focusAfterRender } from './focus-after-render';
import { injectKnow } from './hero-parts';
import { listed } from './old-result';
import { PickGroup, PickList } from './pick-list';
import { speciesPart } from './species-part';

/** The one line of a shut species: what of it a fight hears of. */
function fightLine(species: Species, level: number): string {
  const names = inFight(species, level);
  // Their feat is not among the traits of the list: it is chosen with them.
  if (species.slug === HUMAN) names.push('an Origin feat');
  return names.length
    ? `In a fight: ${listed(names)}.`
    : 'Nothing of theirs counts in a fight yet.';
}

/** A trait with its mark, and the level it comes at where they are below it. */
const traitRow = (trait: Trait, level: number) => ({
  ...trait,
  mark: gradeMark(trait.grade),
  later: (trait.fromLevel ?? 1) > level ? `From level ${trait.fromLevel}` : '',
});

function rowsOf(species: Species, level: number) {
  const rows = (traits: readonly Trait[]) => traits.map((trait) => traitRow(trait, level));
  const { shown, idle } = sortedTraits(species.traits);
  const names = species.options.map((option) => option.name);
  return {
    slug: species.slug,
    name: species.name,
    speed: species.speedFt,
    line: fightLine(species, level),
    traits: rows(shown),
    idle: rows(idle),
    idleSaid: `${idle.length} more that ${idle.length === 1 ? 'does' : 'do'} nothing in a fight`,
    optionName: species.optionName ?? 'Their choice',
    options: species.options.map((option) => ({
      slug: option.slug,
      name: option.name,
      traits: rows(option.traits),
    })),
    /** Said before the species is chosen: what is to be chosen with it. */
    comes: names.length
      ? `With it comes their ${species.optionName ?? 'choice'}: ${listed(names)}.`
      : '',
  };
}

/** The species of one character, in the editor. */
@Component({
  selector: 'app-species-choice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FeatDetail, LoadError, NgTemplateOutlet, PickList, Skeleton],
  templateUrl: './species-choice.html',
  styleUrl: './species-choice.scss',
})
export class SpeciesChoice {
  private readonly lists = inject(SpeciesLists);
  private readonly featLists = inject(FeatLists);
  private readonly know = injectKnow();
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly hero = input.required<Hero>();
  /** Why the last fight was not played, where it is about the species. */
  readonly reported = input<readonly FieldError[]>([]);
  readonly changed = output<Partial<Hero>>();

  protected readonly HUMAN = HUMAN;
  private readonly classSlug = computed(() => this.hero().classSlug);
  private readonly level = computed(() => this.hero().level);

  protected readonly state = computed(() => this.lists.state(this.classSlug(), this.level()));
  private readonly list = computed(() => this.lists.list(this.classSlug(), this.level()));
  protected readonly failure = computed(() => {
    const state = this.state();
    return state?.status === 'failed' ? state.message : '';
  });
  protected readonly rows = computed(() => {
    const list = this.list();
    return list ? list.species.map((species) => rowsOf(species, this.level())) : null;
  });

  protected readonly chosen = computed(() => this.hero().species?.species ?? '');
  protected readonly option = computed(() => this.hero().species?.option ?? '');

  /** One species is open at a time: at first the chosen one. Another character starts anew. */
  protected readonly open = linkedSignal<number, string>({
    source: () => this.hero().id,
    computation: () => untracked(this.chosen),
  });
  protected readonly idleShown = linkedSignal<string, boolean>({
    source: this.open,
    computation: () => false,
  });
  /** Whether the list of feats for a human is open. */
  protected readonly picking = linkedSignal<string, boolean>({
    source: () => `${this.hero().id} ${this.open()}`,
    computation: () => false,
  });

  private readonly featState = computed(() => this.featLists.state(this.classSlug(), this.level()));
  private readonly featList = computed(() => this.featLists.list(this.classSlug(), this.level()));
  protected readonly featFailure = computed(() => {
    const state = this.featState();
    return state?.status === 'failed' ? state.message : '';
  });

  /** The feat of a human, as far as the list of feats tells of it. */
  protected readonly human = computed(() => {
    const list = this.featList();
    if (!list) return null;
    const hero = this.hero();
    const pick = speciesFeat(hero);
    const why = barred(hero, list, { own: pick });
    const groups: PickGroup[] = [
      {
        title: 'Origin',
        options: list.feats
          .filter((f) => f.category === 'origin' && f.fits && f.minLevel <= hero.level)
          .map((feat) => ({
            value: feat.slug,
            name: feat.name,
            note: gradeNote(feat.grade, feat.text),
            behind: feat.grade === 'not-played',
            needs: feat.needs,
            barred: why.get(feat.slug),
          })),
      },
    ];
    return {
      pick,
      feat: pick && list.feats.find((f) => f.slug === pick.feat),
      before: raisedBefore(hero, list, { own: pick }),
      value: pick ? pickName(pick.feat, pick, this.know) : 'Not chosen yet',
      groups,
      full: !pick && (sentFeats(hero).feats?.length ?? 0) >= MAX_FEATS,
    };
  });

  /** What the page knows would be refused and what was reported, by where it stands. */
  protected readonly refused = computed(() => {
    const places = new Map<string, string[]>();
    const add = (place: string, line: string) =>
      places.set(place, [...(places.get(place) ?? []), line]);
    for (const issue of speciesPart.issues(this.hero(), this.know)) {
      if (issue.blocks) add(issue.field!, issue.text);
    }
    for (const { field, message } of this.reported()) {
      const place = speciesPart.control!(this.hero(), memberPath(field))!;
      // The simulator may say what the page says already.
      if (!places.get(place)?.some((line) => sameReason(line, message))) add(place, message);
    }
    return places;
  });

  protected readonly news = computed(() => {
    if (this.state()?.status === 'failed') return '';
    const rows = this.rows();
    return rows ? `${rows.length} species to choose from.` : 'Looking for species.';
  });

  constructor() {
    effect(() => this.lists.want(this.classSlug(), this.level()));
    effect(() => {
      if (this.chosen() === HUMAN) this.featLists.want(this.classSlug(), this.level());
    });
  }

  protected toggle(slug: string): void {
    this.open.set(this.open() === slug ? '' : slug);
  }

  protected choose(slug: string): void {
    const { id, feats } = this.hero();
    const theirs = feats?.some((pick) => pick.from === 'species');
    this.changed.emit({
      species: { species: slug },
      ...(theirs && { feats: withoutSpeciesFeat(feats) }),
    });
    // The button goes away: what is to be chosen with the species comes first.
    focusAfterRender(
      this.host,
      [`#option-${id} input`, `#human-${id} button`, `#species-${id}-${slug}`],
      this.injector,
    );
  }

  protected chooseOption(option: string): void {
    this.changed.emit({ species: { species: this.chosen(), option } });
  }

  protected takeFeat(slug: string): void {
    const { id, feats } = this.hero();
    this.picking.set(false);
    // The list, and the button that was tapped in it, go away.
    focusAfterRender(this.host, `#human-${id} button`, this.injector);
    if ((speciesFeat(this.hero())?.feat ?? '') === slug) return;
    const others = withoutSpeciesFeat(feats) ?? [];
    const next: FeatPick[] = slug ? [{ feat: slug, from: 'species' }, ...others] : others;
    this.changed.emit({ feats: next.length ? next : undefined });
  }

  protected chooseWith(pick: FeatPick, choices: FeatChoices | undefined): void {
    const feats = this.hero().feats!.map((p) => (p === pick ? { ...pick, choices } : p));
    this.changed.emit({ feats });
  }

  protected retry(): void {
    this.lists.retry(this.classSlug(), this.level());
    // The button that was tapped goes away.
    focusAfterRender(this.host, '.species', this.injector);
  }

  protected retryFeats(): void {
    this.featLists.retry(this.classSlug(), this.level());
    focusAfterRender(this.host, `#human-${this.hero().id}`, this.injector);
  }
}
