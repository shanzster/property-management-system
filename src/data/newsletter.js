/**
 * Newsletter: the topic tags a digest can carry. The digests themselves live in Firestore
 * (src/data/newsletterStore.js); Claude finds the articles and writes the 30-second reads.
 */
export const TOPICS = {
  instagram: { label: 'Instagram', tone: 'pink' },
  tiktok: { label: 'TikTok', tone: 'ink' },
  pinterest: { label: 'Pinterest', tone: 'coral' },
  threads: { label: 'Threads', tone: 'green' },
  facebook: { label: 'Facebook', tone: 'blue' },
  seo: { label: 'SEO', tone: 'yellow' },
  direct: { label: 'Direct bookings', tone: 'yellow' },
  email: { label: 'Email', tone: 'blue' },
  ads: { label: 'Paid ads', tone: 'green' },
  pricing: { label: 'Pricing', tone: '' },
  brand: { label: 'Brand', tone: 'pink' },
  ugc: { label: 'UGC', tone: 'lilac' },
  other: { label: 'Other', tone: '' },
};
