export interface RecipeItem {
  id: string
  title: string
  prepLabel: string
  featuredProductId: number
  featuredSkuName: string
  summary: string
  ingredients: string[]
  steps: string[]
  nutrition: {
    calories: number
    proteinG: number
    fatG: number
    fiberG: number
  }
}

export const RECIPES: RecipeItem[] = [
  {
    id: 'madras-curd-chaat',
    title: 'Madras Mixture High-Protein Curd Chaat',
    prepLabel: '2 min · 19g Protein',
    featuredProductId: 5,
    featuredSkuName: 'Madras Millet Mixture',
    summary:
      'Thick hung curd topped with peanut-free white sesame Madras Millet Mixture, pomegranate arils, and roasted cumin.',
    ingredients: [
      '1 cup (120g) thick curd / Greek yogurt',
      '40g MORO Madras Crunch Millet Mixture',
      '2 tbsp pomegranate seeds & chopped coriander',
      '1/4 tsp roasted jeera powder & black salt',
    ],
    steps: [
      'Whisk chilled hung curd in a shallow bowl until smooth.',
      'Scatter pomegranate, coriander, and roasted jeera.',
      'Finish right before eating with 40g Madras Millet Mixture for crisp sesame-curry leaf contrast.',
    ],
    nutrition: { calories: 298, proteinG: 19, fatG: 10, fiberG: 4 },
  },
  {
    id: 'chatpata-office-bhel',
    title: 'Chatpata Desi Masala 4 PM Office Bhel',
    prepLabel: '2 min · 0% Palm Oil',
    featuredProductId: 1,
    featuredSkuName: 'Chatpata Desi Masala',
    summary:
      'Crush airy Chatpata Desi Masala chips over cucumber, diced tomato, and lemon juice for an un-greasy desk chaat.',
    ingredients: [
      '1 pouch (60g) MORO Chatpata Desi Masala Popped Chips',
      '1/2 cup finely diced cucumber & tomato',
      '1 tbsp chopped raw mango or squeeze of fresh lime',
      'Fresh coriander leaves',
    ],
    steps: [
      'Toss diced cucumber, tomato, and lime juice in a tiffin bowl.',
      'Lightly crush the 60g Chatpata Masala chips right before serving.',
      'Fold gently and eat immediately for crisp amchur-chilli crunch.',
    ],
    nutrition: { calories: 274, proteinG: 7, fatG: 7, fiberG: 5 },
  },
  {
    id: 'pudina-makhana-bowl',
    title: 'Pudina Chana & Makhana Crunch Bowl',
    prepLabel: '2 min · 16g Protein / 100g',
    featuredProductId: 6,
    featuredSkuName: 'Pudina Chana & Makhana',
    summary:
      'Post-workout savoury bowl pairing dry-roasted makhana-chana mix with grated carrot, sprout moong, and mint drizzle.',
    ingredients: [
      '50g MORO Pudina Chana & Makhana Crunch',
      '1/2 cup steamed or crisp moong sprouts',
      '2 tbsp grated carrot & fresh lemon juice',
    ],
    steps: [
      'Combine moong sprouts, grated carrot, and lemon juice.',
      'Top generously with Pudina Chana & Makhana Crunch.',
      'Serve crisp without extra oil or fried sev.',
    ],
    nutrition: { calories: 256, proteinG: 14, fatG: 7, fiberG: 7 },
  },
]
