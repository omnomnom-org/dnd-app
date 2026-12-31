// Why a fight was not played: what the page holds Play for, and what the
// simulator refused. Pure: `party-play.ts` keeps what these are read from.

import {
  FieldError,
  aboutFight,
  fieldErrorText,
  memberErrorText,
  memberIndex,
  memberPath,
  spellAt,
} from '../core/party/party-errors';
import { ownItemField } from '../core/party/party-items';
import { abilityAt } from '../core/party/party-scores';
import { asPlayed, optionAskIn } from '../core/party/party-species';
import { Hero } from '../core/party/party.model';
import { Failure } from '../core/party/party.service';
import { HeroPart, Know, PartId, partAt, partsOf } from './hero-parts';
import { Asked } from './old-result';

/** Whose a reason is and where it can be set right. */
export interface ReasonAt {
  id: number;
  part: PartId;
  /** The id of the control in the editor. */
  control?: string;
  /** As it stands on the card. */
  said: string;
  /** The simulator's, as it stands at its field; the page's own are told by the fields. */
  reported?: FieldError;
}

/** A reason on the page. */
export interface Reason extends FieldError {
  at?: ReasonAt;
}

/** Why the page itself did not ask for a fight. */
export interface Held {
  /** Whose characters stood in the way; what still does is read off the party. */
  theirs: ReadonlySet<number>;
  /** About the fight, or about there being nobody. */
  others: FieldError[];
}

/** What a character is judged by. */
export interface Rules {
  parts: readonly HeroPart[];
  know: Know;
}

/** The page as it is now, beside what was asked for. */
export interface Now {
  heroes: readonly Hero[];
  sameParty: boolean;
  sameFight: boolean;
}

// What the choices never offer is kept, and is not sent: it counts as not chosen.
export function playedAs(hero: Hero, know: Know): Hero {
  return asPlayed(hero, know.species.listOf(hero), know.feats.listOf(hero));
}

// What the parts of one character themselves say stands in the way of a fight.
export function blockingReasons(hero: Hero, { parts, know }: Rules): Reason[] {
  return partsOf(parts, hero).flatMap((part) =>
    part
      .issues(hero, know)
      .filter((issue) => issue.blocks)
      .map((issue) => ({
        field: 'party',
        message: `${hero.name.trim() || 'No name'}, ${part.title.toLowerCase()}: ${issue.text}`,
        at: { id: hero.id, part: part.id, control: issue.field, said: issue.text },
      })),
  );
}

/** Why the page held the fight back, as far as that still stands. */
export function heldReasons(held: Held, now: Now, rules: Rules): Reason[] {
  return [
    ...now.heroes
      .filter((hero) => held.theirs.has(hero.id))
      .flatMap((hero) => blockingReasons(hero, rules)),
    ...held.others.filter(({ field }) => (aboutFight(field) ? now.sameFight : now.sameParty)),
  ];
}

// A reason of the simulator that is about one character: who, in which part, where.
function about(refused: FieldError, sent: Hero, hero: Hero, { parts, know }: Rules): Reason {
  // A missing choice is said as the page says it; the simulator's sentence lists slugs.
  const ask = memberPath(refused.field) === 'species.option' && optionAskIn(refused.message);
  const error = ask ? { field: refused.field, message: `${ask}.` } : refused;
  // What an error points at is named where its message does not: a spell or an ability.
  const slug = spellAt(error.field, sent.spells);
  const spell = slug && (know.spell(slug)?.name ?? slug);
  const named = spell ?? abilityAt(error.field);
  const name = sent.name.trim();
  // The simulator counts the items it was sent; the page shows all the character has.
  const field = ownItemField(error.field, sent, hero);
  const path = memberPath(field);
  // The simulator counts the feats of what it was sent.
  const counted = playedAs(hero, know);
  const part = partAt(parts, counted, path);
  return {
    field: error.field,
    message: memberErrorText(error, name, named, part.title.toLowerCase()),
    at: {
      id: hero.id,
      part: part.id,
      control: part.control?.(counted, path),
      said: fieldErrorText(error, name, named),
      reported: { field, message: fieldErrorText(error, name, spell) },
    },
  };
}

/** What a refusal says, as far as it still stands. `sent` is the party as it was sent. */
export function refusedReasons(
  failure: Failure | null | undefined,
  asked: Asked,
  now: Now,
  sent: readonly Hero[] | undefined,
  rules: Rules,
): Reason[] {
  if (failure?.kind !== 'refused') return [];
  const errors = failure.errors.length ? failure.errors : [{ field: '', message: failure.message }];
  return errors.flatMap((error) => {
    const { field } = error;
    if (aboutFight(field)) return now.sameFight ? [error] : [];
    const index = memberIndex(field);
    // The simulator numbers the party it was sent, which "Try again" keeps.
    const member = index === null ? undefined : sent?.[index];
    if (!member) return now.sameParty && (field !== '' || now.sameFight) ? [error] : [];
    const before = asked.heroes.find((hero) => hero.id === member.id);
    return before && now.heroes.includes(before) ? [about(error, member, before, rules)] : [];
  });
}
