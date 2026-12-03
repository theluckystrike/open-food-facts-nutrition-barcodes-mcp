# open-food-facts-nutrition-barcodes-mcp

Live Open Food Facts v2 food barcode lookup, nutrition facts, allergen and additive screening, and Nutri-Score / Eco-Score data over Model Context Protocol (MCP). CPG brands, grocery analytics teams, meal-planning apps, and food compliance workflows can inspect millions of packaged products with zero API keys and zero sign-up. It connects right away.

## Hosted endpoint

Point any Streamable HTTP MCP client at the free hosted Cloudflare Worker endpoint.

```text
https://open-food-facts-nutrition-barcodes-mcp.lipmichal.workers.dev/mcp
```

## Available tools

| Tool | Purpose |
| --- | --- |
| `get_product_by_barcode` | Look up a packaged food or beverage product by EAN-13, UPC-A, or EAN-8 barcode |
| `search_products` | Search Open Food Facts v2 catalog by brand, category, country, Nutri-Score grade, or NOVA group |
| `get_nutrition_facts` | Pull per-100g and per-serving calories, fat, saturated fat, carbs, sugars, fiber, protein, and salt |
| `check_allergens_and_additives` | Screen a product barcode for allergens, traces, E-number additives, and dietary analysis tags |
| `get_ecoscore_nutriscore` | Retrieve Nutri-Score, Eco-Score, NOVA food processing group, and packaging metadata |

## Client configuration

Add the remote URL to Claude Desktop, Cursor, or VS Code MCP settings.

```json
{
  "mcpServers": {
    "open-food-facts-nutrition-barcodes": {
      "url": "https://open-food-facts-nutrition-barcodes-mcp.lipmichal.workers.dev/mcp"
    }
  }
}
```

## Run locally over stdio

You can also run the server locally on Node 20 or newer over stdio.

```bash
npm install
npm run build
npm start
```

## Compliance and reliability

Every upstream request queries `world.openfoodfacts.org/api/v2/` with a polite `User-Agent` header (`mcpstamp-off/1.0 (hello@mcpstamp.com)`) and automatic retry on transient network or 5xx errors. Cloudflare edge caching applies only to HTTP 2xx responses, so upstream faults don't linger in cache. All five tools declare read-only, non-destructive, idempotent, open-world annotations, and the Worker negotiates protocol version `2026-07-28` down to the SDK version cleanly.

## More MCP Servers and Readiness Check

This server belongs to the public MCP directory maintained by MCPStamp and Zovo.

- [Free live-data MCP directory](https://www.mcpstamp.com/free-servers/) with hosted keyless endpoints and client setup guides.
- [Free MCP readiness checker](https://www.mcpstamp.com/check/) to score any MCP server for Claude, ChatGPT, and registry submission.
- [MCP Readiness Audit ($490)](https://www.mcpstamp.com/services/#audit) for teams shipping a production server who want a hands-on security, schema, and store review.
- [Zovo Pro MCP Bundle ($39 one-time)](https://mcp.zovo.one/buy/bundle?src=gh.open-food-facts-nutrition-barcodes-mcp) with hosted commercial servers and priority endpoints.
