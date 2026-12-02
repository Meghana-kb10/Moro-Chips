import { useEffect } from 'react'
import { Icon } from '../components/Icons'
import { RECIPES } from '../data/recipes'
import { PRODUCT_IMAGES } from '../data/productImages'
import { buildRecipeJsonLd, syncPageJsonLd } from '../lib/schema'
import type { Page, Product } from '../types'

export function RecipesPage({
  products,
  onAddFeaturedToBox,
  go,
}: {
  products: Product[]
  onAddFeaturedToBox: (product: Product) => void
  go: (page: Page) => void
}) {
  useEffect(() => {
    syncPageJsonLd(RECIPES.map((r) => buildRecipeJsonLd(r)))
  }, [])

  return (
    <main className="page">
      <div className="page-title">
        <p className="eyebrow">2-MINUTE INDIAN PAIRINGS</p>
        <h1>
          High-crunch bowls
          <br />
          for 4 PM & beyond.
        </h1>
        <p>
          Quick desk chaats and protein bowls built around MORO air-popped chips and baked millet
          namkeens—without heavy fried sev or synthetic dressings.
        </p>
      </div>

      <div className="recipes-grid">
        {RECIPES.map((recipe) => {
          const featured =
            products.find((p) => p.id === recipe.featuredProductId) || products[0]
          return (
            <article className="recipe-card" key={recipe.id}>
              <div className="recipe-media" style={{ backgroundColor: featured.color }}>
                <img src={PRODUCT_IMAGES[featured.id]} alt={recipe.title} />
                <span className="product-badge">{recipe.prepLabel}</span>
              </div>

              <div className="recipe-body">
                <span className="eyebrow">{recipe.featuredSkuName}</span>
                <h2>{recipe.title}</h2>
                <p className="recipe-summary">{recipe.summary}</p>

                <div className="recipe-macros tabular">
                  <span>{recipe.nutrition.calories} kcal</span>
                  <span>{recipe.nutrition.proteinG}g protein</span>
                  <span>{recipe.nutrition.fatG}g fat</span>
                  <span>{recipe.nutrition.fiberG}g fibre</span>
                </div>

                <div className="recipe-lists">
                  <div>
                    <b>Ingredients</b>
                    <ul>
                      {recipe.ingredients.map((ing) => (
                        <li key={ing}>{ing}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <b>Method</b>
                    <ol>
                      {recipe.steps.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                  </div>
                </div>

                <div className="recipe-actions">
                  <button
                    type="button"
                    className="primary small"
                    onClick={() => onAddFeaturedToBox(featured)}
                  >
                    Add {featured.shortName} to Box <Icon name="plus" size={14} />
                  </button>
                  <button
                    type="button"
                    className="outline compact"
                    onClick={() => go('box')}
                  >
                    Open Box Builder
                  </button>
                </div>
              </div>
            </article>
          )
        })}
      </div>
    </main>
  )
}
