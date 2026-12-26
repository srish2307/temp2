/* Run after changing menu.json:   node update-menu.mjs
   Copies the menu and prices into the pages, menu-data.js, llms.txt and sitemap.xml,
   so Google, ChatGPT and other crawlers that do not run JavaScript see the current ones. */
import { readFileSync, writeFileSync } from 'node:fs';

const SITE = 'https://franbellabakehouse.com/';
const menu = JSON.parse(readFileSync('menu.json', 'utf8'));
const today = new Date().toLocaleDateString('en-CA');
const isBrownie = p => p.category.startsWith('brownie');
const isAssorted = p => p.category === 'assorted-boxes';
const kind = p => isAssorted(p) ? 'assorted box' : isBrownie(p) ? 'brownie' : 'cookie';
const shortName = p => isAssorted(p) ? p.name : p.name.replace(/\s+(Cookie|Brownie)$/i, '');
const groups = [
  ['Eggless cookies', menu.products.filter(p => !isBrownie(p) && !isAssorted(p))],
  ['Eggless brownies', menu.products.filter(isBrownie)],
  ['Assorted boxes', menu.products.filter(isAssorted)]
];

function between(file, name, content) {
  const html = readFileSync(file, 'utf8'), start = `<!-- ${name}:start -->`, end = `<!-- ${name}:end -->`;
  const a = html.indexOf(start), b = html.indexOf(end);
  if (a < 0 || b < a) throw new Error(`${file} is missing its ${name} markers`);
  writeFileSync(file, html.slice(0, a + start.length) + content + html.slice(b));
}

const cards = products => products.map(p => `
          <article class="product"><img src="${p.image}" alt="Eggless ${shortName(p)}${isAssorted(p) ? '' : ' ' + kind(p)}" loading="lazy" width="640" height="640"><p class="kind">${kind(p)}</p><h3>${shortName(p)}</h3><p class="price">Rs ${p.pricePerPiece} per ${isAssorted(p) ? 'box' : 'piece'}</p><p class="about">${p.description}</p></article>`).join('') + '\n        ';
between('index.html', 'menu', cards(menu.products.filter(p => p.bestseller)));
between('menu-order.html', 'menu', cards(menu.products));

const schema = {
  '@context': 'https://schema.org', '@type': 'Menu', '@id': SITE + 'menu-order.html#menu', name: 'Franbella Bakehouse menu', url: SITE + 'menu-order.html', inLanguage: 'en-IN',
  hasMenuSection: groups.map(([name, products]) => ({
    '@type': 'MenuSection', name,
    hasMenuItem: products.map(p => ({
      '@type': 'MenuItem', name: p.name, description: p.description, image: SITE + p.image, suitableForDiet: 'https://schema.org/VegetarianDiet',
      offers: { '@type': 'Offer', price: p.pricePerPiece, priceCurrency: 'INR', description: isAssorted(p) ? 'Price per box' : 'Price per piece' }
    }))
  }))
};
between('menu-order.html', 'menu-schema', `<script type="application/ld+json">${JSON.stringify(schema)}</script>`);

writeFileSync('menu-data.js', `/* Made by update-menu.mjs from menu.json. Used if menu.json cannot be loaded. */\nwindow.FRANBELLA_MENU_DATA = ${JSON.stringify(menu, null, 2)};\n`);

writeFileSync('llms.txt', `# Franbella Bakehouse

> Home bakery making 100% eggless cookies, brownies and gift boxes, baked fresh to order and delivered across Noida and Delhi, India.

## Key facts
- Everything is 100% eggless.
- Areas served: Noida and Delhi.
- Orders need at least 24 hours' notice. Gifting and customised orders need 5 to 7 days.
- Box sizes: cookies and brownies come in boxes of 4 or 6. Cookies and brownies are packed in separate boxes.
- Delivery is Rs ${menu.deliveryCharge} within 5 km. Beyond that, the charge depends on the distance from the bakery and is confirmed on WhatsApp before payment. Self pickup is free.
- Payment: UPI. An order is confirmed after full payment and a confirmation message.
- To order: choose bakes at ${SITE}menu-order.html and send the order on WhatsApp, +91 8826105137.
- Email: hello@franbellabakehouse.com
- Instagram: https://www.instagram.com/franbellabakehouse/
- Also on the Ownly app (phones only): https://ownly.food/app/brand/BR535889

${groups.map(([name, products]) => `## ${name}\n${products.map(p => `- ${p.name}: ${p.description} Rs ${p.pricePerPiece} per ${isAssorted(p) ? 'box' : 'piece'}.`).join('\n')}`).join('\n\n')}

## Pages
- [Home](${SITE}): story, best sellers, gifting, reviews and questions
- [Menu and ordering](${SITE}menu-order.html): full menu, prices and checkout
`);

writeFileSync('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[SITE, SITE + 'menu-order.html'].map(url => `  <url><loc>${url}</loc><lastmod>${today}</lastmod></url>`).join('\n')}
</urlset>
`);
console.log(`Updated ${menu.products.length} products everywhere.`);
