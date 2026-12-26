import { test, expect } from 'bun:test';
import { getChallenge, challengeStanding, challengeSeasonNumber, challengeMoneyText, score } from './catalogue';
const c = getChallenge('betis-manquepierda');
const first = Object.fromEntries(c.seasonGoals[0].goals.map(g => [g.id,{completed:true,source:'manual'}]));
test('12 of 12 after season one gives top rank, not 12 of 64 rank', () => {
  const before=JSON.stringify(first);
  const points=score(c,first,0);
  expect(points).toBe(12);
  const result=challengeStanding(c,first,points,1);
  expect(result.available).toBe(12);
  expect(result.rank.title).toBe('Better than Pellegrini');
  expect(result.currentSeason).toBe(1);
  expect(score(c,first,0)).toBe(12);
  expect(c.maxPoints).toBe(64);
  expect(JSON.stringify(first)).toBe(before);
});
test('before any season finishes show Season 1 in progress', () => {
  expect(challengeStanding(c,{},0).label).toBe('Season 1 in progress');
  expect(challengeStanding(c,{s1g1:{completed:true,source:'manual'}},3).rank).toBeUndefined();
});
test('moving to season two establishes finished season one even with missed goals', () => {
  const result=challengeStanding(c,{},0,2);
  expect(result.available).toBe(12);
  expect(result.rank.title).toBe('Sacked in October');
});
test('penalties affect rank but raw points and overall maximum stay unchanged', () => {
  const points=score(c,first,1);
  expect(points).toBe(7);
  expect(challengeStanding(c,first,points).rank.title).toBe('Heliópolis hero');
  expect(challengeStanding(c,first,-3).rank.title).toBe('Sacked in October');
});

test('career calendar identifies season two even when it is the only saved season', () => {
  expect(challengeSeasonNumber(c,'2026-27')).toBe(2);
  expect(challengeSeasonNumber(c,'2025/26')).toBe(1);
  expect(challengeSeasonNumber(c,'26/27')).toBe(2);
});
test('challenge money prose uses decimal dots and lowercase units', () => {
  expect(challengeMoneyText('€16,4M · max €25M · €60K/week')).toBe('€16.4m · max €25m · €60k/week');
});
