/**
 * Content ideas from Claude, through the bridge only (there is no API route for this).
 *
 *   const { ideas } = await generateIdeas({ home: 'a22', homeName, campaign, pillars, hookTypes, count: 5, recent })
 *   ideas: [{ text, pillar, format, hookType }]
 */
import { runOnBridge } from './bridge';

export function generateIdeas(input) {
  return runOnBridge('ideas', { count: 5, ...input });
}
