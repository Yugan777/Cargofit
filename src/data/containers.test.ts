import { describe, it, expect } from 'vitest';
import containers from './containers';
import type { ContainerCategory } from './containers';

const byId = (id: string) => containers.find(c => c.id === id)!;
const countBy = (cat: ContainerCategory) => containers.filter(c => c.category === cat).length;

describe('container catalogue', () => {
  it('contains all 17 container types from the Hapag-Lloyd booklet', () => {
    expect(containers).toHaveLength(17);
  });

  it('has unique ids and names', () => {
    expect(new Set(containers.map(c => c.id)).size).toBe(containers.length);
    expect(new Set(containers.map(c => c.name)).size).toBe(containers.length);
  });

  it('covers the expected types per category', () => {
    expect(countBy('general-purpose')).toBe(4); // 20', 40', 40' HC, 45' HC
    expect(countBy('hardtop')).toBe(3); // 20', 40', 40' HC
    expect(countBy('open-top')).toBe(3); // 20', 40', 40' HC
    expect(countBy('flatrack')).toBe(2); // 20', 40' HC
    expect(countBy('platform')).toBe(2); // 20', 40'
    expect(countBy('reefer')).toBe(2); // 20', 40' HC
    expect(countBy('tank')).toBe(1); // 20'
  });

  it('gives every container at least one ISO size/type code', () => {
    for (const c of containers) {
      expect(c.isoSizeTypeCodes.length, c.id).toBeGreaterThan(0);
    }
  });

  it('records a PDF page for every container', () => {
    for (const c of containers) {
      expect(c.pdfPage, c.id).toBeGreaterThan(0);
    }
  });

  it('only the 20ft tank is reference-only with no figures', () => {
    const referenceOnly = containers.filter(c => c.referenceOnly);
    expect(referenceOnly).toHaveLength(1);
    expect(referenceOnly[0].id).toBe('20ft-tank');
    expect(referenceOnly[0].maxPayload).toBe(0);
    expect(referenceOnly[0].internalLength).toBe(0);
  });

  it('gives every packable container real inside dimensions and a payload', () => {
    for (const c of containers.filter(c => !c.referenceOnly && c.category !== 'flatrack' && c.category !== 'platform' && c.category !== 'tank')) {
      expect(c.internalLength, c.id).toBeGreaterThan(0);
      expect(c.internalWidth, c.id).toBeGreaterThan(0);
      expect(c.internalHeight, c.id).toBeGreaterThan(0);
      expect(c.maxPayload, c.id).toBeGreaterThan(0);
      expect(c.tare, c.id).toBeGreaterThan(0);
    }
  });

  it('keeps payload + tare within the maximum gross weight', () => {
    for (const c of containers.filter(c => !c.referenceOnly)) {
      expect(c.maxPayload + c.tare, c.id).toBeLessThanOrEqual(c.maxGross);
    }
  });

  it('marks reefers as temperature-controlled and nothing else', () => {
    for (const c of containers) {
      expect(c.reefer, c.id).toBe(c.category === 'reefer');
    }
  });

  it('flags door / roof openings consistently with the container type', () => {
    for (const c of containers) {
      if (['flatrack', 'platform', 'tank'].includes(c.category)) {
        expect(c.hasDoor, c.id).toBe(false);
      } else {
        expect(c.hasDoor, c.id).toBe(true);
        expect(c.doorWidth, c.id).toBeGreaterThan(0);
        expect(c.doorHeight, c.id).toBeGreaterThan(0);
      }
      if (['open-top', 'hardtop', 'flatrack', 'platform'].includes(c.category)) {
        expect(c.roofOpeningLength, c.id).toBeGreaterThan(0);
        expect(c.roofOpeningWidth, c.id).toBeGreaterThan(0);
      }
    }
  });

  it('gives flatracks and platforms a deck height above ground', () => {
    for (const c of containers.filter(c => c.category === 'flatrack' || c.category === 'platform')) {
      expect(c.floorHeight, c.id).toBeGreaterThan(0);
    }
  });

  it('matches a few figures quoted directly from the booklet', () => {
    const gp20 = byId('20ft-std');
    expect(gp20.pdfPage).toBe(9);
    expect(gp20.internalLength).toBeCloseTo(5.898, 3);
    expect(gp20.maxPayload).toBe(28180);

    const gp45 = byId('45ft-hc');
    expect(gp45.pdfPage).toBe(15);
    expect(gp45.volume).toBe(86.0);
    expect(gp45.maxPayload).toBe(27450);

    const reef40 = byId('40ft-hc-reefer');
    expect(reef40.pdfPage).toBe(43);
    expect(reef40.reefer).toBe(true);

    const fr20 = byId('20ft-flatrack');
    expect(fr20.hasDoor).toBe(false);
    expect(fr20.pdfPage).toBe(35);
  });

  it('stores the booklet inside height for flatracks (not the ISO external height)', () => {
    const fr20 = byId('20ft-flatrack');
    expect(fr20.internalWidth).toBeCloseTo(2.194, 3); // lowest over-floor width, p.35
    expect(fr20.internalHeight).toBeCloseTo(2.219, 3); // p.35, not 2.591

    const fr40 = byId('40ft-hc-flatrack');
    expect(fr40.pdfPage).toBe(37);
    expect(fr40.internalHeight).toBeCloseTo(2.248, 3); // p.37, not 2.896
  });

  it('gives platforms no inside height and never caps their cargo', () => {
    for (const c of containers.filter(c => c.category === 'platform')) {
      expect(c.internalHeight, c.id).toBe(0);
      expect(c.floorHeight, c.id).toBeGreaterThan(0);
    }
  });

  it('uses the lowest fleet figures where the booklet serials vary', () => {
    const hc40 = byId('40ft-hc'); // width 2,432/2,352/2,342 ; tare 3,850/3,830 ...
    expect(hc40.internalWidth).toBeCloseTo(2.342, 3);
    expect(hc40.tare).toBe(3830);

    const rf20 = byId('20ft-reefer'); // door height 2,264/2,252/2,290
    expect(rf20.doorHeight).toBeCloseTo(2.252, 3);
  });
});
