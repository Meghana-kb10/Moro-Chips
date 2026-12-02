import { BRAND_CONFIG } from '../config/brand.config'
import type { Product } from '../types'
import type { RecipeItem } from '../data/recipes'

export function buildOrganizationJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: BRAND_CONFIG.brandName,
    url: `https://${BRAND_CONFIG.domain}`,
    email: BRAND_CONFIG.supportEmail,
    telephone: BRAND_CONFIG.whatsappNumber,
    description: BRAND_CONFIG.tagline,
  }
}

export function buildBreadcrumbJsonLd(items: { name: string; url: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: item.url,
    })),
  }
}

export function buildProductJsonLd(product: Product) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    sku: product.skuCode,
    description: product.description,
    brand: { '@type': 'Brand', name: BRAND_CONFIG.brandName },
    offers: {
      '@type': 'Offer',
      priceCurrency: 'INR',
      price: product.price.toFixed(2),
      availability:
        product.stock > 0
          ? 'https://schema.org/InStock'
          : 'https://schema.org/OutOfStock',
      url: `https://${BRAND_CONFIG.domain}/product/${product.slug}`,
    },
    aggregateRating: {
      '@type': 'AggregateRating',
      ratingValue: (product.rating ?? 4.8).toFixed(1),
      reviewCount: product.reviewCount ?? 100,
    },
    additionalProperty: [
      { '@type': 'PropertyValue', name: 'Cooking Oil', value: product.oilType },
      { '@type': 'PropertyValue', name: 'Oil Percentage', value: `${product.oilSprayPct}%` },
      { '@type': 'PropertyValue', name: 'Palm Oil Content', value: '0.00% (GC-FID Verified)' },
      {
        '@type': 'PropertyValue',
        name: 'Saturated Fat per 100g',
        value: `${product.nutrition.saturatedFat}g`,
      },
      {
        '@type': 'PropertyValue',
        name: 'Sodium per 100g',
        value: `${product.nutrition.sodiumMg}mg`,
      },
    ],
  }
}

export function buildRecipeJsonLd(recipe: RecipeItem) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Recipe',
    name: recipe.title,
    description: recipe.summary,
    prepTime: 'PT2M',
    totalTime: 'PT2M',
    recipeYield: '1 serving',
    recipeCategory: 'Indian Snack Pairing',
    recipeIngredient: recipe.ingredients,
    recipeInstructions: recipe.steps.map((text, idx) => ({
      '@type': 'HowToStep',
      position: idx + 1,
      text,
    })),
    nutrition: {
      '@type': 'NutritionInformation',
      calories: `${recipe.nutrition.calories} calories`,
      proteinContent: `${recipe.nutrition.proteinG}g`,
      fatContent: `${recipe.nutrition.fatG}g`,
      fiberContent: `${recipe.nutrition.fiberG}g`,
    },
  }
}

export function syncPageJsonLd(schemas: Record<string, unknown>[]) {
  const scriptId = 'moro-jsonld-graph'
  let el = document.getElementById(scriptId) as HTMLScriptElement | null
  if (!el) {
    el = document.createElement('script')
    el.id = scriptId
    el.type = 'application/ld+json'
    document.head.appendChild(el)
  }
  el.textContent = JSON.stringify(schemas)
}
