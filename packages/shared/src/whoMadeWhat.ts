import type { TallyInput, WhoMadeWhat } from './types.ts'

/**
 * Which baker made each cookie, from the same input as the tally but with no votes in it,
 * so it can be shown before results open. Cookies tagged with a baker who has since left
 * the roster count as having no baker, as they do in the results.
 */
export function whoMadeWhat(input: Pick<TallyInput, 'bakers' | 'cookieBakers'>): WhoMadeWhat {
  const cookieBakers: Record<string, string> = {}
  for (const [cookieId, bakerId] of Object.entries(input.cookieBakers)) {
    if (bakerId in input.bakers) cookieBakers[cookieId] = bakerId
  }
  return { bakers: { ...input.bakers }, cookieBakers }
}
