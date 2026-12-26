import { describe, test, expect } from 'bun:test';
import { estimateCareerValue } from './valuation';
import { buildSquad } from './squad';
const fc = { id: 'fc-doue', value_eur: 99000000, overall: 85, potential: 91, positions: ['LW'] };
const input = { currentOverall: 88, currentAge: 22, position: 'LW', fc };
describe('saved player value', () => {
  test('Doué uses the imported €138m, never a model estimate', () => {
    expect(estimateCareerValue({ ...input, snapshotValue: 138000000 })).toBe(138000000);
  });
  test('zero is a saved value, not a missing value', () => {
    expect(estimateCareerValue({ ...input, snapshotValue: 0 })).toBe(0);
  });
  test('estimate is available only when the saved value is missing', () => {
    expect(estimateCareerValue({ ...input, snapshotValue: null })).toBeGreaterThan(0);
    expect(estimateCareerValue({ currentOverall: null, currentAge: null, fc: null })).toBeNull();
  });
  test('squad and sell consumers get the selected season’s saved value without mutation', () => {
    const snapshots = [{ player_id: 'doue', season_id: 's1', market_value: 138000000, overall: 88, age: 22 }, { player_id: 'doue', season_id: 's2', market_value: 140000000, overall: 89, age: 23 }];
    const before = JSON.stringify(snapshots);
    const seasons = [{ id:'s1',sort_order:0,label:'25/26' }, { id:'s2',sort_order:1,label:'26/27' }];
    const players = [{id:'doue',name:'D. Doué',fc_player_id:fc.id,primary_position:'LW'}];
    expect(buildSquad(seasons,players,snapshots,'s1',[fc])[0].estimatedValue).toBe(138000000);
    expect(buildSquad(seasons,players,snapshots,'s2',[fc])[0].estimatedValue).toBe(140000000);
    expect(JSON.stringify(snapshots)).toBe(before);
  });
});
