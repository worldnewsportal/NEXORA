import { parseModel, type AssetStorage } from '@/engine';
import type { ModelProvider } from './viewport';

/** Loads glTF/GLB assets from the project asset store for viewport previews. */
export function createModelProvider(storage: AssetStorage): ModelProvider {
  return {
    async getModel(assetId: string) {
      const asset = await storage.get(assetId);
      if (!asset || asset.kind !== 'model') return null;
      const parsed = await parseModel(asset.name, asset.data);
      return { object: parsed.object, animations: parsed.animations };
    },
  };
}
