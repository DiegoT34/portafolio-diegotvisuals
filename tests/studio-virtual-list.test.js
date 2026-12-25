import test from 'node:test';
import assert from 'node:assert/strict';
import { windowedRange } from '../estudio-x7k2/virtual-list.js';

test('windowedRange calcula el trozo visible con margen', () => {
  assert.deepEqual(
    windowedRange({ total: 100, scrollTop: 400, height: 200, itemHeight: 40, overscan: 2 }),
    { start: 8, end: 17 }
  );
});

test('windowedRange respeta los límites y las columnas', () => {
  assert.deepEqual(
    windowedRange({ total: 10, scrollTop: 0, height: 100, itemHeight: 40 }),
    { start: 0, end: 6 }
  );
  assert.deepEqual(
    windowedRange({ total: 50, scrollTop: 0, height: 200, itemHeight: 50, columns: 2 }),
    { start: 0, end: 14 }
  );
});

test('la ventana contiene el índice bajo el viewport con scroll absoluto', () => {
  const options = { total: 114, height: 369, itemHeight: 210, columns: 3 };
  [0, 1000, 3000, 5000].forEach((scrollTop) => {
    const { start, end } = windowedRange({ ...options, scrollTop });
    const firstVisible = Math.floor(scrollTop / options.itemHeight) * options.columns;
    assert.ok(start <= firstVisible && firstVisible < end, `${scrollTop}: ${start}-${end}, ${firstVisible}`);
  });
});
