import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isMobileKeyboardOpen } from './mobile-keyboard.ts';
const viewport = {
  layoutHeight: 844,
  visualHeight: 844,
  scale: 1,
  editing: true,
};
test('focused search does not hide bottom navigation without a keyboard', () => {
  assert.equal(isMobileKeyboardOpen(viewport), false);
  assert.equal(isMobileKeyboardOpen({ ...viewport, visualHeight: 780 }), false);
});
test('keyboard hides navigation only while editing', () => {
  assert.equal(isMobileKeyboardOpen({ ...viewport, visualHeight: 480 }), true);
  assert.equal(
    isMobileKeyboardOpen({ ...viewport, visualHeight: 480, editing: false }),
    false,
  );
});
test('zoom and invalid viewport measurements do not hide navigation', () => {
  assert.equal(
    isMobileKeyboardOpen({ ...viewport, visualHeight: 420, scale: 2 }),
    false,
  );
  assert.equal(isMobileKeyboardOpen({ ...viewport, visualHeight: NaN }), false);
});
