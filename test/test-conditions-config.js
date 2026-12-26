import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import yaml from 'js-yaml';
import { ConditionPalette } from '../src/module/consts/conditions-config.js';

const PUBLIC = new URL('../src/public/', import.meta.url);
const ICON_PATH = 'systems/oq/assets/icons/themed/conditions/';
const en = yaml.load(readFileSync(new URL('../src/lang/en.yaml', import.meta.url), 'utf8'));

const localized = (key) => key.split('.').reduce((node, part) => node?.[part], en);
const assertUnique = (values) => assert.equal(new Set(values).size, values.length, values.join(', '));

describe('Condition palette', function () {
  it('Should offer the seventeen OpenQuest conditions in the order of the spec', function () {
    const labels = ConditionPalette.map(({ id, name }) => [id, localized(name)]);
    assert.deepEqual(labels, [
      ['dead', 'Dead'],
      ['unconscious', 'Unconscious'],
      ['sleep', 'Asleep'],
      ['prone', 'Prone'],
      ['surprised', 'Surprised'],
      ['fatigued', 'Fatigued'],
      ['heavilyFatigued', 'Heavily fatigued'],
      ['blind', 'Blinded'],
      ['deaf', 'Deafened'],
      ['paralysis', 'Paralysed'],
      ['held', 'Held'],
      ['entangled', 'Entangled'],
      ['stuck', 'Stuck'],
      ['burning', 'Burning'],
      ['poison', 'Poisoned'],
      ['disease', 'Diseased'],
      ['invisible', 'Invisible'],
    ]);
    // The token HUD sorts by `order`, then by label.
    const orders = ConditionPalette.map(({ order }) => order);
    assertUnique(orders);
    assert.deepEqual(
      orders,
      [...orders].sort((a, b) => a - b),
    );
  });

  it('Should give every condition a unique standalone marker ID Foundry accepts', function () {
    const ids = ConditionPalette.map(({ _id }) => _id);
    for (const id of ids) assert.match(id, /^[a-zA-Z0-9]{16}$/);
    assertUnique(ids);
  });

  it('Should give every condition its own existing themed icon', function () {
    const icons = ConditionPalette.map(({ img }) => img);
    for (const img of icons) {
      assert.ok(img.startsWith(ICON_PATH), img);
      const file = new URL(img.replace('systems/oq/', ''), PUBLIC);
      assert.ok(existsSync(file), img);
      // Exactly the two colours the NPC icon filter maps.
      const colours = readFileSync(file, 'utf8').match(/fill="[^"]*"/g);
      assert.deepEqual(colours, ['fill="#600000"', 'fill="#dededc"'], img);
    }
    assertUnique(icons);
  });

  it('Should have a label and a rules summary with an SRD reference for every condition', function () {
    for (const { id, name, description } of ConditionPalette) {
      assert.ok(name.startsWith('OQ.') && description.startsWith('OQ.'), id);
      assert.match(localized(description) ?? '', /\(SRD: .+\)$/, id);
    }
  });

  it('Should be documented on the Conditions page with the same rules summaries', function () {
    const page = readFileSync(
      new URL('../docs/packs/documentation/system-documentation/Conditions.html', import.meta.url),
      'utf8',
    );
    const rows = [...page.matchAll(/<tr>\n<td><strong>(.*)<\/strong><\/td>\n<td>(.*)<\/td>\n<td>(.*)<\/td>\n<\/tr>/g)];
    assert.deepEqual(
      rows.map(([, label, summary, references]) => [label, `${summary} (SRD: ${references})`]),
      ConditionPalette.map(({ name, description }) => [localized(name), localized(description)]),
    );
  });

  it('Should carry no numbers', function () {
    for (const { id, changes, system } of ConditionPalette)
      assert.deepEqual([changes, system], [undefined, undefined], id);
  });
});
