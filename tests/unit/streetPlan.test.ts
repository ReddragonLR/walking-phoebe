import { describe, expect, it } from 'vitest';
import { dayConfig, generateStreet } from '../../src/engine/streetPlan';
import { START_AMMO, BUNDLE_AMMO, TOTAL_DAYS } from '../../src/engine/constants';

describe('street generation guarantees (PRD §8)', () => {
  for (let day = 0; day < TOTAL_DAYS; day++) {
    describe(`day ${day}`, () => {
      const config = dayConfig(day);
      const { entities, friendlyTotal } = generateStreet(config);

      it('matches the configured friendly-house count, each with a bin', () => {
        const friendlyHouses = entities.filter(
          (e) => e.kind === 'house' && e.variant === 'friendly',
        );
        const bins = entities.filter((e) => e.kind === 'bin');
        expect(friendlyTotal).toBe(config.friendlyHouses);
        expect(friendlyHouses.length).toBe(config.friendlyHouses);
        expect(bins.length).toBe(config.friendlyHouses);
      });

      it('every obstacle leaves room to dodge (min vertical gap)', () => {
        const obs = entities
          .filter((e) => e.kind === 'obstacle')
          .sort((a, b) => a.worldY - b.worldY);
        for (let i = 1; i < obs.length; i++) {
          expect(obs[i].worldY - obs[i - 1].worldY).toBeGreaterThanOrEqual(130);
        }
      });

      it('provides enough ammo to (in principle) deliver to every friendly house', () => {
        const bundles = entities.filter(
          (e) => e.kind === 'pickup' && e.ptype === 'bagBundle',
        ).length;
        expect(START_AMMO + bundles * BUNDLE_AMMO).toBeGreaterThanOrEqual(config.friendlyHouses);
      });

      it('entities are sorted by worldY', () => {
        for (let i = 1; i < entities.length; i++) {
          expect(entities[i].worldY).toBeGreaterThanOrEqual(entities[i - 1].worldY);
        }
      });

      it('difficulty rises with the day', () => {
        expect(config.friendlyHouses).toBe(5 + day);
        expect(config.scrollBase).toBe(150 + day * 10);
      });
    });
  }
});
