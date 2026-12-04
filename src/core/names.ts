import type { Rng } from './rng';
import type { CategoryId } from './types';

/** Random shop names: "Brew & Co", "Urban Threads"… Tenants get one when they move in; owners start with one and may rename. */
const PARTS: Record<CategoryId, { first: string[]; second: string[] }> = {
  cafe: {
    first: [
      'Brew',
      'Bean',
      'Mocha',
      'Daily Grind',
      'Steam',
      'Roast',
      'Cuppa',
      'Latte',
      'Java',
      'Perk',
      'Velvet',
      'Cozy',
    ],
    second: ['& Co', 'Corner', 'House', 'Bar', 'Café', 'Lab', 'Stop', 'Club'],
  },
  clothing: {
    first: ['Urban', 'Velvet', 'Thread', 'Style', 'Denim', 'Loom', 'Silk', 'Trend', 'Tailor', 'Chic'],
    second: ['Threads', 'Wear', 'Studio', 'Closet', 'Boutique', '& Sons', 'Fashion', 'Co'],
  },
  toys: {
    first: ['Happy', 'Tiny', 'Toy', 'Giggle', 'Rainbow', 'Little', 'Wonder', 'Pixel', 'Bounce', 'Funky'],
    second: ['Town', 'Box', 'Land', 'Workshop', 'Planet', 'Kingdom', 'Shop', 'World'],
  },
  electronics: {
    first: ['Volt', 'Techno', 'Pixel', 'Circuit', 'Nova', 'Byte', 'Spark', 'Zen', 'Gadget', 'Quantum'],
    second: ['Hub', 'World', 'Mart', 'Zone', 'Store', 'Lab', 'Point', 'Depot'],
  },
  restaurant: {
    first: ['Golden', 'Spice', 'Royal', 'Saffron', 'Urban', 'Fire', 'Olive', 'Harvest', 'Smoky', 'Silver'],
    second: ['Kitchen', 'Table', 'Grill', 'House', 'Spoon', 'Bistro', 'Express', 'Garden'],
  },
  supermarket: {
    first: ['Fresh', 'Daily', 'Green', 'Value', 'Happy', 'Harvest', 'Super', 'Metro', 'Basket', 'Sunrise'],
    second: ['Mart', 'Market', 'Bazaar', 'Stores', 'Basket', 'Fresh', 'Hyper', 'Grocers'],
  },
  gym: {
    first: ['Iron', 'Peak', 'Flex', 'Titan', 'Pulse', 'Muscle', 'Fit', 'Prime', 'Vigor', 'Core'],
    second: ['Gym', 'Fitness', 'Club', 'Forge', 'Arena', 'Studio', 'Lab', 'Zone'],
  },
  cinema: {
    first: ['Star', 'Silver', 'Grand', 'Galaxy', 'Royal', 'Luxe', 'Majestic', 'Reel', 'Dream', 'Plaza'],
    second: ['Cinemas', 'Screens', 'Theatre', 'Pictures', 'Multiplex', 'Cine', 'Movies', 'Palace'],
  },
  hotel: {
    first: ['Grand', 'Plaza', 'Sunset', 'Royal', 'Crown', 'Azure', 'Haven', 'Oasis', 'Summit', 'Pearl'],
    second: ['Hotel', 'Suites', 'Inn', 'Residency', 'Lodge', 'Resort', 'Stay', 'Tower'],
  },
  icecream: {
    first: ['Frosty', 'Scoop', 'Sweet', 'Creamy', 'Polar', 'Gelato', 'Sprinkle', 'Cone', 'Swirl', 'Dreamy'],
    second: ['Scoops', 'Parlour', 'Cream Co', 'Creamery', 'Delight', 'Freeze', 'Corner', 'Factory'],
  },
  bakery: {
    first: ['Golden', 'Crumb', 'Sweet', 'Oven', 'Rise', 'Butter', 'Flour', 'Warm', 'Sugar', 'Rustic'],
    second: ['Bakery', 'Bake House', 'Bread Co', 'Bakers', 'Oven', 'Patisserie', 'Loaf', 'Crust'],
  },
  shoes: {
    first: ['Stride', 'Sole', 'Step', 'Urban', 'Lace', 'Walkway', 'Kick', 'Heel', 'Trail', 'Swift'],
    second: ['Footwear', 'Shoes', 'Sole Co', 'Walk', 'Boutique', 'Treads', 'Shoe Studio', 'House'],
  },
  jewelry: {
    first: ['Gold', 'Pearl', 'Diamond', 'Sparkle', 'Royal', 'Opal', 'Silver', 'Gem', 'Ruby', 'Lustre'],
    second: ['Jewellers', 'Gems', 'Jewels', '& Co', 'Gallery', 'Vault', 'Boutique', 'Ornaments'],
  },
  cosmetics: {
    first: ['Glow', 'Bloom', 'Blush', 'Velvet', 'Rose', 'Lush', 'Pure', 'Aura', 'Petal', 'Dazzle'],
    second: ['Beauty', 'Cosmetics', 'Studio', 'Glam', 'Boutique', 'Lab', 'Bar', 'Corner'],
  },
  books: {
    first: ['Page', 'Chapter', 'Story', 'Ink', 'Paper', 'Quill', 'Novel', 'Bookish', 'Plot', 'Folio'],
    second: ['Books', 'Bookshop', 'Corner', 'Nook', 'Stationers', 'Reads', 'House', '& Co'],
  },
  pharmacy: {
    first: ['Health', 'Care', 'Well', 'Life', 'Vital', 'Cure', 'Green Cross', 'Trust', 'Med', 'Pulse'],
    second: ['Pharmacy', 'Chemist', 'Drugs', 'Care', 'Health', 'Plus', 'Medicals', 'Mart'],
  },
  optical: {
    first: ['Clear', 'Vision', 'Focus', 'Iris', 'Bright', 'Lens', 'Sight', 'Spectra', 'Eagle', 'Clarity'],
    second: ['Optics', 'Opticians', 'Eyewear', 'Vision', 'Eye Care', 'Lens Co', 'Specs', 'Studio'],
  },
  mobile: {
    first: ['Smart', 'Tech', 'Mobi', 'Phone', 'Signal', 'Cell', 'Zap', 'Charge', 'Connect', 'Ping'],
    second: ['Mobiles', 'Accessories', 'Hub', 'Zone', 'Corner', 'Point', 'World', 'Store'],
  },
  sports: {
    first: ['Pro', 'Active', 'Sprint', 'Athlete', 'Victory', 'Champion', 'Fit', 'Agile', 'Rally', 'Apex'],
    second: ['Sports', 'Sportswear', 'Gear', 'Arena', 'Locker', 'Athletics', 'Outfitters', 'Store'],
  },
  salon: {
    first: ['Glam', 'Shear', 'Style', 'Luxe', 'Radiant', 'Tress', 'Mirror', 'Bliss', 'Serene', 'Chic'],
    second: ['Salon', 'Spa', 'Studio', 'Parlour', 'Cuts', 'Lounge', '& Spa', 'Barbers'],
  },
  homedecor: {
    first: ['Cozy', 'Nest', 'Home', 'Haven', 'Casa', 'Hearth', 'Urban', 'Living', 'Cosy', 'Loft'],
    second: ['Décor', 'Interiors', 'Home', 'Living', 'Furnishings', 'Studio', 'Store', '& Co'],
  },
  arcade: {
    first: ['Pixel', 'Joy', 'Turbo', 'Game', 'Level Up', 'Blast', 'Neon', 'Pinball', 'Coin', 'Quest'],
    second: ['Arcade', 'Zone', 'Land', 'Games', 'Palace', 'Play', 'Stop', 'Hall'],
  },
};

/** Cuisine-flavoured first words for restaurants, so a biryani place sounds like one. */
const CUISINE_FIRST: Record<string, string[]> = {
  biryani: ['Nawab', 'Dum', 'Hyderabadi', 'Zaffran', 'Awadhi', 'Royal'],
  friedchicken: ['Crispy', 'Cluck', 'Golden', 'Rooster', 'Spicy', 'Crunch'],
  pizza: ['Napoli', 'Slice', 'Oven', 'Mamma', 'Brick', 'Roma'],
  burger: ['Stack', 'Patty', 'Grill', 'Big', 'Smash', 'Bun'],
  noodles: ['Wok', 'Dragon', 'Lucky', 'Bamboo', 'Slurp', 'Jade'],
  dosa: ['Udupi', 'Madras', 'Tiffin', 'Kerala', 'Sambar', 'Crisp'],
  sushi: ['Sakura', 'Koi', 'Tokyo', 'Wasabi', 'Zen', 'Maki'],
};

export const MAX_NAME_LENGTH = 22;

export function generateShopName(category: CategoryId, cuisineId: string | undefined, rng: Rng): string {
  const parts = PARTS[category];
  const firsts = cuisineId && CUISINE_FIRST[cuisineId] ? CUISINE_FIRST[cuisineId] : parts.first;
  const first = firsts[rng.int(0, firsts.length - 1)] as string;
  const second = parts.second[rng.int(0, parts.second.length - 1)] as string;
  return `${first} ${second}`;
}

/** A player-typed name: trimmed, single-spaced, capped; null if nothing usable. */
export function cleanName(raw: string): string | null {
  const name = raw.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LENGTH).trim();
  return name.length > 0 ? name : null;
}
