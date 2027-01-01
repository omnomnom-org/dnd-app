// Which fights of a result "Fights to look at" shows. Read before the panel loads.

import { wasCounted } from '../core/party/party-steps';
import { Example, Story } from '../core/party/party-story';
import { marks } from './story-words';

/**
 * The fights to show: one of the most common ending, of the best and of the worst that there
 * was. Only a fight that was counted is shown.
 */
export function picksFor({ ladder, examples }: Pick<Story, 'ladder' | 'examples'>): Example[] {
  const { usual, best, worst } = marks(ladder);
  const steps = [...new Set([usual[0], best, worst])];
  return steps.flatMap((step) => {
    const found = examples?.find((example) => example.step === step);
    return found && wasCounted(found) ? [found] : [];
  });
}
