import { makeSlug, minMaxValue, renameLegacyField, skillIdentity } from '../src/module/utils/utils.js';
import { SrdRules } from '../src/module/consts/rules-config.js';
import expect from 'expect.js';
import { withFoundrySlugify } from './helpers/foundry.js';

describe('utils.js', function () {
  describe('#renameLegacyField()', function () {
    it('Should move the legacy value to the new key', function () {
      const source = { weaponType: 'ranged' };
      renameLegacyField(source, 'weaponType', 'type');
      expect(source).to.eql({ type: 'ranged' });
    });

    it('Should keep the new value when both keys are present', function () {
      const source = { weaponType: 'ranged', type: 'shield' };
      renameLegacyField(source, 'weaponType', 'type');
      expect(source).to.eql({ type: 'shield' });
    });

    it('Should convert the legacy value', function () {
      const source = { consumable: false };
      renameLegacyField(source, 'consumable', 'type', (consumable) => (consumable ? 'consumable' : 'single'));
      expect(source).to.eql({ type: 'single' });
    });

    it('Should drop a null legacy value without setting the new key', function () {
      const source = { group: null, formula: '' };
      renameLegacyField(source, 'group', 'type');
      expect(source).to.eql({ formula: '' });
    });

    it('Should leave source without the legacy key untouched', function () {
      const source = { type: 'melee' };
      renameLegacyField(source, 'weaponType', 'type');
      expect(source).to.eql({ type: 'melee' });
    });
  });

  describe('#makeSlug()', function () {
    it('Should use Foundry slugify and drop parentheses', function () {
      withFoundrySlugify(() => {
        expect(makeSlug('Close Combat')).to.be('close-combat');
        expect(makeSlug('Culture (Other)')).to.be('culture-other');
        expect(makeSlug('Lore (Area of Knowledge)')).to.be('lore-area-of-knowledge');
      });
    });
  });

  describe('#skillIdentity()', function () {
    it('Should return id, name and the prepared slug when present', function () {
      expect(skillIdentity({ id: 'skill1', name: 'Close Combat', system: { slug: 'close-combat' } })).to.eql({
        id: 'skill1',
        name: 'Close Combat',
        slug: 'close-combat',
      });
    });

    it('Should derive the slug from the name when preparation has not set it', function () {
      withFoundrySlugify(() => {
        expect(skillIdentity({ id: 'skill2', name: 'Culture (Other)', system: {} })).to.eql({
          id: 'skill2',
          name: 'Culture (Other)',
          slug: 'culture-other',
        });
        expect(skillIdentity({ id: 'skill3', name: 'Close Combat' })).to.eql({
          id: 'skill3',
          name: 'Close Combat',
          slug: 'close-combat',
        });
      });
    });
  });

  describe('#minMaxValue()', function () {
    let savedConfig;

    beforeEach(function () {
      savedConfig = globalThis.CONFIG;
    });

    afterEach(function () {
      globalThis.CONFIG = savedConfig;
    });

    const withSkillCap = (skillCap) => {
      globalThis.CONFIG = { OQ: { Rules: { ...SrdRules, skillCap } } };
    };

    it('Should cap the value at 100 when skills are capped', function () {
      withSkillCap(true);
      expect(minMaxValue(120)).to.be(100);
      expect(minMaxValue(75)).to.be(75);
    });

    it('Should keep the value above 100 when skills are uncapped', function () {
      withSkillCap(false);
      expect(minMaxValue(150)).to.be(150);
    });

    [true, false].forEach((skillCap) => {
      it(`Should keep 0 as the floor when skillCap is ${skillCap}`, function () {
        withSkillCap(skillCap);
        expect(minMaxValue(-15)).to.be(0);
      });
    });
  });
});
