import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Monster, monsterSaid } from './story-words';

/** What the monsters did, one entry for each kind. */
@Component({
  selector: 'app-story-monsters',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h4>The monsters</h4>
    <ul>
      @for (row of rows(); track row.slug) {
        <li>
          <strong>{{ row.title }}</strong>
          <p class="hint">{{ row.said }}</p>
        </li>
      }
    </ul>
  `,
  styleUrl: './story-monsters.scss',
})
export class StoryMonsters {
  readonly monsters = input.required<readonly Monster[]>();
  readonly runs = input.required<number>();

  protected readonly rows = computed(() =>
    this.monsters().map((monster) => ({
      slug: monster.slug,
      title: `${monster.count} × ${monster.name}`,
      said: monsterSaid(monster, this.runs()),
    })),
  );
}
