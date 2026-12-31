import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  computed,
  inject,
  input,
  model,
  output,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { MonsterListRow } from '../core/game-data/game-data.service';
import {
  FightSettings,
  Hero,
  MAX_MONSTERS,
  MonsterPick,
  clampWhole,
  wholeIn,
} from '../core/party/party.model';
import { Icon } from '../shared/icon/icon';
import { choiceText, counted, lastTimeText, levelText, xpText } from './encounter-words';
import { focusAfterRender } from './focus-after-render';
import { MonsterLine } from './monster-line';
import { listed } from './old-result';
import { LastFight } from './party-play';
import { simLink } from './sim-pages';

/** "This encounter": the choice in words, or the picked monsters with their counts. */
@Component({
  selector: 'app-encounter-summary',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, MonsterLine, RouterLink],
  templateUrl: './encounter-summary.html',
  styleUrl: './encounter-summary.scss',
})
export class EncounterSummary {
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly settings = model.required<FightSettings>();
  readonly heroes = input.required<readonly Hero[]>();
  /** The monsters of the site's list by their slug; empty until it is there. */
  readonly monsters = input<ReadonlyMap<string, MonsterListRow>>(new Map());
  readonly last = input<LastFight | null>(null);
  readonly details = model('');
  /** The last picked monster is gone, so the focus has nowhere to go in here. */
  readonly cleared = output<void>();

  protected readonly maxMonsters = MAX_MONSTERS;
  protected readonly partyLink = simLink('party');

  protected readonly total = computed(() =>
    this.settings().picks.reduce((sum, pick) => sum + pick.count, 0),
  );
  protected readonly totalText = computed(() => counted(this.total(), 'monster'));
  /** The XP of all of them that the list knows; '' while there is no list. */
  protected readonly sum = computed(() => {
    const monsters = this.monsters();
    if (!monsters.size) return '';
    let sum = 0;
    const unknown: string[] = [];
    for (const { slug, name, count } of this.settings().picks) {
      const monster = monsters.get(slug);
      if (monster) sum += monster.xp * count;
      else unknown.push(name);
    }
    return `${xpText(sum)} ${unknown.length ? `without ${listed(unknown)}` : 'in all'}.`;
  });
  protected readonly choice = computed(() => {
    const words = choiceText(this.settings());
    const heroes = this.heroes();
    if (!heroes.length) return `${words}.`;
    return `${words}, for ${counted(heroes.length, 'character')} at ${levelText(heroes)}.`;
  });
  protected readonly lastTime = computed(() =>
    lastTimeText(this.last(), this.heroes(), this.settings()),
  );

  protected remove(slug: string): void {
    const index = this.settings().picks.findIndex((pick) => pick.slug === slug);
    const picks = this.settings().picks.filter((pick) => pick.slug !== slug);
    this.settings.update((settings) => ({ ...settings, picks }));
    const next = picks[Math.min(index, picks.length - 1)];
    if (next) focusAfterRender(this.host, `[data-pick="${next.slug}"] input`, this.injector);
    else this.cleared.emit();
  }

  protected typeCount(pick: MonsterPick, raw: string): void {
    const count = wholeIn(raw, 1, this.room(pick));
    if (count !== null) this.setCount(pick.slug, count);
  }

  protected leaveCount(pick: MonsterPick, field: HTMLInputElement): void {
    const count = clampWhole(field.value, 1, this.room(pick), pick.count);
    field.value = String(count);
    this.setCount(pick.slug, count);
  }

  private room(pick: MonsterPick): number {
    return Math.max(1, MAX_MONSTERS - this.total() + pick.count);
  }

  private setCount(slug: string, count: number): void {
    this.settings.update((settings) => ({
      ...settings,
      picks: settings.picks.map((pick) => (pick.slug === slug ? { ...pick, count } : pick)),
    }));
  }
}
