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
import { ItemLists } from '../core/party/item-lists';
import { handsOf } from '../core/party/party-hands';
import { FieldError, memberPath, sameReason } from '../core/party/party-errors';
import {
  Found,
  Item,
  ItemList,
  MAX_ITEMS,
  addedBy,
  answersOf,
  findItem,
  gradeMark,
  saidOf,
  unusedBecause,
  usedItems,
} from '../core/party/party-items';
import { ItemReport } from '../core/party/party-result';
import { Hero, ItemPick } from '../core/party/party.model';
import { LoadError } from '../shared/browse/load-error';
import { Skeleton } from '../shared/skeleton/skeleton';
import { focusAfterRender } from './focus-after-render';
import { PartId, injectKnow } from './hero-parts';
import { attunedCount, barred, freeHand, handFault, handWays, shielded } from './item-faults';
import { itemRowId, itemsPart, pickedName } from './items-part';
import { PickGroup, PickList, PickOption } from './pick-list';

const HANDS = [
  { value: 'main', name: 'Main weapon' },
  { value: 'second', name: 'The one they carry beside it' },
];

const rarityWords = (rarity: string) => rarity.replaceAll('-', ' ');

/** One item of the list as a row to take, with its kinds where it has some. */
function optionOf(item: Item, why: string): PickOption {
  const [name] = item.name.split(', +1');
  const mark = [gradeMark(item.grade), item.attunement ? 'Needs attunement' : ''];
  const kinds = item.kinds.map((kind) => ({
    value: kind.slug,
    name: [kind.label, rarityWords(kind.rarity)].filter(Boolean).join(', '),
    note: addedBy(item, kind.text),
    behind: false,
  }));
  return {
    value: item.slug,
    name,
    note: saidOf(item, item.text),
    behind: item.grade === 'not-played',
    mark: mark.filter(Boolean).join('. '),
    text: [item.text, ...item.kinds.map((kind) => `${kind.label} ${kind.text}`)].join(' '),
    barred: why || undefined,
    kinds: kinds.length && !why ? kinds : undefined,
  };
}

/** The list in its groups: what is played, what does nothing, what is not played yet. */
function groupsOf(hero: Hero, list: ItemList, picks: readonly ItemPick[]): PickGroup[] {
  // What this character cannot use stands at the end of its group.
  const options = [...list.items.filter((i) => i.fits), ...list.items.filter((i) => !i.fits)].map(
    (item) => ({ grade: item.grade, option: optionOf(item, barred(hero, list, picks, item)) }),
  );
  const group = (title: string, keep: (grade: string) => boolean, fold?: string): PickGroup => ({
    title,
    fold,
    options: options.filter(({ grade }) => keep(grade)).map(({ option }) => option),
  });
  return [
    group('Played', (grade) => grade !== 'no-effect' && grade !== 'not-played'),
    group('Does nothing in a fight', (grade) => grade === 'no-effect', 'do nothing in a fight'),
    group('Not played yet', (grade) => grade === 'not-played'),
  ].filter(({ options: entries }) => entries.length > 0);
}

/** A pick with a choice set, or back to the rules where it is empty. */
function withChoice({ item, choices }: ItemPick, change: ItemPick['choices']): ItemPick {
  const next = { ...choices, ...change };
  const set = Object.fromEntries(Object.entries(next).filter(([, value]) => value));
  return Object.keys(set).length ? { item, choices: set } : { item };
}

/** How far an item is played, and what it does: the last fight's word, else the list's. */
function playedOf({ item, kind }: Found, answer: ItemReport | undefined) {
  if (answer) return { mark: gradeMark(answer.grade), text: saidOf(answer, answer.text) };
  // A kind says exactly what it does.
  return { mark: gradeMark(item.grade), text: saidOf(item, kind?.text ?? item.text) };
}

/** One picked item as the editor shows it. */
function rowOf(hero: Hero, list: ItemList | null, pick: ItemPick, answer?: ItemReport) {
  const found = list && findItem(list, pick.item);
  if (!found) return { pick, found: false as const };
  const { item } = found;
  const picks = hero.items!;
  // A second weapon is offered where they carry one; a pick that stands there
  // can be moved.
  const hands =
    pick.choices?.on === 'second' ||
    (item.hands.length > 1 && handsOf(hero, shielded(list, picks)).second);
  return {
    pick,
    found: true as const,
    ...playedOf(found, answer),
    unused: unusedBecause(list, pick),
    kinds: item.kinds.map((k) => ({
      value: k.slug,
      name: [k.label, rarityWords(k.rarity)].filter(Boolean).join(', '),
    })),
    hands: hands ? HANDS : [],
    bases: item.bases,
    // Where their hands are what is wrong with it, the ways to put that right.
    ways: handFault(hero, list, picks, pick, '') ? handWays(hero, list, picks, pick) : undefined,
  };
}

/** The magic items of one character, in the editor. */
@Component({
  selector: 'app-item-choice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LoadError, NgTemplateOutlet, PickList, Skeleton],
  templateUrl: './item-choice.html',
  styleUrl: './item-choice.scss',
})
export class ItemChoice {
  private readonly lists = inject(ItemLists);
  private readonly know = injectKnow();
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly hero = input.required<Hero>();
  /** What the last fight said of the items, while the character is as it was. */
  readonly answered = input<readonly ItemReport[]>([]);
  /** Why the last fight was not played, where it is about the items. */
  readonly reported = input<readonly FieldError[]>([]);
  readonly changed = output<Partial<Hero>>();
  /** Somebody wants to go to another part of the character. */
  readonly partWanted = output<PartId>();

  protected readonly max = MAX_ITEMS;
  private readonly classSlug = computed(() => this.hero().classSlug);
  private readonly level = computed(() => this.hero().level);
  private readonly picks = computed(() => this.hero().items ?? []);

  protected readonly state = computed(() => this.lists.state(this.classSlug(), this.level()));
  // As it stands for them: their species or what they hold can open an item to them.
  protected readonly list = computed(() => this.lists.listOf(this.hero()));
  protected readonly failure = computed(() => {
    const state = this.state();
    return state?.status === 'failed' ? state.message : '';
  });

  protected readonly rows = computed(() => {
    const list = this.list();
    const answers = list ? answersOf(list, this.picks(), this.answered()) : undefined;
    return this.picks().map((pick, index) => ({
      ...rowOf(this.hero(), list, pick, answers?.get(pick)),
      id: itemRowId(this.hero(), index),
      name: pickedName(pick.item, this.know),
    }));
  });

  protected readonly attuned = computed(() => {
    const list = this.list();
    return list ? `${attunedCount(list, this.picks())} of ${list.attunement} attuned` : '';
  });
  /** Whether a magic weapon is among them. */
  protected readonly armed = computed(() => {
    const list = this.list();
    return !!list && this.picks().some((p) => findItem(list, p.item)?.item.place === 'weapon');
  });
  protected readonly weaponAct = computed(() =>
    this.hero().weapon ? 'Change the weapon' : 'Choose the weapon',
  );
  protected readonly full = computed(() => {
    const list = this.list();
    return !!list && usedItems(list, this.picks()).length >= MAX_ITEMS;
  });
  protected readonly groups = computed(() => {
    const list = this.list();
    return list ? groupsOf(this.hero(), list, this.picks()) : [];
  });

  /** What the page knows would be refused and what was reported, by the row it stands at. */
  protected readonly refused = computed(() => {
    const rows = new Map<string, string[]>();
    const add = (row: string, line: string) => rows.set(row, [...(rows.get(row) ?? []), line]);
    for (const issue of itemsPart.issues(this.hero(), this.know)) {
      if (issue.blocks) add(issue.field!, issue.text);
    }
    for (const { field, message } of this.reported()) {
      const row = itemsPart.control!(this.hero(), memberPath(field))!;
      // The simulator may say what the page says already.
      if (!rows.get(row)?.some((line) => sameReason(line, message))) add(row, message);
    }
    return rows;
  });

  /** Whether the list to add from is open. Another character starts closed. */
  protected readonly open = linkedSignal<string, boolean>({
    source: () => `${this.hero().id} ${this.classSlug()}`,
    computation: () => false,
  });

  /** For screen readers: the wait for the list, and its arrival. */
  protected readonly news = computed(() => {
    if (this.state()?.status === 'failed') return '';
    const list = this.list();
    return list ? `${list.items.length} items to choose from.` : 'Looking for magic items.';
  });

  constructor() {
    effect(() => this.lists.want(this.classSlug(), this.level()));
  }

  protected toggle(): void {
    this.open.update((open) => !open);
  }

  protected add(slug: string): void {
    this.open.set(false);
    // The list goes away, and the button that was tapped with it.
    this.focus();
    const list = this.list()!;
    const { item } = findItem(list, slug)!;
    const second = freeHand(this.hero(), list, this.picks(), item) === 'second';
    const pick: ItemPick = second ? { item: slug, choices: { on: 'second' } } : { item: slug };
    this.changed.emit({ items: [...this.picks(), pick] });
  }

  protected remove(pick: ItemPick): void {
    const items = this.picks().filter((p) => p !== pick);
    // The button that was tapped goes away.
    this.focus();
    this.changed.emit({ items: items.length ? items : undefined });
  }

  protected chooseKind(pick: ItemPick, slug: string): void {
    this.replace(pick, { ...pick, item: slug });
  }

  protected chooseHand(pick: ItemPick, hand: string): void {
    this.replace(pick, withChoice(pick, { on: hand === 'second' ? 'second' : undefined }));
  }

  protected chooseBase(pick: ItemPick, base: string): void {
    this.replace(pick, withChoice(pick, { base: base || undefined }));
  }

  protected retry(): void {
    this.lists.retry(this.classSlug(), this.level());
    // The button that was tapped goes away.
    focusAfterRender(this.host, '.items', this.injector);
  }

  private replace(pick: ItemPick, next: ItemPick): void {
    this.changed.emit({ items: this.picks().map((p) => (p === pick ? next : p)) });
  }

  // With as many items as can be named there is no button to add one.
  private focus(): void {
    const id = this.hero().id;
    focusAfterRender(this.host, [`#add-item-${id}`, `#items-${id}`], this.injector);
  }
}
