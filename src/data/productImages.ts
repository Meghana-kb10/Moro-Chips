import heroChipsImage from '../assets/moro-hero-eatbetter.jpg'
import heroNamkeenImage from '../assets/moro-hero-namkeen.jpg'
import heroSpreadImage from '../assets/moro-hero.png'
import plantainImage from '../assets/product-plantain.jpg'
import pepperChipsImage from '../assets/product-pepper-chips.jpg'
import coconutImage from '../assets/product-coconut.jpg'
import bhujiaImage from '../assets/product-bhujia.jpg'
import sesameImage from '../assets/product-sesame.jpg'
import cashewsImage from '../assets/product-cashews.jpg'

export const HERO_IMAGE = heroChipsImage
export const HERO_NAMKEEN_IMAGE = heroNamkeenImage
export const HERO_SPREAD_IMAGE = heroSpreadImage

export const PRODUCT_IMAGES: Record<number, string> = {
  1: plantainImage,
  2: pepperChipsImage,
  3: coconutImage,
  4: bhujiaImage,
  5: sesameImage,
  6: cashewsImage,
}

export const HAS_DEDICATED_PRODUCT_IMAGE: Record<number, boolean> = {
  1: true,
  2: true,
  3: true,
  4: true,
  5: true,
  6: true,
}
