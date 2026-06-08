const readline = require('readline');
const fs = require('fs');
const path = require('path');

const catalog = require('./catalog.json');
const REGIONS = ['СПБ', 'МСК', 'КРД'];
const DISCOUNT = 0.05;

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

function ask(question) {
  return new Promise(resolve => rl.question(question, resolve));
}

function clearScreen() {
  process.stdout.write('\x1Bc');
}

function printDivider() {
  console.log('─'.repeat(60));
}

function formatPrice(price) {
  return price.toLocaleString('ru-RU') + ' ₽';
}

function getCheapestInCategory(category, region) {
  return catalog
    .filter(item => item.category === category)
    .sort((a, b) => a.prices[region] - b.prices[region])[0];
}

async function selectRegion() {
  console.log('\nДоступные регионы:');
  REGIONS.forEach((r, i) => console.log(`  ${i + 1}. ${r}`));
  printDivider();

  while (true) {
    const input = (await ask('Выберите регион (1-' + REGIONS.length + '): ')).trim();
    const index = parseInt(input) - 1;
    if (index >= 0 && index < REGIONS.length) return REGIONS[index];
    console.log('Некорректный ввод. Введите число от 1 до ' + REGIONS.length);
  }
}

async function selectProduct(region) {
  const categories = [...new Set(catalog.map(i => i.category))];

  console.log('\nКатегории товаров:');
  categories.forEach((c, i) => console.log(`  ${i + 1}. ${c}`));
  printDivider();

  let selectedCategory;
  while (true) {
    const input = (await ask('Выберите категорию (1-' + categories.length + '): ')).trim();
    const index = parseInt(input) - 1;
    if (index >= 0 && index < categories.length) {
      selectedCategory = categories[index];
      break;
    }
    console.log('Некорректный ввод. Введите число от 1 до ' + categories.length);
  }

  const items = catalog.filter(i => i.category === selectedCategory);
  console.log(`\nТовары в категории "${selectedCategory}" для региона ${region}:`);
  items.forEach((item, i) => {
    console.log(`  ${i + 1}. ${item.name} — ${formatPrice(item.prices[region])}`);
  });
  printDivider();

  while (true) {
    const input = (await ask('Выберите товар (1-' + items.length + '): ')).trim();
    const index = parseInt(input) - 1;
    if (index >= 0 && index < items.length) return items[index];
    console.log('Некорректный ввод. Введите число от 1 до ' + items.length);
  }
}

async function askQuantity() {
  while (true) {
    const input = (await ask('Количество единиц: ')).trim();
    const qty = parseInt(input);
    if (qty > 0 && Number.isInteger(qty)) return qty;
    console.log('Введите целое положительное число.');
  }
}

function showOrder(product, region, quantity, priceOverride = null, label = null) {
  const unitPrice = priceOverride !== null ? priceOverride : product.prices[region];
  const total = unitPrice * quantity;
  printDivider();
  if (label) console.log(label);
  console.log(`Товар:    ${product.name}`);
  console.log(`Регион:   ${region}`);
  console.log(`Цена:     ${formatPrice(unitPrice)} / ед.`);
  console.log(`Кол-во:   ${quantity} ед.`);
  console.log(`Итого:    ${formatPrice(total)}`);
  printDivider();
  return { unitPrice, total };
}

function saveOrder(product, region, quantity, unitPrice, total) {
  const order = {
    id: Date.now(),
    createdAt: new Date().toISOString(),
    region,
    product: {
      id: product.id,
      name: product.name,
      category: product.category,
    },
    quantity,
    unitPrice,
    total,
  };

  const filename = `order_${order.id}.json`;
  const filepath = path.join(__dirname, filename);
  fs.writeFileSync(filepath, JSON.stringify(order, null, 2), 'utf8');
  return filepath;
}

async function retentionFlow(product, region, quantity) {
  const cheapest = getCheapestInCategory(product.category, region);
  const isCheapest = cheapest.id === product.id;

  let offerProduct, offerPrice, offerLabel;

  if (isCheapest) {
    offerProduct = product;
    offerPrice = parseFloat((product.prices[region] * (1 - DISCOUNT)).toFixed(2));
    offerLabel = `💡 Это уже самый выгодный товар в категории.\n   Мы готовы предложить скидку ${DISCOUNT * 100}%:`;
  } else {
    offerProduct = cheapest;
    offerPrice = cheapest.prices[region];
    offerLabel = `💡 Есть более выгодный вариант в категории "${product.category}":`;
  }

  const { unitPrice, total } = showOrder(offerProduct, region, quantity, offerPrice, offerLabel);

  const confirm = (await ask('Оформляем заявку с новым предложением? (y/n): ')).trim().toLowerCase();
  if (confirm === 'y') {
    const filepath = saveOrder(offerProduct, region, quantity, unitPrice, total);
    console.log(`\n✅ Заявка оформлена: ${filepath}`);
  } else {
    console.log('\nЗаявка не оформлена. До свидания!');
  }
}

async function main() {
  clearScreen();
  console.log('╔════════════════════════════════════════════════════════╗');
  console.log('║     Заявка на строительные материалы                   ║');
  console.log('╚════════════════════════════════════════════════════════╝');

  const region = await selectRegion();
  const product = await selectProduct(region);
  const quantity = await askQuantity();

  const { unitPrice, total } = showOrder(product, region, quantity);

  const confirm = (await ask('Оформляем заявку? (y/n): ')).trim().toLowerCase();

  if (confirm === 'y') {
    const filepath = saveOrder(product, region, quantity, unitPrice, total);
    console.log(`\n✅ Заявка оформлена: ${filepath}`);
  } else {
    await retentionFlow(product, region, quantity);
  }

  rl.close();
}

main().catch(err => {
  console.error('Ошибка:', err.message);
  rl.close();
  process.exit(1);
});
