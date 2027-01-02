import { connectDB, disconnectDB } from '../config/db';
import { env } from '../config/env';
import { Category } from '../models/Category.model';
import { ICustomizationField, PricingType, Product } from '../models/Product.model';
import { slugify } from '../utils/slugify';

interface SeedCategory {
  name: string;
  description: string;
  displayOrder: number;
  imageUrl: string;
}

interface SeedProduct {
  name: string;
  categoryName: string;
  shortDescription: string;
  description: string;
  pricingType: PricingType;
  price?: number;
  compareAtPrice?: number;
  stock: number;
  isCustomizable: boolean;
  customizationFields?: ICustomizationField[];
  tags: string[];
  isFeatured?: boolean;
  imageUrl: string;
}

const CATEGORIES: SeedCategory[] = [
  {
    name: 'Personalized Mugs',
    description: 'Custom-printed ceramic, magic, and couple mugs crafted to order.',
    displayOrder: 1,
    imageUrl: 'https://images.unsplash.com/photo-1514228742587-6b1558fcca3d?auto=format&fit=crop&w=800&q=80',
  },
  {
    name: 'Photo Frames',
    description: 'Handcrafted wooden, LED, and collage frames for cherished memories.',
    displayOrder: 2,
    imageUrl: 'https://images.unsplash.com/photo-1513519245088-0e12902e5a38?auto=format&fit=crop&w=800&q=80',
  },
  {
    name: 'Gift Hampers',
    description: 'Curated celebration boxes with chocolates, candles, and keepsakes.',
    displayOrder: 3,
    imageUrl: 'https://images.unsplash.com/photo-1549465220-1a8b9238cd48?auto=format&fit=crop&w=800&q=80',
  },
  {
    name: 'Birthday & Anniversary',
    description: 'Thoughtful surprises tailored for birthdays, weddings, and anniversaries.',
    displayOrder: 4,
    imageUrl: 'https://images.unsplash.com/photo-1513885535751-8b9238bd345a?auto=format&fit=crop&w=800&q=80',
  },
  {
    name: 'Home Decor & Lamps',
    description: 'Warm ambient lamps, floral accents, and boutique tabletop pieces.',
    displayOrder: 5,
    imageUrl: 'https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=800&q=80',
  },
  {
    name: 'Custom Keepsakes',
    description: 'Engraved keychains, cushions, wallets, and bespoke gift creations.',
    displayOrder: 6,
    imageUrl: 'https://images.unsplash.com/photo-1607344645866-009c320b63e0?auto=format&fit=crop&w=800&q=80',
  },
];

const PRODUCTS: SeedProduct[] = [
  // 1-5: Personalized Mugs
  {
    name: 'Custom Name Ceramic Coffee Mug',
    categoryName: 'Personalized Mugs',
    shortDescription: '330ml glossy white ceramic mug with custom name & floral print.',
    description: 'Start every morning with a personal touch. Microwave-safe 330ml ceramic mug printed with vibrant, fade-resistant inks. Ideal for birthdays, colleagues, and everyday gifting.',
    pricingType: 'fixed',
    price: 299,
    compareAtPrice: 399,
    stock: 35,
    isCustomizable: true,
    customizationFields: [
      { label: 'Name on Mug', type: 'text', required: true, maxLength: 30 },
      { label: 'Accent Color', type: 'select', required: false, options: ['Dusty Rose', 'Soft Gold', 'Classic Black'] },
    ],
    tags: ['mug', 'personalized', 'birthday', 'coffee'],
    isFeatured: true,
    imageUrl: 'https://images.unsplash.com/photo-1514228742587-6b1558fcca3d?auto=format&fit=crop&w=800&q=80',
  },
  {
    name: 'Heat-Sensitive Magic Photo Mug',
    categoryName: 'Personalized Mugs',
    shortDescription: 'Matte black mug that reveals your hidden photo when hot liquid is poured.',
    description: 'A delightful surprise in every sip. Pour hot tea or coffee to watch the matte black coating fade away and reveal your custom photo and message.',
    pricingType: 'fixed',
    price: 449,
    compareAtPrice: 549,
    stock: 22,
    isCustomizable: true,
    customizationFields: [
      { label: 'Message on Mug', type: 'text', required: false, maxLength: 60 },
    ],
    tags: ['magic mug', 'photo', 'surprise'],
    isFeatured: true,
    imageUrl: 'https://images.unsplash.com/photo-1577937927133-66ef06acdf18?auto=format&fit=crop&w=800&q=80',
  },
  {
    name: 'Couple Initials Matte Mug Set (2 Pcs)',
    categoryName: 'Personalized Mugs',
    shortDescription: 'Matching pair of matte ceramic mugs with couple initials & anniversary date.',
    description: 'Crafted for couples who share quiet mornings together. Includes two 330ml ceramic mugs packaged in a gift-ready Kraft box.',
    pricingType: 'fixed',
    price: 699,
    compareAtPrice: 849,
    stock: 18,
    isCustomizable: true,
    customizationFields: [
      { label: 'Couple Names / Initials', type: 'text', required: true, maxLength: 40 },
      { label: 'Special Date', type: 'text', required: false, maxLength: 25 },
    ],
    tags: ['couple', 'anniversary', 'wedding', 'mug'],
    imageUrl: 'https://images.unsplash.com/photo-1517256064527-09c73fc73e38?auto=format&fit=crop&w=800&q=80',
  },
  {
    name: 'Pastel Heart Handle Gift Mug',
    categoryName: 'Personalized Mugs',
    shortDescription: 'Blush-toned ceramic mug featuring a sculpted heart-shaped handle.',
    description: 'A charming pastel mug designed for Valentine’s Day, Mother’s Day, or best friend surprises. Smooth glaze finish with optional name printing.',
    pricingType: 'fixed',
    price: 349,
    stock: 28,
    isCustomizable: true,
    customizationFields: [
      { label: 'Name (Optional)', type: 'text', required: false, maxLength: 25 },
    ],
    tags: ['pastel', 'heart', 'mug', 'friendship'],
    imageUrl: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=800&q=80',
  },
  {
    name: 'Golden Rim Insulated Travel Tumbler',
    categoryName: 'Personalized Mugs',
    shortDescription: 'Double-wall stainless steel tumbler with laser-engraved name.',
    description: 'Keeps beverages hot for 6 hours and cold for 12 hours. Features a spill-resistant lid and custom laser engraving.',
    pricingType: 'fixed',
    price: 599,
    compareAtPrice: 749,
    stock: 14,
    isCustomizable: true,
    customizationFields: [
      { label: 'Engraved Name', type: 'text', required: true, maxLength: 25 },
    ],
    tags: ['tumbler', 'travel', 'engraved'],
    imageUrl: 'https://images.unsplash.com/photo-1544787219-7f47ccb76574?auto=format&fit=crop&w=800&q=80',
  },

  // 6-10: Photo Frames
  {
    name: 'Warm Oak Wooden Photo Frame (8x10)',
    categoryName: 'Photo Frames',
    shortDescription: 'Classic natural wood frame with shatter-resistant acrylic front.',
    description: 'Timeless minimalist frame crafted from seasoned wood with a smooth matte finish. Includes both wall-mount hooks and tabletop easel stand.',
    pricingType: 'fixed',
    price: 499,
    compareAtPrice: 649,
    stock: 25,
    isCustomizable: false,
    tags: ['frame', 'wooden', 'home'],
    isFeatured: true,
    imageUrl: 'https://images.unsplash.com/photo-1513519245088-0e12902e5a38?auto=format&fit=crop&w=800&q=80',
  },
  {
    name: 'Glowing LED Acrylic Memory Frame',
    categoryName: 'Photo Frames',
    shortDescription: 'Warm white LED illuminated acrylic plaque with photo & Spotify code.',
    description: 'Turn your favorite photograph and song into a glowing bedside keepsake. Powered via USB cable with an inline switch.',
    pricingType: 'fixed',
    price: 799,
    compareAtPrice: 999,
    stock: 16,
    isCustomizable: true,
    customizationFields: [
      { label: 'Song Name & Artist', type: 'text', required: true, maxLength: 60 },
      { label: 'Caption Below Photo', type: 'text', required: false, maxLength: 50 },
    ],
    tags: ['led', 'spotify', 'acrylic', 'couple'],
    isFeatured: true,
    imageUrl: 'https://images.unsplash.com/photo-1513519245088-0e12902e5a38?auto=format&fit=crop&w=800&q=80',
  },
  {
    name: 'Family Tree 6-Photo Collage Frame',
    categoryName: 'Photo Frames',
    shortDescription: 'Multi-aperture wall collage frame holding six 4x6 photographs.',
    description: 'Celebrate family milestones in one cohesive display. Lightweight engineered wood frame in warm ivory and walnut tones.',
    pricingType: 'fixed',
    price: 1199,
    compareAtPrice: 1499,
    stock: 9,
    isCustomizable: false,
    tags: ['collage', 'family', 'wall decor'],
    imageUrl: 'https://images.unsplash.com/photo-1582582621959-48d27397dc69?auto=format&fit=crop&w=800&q=80',
  },
  {
    name: 'Engraved Anniversary Wooden Plaque',
    categoryName: 'Photo Frames',
    shortDescription: 'Laser-engraved beechwood plaque with couple names and wedding date.',
    description: 'Natural grain beechwood plaque etched with precision laser engraving. Comes with a matching wooden display stand.',
    pricingType: 'fixed',
    price: 649,
    stock: 12,
    isCustomizable: true,
    customizationFields: [
      { label: 'Couple Names', type: 'text', required: true, maxLength: 40 },
      { label: 'Anniversary / Wedding Date', type: 'text', required: true, maxLength: 30 },
    ],
    tags: ['engraved', 'anniversary', 'plaque'],
    imageUrl: 'https://images.unsplash.com/photo-1513519245088-0e12902e5a38?auto=format&fit=crop&w=800&q=80',
  },
  {
    name: '3D Resin & Floral Preservation Frame',
    categoryName: 'Photo Frames',
    shortDescription: 'Bespoke deep-shadow box preserving wedding garlands or keepsakes.',
    description: 'Custom handcrafted resin shadow box designed around your dried flowers, invitation card, or milestone keepsakes. Quoted based on frame dimensions.',
    pricingType: 'price_on_request',
    stock: 5,
    isCustomizable: true,
    customizationFields: [
      { label: 'Preferred Frame Size', type: 'select', required: true, options: ['8x10 inch', '12x12 inch', '12x16 inch'] },
      { label: 'Items to Preserve', type: 'textarea', required: true, maxLength: 200 },
    ],
    tags: ['resin', 'preservation', 'wedding', 'bespoke'],
    imageUrl: 'https://images.unsplash.com/photo-1513519245088-0e12902e5a38?auto=format&fit=crop&w=800&q=80',
  },

  // 11-15: Gift Hampers
  {
    name: 'Rose & Gold Celebration Hamper',
    categoryName: 'Gift Hampers',
    shortDescription: 'Curated box with scented soy candle, artisanal chocolates, and greeting card.',
    description: 'Our signature Gift & more hamper wrapped in satin ribbon. Includes a rose-vanilla soy candle, assorted gourmet chocolates, mini dried bouquet, and handwritten message card.',
    pricingType: 'fixed',
    price: 1299,
    compareAtPrice: 1599,
    stock: 15,
    isCustomizable: true,
    customizationFields: [
      { label: 'Card Message', type: 'textarea', required: false, maxLength: 180 },
    ],
    tags: ['hamper', 'luxury', 'candle', 'chocolates'],
    isFeatured: true,
    imageUrl: 'https://images.unsplash.com/photo-1549465220-1a8b9238cd48?auto=format&fit=crop&w=800&q=80',
  },
  {
    name: 'Coffee Lover’s Morning Gift Box',
    categoryName: 'Gift Hampers',
    shortDescription: 'Personalized ceramic mug, roasted coffee sachets, and almond cookies.',
    description: 'Thoughtfully assembled for coffee enthusiasts. Features a custom-named mug, artisan coffee blend, and crisp almond biscotti in a rigid keepsake box.',
    pricingType: 'fixed',
    price: 999,
    compareAtPrice: 1199,
    stock: 11,
    isCustomizable: true,
    customizationFields: [
      { label: 'Name on Mug', type: 'text', required: true, maxLength: 30 },
    ],
    tags: ['coffee', 'hamper', 'mug'],
    imageUrl: 'https://images.unsplash.com/photo-1512909006721-3d6018887383?auto=format&fit=crop&w=800&q=80',
  },
  {
    name: 'Spa & Serenity Self-Care Hamper',
    categoryName: 'Gift Hampers',
    shortDescription: 'Lavender bath salts, soy candle, facial roller, and soft cotton towel.',
    description: 'Designed to bring calm and relaxation at home. Packed in a reusable woven basket with a personalized gift tag.',
    pricingType: 'fixed',
    price: 1499,
    stock: 8,
    isCustomizable: true,
    customizationFields: [
      { label: 'Recipient Name on Tag', type: 'text', required: false, maxLength: 35 },
    ],
    tags: ['spa', 'self-care', 'wellness', 'hamper'],
    imageUrl: 'https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=800&q=80',
  },
  {
    name: 'Sweet Treats Chocolate Bouquet Box',
    categoryName: 'Gift Hampers',
    shortDescription: 'Assorted Ferrero & Dairy Milk arrangement with ribbon & fairy lights.',
    description: 'A crowd-favorite celebration box layered with premium chocolates, warm LED fairy lights, and a custom topper.',
    pricingType: 'fixed',
    price: 899,
    compareAtPrice: 1099,
    stock: 20,
    isCustomizable: true,
    customizationFields: [
      { label: 'Topper Text (e.g., Happy Birthday)', type: 'text', required: true, maxLength: 30 },
    ],
    tags: ['chocolates', 'bouquet', 'birthday'],
    isFeatured: true,
    imageUrl: 'https://images.unsplash.com/photo-1549465220-1a8b9238cd48?auto=format&fit=crop&w=800&q=80',
  },
  {
    name: 'Bespoke Wedding Trousseau Hamper',
    categoryName: 'Gift Hampers',
    shortDescription: 'Custom-packed wedding & festive hampers tailored to your guest list.',
    description: 'Made to order for weddings, engagements, and festive family gifting in Ranoli & Sikar. Pricing depends on contents and quantity.',
    pricingType: 'price_on_request',
    stock: 10,
    isCustomizable: true,
    customizationFields: [
      { label: 'Estimated Quantity', type: 'text', required: true, maxLength: 30 },
      { label: 'Preferred Items & Theme', type: 'textarea', required: true, maxLength: 250 },
    ],
    tags: ['wedding', 'trousseau', 'bulk', 'hamper'],
    imageUrl: 'https://images.unsplash.com/photo-1549465220-1a8b9238cd48?auto=format&fit=crop&w=800&q=80',
  },

  // 16-20: Birthday & Anniversary
  {
    name: 'Explosion Memory Scrapbook Box',
    categoryName: 'Birthday & Anniversary',
    shortDescription: 'Multi-layer handmade surprise box holding 16–20 photos and notes.',
    description: 'When the lid lifts, the sides cascade open to reveal layers of photographs, heartfelt messages, and a hidden center gift pocket.',
    pricingType: 'fixed',
    price: 949,
    compareAtPrice: 1199,
    stock: 4,
    isCustomizable: true,
    customizationFields: [
      { label: 'Occasion', type: 'select', required: true, options: ['Birthday', 'Anniversary', 'Friendship', 'Other'] },
      { label: 'Center Message', type: 'textarea', required: true, maxLength: 150 },
    ],
    tags: ['explosion box', 'handmade', 'birthday', 'anniversary'],
    isFeatured: true,
    imageUrl: 'https://images.unsplash.com/photo-1513885535751-8b9238bd345a?auto=format&fit=crop&w=800&q=80',
  },
  {
    name: 'Golden Forever Rose in Glass Dome',
    categoryName: 'Birthday & Anniversary',
    shortDescription: 'Preserved-look golden rose inside a crystal glass dome with warm fairy lights.',
    description: 'An enduring symbol of affection. Battery-operated warm LEDs illuminate the rose on a dark wood base.',
    pricingType: 'fixed',
    price: 749,
    compareAtPrice: 899,
    stock: 17,
    isCustomizable: false,
    tags: ['rose', 'glass dome', 'anniversary', 'romantic'],
    imageUrl: 'https://images.unsplash.com/photo-1518895949257-7621c3c786d7?auto=format&fit=crop&w=800&q=80',
  },
  {
    name: 'Birthday Crown & Sash Celebration Kit',
    categoryName: 'Birthday & Anniversary',
    shortDescription: 'Satin birthday sash, pearl-accent tiara, and golden cake topper.',
    description: 'Everything needed to make the birthday star shine in photos. Available in Dusty Rose and Champagne Gold.',
    pricingType: 'fixed',
    price: 399,
    stock: 30,
    isCustomizable: false,
    tags: ['birthday', 'sash', 'party'],
    imageUrl: 'https://images.unsplash.com/photo-1530103862676-de8c9debad1d?auto=format&fit=crop&w=800&q=80',
  },
  {
    name: 'Personalized Couple Passport & Tag Set',
    categoryName: 'Birthday & Anniversary',
    shortDescription: 'Faux-leather travel organizer set with metallic nameplates and charms.',
    description: 'A thoughtful honeymoon or anniversary gift. Includes two passport covers and two luggage tags in coordinating tones.',
    pricingType: 'fixed',
    price: 849,
    stock: 13,
    isCustomizable: true,
    customizationFields: [
      { label: 'Name 1', type: 'text', required: true, maxLength: 20 },
      { label: 'Name 2', type: 'text', required: true, maxLength: 20 },
    ],
    tags: ['travel', 'couple', 'honeymoon', 'passport'],
    imageUrl: 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=800&q=80',
  },
  {
    name: '100 Reasons Why I Love You Jar',
    categoryName: 'Birthday & Anniversary',
    shortDescription: 'Glass keepsake jar filled with 100 rolled parchment notes & twine.',
    description: 'Pre-filled with warm, thoughtful prompts or customized with your own personal notes.',
    pricingType: 'fixed',
    price: 499,
    stock: 19,
    isCustomizable: true,
    customizationFields: [
      { label: 'Label Name on Jar', type: 'text', required: true, maxLength: 30 },
    ],
    tags: ['jar', 'love', 'anniversary'],
    imageUrl: 'https://images.unsplash.com/photo-1513885535751-8b9238bd345a?auto=format&fit=crop&w=800&q=80',
  },

  // 21-25: Home Decor & Lamps
  {
    name: '3D Moon Night Lamp with Wooden Stand',
    categoryName: 'Home Decor & Lamps',
    shortDescription: '15cm touch-controlled 3D lunar lamp with warm & cool light modes.',
    description: 'Crafted with realistic lunar craters and USB rechargeable battery. Includes a solid pinewood cradle.',
    pricingType: 'fixed',
    price: 699,
    compareAtPrice: 899,
    stock: 21,
    isCustomizable: false,
    tags: ['moon lamp', 'night light', 'decor'],
    isFeatured: true,
    imageUrl: 'https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=800&q=80',
  },
  {
    name: 'Scented Soy Wax Jar Candle (Vanilla Rose)',
    categoryName: 'Home Decor & Lamps',
    shortDescription: 'Hand-poured 180g soy candle in frosted amber glass with wooden lid.',
    description: 'Clean-burning natural soy wax infused with calming vanilla and damask rose notes. 35+ hours burn time.',
    pricingType: 'fixed',
    price: 399,
    stock: 26,
    isCustomizable: false,
    tags: ['candle', 'soy', 'fragrance', 'home'],
    imageUrl: 'https://images.unsplash.com/photo-1602874801007-bd458bb1b8b6?auto=format&fit=crop&w=800&q=80',
  },
  {
    name: 'Crystal Ball Galaxy LED Lamp',
    categoryName: 'Home Decor & Lamps',
    shortDescription: '3D laser-etched K9 crystal sphere on a warm glowing beechwood base.',
    description: 'Projects a gentle warm amber glow across bedside tables and study desks. USB powered.',
    pricingType: 'fixed',
    price: 549,
    compareAtPrice: 699,
    stock: 3,
    isCustomizable: false,
    tags: ['crystal', 'lamp', 'desk'],
    imageUrl: 'https://images.unsplash.com/photo-1513506003901-1e6a229e2d15?auto=format&fit=crop&w=800&q=80',
  },
  {
    name: 'Minimalist Ceramic Flower Vase',
    categoryName: 'Home Decor & Lamps',
    shortDescription: 'Matte cream stoneware vase for dried pampas or fresh stems.',
    description: 'Sculptural matte ceramic silhouette that elevates living room consoles, dining tables, and office desks.',
    pricingType: 'fixed',
    price: 649,
    stock: 15,
    isCustomizable: false,
    tags: ['vase', 'ceramic', 'decor'],
    imageUrl: 'https://images.unsplash.com/photo-1578500494198-246f612d3b3d?auto=format&fit=crop&w=800&q=80',
  },
  {
    name: 'Custom Neon Name Wall Sign',
    categoryName: 'Home Decor & Lamps',
    shortDescription: 'Bespoke LED neon acrylic wall sign crafted to your name or phrase.',
    description: 'Safe, energy-efficient LED neon mounted on clear cut-to-shape acrylic. Ideal for bedrooms, weddings, and shop backdrops.',
    pricingType: 'price_on_request',
    stock: 5,
    isCustomizable: true,
    customizationFields: [
      { label: 'Name / Text for Sign', type: 'text', required: true, maxLength: 25 },
      { label: 'Color', type: 'select', required: true, options: ['Warm White', 'Dusty Pink', 'Soft Gold'] },
    ],
    tags: ['neon', 'wall sign', 'custom'],
    imageUrl: 'https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=800&q=80',
  },

  // 26-30: Custom Keepsakes
  {
    name: 'Personalized Sequins Magic Cushion',
    categoryName: 'Custom Keepsakes',
    shortDescription: '16x16 inch reversible sequin cushion with custom photo print.',
    description: 'Swipe the sequins to reveal your printed photograph beneath. Includes soft microfiber filler.',
    pricingType: 'fixed',
    price: 499,
    compareAtPrice: 649,
    stock: 20,
    isCustomizable: true,
    customizationFields: [
      { label: 'Sequin Color', type: 'select', required: true, options: ['Rose Gold', 'Gold', 'Silver'] },
      { label: 'Short Text on Cushion', type: 'text', required: false, maxLength: 40 },
    ],
    tags: ['cushion', 'pillow', 'photo'],
    imageUrl: 'https://images.unsplash.com/photo-1584100936595-c0654b55a2e2?auto=format&fit=crop&w=800&q=80',
  },
  {
    name: 'Engraved Vegan Leather Men’s Wallet',
    categoryName: 'Custom Keepsakes',
    shortDescription: 'Slim bi-fold wallet with custom metallic nameplate & charm.',
    description: 'Crafted from durable textured vegan leather with 6 card slots and 2 currency compartments, presented in a gift box.',
    pricingType: 'fixed',
    price: 549,
    stock: 16,
    isCustomizable: true,
    customizationFields: [
      { label: 'Name on Wallet', type: 'text', required: true, maxLength: 20 },
    ],
    tags: ['wallet', 'men', 'engraved'],
    imageUrl: 'https://images.unsplash.com/photo-1627123424574-724758594e93?auto=format&fit=crop&w=800&q=80',
  },
  {
    name: 'Custom Engraved Wooden Keychain',
    categoryName: 'Custom Keepsakes',
    shortDescription: 'Compact walnut-finish keychain engraved with name, date, or phone.',
    description: 'Lightweight everyday keepsake with sturdy brass-toned ring and crisp laser engraving on both sides.',
    pricingType: 'fixed',
    price: 249,
    stock: 45,
    isCustomizable: true,
    customizationFields: [
      { label: 'Text to Engrave', type: 'text', required: true, maxLength: 25 },
    ],
    tags: ['keychain', 'wooden', 'affordable'],
    imageUrl: 'https://images.unsplash.com/photo-1607344645866-009c320b63e0?auto=format&fit=crop&w=800&q=80',
  },
  {
    name: 'Personalized Pen & Diary Executive Set',
    categoryName: 'Custom Keepsakes',
    shortDescription: 'Hardbound A5 notebook & metal pen engraved with recipient’s name.',
    description: 'Ideal for teachers, graduates, and corporate milestones. Includes 192 ruled ivory pages and smooth-ink rollerball pen.',
    pricingType: 'fixed',
    price: 699,
    compareAtPrice: 849,
    stock: 19,
    isCustomizable: true,
    customizationFields: [
      { label: 'Name on Diary & Pen', type: 'text', required: true, maxLength: 30 },
    ],
    tags: ['diary', 'pen', 'corporate', 'teacher'],
    imageUrl: 'https://images.unsplash.com/photo-1544816155-12df9643f363?auto=format&fit=crop&w=800&q=80',
  },
  {
    name: 'Custom Bulk Corporate Gift Box',
    categoryName: 'Custom Keepsakes',
    shortDescription: 'Logo-branded mugs, diaries, bottles, and hampers for teams & events.',
    description: 'Tailored corporate and institutional gifting packages with custom logo printing. Minimum order 10 sets; quote provided within 24 hours.',
    pricingType: 'price_on_request',
    stock: 50,
    isCustomizable: true,
    customizationFields: [
      { label: 'Company / Event Name', type: 'text', required: true, maxLength: 50 },
      { label: 'Quantity Needed', type: 'text', required: true, maxLength: 20 },
    ],
    tags: ['corporate', 'bulk', 'logo'],
    imageUrl: 'https://images.unsplash.com/photo-1549465220-1a8b9238cd48?auto=format&fit=crop&w=800&q=80',
  },
];

async function seedCatalog(): Promise<void> {
  const hasForceFlag = process.argv.includes('--force-demo');
  if (env.NODE_ENV === 'production' && !hasForceFlag) {
    console.error(
      '❌ Refusing to run demo catalog seed in production. Pass --force-demo only if intentional.'
    );
    process.exit(1);
  }

  console.log('ℹ️ Seeding DEMO/SAMPLE catalog data (never overwrites existing categories or products)...');
  await connectDB();

  const categoryMap = new Map<string, string>();

  for (const cat of CATEGORIES) {
    const slug = slugify(cat.name);
    const doc = await Category.findOneAndUpdate(
      { slug },
      {
        $setOnInsert: {
          name: cat.name,
          slug,
          description: cat.description,
          displayOrder: cat.displayOrder,
          isActive: true,
          image: {
            url: cat.imageUrl,
            publicId: `seed/category-${slug}`,
          },
        },
      },
      { upsert: true, new: true }
    );
    categoryMap.set(cat.name, doc._id.toString());
  }

  let createdCount = 0;
  for (const item of PRODUCTS) {
    const slug = slugify(item.name);
    const categoryId = categoryMap.get(item.categoryName);
    if (!categoryId) {
      throw new Error(`Missing category for ${item.name}`);
    }

    const existing = await Product.findOne({ slug });
    if (!existing) {
      await Product.create({
        name: item.name,
        slug,
        shortDescription: item.shortDescription,
        description: item.description,
        category: categoryId,
        images: [
          {
            url: item.imageUrl,
            publicId: `seed/product-${slug}`,
            alt: item.name,
          },
        ],
        pricingType: item.pricingType,
        price: item.price,
        compareAtPrice: item.compareAtPrice,
        stock: item.stock,
        isCustomizable: item.isCustomizable,
        customizationFields: item.customizationFields ?? [],
        tags: item.tags,
        isFeatured: Boolean(item.isFeatured),
        isActive: true,
      });
      createdCount += 1;
    }
  }

  const totalProducts = await Product.countDocuments();
  console.log(`✅ Catalog seed complete. Newly created: ${createdCount}. Total products in DB: ${totalProducts}`);
  await disconnectDB();
}

seedCatalog().catch(async (err) => {
  console.error('❌ Catalog seed failed:', err);
  await disconnectDB();
  process.exit(1);
});
