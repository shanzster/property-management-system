/**
 * Brand kit per home: wordmark, palette, type, voice, photo library, copy
 * snippets, listing links, and the floor-by-floor room list.
 *
 * Altitude 22 is the real kit (2026-11-27): logo suite, fonts, palette and
 * illustrations copied from 01_Altitude22/01_BRAND_ASSET into
 * public/brand/a22 (see `assets`). Samaya is starter content until its kit
 * exists.
 */

const A22 = '/brand/a22';
const LOGO_COLORS = [
  { id: 'black', label: 'Black', hex: '#141814' },
  { id: 'ivory', label: 'Ivory', hex: '#E4DFD6' },
  { id: 'maroon', label: 'Maroon', hex: '#3C1518' },
  { id: 'orange', label: 'Orange', hex: '#9D642D' },
  { id: 'green', label: 'Green', hex: '#444529' },
  { id: 'light-green', label: 'Light green', hex: '#8A8F5A' },
  { id: 'blue', label: 'Blue', hex: '#5C757B' },
];

const unsplash = (id, w = 900) => `https://images.unsplash.com/${id}?w=${w}&q=80`;

export const BRANDS = {
  a22: {
    id: 'a22',
    tagline: 'Nineteen beds. One mountain.',
    descriptor: 'A three-floor lodge eight minutes from Sunday River, built for the whole group.',
    mark: { text: 'Altitude 22', short: 'A22', font: 'Higed', weight: 400, tracking: '0', glyph: 'peak' },
    palette: [
      { name: 'Ink', hex: '#141814', use: 'Primary dark. Logos on light, text' },
      { name: 'Maroon', hex: '#3C1518', use: 'Rich dark accent' },
      { name: 'Olive', hex: '#444529', use: 'Outdoors, deep accents' },
      { name: 'Copper', hex: '#9D642D', use: 'Warm accent, buttons' },
      { name: 'Slate', hex: '#5C757B', use: 'Cool accent' },
      { name: 'Bone', hex: '#E4DFD6', use: 'Canvas, logos on dark' },
    ],
    type: [
      { role: 'Heading font', family: 'Higed', sample: 'Altitude 22', note: 'Regular, letter spacing 0. Headlines and the logo suite. Never fake-bold it.' },
      { role: 'Body font', family: 'Antic', sample: 'Ski in, cook together, sleep nineteen.', note: 'Regular, letter spacing 0. Body copy, captions, cards.' },
    ],
    assets: {
      guide: `${A22}/guide/quick-brand-guide.png`,
      guidelines: `${A22}/guide/brand-guidelines.pdf`,
      source: '01_Altitude22/01_BRAND_ASSET',
      colors: LOGO_COLORS,
      logos: [
        { id: 'primary', label: 'Primary logo', use: 'Website header, large print collateral', ratio: 860 / 340 },
        { id: 'secondary', label: 'Secondary logo', use: 'Business cards, invoices, print, website footers', ratio: 650 / 470 },
        { id: 'submark', label: 'Submark', use: 'Favicons, stickers, profile pictures', ratio: 510 / 500 },
        { id: 'wordmark', label: 'Wordmark', use: 'One-line lockup for tight spaces', ratio: 2 },
        { id: 'mtn', label: 'Mountain version', use: 'Merch, seasonal, when the place needs to show', ratio: 1010 / 540 },
        { id: 'ski22', label: 'Ski 22 version', use: 'Winter campaigns, ski content', ratio: 950 / 870 },
      ],
      logoFile: (id, color, ext = 'svg') => `${A22}/logos/${id}-${color}.${ext}`,
      fonts: [
        { family: 'Higed', role: 'Heading', files: [`${A22}/fonts/Higed.woff`, `${A22}/fonts/Higed.ttf`, `${A22}/fonts/Higed.otf`], note: 'Install the .otf or .ttf on your machine; the .woff is for the web.' },
        { family: 'Antic', role: 'Body', files: [`${A22}/fonts/Antic-Regular.ttf`, `${A22}/fonts/OFL.txt`], note: 'Open Font License (Google Fonts).' },
      ],
      people: ['Ringleader', 'Trailblazer', 'Sleepyhead', 'Soaker', 'Headliner', 'Card Shark', 'Chef', 'Napper', 'Overpacker', 'Sentimental'].map((label) => ({ id: label.toLowerCase().replace(/\s+/g, ''), label, file: `${A22}/illustrations/people/${label.toLowerCase().replace(/\s+/g, '')}.svg` })),
      objects: [
        { id: 'cards', label: 'Cards' }, { id: 'drink', label: 'Drink' }, { id: 'mic', label: 'Mic' }, { id: 'nature', label: 'Nature' },
        { id: 'popcorn', label: 'Popcorn' }, { id: 'skis', label: 'Skis' }, { id: 'smore', label: "S'more" },
      ],
      objectFile: (id, color) => `${A22}/illustrations/objects/${id}-${color}.svg`,
      addons: [
        { id: 'feed-the-nineteen', label: 'Feed The Nineteen' }, { id: 'let-the-mess-begone', label: 'Let The Mess Begone' },
        { id: 'ski-version-of-you', label: 'Ski Version Of You' }, { id: 'the-full-fridge', label: 'The Full Fridge' }, { id: 'the-lift-to-the-lifts', label: 'The Lift To The Lifts' },
      ].map((a) => ({ ...a, file: `${A22}/illustrations/addons/${a.id}.svg` })),
    },
    voice: {
      rules: ['Plain and specific: say "19 beds, 7 bedrooms", not "spacious".', 'Warm, never gushing. One exclamation mark per month, maximum.', 'Lead with the group: reunions, ski trips, big tables.', 'Name the mountain. Sunday River is the reason people come.'],
      do: ['lodge', 'the whole crew', 'bunk room', 'after the slopes', 'big table', 'Sunday River'],
      dont: ['luxury', 'nestled', 'oasis', 'stunning', 'boasts', 'chalet'],
    },
    hashtags: ['#altitude22', '#sundayriver', '#bethelmaine', '#skihouse', '#groupgetaway', '#mainecabin', '#nirvanastays'],
    copy: {
      title: 'Altitude 22 · 7BR lodge sleeps 19 · 8 min to Sunday River',
      description: 'Three floors, seven bedrooms and a bunk room that sleeps eight, so the whole group stays under one roof. Cook in a kitchen built for twenty, warm up by the wood stove, soak in the hot tub after the slopes. Ski storage, six-car plowed driveway, Sunday River in eight minutes.',
      captions: [
        'Nineteen beds. One kitchen. Zero arguments about who gets the couch.',
        'First tracks at Sunday River, then back to the lodge for the big breakfast. This is the winter plan.',
        'The bunk room sleeps eight. The hot tub seats six. The deck fits everyone.',
      ],
    },
    photos: [
      { src: `${A22}/photos/exterior-twilight.jpg`, caption: 'The lodge at twilight', use: 'Hero, cover' },
      { src: `${A22}/photos/exterior-day.jpg`, caption: 'Exterior, daytime', use: 'Listing cover, ads' },
      { src: `${A22}/photos/living.jpg`, caption: 'Main level living area', use: 'Reels cover, Pinterest' },
      { src: `${A22}/photos/kitchen.jpg`, caption: 'Kitchen, stocked', use: 'Group-trip posts, Feed The Nineteen add-on' },
      { src: `${A22}/photos/dining.jpg`, caption: 'Main level dining', use: 'Big table content' },
      { src: `${A22}/photos/deck.jpg`, caption: 'Main level deck', use: 'Winter and view content' },
      { src: `${A22}/photos/bedroom.jpg`, caption: 'Upstairs bed and bath 1', use: 'Listing gallery' },
      { src: `${A22}/photos/bunkroom.jpg`, caption: 'Downstairs bunk room', use: 'The signature shot' },
      { src: `${A22}/photos/pool.jpg`, caption: 'Heated pool', use: 'Summer content (Memorial Day to Labor Day)' },
      { src: `${A22}/photos/sauna.jpg`, caption: 'Barrel sauna and hot tub', use: 'After-the-slopes content' },
    ],
    floorplan: { src: '/floorplans/altitude-22.html', note: 'Interactive. Click a room for its size, spread the floors, toggle the roof.' },
    floors: [
      { n: 3, title: 'Floor 3', rooms: ['Primary bedroom', 'Bedroom', 'Bedroom', 'Full bath ×3', 'Hall, open to the foyer below'] },
      { n: 2, title: 'Floor 2', rooms: ['Kitchen', 'Dining area', 'Living room', 'Foyer', 'Bedroom + walk-in', 'Full bath', 'Half bath', 'Porch'] },
      { n: 1, title: 'Floor 1', rooms: ['Recreation room', 'Bedroom', 'Room (bunk room)', 'Full bath', 'Utility'] },
    ],
  },
  samaya: {
    id: 'samaya',
    tagline: 'Red rock. Slow mornings.',
    descriptor: 'A main house and casita under the Sedona cliffs, for two families or one big one.',
    mark: { text: 'Samaya', short: 'SAM', font: 'Cormorant Garamond', weight: 500, tracking: '0.04em', glyph: 'sun' },
    palette: [
      { name: 'Terracotta', hex: '#B5563A', use: 'Accent' },
      { name: 'Sand', hex: '#E8DCC8', use: 'Canvas' },
      { name: 'Sage', hex: '#8A9A7B', use: 'Secondary' },
      { name: 'Night', hex: '#2B2A33', use: 'Text, dark surfaces' },
      { name: 'Cream', hex: '#F6F1E8', use: 'Cards' },
    ],
    type: [
      { role: 'Display and wordmark', family: 'Cormorant Garamond', sample: 'Samaya', note: 'Medium 500, wide tracking, always lowercase in captions.' },
      { role: 'Captions and body', family: 'Poppins', sample: 'Two families, one view.', note: 'Regular 400.' },
    ],
    voice: {
      rules: ['Calm and unhurried. Short sentences.', 'Sell the view and the light, then the beds.', 'Two families is the use case: casita plus main house.', 'Dark Sky community: stars are content.'],
      do: ['casita', 'red rock', 'the deck', 'golden hour', 'two families', 'stargazing'],
      dont: ['luxury', 'vortex', 'spiritual', 'majestic', 'nestled'],
    },
    hashtags: ['#samayasedona', '#sedona', '#redrock', '#familytrip', '#casita', '#darksky', '#nirvanastays'],
    copy: {
      title: 'Samaya · Main house + casita sleeps 12 · Red rock views',
      description: 'Five bedrooms across a main house and a private casita, a deck that faces the cliffs, a fire pit for the evenings and an EV charger for the drive up. Sleeps twelve. Two hours from Phoenix, forty-five minutes from Flagstaff.',
      captions: ['The casita has its own door, its own coffee, its own sunrise.', 'Golden hour hits the deck at 5:17 PM this week. Plan dinner around it.', 'Twelve beds, two kitchens, one view.'],
    },
    photos: [
      { src: unsplash('photo-1600607687939-ce8a6c25118c'), caption: 'Main house at golden hour', use: 'Hero' },
      { src: unsplash('photo-1600585154340-be6161a56a0c'), caption: 'Casita interior', use: 'Two-family posts' },
      { src: unsplash('photo-1600596542815-ffad4c1539a9'), caption: 'Deck, red rock behind', use: 'Reels cover' },
      { src: unsplash('photo-1502672260266-1c1ef2d93688'), caption: 'Fire pit at night', use: 'Stargazing content' },
    ],
    floorplan: null,
    floors: [
      { n: 2, title: 'Main house', rooms: ['Primary bedroom', 'Bedroom ×2', 'Kitchen', 'Living', 'Deck'] },
      { n: 1, title: 'Casita', rooms: ['Bedroom ×2', 'Kitchenette', 'Bath', 'Outdoor shower'] },
    ],
  },
};

export const BRAND_LIST = Object.values(BRANDS);
