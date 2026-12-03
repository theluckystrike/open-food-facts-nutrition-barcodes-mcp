// Pure domain logic for Open Food Facts API v2 (world.openfoodfacts.org/api/v2/).
import type { FetchText } from './types.js';

export const REPO = 'open-food-facts-nutrition-barcodes-mcp';
export const BUNDLE_URL = `https://mcp.zovo.one/buy/bundle?src=gh.${REPO}`;
export const CHECK_URL = 'https://www.mcpstamp.com/check/';
export const SERVICES_URL = 'https://www.mcpstamp.com/services/#audit';
export const FREE_SERVERS_URL = 'https://www.mcpstamp.com/free-servers/';

export const OFF_BASE = 'https://world.openfoodfacts.org/api/v2';

export class InputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InputError';
  }
}

function validateBarcode(barcode: string): string {
  const clean = barcode.trim().replace(/[\s-]+/g, '');
  if (!/^\d{6,14}$/.test(clean)) {
    throw new InputError('barcode must be 6-14 digits (EAN-8, UPC-A, EAN-13, or GTIN-14, e.g. "3017620422003").');
  }
  return clean;
}

function cleanTag(tag: string): string {
  return tag.replace(/^[a-z]{2}:/i, '');
}

interface RawOffProduct {
  code?: string;
  product_name?: string;
  brands?: string;
  quantity?: string;
  serving_size?: string;
  categories?: string;
  countries?: string;
  ingredients_text?: string;
  nutriscore_grade?: string;
  nutriscore_score?: number;
  ecoscore_grade?: string;
  ecoscore_score?: number;
  nova_group?: number;
  packaging?: string;
  allergens_tags?: string[];
  traces_tags?: string[];
  additives_tags?: string[];
  ingredients_analysis_tags?: string[];
  nutriments?: Record<string, number | string | undefined>;
}

interface RawProductResp {
  code?: string;
  status?: number;
  status_verbose?: string;
  product?: RawOffProduct;
}

async function fetchProduct(fetchText: FetchText, barcode: string, fields: string[]): Promise<{ url: string; resp: RawProductResp }> {
  const url = `${OFF_BASE}/product/${barcode}.json?fields=${encodeURIComponent(fields.join(','))}`;
  const resp = JSON.parse(await fetchText(url, { cacheTtl: 3600 })) as RawProductResp;
  return { url, resp };
}

export async function getProductByBarcode(fetchText: FetchText, args: { barcode: string }) {
  const barcode = validateBarcode(args.barcode);
  const { url, resp } = await fetchProduct(fetchText, barcode, [
    'code',
    'product_name',
    'brands',
    'quantity',
    'serving_size',
    'categories',
    'countries',
    'ingredients_text',
    'nutriscore_grade',
    'ecoscore_grade',
    'nova_group',
  ]);
  const p = resp.product;
  if (!p || resp.status === 0) {
    return {
      summary: `No Open Food Facts product found for barcode ${barcode}.`,
      barcode,
      found: false,
      product: null,
      source_url: url,
    };
  }
  const product = {
    barcode: p.code ?? barcode,
    product_name: p.product_name ?? 'Unknown',
    brands: p.brands ?? null,
    quantity: p.quantity ?? null,
    serving_size: p.serving_size ?? null,
    categories: p.categories ?? null,
    countries: p.countries ?? null,
    nutriscore_grade: p.nutriscore_grade ?? null,
    ecoscore_grade: p.ecoscore_grade ?? null,
    nova_group: p.nova_group ?? null,
    ingredients_text: p.ingredients_text ?? null,
  };
  return {
    summary: `Barcode ${barcode}: ${product.product_name}${product.brands ? ` (${product.brands})` : ''} - Nutri-Score ${product.nutriscore_grade ?? 'n/a'}, NOVA ${product.nova_group ?? 'n/a'}.`,
    barcode,
    found: true,
    product,
    source_url: url,
  };
}

export async function searchProducts(
  fetchText: FetchText,
  args: {
    brand?: string;
    category?: string;
    country?: string;
    nutriscore_grade?: 'a' | 'b' | 'c' | 'd' | 'e';
    nova_group?: number;
    page_size?: number;
  }
) {
  const sp = new URLSearchParams();
  if (args.brand?.trim()) sp.set('brands_tags', args.brand.trim().toLowerCase());
  if (args.category?.trim()) sp.set('categories_tags_en', args.category.trim().toLowerCase());
  if (args.country?.trim()) sp.set('countries_tags_en', args.country.trim().toLowerCase());
  if (args.nutriscore_grade) sp.set('nutrition_grades_tags', args.nutriscore_grade.toLowerCase());
  if (args.nova_group !== undefined) {
    if (!Number.isInteger(args.nova_group) || args.nova_group < 1 || args.nova_group > 4) {
      throw new InputError('nova_group must be an integer between 1 and 4.');
    }
    sp.set('nova_groups_tags', String(args.nova_group));
  }
  if (![...sp.keys()].length) {
    throw new InputError('Provide at least one filter: brand, category, country, nutriscore_grade, or nova_group.');
  }
  const pageSize = args.page_size ?? 15;
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 50) {
    throw new InputError('page_size must be an integer between 1 and 50.');
  }
  sp.set('page_size', String(pageSize));
  sp.set('fields', 'code,product_name,brands,quantity,nutriscore_grade,ecoscore_grade,nova_group');
  const url = `${OFF_BASE}/search?${sp.toString()}`;
  const raw = JSON.parse(await fetchText(url, { cacheTtl: 1800 })) as {
    count?: number;
    page?: number;
    products?: RawOffProduct[];
  };
  const products = (raw.products ?? []).map((p) => ({
    barcode: p.code ?? '',
    product_name: p.product_name ?? 'Unknown',
    brands: p.brands ?? null,
    quantity: p.quantity ?? null,
    nutriscore_grade: p.nutriscore_grade ?? null,
    ecoscore_grade: p.ecoscore_grade ?? null,
    nova_group: p.nova_group ?? null,
  }));
  return {
    summary: `Found ${raw.count ?? products.length} Open Food Facts product(s) (showing ${products.length}).`,
    total_count: raw.count ?? products.length,
    products,
    source_url: url,
  };
}

export async function getNutritionFacts(fetchText: FetchText, args: { barcode: string }) {
  const barcode = validateBarcode(args.barcode);
  const { url, resp } = await fetchProduct(fetchText, barcode, ['code', 'product_name', 'brands', 'serving_size', 'nutriments']);
  const p = resp.product;
  if (!p || resp.status === 0) {
    return {
      summary: `No Open Food Facts nutrition record found for barcode ${barcode}.`,
      barcode,
      found: false,
      nutrition: null,
      source_url: url,
    };
  }
  const n = p.nutriments ?? {};
  const per100g = {
    energy_kcal: n['energy-kcal_100g'] ?? null,
    fat_g: n['fat_100g'] ?? null,
    saturated_fat_g: n['saturated-fat_100g'] ?? null,
    carbohydrates_g: n['carbohydrates_100g'] ?? null,
    sugars_g: n['sugars_100g'] ?? null,
    fiber_g: n['fiber_100g'] ?? null,
    proteins_g: n['proteins_100g'] ?? null,
    salt_g: n['salt_100g'] ?? null,
    sodium_g: n['sodium_100g'] ?? null,
  };
  const perServing = {
    energy_kcal: n['energy-kcal_serving'] ?? null,
    fat_g: n['fat_serving'] ?? null,
    saturated_fat_g: n['saturated-fat_serving'] ?? null,
    carbohydrates_g: n['carbohydrates_serving'] ?? null,
    sugars_g: n['sugars_serving'] ?? null,
    proteins_g: n['proteins_serving'] ?? null,
    salt_g: n['salt_serving'] ?? null,
  };
  return {
    summary: `Nutrition facts for ${p.product_name ?? barcode}: ${per100g.energy_kcal ?? 'n/a'} kcal, ${per100g.proteins_g ?? 'n/a'}g protein, ${per100g.sugars_g ?? 'n/a'}g sugars per 100g.`,
    barcode,
    found: true,
    product_name: p.product_name ?? null,
    brands: p.brands ?? null,
    serving_size: p.serving_size ?? null,
    per_100g: per100g,
    per_serving: perServing,
    source_url: url,
  };
}

export async function checkAllergensAndAdditives(fetchText: FetchText, args: { barcode: string }) {
  const barcode = validateBarcode(args.barcode);
  const { url, resp } = await fetchProduct(fetchText, barcode, [
    'code',
    'product_name',
    'brands',
    'allergens_tags',
    'traces_tags',
    'additives_tags',
    'ingredients_analysis_tags',
    'ingredients_text',
  ]);
  const p = resp.product;
  if (!p || resp.status === 0) {
    return {
      summary: `No Open Food Facts product found for barcode ${barcode}.`,
      barcode,
      found: false,
      allergens: [],
      traces: [],
      additives: [],
      dietary_flags: [],
      source_url: url,
    };
  }
  const allergens = (p.allergens_tags ?? []).map(cleanTag);
  const traces = (p.traces_tags ?? []).map(cleanTag);
  const additives = (p.additives_tags ?? []).map(cleanTag);
  const dietaryFlags = (p.ingredients_analysis_tags ?? []).map(cleanTag);
  return {
    summary: `${p.product_name ?? barcode}: ${allergens.length} allergen(s) (${allergens.join(', ') || 'none'}), ${additives.length} additive(s).`,
    barcode,
    found: true,
    product_name: p.product_name ?? null,
    brands: p.brands ?? null,
    allergens,
    traces,
    additives,
    dietary_flags: dietaryFlags,
    ingredients_text: p.ingredients_text ?? null,
    source_url: url,
  };
}

export async function getEcoscoreNutriscore(fetchText: FetchText, args: { barcode: string }) {
  const barcode = validateBarcode(args.barcode);
  const { url, resp } = await fetchProduct(fetchText, barcode, [
    'code',
    'product_name',
    'brands',
    'nutriscore_grade',
    'nutriscore_score',
    'ecoscore_grade',
    'ecoscore_score',
    'nova_group',
    'packaging',
  ]);
  const p = resp.product;
  if (!p || resp.status === 0) {
    return {
      summary: `No Open Food Facts scores found for barcode ${barcode}.`,
      barcode,
      found: false,
      scores: null,
      source_url: url,
    };
  }
  const scores = {
    nutriscore_grade: p.nutriscore_grade ?? null,
    nutriscore_score: p.nutriscore_score ?? null,
    ecoscore_grade: p.ecoscore_grade ?? null,
    ecoscore_score: p.ecoscore_score ?? null,
    nova_group: p.nova_group ?? null,
    packaging: p.packaging ?? null,
  };
  return {
    summary: `${p.product_name ?? barcode}: Nutri-Score ${scores.nutriscore_grade ?? 'n/a'}, Eco-Score ${scores.ecoscore_grade ?? 'n/a'}, NOVA group ${scores.nova_group ?? 'n/a'}.`,
    barcode,
    found: true,
    product_name: p.product_name ?? null,
    brands: p.brands ?? null,
    scores,
    source_url: url,
  };
}
