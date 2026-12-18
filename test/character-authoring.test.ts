import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseMusicPlan, parsePlan } from '../src/internal/modules/authoring/dto.ts';

const scene = { id: 'open', lines: ['line'], beats: 4, beat: 'The hook', picture: 'A picture', motion: 'A slow move', onScreen: [], images: [] };
const expressions = ['idle', 'shocked'];

test('narrated plans require an available character expression when a character is selected', () => {
  const check = (characterExpression: unknown) => parsePlan({ scenes: [{ ...scene, characterExpression }] }, 15, { characterExpressions: expressions }).problems.filter((problem) => problem.includes('characterExpression'));
  assert.equal(check('shocked').length, 0);
  assert.equal(check('none').length, 0);
  assert.equal(check('talking').length, 1);
  assert.equal(check(undefined).length, 1);
  assert.equal(parsePlan({ scenes: [scene] }, 15).problems.filter((problem) => problem.includes('characterExpression')).length, 0);
});

test('music plans apply the same character expression rules', () => {
  const check = (characterExpression: unknown) => parseMusicPlan({ scenes: [{ ...scene, characterExpression }] }, { units: 4, characterExpressions: expressions }).problems.filter((problem) => problem.includes('characterExpression'));
  assert.equal(check('idle').length, 0);
  assert.equal(check('none').length, 0);
  assert.equal(check('confused').length, 1);
  assert.equal(check(undefined).length, 1);
});
