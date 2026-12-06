import { describe, expect, it } from 'vitest';
import { searchStories } from './storySearch';
import { STORIES } from './stories';
import { parseReference } from './refparser';

describe('story search', () => {
  it('every story reference parses', () => {
    for (const [, , ref] of STORIES) expect(parseReference(ref), ref).toBeTruthy();
  });
  it.each([
    ['the ten virgins', 'The ten virgins'],
    ['10 vrigins', 'The ten virgins'],
    ['the 10 virgins', 'The ten virgins'],
    ['prodigal son', 'The prodigal son'],
    ['david and goliath', 'David and Goliath'],
    ['good samaritan', 'The good Samaritan'],
    ['jesus walks on water', 'Jesus walks on water'],
    ['lions den', 'Daniel in the lions\' den'],
    ['feeding 5000', 'Feeding the five thousand'],
  ])('%s', (q, title) => {
    expect(searchStories(q)[0]?.title).toBe(title);
  });
});
