import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  MemberResult,
  PartyResult,
  SpellNote,
  SpellReport,
  attacksLine,
  chanceOf,
  filledLine,
  givenLines,
  memberLine,
  percentOf,
  reachedPercent,
  sentence,
} from '../core/party/party-result';
import { NO_CHOICE, choiceOf } from '../core/party/party-scores';
import { nameOfSlug } from '../core/party/party-spells';
import { STEPS } from '../core/party/party-steps';
import { DIFFICULTIES, Fight, Hero, classOf, crText } from '../core/party/party.model';
import { PlayState } from '../core/party/party.service';
import { SpellLists } from '../core/party/spell-lists';
import { LoadError } from '../shared/browse/load-error';
import { raisePhrase } from './feats-part';
import { picksFor } from './fight-picks';
import { FightsPlace } from './fights-place';
import { FightSince } from './fight-since';
import { Between } from './old-result';
import { PageLink, PageLinks } from './page-links';
import { simLink } from './sim-pages';
import { StoryCourse } from './story-course';
import { StoryLadder } from './story-ladder';
import { StoryMonsters } from './story-monsters';
import { StoryTurns } from './story-turns';
import { StoryTurnsKey } from './story-turns-key';
import { StoryWho } from './story-who';
import { StoryHp } from './story-hp';
import { hpTiles } from './hp-words';
import { cardsOf, castOf } from './story-say';
import { compareView } from './compare-words';
import { courseView } from './course-words';
import { StoryCompare } from './story-compare';
import { StoryEvents } from './story-events';
import { courseTiles, tellStory } from './story-words';
import { XpBar } from './xp-bar';

/** What was played, kept beside its result: the form may have changed since. */
export interface Played {
  heroes: readonly Hero[];
  fight: Fight;
}

/** A result and what was played for it. */
export interface Standing {
  played: Played;
  result: PartyResult;
}

export const ALL_RUNS = STEPS.reduce((sum, step) => sum + step.runs, 0);
/** Classes whose standard list has no spell above level 3, though they have the slots from 7 on. */
const FULL_CASTERS = ['bard', 'cleric', 'druid', 'sorcerer', 'warlock', 'wizard'];

/** ", Fighter 5" as they were played, to stand behind the name. */
function classLevel(hero?: Hero): string {
  if (!hero) return '';
  const lead = hero.name.trim() ? ', ' : '';
  return `${lead}${classOf(hero.classSlug).name} ${hero.level}`;
}

@Component({
  selector: 'app-fight-result',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FightSince,
    FightsPlace,
    LoadError,
    PageLinks,
    RouterLink,
    StoryCompare,
    StoryCourse,
    StoryEvents,
    StoryHp,
    StoryLadder,
    StoryMonsters,
    StoryTurns,
    StoryTurnsKey,
    StoryWho,
    XpBar,
  ],
  templateUrl: './fight-result.html',
  styleUrl: './fight-result.scss',
})
export class FightResult {
  private readonly lists = inject(SpellLists);

  /** How the newest fight stands. */
  readonly state = input<PlayState | null>(null);
  /** The result on the page; of an earlier fight where the newest brought none. */
  readonly standing = input<Standing | null>(null);
  /** What was changed since this result, where it is from before changes; '' while it is not. */
  readonly old = input('');
  /** The percentage of the fight before this one. */
  readonly before = input<number | null>(null);
  /** The fight before this one, and what was changed between the two. */
  readonly previous = input<Standing | null>(null);
  readonly between = input<Between | null>(null);
  /** What a press of "Play" would play; '' while there is no party. */
  readonly ready = input('');
  /** The party as it is now: only who is still in it can be changed. */
  readonly party = input<readonly Hero[]>([]);
  readonly cancelled = output();
  readonly retry = output();
  readonly changeHero = output<number>();

  protected readonly allRuns = ALL_RUNS;
  protected readonly partyLink = simLink('party');

  /** The result that is shown: none while a fight is under way, which shows its progress. */
  protected readonly result = computed(() =>
    this.state()?.playing ? null : (this.standing()?.result ?? null),
  );

  protected readonly title = computed(() => {
    const state = this.state();
    if (state?.playing) {
      return state.waking ? 'The simulator is waking up' : 'The fight is being played';
    }
    return this.standing() ? 'How it went' : 'No fight yet';
  });

  /** The headings below that can be jumped to. */
  protected readonly links = computed<PageLink[]>(() => [
    ...(this.opponents() ? [{ id: 'results-against', text: 'Against whom' }] : []),
    ...(this.story()
      ? [
          { id: 'results-ended', text: 'How they ended' },
          ...(this.compared() ? [{ id: 'results-compared', text: 'Better and worse fights' }] : []),
          { id: 'results-course', text: 'The usual course' },
        ]
      : []),
    ...(this.who() ? [{ id: 'results-who', text: 'Who did what to whom' }] : []),
    ...(this.fights() ? [{ id: 'results-fights', text: 'Fights to look at' }] : []),
    { id: 'results-each', text: 'Each character' },
    { id: 'results-trust', text: 'Can I trust it?' },
  ]);

  protected readonly chance = computed(() => {
    const result = this.result();
    return result ? chanceOf(result.wins, result.runs) : null;
  });

  /** The monsters that were fought: those the answer found, or those picked. */
  private readonly foes = computed(() => {
    const found = this.result()?.fight.enemies ?? [];
    if (found.length) return found;
    const fight = this.standing()?.played.fight;
    return fight?.kind === 'monsters' ? fight.picks : [];
  });

  protected readonly opponents = computed(() =>
    this.foes()
      .map((e) => `${e.count} × ${e.name} (CR ${crText(e.cr)})`)
      .join(', '),
  );

  /** The story of the fights; `null` where the simulator told none, or not all of it. */
  protected readonly story = computed(() => {
    const result = this.result();
    return result?.story
      ? tellStory(result.story, result.runs, result.members.length, this.foes())
      : null;
  });

  protected readonly tiles = computed(() => {
    const story = this.story();
    if (!story) return [];
    const flows = this.course()?.flows;
    return [...courseTiles(story), ...(flows ? hpTiles(story, flows) : [])];
  });

  /** The Hit Points of each side, where the story tells them. */
  protected readonly course = computed(() => {
    const story = this.result()?.story;
    const flows = story?.flows;
    return this.story() && story && flows ? { flows, endedIn: story.endedIn } : null;
  });

  /**
   * The heroes of the fight that was counted, whoever is in the party now; `null` where they
   * and those of the answer do not match.
   */
  private readonly fighters = computed(() => {
    const members = this.result()?.members ?? [];
    const heroes = this.standing()?.played.heroes ?? [];
    if (heroes.length !== members.length) return null;
    return members.map((member, i) => ({
      name: heroes[i].name.trim(),
      className: classOf(heroes[i].classSlug).name,
      level: heroes[i].level,
      standing: member.standing,
      alive: member.alive,
    }));
  });

  /** Who did what to whom; `null` where the story says nothing of it. */
  protected readonly who = computed(() => {
    const told = this.story();
    const flows = this.course()?.flows;
    const fighters = this.fighters();
    if (!told || !flows || !fighters) return null;
    const cast = castOf(told, fighters, flows);
    return cast && { cast, told, flows };
  });

  /** Everybody a sentence may speak of; `null` where the story counts somebody else too. */
  private readonly cards = computed(() => {
    const told = this.story();
    const fighters = this.fighters();
    if (!told || !fighters) return null;
    const cards = cardsOf(told, fighters);
    const ids = new Set(cards.map((card) => card.id));
    return Object.keys(this.result()!.story!.nodes).every((id) => ids.has(id)) ? cards : null;
  });

  /** What happened most often; `null` where the story does not tell it. */
  protected readonly events = computed(() => {
    const story = this.result()?.story;
    const cards = this.cards();
    return story?.course && cards
      ? courseView(story.course, story, this.result()!.runs, cards)
      : null;
  });

  /** The better fights against the worse; `null` where the story has no facts. */
  protected readonly compared = computed(() => {
    const story = this.result()?.story;
    const cards = this.cards();
    return story?.facts && cards
      ? compareView(story.facts, story.ladder, cards, !!this.events())
      : null;
  });

  /** A result whose fights the simulator does not tell. */
  protected readonly goneFor = signal<PartyResult | null>(null);

  /** "Fights to look at"; `null` where there is none to show. */
  protected readonly fights = computed(() => {
    const result = this.result();
    const told = this.story();
    const cards = this.cards();
    const played = this.standing()?.played;
    if (!result?.story || !told || !cards || !played || this.goneFor() === result) return null;
    const picks = picksFor(result.story);
    if (!picks.length) return null;
    const opening =
      picks.length > 1
        ? `Real fights out of the ${told.runs}, one for each ending worth a look. Each`
        : `A real fight out of the ${told.runs}. It`;
    return {
      retelling: { heroes: played.heroes, fight: played.fight, result, picks },
      ladder: told.ladder,
      runs: told.runs,
      cards,
      intro: `${opening} stands for itself: another fight with the same ending went differently in its details.`,
      // About what it takes, so that little moves when it comes.
      height: 420 + cards.length * 36,
    };
  });

  /** Sentences about the size of the fight, as far as the answer says it. */
  protected readonly size = computed(() => {
    const facts = this.result()?.fight;
    const fight = this.standing()?.played.fight;
    const lines: string[] = [];
    if (!facts) return lines;
    const { xp, budget } = facts;
    if (fight?.kind === 'difficulty') {
      const difficulty = DIFFICULTIES.find((d) => d.value === fight.difficulty)!.label;
      const asked = fight.percent;
      const reached =
        facts.reachedPercent ??
        (xp !== null && budget ? reachedPercent(xp, budget[fight.difficulty]) : null);
      if (reached !== null) {
        const askedText = asked ? `, ${Math.abs(asked)}% ${asked > 0 ? 'more' : 'less'}` : '';
        const reachedText = reached
          ? `${Math.abs(reached)}% ${reached > 0 ? 'more' : 'less'} than a plain ${difficulty} fight`
          : `the plain ${difficulty} budget`;
        lines.push(
          `You asked for ${difficulty}${askedText}; these monsters come to ${reachedText}.`,
        );
      }
    }
    // One monster has exactly the rating; only a group can come to more or less XP.
    if (fight?.kind === 'cr' && fight.shape !== 'single' && facts.reachedPercent) {
      const reached = facts.reachedPercent;
      lines.push(
        `You asked for Challenge Rating ${crText(fight.cr)}; these monsters come to ${Math.abs(reached)}% ${reached > 0 ? 'more' : 'less'} XP than one such monster.`,
      );
    }
    if (facts.sameAsUnchanged && fight?.kind === 'difficulty' && fight.percent !== 0) {
      lines.push('No group fits the change. This is the same fight.');
    }
    return lines;
  });

  /** Whether there is anything to say of the monsters. */
  protected readonly against = computed(() => {
    const facts = this.result()?.fight;
    if (!facts) return false;
    const said = this.opponents() || facts.budget || facts.warnings.length || this.size().length;
    return !!said || facts.xp !== null;
  });

  protected readonly members = computed(() => {
    const result = this.result();
    const heroes = this.standing()?.played.heroes ?? [];
    const present = new Set(this.party().map((hero) => hero.id));
    return (result?.members ?? []).map((member, i) => ({
      id: heroes[i]?.id ?? i,
      name: heroes[i]?.name.trim() ?? '',
      classLevel: classLevel(heroes[i]),
      present: present.has(heroes[i]?.id ?? -1),
      was: wasLine(this.previous(), heroes[i]?.id),
      turns: this.story()?.heroes[i],
      line: memberLine(member),
      sheet: sheetLine(member),
      // The attacks stand where items may have changed them.
      attacks: member.items.length ? attacksLine(member.attacks) : '',
      gear: gearLine(heroes[i], member),
      byRules: member.byRules.map(
        ({ level, name, raised }) =>
          `Level ${level}, by the rules: ${raised.length ? raisePhrase(raised) : name}`,
      ),
      member,
      notes: member.notes.filter((note) => note.code !== 'role-incomplete'),
      spells: member.spells && this.named(member.spells),
      limits: limitsOf(heroes[i], member),
    }));
  });

  protected readonly hasSheet = computed(() => this.members().some((row) => row.sheet));

  private named({ whole, inPart, notPlayed }: SpellReport) {
    const group = (spells: SpellNote[], what: string) => {
      // One note for them all is said once.
      const shared =
        spells.length > 1 && spells.every((spell) => spell.note === spells[0].note)
          ? spells[0].note
          : '';
      return {
        title: `${spells.length} ${spells.length === 1 ? 'spell' : 'spells'} ${what}`,
        shared: sentence(shared),
        rows: spells.map((spell) => {
          const name = this.lists.spell(spell.slug)?.name ?? nameOfSlug(spell.slug);
          const mark = spell.always ? ' (always prepared)' : '';
          const note = shared || !spell.note ? '' : `: ${spell.note}`;
          return { slug: spell.slug, text: `${name}${mark}${note}` };
        }),
      };
    };
    return {
      whole,
      groups: [group(inPart, 'played only in part'), group(notPlayed, 'not played')].filter(
        (g) => g.rows.length,
      ),
    };
  }

  /** The simulator's own sentence on what the roles do not choose yet, once for the party. */
  protected readonly missing = computed(() => {
    const notes = (this.result()?.members ?? [])
      .flatMap((member) => member.notes)
      .filter((note) => note.code === 'role-incomplete')
      .map(({ text }) => text);
    // The sentence with the feats in it speaks for whoever named none.
    return notes.find((text) => text.startsWith('Feats')) ?? notes[0] ?? '';
  });
}

/** One short line on how the fight stands, for those who do not see it. */
export function announced(state: PlayState | null): string {
  if (!state) return '';
  if (state.wait) return `${state.wait.message} Trying again shortly.`;
  if (state.waking) return 'The simulator is waking up. This can take up to two minutes.';
  const chance = state.result ? chanceOf(state.result.wins, state.result.runs) : null;
  // "80% of 50 fights won.", but "100%. The party won all 50 fights. …"
  const stop = chance?.sentence.startsWith('of ') ? '' : '.';
  const said = chance ? `${chance.headline}${stop} ${chance.sentence}` : '';
  if (state.cancelled) return `Cancelled. ${said}`.trim();
  if (state.failure && said) return `Stopped early. ${state.failure.message} ${said}`;
  if (said) return state.playing ? `${said} Still playing.` : said;
  return state.playing ? 'Playing the fight.' : (state.failure?.message ?? '');
}

/** What the character did in the fight before, if they were in it. */
function wasLine(previous: Standing | null, id: number | undefined): string {
  const at = previous?.played.heroes.findIndex((hero) => hero.id === id) ?? -1;
  const member = previous?.result.members[at];
  return member
    ? `The fight before: ${Math.round(member.damage)} damage, standing in ${percentOf(member.standing)}%.`
    : '';
}

// What the person chose stands before what was filled in for them.
function gearLine(hero: Hero | undefined, member: MemberResult): string {
  const choice = hero ? choiceOf(hero) : NO_CHOICE;
  return [...givenLines(member.given, choice), ...member.filled.map(filledLine)].join(' ');
}

function sheetLine({ maxHp, ac }: MemberResult): string {
  const parts = [
    maxHp === null ? '' : `${maxHp} Hit Points`,
    ac === null ? '' : `Armor Class ${ac}`,
  ].filter(Boolean);
  return parts.length ? `${parts.join(', ')}.` : '';
}

// What the page knows is missing. The simulator's own word wins: its sentence on
// the character, and what it says of the spells somebody picked.
function limitsOf(hero: Hero | undefined, member: MemberResult): string[] {
  if (!hero || member.summary || (hero.spells && member.spells)) return [];
  if (hero.level > 6 && !hero.spells && FULL_CASTERS.includes(hero.classSlug)) {
    return [
      'The standard list has no spell above level 3, so this character is weaker here than at your table. You can pick stronger spells yourself.',
    ];
  }
  const said =
    member.notPlayed.length ||
    member.spells?.inPart.length ||
    member.spells?.notPlayed.length ||
    member.notes.some((note) => note.code === 'not-played');
  return hero.classSlug === 'ranger' && !said
    ? ['The simulator does not play the ranger’s spell slots yet.']
    : [];
}
