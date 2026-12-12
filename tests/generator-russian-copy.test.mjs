import test from 'node:test';
import assert from 'node:assert/strict';
import { draftFromNiche } from '../src/engine/autopilot.js';

test('local generation does not expose editorial instructions in public copy', () => {
  const editorial = /(?<![\p{L}\p{N}_])(?:укажите|добавьте|опишите|подтвердите|расскажите|уточните|покажите|перечислите)(?![\p{L}\p{N}_])/iu;
  for (const niche of ['Съедобные букеты', 'Бытовая техника', 'Кофейня', 'Телескопы', 'Доставка раков', 'Дизайн-студия', 'Мебель на заказ']) {
    const { project, analysis } = draftFromNiche({ niche });
    for (const value of [project.description, analysis.seo.description, ...['services', 'advantages', 'process', 'faqs'].flatMap(key => project[key].flat())]) {
      assert.doesNotMatch(String(value), editorial, niche);
    }
    assert.ok(project.description, niche);
  }
});
