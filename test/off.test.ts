import { describe, expect, it } from 'vitest';
import {
  checkAllergensAndAdditives,
  getEcoscoreNutriscore,
  getNutritionFacts,
  getProductByBarcode,
  InputError,
  searchProducts,
} from '../src/core.js';
import { normalizeProtocolVersion } from '../src/worker.js';
import { TOOL_INFO } from '../src/tools.js';
import type { FetchText } from '../src/types.js';

const PRODUCT_JSON = JSON.stringify({
  code: '3017620422003',
  status: 1,
  product: {
    code: '3017620422003',
    product_name: 'Nutella',
    brands: 'Ferrero, Nutella',
    quantity: '400 g',
    serving_size: '15 g',
    categories: 'Spreads, Sweet spreads',
    countries: 'France, United States',
    ingredients_text: 'Sugar, palm oil, hazelnuts, cocoa, milk powder, lecithin',
    nutriscore_grade: 'e',
    nutriscore_score: 26,
    ecoscore_grade: 'd',
    ecoscore_score: 32,
    nova_group: 4,
    packaging: 'Glass jar, Plastic lid',
    allergens_tags: ['en:milk', 'en:nuts', 'en:soybeans'],
    traces_tags: ['en:gluten'],
    additives_tags: ['en:e322', 'en:e322i'],
    ingredients_analysis_tags: ['en:palm-oil', 'en:non-vegan', 'en:vegetarian'],
    nutriments: {
      'energy-kcal_100g': 539,
      fat_100g: 30.9,
      'saturated-fat_100g': 10.6,
      carbohydrates_100g: 57.5,
      sugars_100g: 56.3,
      proteins_100g: 6.3,
      salt_100g: 0.107,
      'energy-kcal_serving': 81,
    },
  },
});

const SEARCH_JSON = JSON.stringify({
  count: 491,
  page: 1,
  products: [
    { code: '3017620422003', product_name: 'Nutella', brands: 'Ferrero, Nutella', nutriscore_grade: 'e', nova_group: 4 },
  ],
});

const mockFetch: FetchText = async (url) => {
  if (url.includes('/api/v2/product/')) return PRODUCT_JSON;
  if (url.includes('/api/v2/search?')) return SEARCH_JSON;
  throw new Error(`Unexpected URL: ${url}`);
};

describe('open-food-facts-nutrition-barcodes-mcp', () => {
  it('registers all 5 expected tools', () => {
    expect(TOOL_INFO.map((t) => t.name)).toEqual([
      'get_product_by_barcode',
      'search_products',
      'get_nutrition_facts',
      'check_allergens_and_additives',
      'get_ecoscore_nutriscore',
    ]);
  });

  it('getProductByBarcode parses product details cleanly', async () => {
    const res = await getProductByBarcode(mockFetch, { barcode: '3017620422003' });
    expect(res.found).toBe(true);
    expect(res.product?.product_name).toBe('Nutella');
    expect(res.product?.nutriscore_grade).toBe('e');
  });

  it('getProductByBarcode rejects non-numeric barcode', async () => {
    await expect(getProductByBarcode(mockFetch, { barcode: 'ABC-123' })).rejects.toThrow(InputError);
  });

  it('searchProducts queries structured v2 facets', async () => {
    const res = await searchProducts(mockFetch, { brand: 'nutella', page_size: 5 });
    expect(res.total_count).toBe(491);
    expect(res.source_url).toContain('brands_tags=nutella');
  });

  it('searchProducts requires at least one filter', async () => {
    await expect(searchProducts(mockFetch, {})).rejects.toThrow(InputError);
  });

  it('getNutritionFacts extracts per-100g and per-serving macros', async () => {
    const res = await getNutritionFacts(mockFetch, { barcode: '3017620422003' });
    expect(res.per_100g?.energy_kcal).toBe(539);
    expect(res.per_100g?.sugars_g).toBe(56.3);
    expect(res.per_serving?.energy_kcal).toBe(81);
  });

  it('checkAllergensAndAdditives strips language prefixes', async () => {
    const res = await checkAllergensAndAdditives(mockFetch, { barcode: '3017620422003' });
    expect(res.allergens).toEqual(['milk', 'nuts', 'soybeans']);
    expect(res.additives).toEqual(['e322', 'e322i']);
    expect(res.dietary_flags).toContain('vegetarian');
  });

  it('getEcoscoreNutriscore returns Nutri-Score, Eco-Score, and NOVA group', async () => {
    const res = await getEcoscoreNutriscore(mockFetch, { barcode: '3017620422003' });
    expect(res.scores?.nutriscore_grade).toBe('e');
    expect(res.scores?.ecoscore_grade).toBe('d');
    expect(res.scores?.nova_group).toBe(4);
  });

  it('searchProducts rejects out-of-range nova_group', async () => {
    await expect(searchProducts(mockFetch, { brand: 'nutella', nova_group: 9 })).rejects.toThrow(InputError);
  });

  it('normalizeProtocolVersion clamps 2026-07-28 to SDK version', () => {
    const req = new Request('https://example.com/mcp', {
      method: 'POST',
      headers: { 'mcp-protocol-version': '2026-07-28' },
    });
    const norm = normalizeProtocolVersion(req);
    expect(norm.headers.get('mcp-protocol-version')).not.toBe('2026-07-28');
  });
});
