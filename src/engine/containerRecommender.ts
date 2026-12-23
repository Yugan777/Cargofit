import type { PackingResult, RecommendationResult, CargoItem } from './packingAlgorithm';
import { runPackingAlgorithm } from './packingAlgorithm';
import containers from '../data/containers';

export function getContainerRecommendations(items: CargoItem[]): RecommendationResult[] {
  return containers.map(c => {
    const result: PackingResult = runPackingAlgorithm(
      items,
      c.internalLength,
      c.internalWidth,
      c.internalHeight,
    );

    return {
      containerId: c.id,
      containerName: c.name,
      usagePercent: result.usagePercent,
      fitsAll: result.unpacked.length === 0,
      itemsFitted: result.itemsFitted,
      itemsTotal: result.itemsTotal,
    };
  }).sort((a, b) => {
    // Prefer containers that fit all items first, then by efficiency (closest to 100%)
    if (a.fitsAll && !b.fitsAll) return -1;
    if (!a.fitsAll && b.fitsAll) return 1;
    // Among those that fit all, prefer smallest (most efficient)
    return a.usagePercent > b.usagePercent ? -1 : 1;
  });
}
