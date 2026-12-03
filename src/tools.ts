// Tool registry shared by the stdio and Cloudflare Worker entries.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  checkAllergensAndAdditives,
  getEcoscoreNutriscore,
  getNutritionFacts,
  getProductByBarcode,
  InputError,
  REPO,
  searchProducts,
} from './core.js';
import type { FetchText } from './types.js';

export const VERSION = '1.0.0';

export const META = {
  alias: 'open-food-facts-nutrition-barcodes',
  metaDescription:
    'Live Open Food Facts v2 barcode lookup, CPG catalog search, nutrition facts, allergen and additive screening, and Nutri-Score / Eco-Score data over MCP.',
  intro:
    'Live Open Food Facts v2 packaged food barcode lookup, structured catalog search, per-100g nutrition facts, allergen and E-number additive screening, and Nutri-Score / Eco-Score / NOVA ratings.',
};

export const TOOL_INFO = [
  {
    name: 'get_product_by_barcode',
    blurb: 'Look up a packaged food or beverage product by EAN-13, UPC-A, or EAN-8 barcode.',
  },
  {
    name: 'search_products',
    blurb: 'Search Open Food Facts products by brand, category, country, Nutri-Score grade, or NOVA group.',
  },
  {
    name: 'get_nutrition_facts',
    blurb: 'Fetch structured per-100g and per-serving nutrition facts (calories, fat, carbs, sugars, protein, salt).',
  },
  {
    name: 'check_allergens_and_additives',
    blurb: 'Screen a barcode for declared allergens, traces, E-number food additives, and dietary analysis tags.',
  },
  {
    name: 'get_ecoscore_nutriscore',
    blurb: 'Retrieve Nutri-Score, Eco-Score, NOVA food processing group, and packaging metadata for a barcode.',
  },
];

const RO = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true } as const;

function ok(data: Record<string, unknown> & { summary: string }) {
  return {
    content: [{ type: 'text' as const, text: `${data.summary}\n\n${JSON.stringify(data, null, 2)}` }],
    structuredContent: data,
  };
}

function fail(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e);
  return {
    isError: true,
    content: [{ type: 'text' as const, text: `${e instanceof InputError ? 'Error' : 'Upstream Open Food Facts API error'}: ${msg}` }],
  };
}

const wrap = <A>(fn: (a: A) => Promise<Record<string, unknown> & { summary: string }>) => async (a: A) => {
  try {
    return ok(await fn(a));
  } catch (e) {
    return fail(e);
  }
};

export function createServer(fetchText: FetchText): McpServer {
  const server = new McpServer({ name: REPO, version: VERSION });

  server.registerTool(
    'get_product_by_barcode',
    {
      title: 'Look up food product by barcode',
      description:
        'Look up an Open Food Facts packaged food product by EAN-13, UPC-A, or EAN-8 barcode, returning product name, brands, categories, ingredients, and grades.',
      inputSchema: {
        barcode: z.string().min(6).max(20).describe('Product barcode (e.g. "3017620422003").'),
      },
      annotations: { title: 'Look up food product by barcode', ...RO },
    },
    wrap((a: any) => getProductByBarcode(fetchText, a))
  );

  server.registerTool(
    'search_products',
    {
      title: 'Search Open Food Facts catalog',
      description:
        'Search packaged food and beverage products using Open Food Facts v2 facets (brand, category, country, Nutri-Score grade, or NOVA processing group).',
      inputSchema: {
        brand: z.string().optional().describe('Brand tag (e.g. "nutella", "quaker", "barilla").'),
        category: z.string().optional().describe('English category tag (e.g. "breakfast-cereals", "yogurts", "dark-chocolates").'),
        country: z.string().optional().describe('English country tag (e.g. "united-states", "france", "germany").'),
        nutriscore_grade: z.enum(['a', 'b', 'c', 'd', 'e']).optional().describe('Nutri-Score grade filter (a through e).'),
        nova_group: z.number().int().min(1).max(4).optional().describe('NOVA processing group filter (1=unprocessed to 4=ultra-processed).'),
        page_size: z.number().int().min(1).max(50).optional().describe('Max products to return (default 15, max 50).'),
      },
      annotations: { title: 'Search Open Food Facts catalog', ...RO },
    },
    wrap((a: any) => searchProducts(fetchText, a))
  );

  server.registerTool(
    'get_nutrition_facts',
    {
      title: 'Get product nutrition facts by barcode',
      description:
        'Retrieve per-100g and per-serving nutrition facts (kcal, fat, saturated fat, carbohydrates, sugars, fiber, protein, salt, sodium) for a product barcode.',
      inputSchema: {
        barcode: z.string().min(6).max(20).describe('Product barcode (e.g. "3017620422003").'),
      },
      annotations: { title: 'Get product nutrition facts by barcode', ...RO },
    },
    wrap((a: any) => getNutritionFacts(fetchText, a))
  );

  server.registerTool(
    'check_allergens_and_additives',
    {
      title: 'Check food allergens, traces, and additives',
      description:
        'Screen a packaged food barcode for declared allergens, cross-contamination traces, E-number food additives, and vegan/vegetarian/palm-oil dietary tags.',
      inputSchema: {
        barcode: z.string().min(6).max(20).describe('Product barcode (e.g. "3017620422003").'),
      },
      annotations: { title: 'Check food allergens, traces, and additives', ...RO },
    },
    wrap((a: any) => checkAllergensAndAdditives(fetchText, a))
  );

  server.registerTool(
    'get_ecoscore_nutriscore',
    {
      title: 'Get Nutri-Score, Eco-Score, and NOVA ratings',
      description:
        'Fetch Nutri-Score grade and numeric score, Eco-Score environmental rating, NOVA processing group, and packaging information for a barcode.',
      inputSchema: {
        barcode: z.string().min(6).max(20).describe('Product barcode (e.g. "3017620422003").'),
      },
      annotations: { title: 'Get Nutri-Score, Eco-Score, and NOVA ratings', ...RO },
    },
    wrap((a: any) => getEcoscoreNutriscore(fetchText, a))
  );

  return server;
}
