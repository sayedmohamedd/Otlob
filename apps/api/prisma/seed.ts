/**
 * Seeds one restaurant: a tenant, one branch, twelve tables with QR codes, four
 * kitchen stations, and the Egyptian menu the prototype used. Idempotent: it
 * truncates first, so it can be run as often as needed in development.
 */
import { createHash } from 'node:crypto';
import { PrismaClient } from '../src/generated/prisma/index.js';

// `pnpm db:seed` runs this with tsx, which does not read .env the way the API
// does. Reading it here means the documented setup works with no exported vars.
try {
  process.loadEnvFile('.env');
} catch {
  // No .env file: the environment is expected to be complete already.
}

const prisma = new PrismaClient();
const hashToken = (token: string): string => createHash('sha256').update(token).digest('hex');

const TABLES = [
  { label: '1', seats: 4, zone: 'الصالة' },
  { label: '2', seats: 2, zone: 'الصالة' },
  { label: '3', seats: 2, zone: 'الصالة' },
  { label: '4', seats: 6, zone: 'الصالة' },
  { label: '5', seats: 4, zone: 'الصالة' },
  { label: '6', seats: 4, zone: 'الصالة' },
  { label: '7', seats: 4, zone: 'الصالة' },
  { label: '8', seats: 2, zone: 'الصالة' },
  { label: '9', seats: 4, zone: 'التراس' },
  { label: '10', seats: 6, zone: 'التراس' },
  { label: '11', seats: 2, zone: 'التراس' },
  { label: '12', seats: 4, zone: 'التراس' },
];

const STATIONS = [
  { key: 'grill', name: 'مشويات' },
  { key: 'fryer', name: 'مقلي' },
  { key: 'drinks', name: 'مشروبات' },
  { key: 'pastry', name: 'حلويات' },
];

interface GroupSeed {
  key: string;
  nameAr: string;
  nameEn: string;
  selectionType: 'SINGLE' | 'MULTI';
  minSelect: number;
  maxSelect: number;
  isRequired: boolean;
  options: { nameAr: string; nameEn: string; delta: number; isDefault?: boolean }[];
}

const GROUPS: GroupSeed[] = [
  {
    key: 'size',
    nameAr: 'الحجم',
    nameEn: 'Size',
    selectionType: 'SINGLE',
    minSelect: 1,
    maxSelect: 1,
    isRequired: true,
    options: [
      { nameAr: 'وسط', nameEn: 'Medium', delta: 0, isDefault: true },
      { nameAr: 'كبير', nameEn: 'Large', delta: 2500 },
    ],
  },
  {
    key: 'bread',
    nameAr: 'العيش',
    nameEn: 'Bread',
    selectionType: 'SINGLE',
    minSelect: 1,
    maxSelect: 1,
    isRequired: true,
    options: [
      { nameAr: 'عيش بلدي', nameEn: 'Baladi bread', delta: 0, isDefault: true },
      { nameAr: 'عيش فينو', nameEn: 'Fino bread', delta: 500 },
      { nameAr: 'بدون عيش', nameEn: 'No bread', delta: 0 },
    ],
  },
  {
    key: 'extras',
    nameAr: 'إضافات',
    nameEn: 'Extras',
    selectionType: 'MULTI',
    minSelect: 0,
    maxSelect: 3,
    isRequired: false,
    options: [
      { nameAr: 'جبنة', nameEn: 'Cheese', delta: 1500 },
      { nameAr: 'بطاطس جوه', nameEn: 'Fries inside', delta: 1000 },
      { nameAr: 'صوص حار', nameEn: 'Hot sauce', delta: 500 },
      { nameAr: 'مخلل زيادة', nameEn: 'Extra pickles', delta: 500 },
    ],
  },
  {
    key: 'without',
    nameAr: 'بدون',
    nameEn: 'Without',
    selectionType: 'MULTI',
    minSelect: 0,
    maxSelect: 3,
    isRequired: false,
    options: [
      { nameAr: 'بصل', nameEn: 'Onion', delta: 0 },
      { nameAr: 'طماطم', nameEn: 'Tomato', delta: 0 },
      { nameAr: 'طحينة', nameEn: 'Tahini', delta: 0 },
    ],
  },
  {
    key: 'heat',
    nameAr: 'الشطة',
    nameEn: 'Heat',
    selectionType: 'SINGLE',
    minSelect: 1,
    maxSelect: 1,
    isRequired: true,
    options: [
      { nameAr: 'عادي', nameEn: 'Regular', delta: 0, isDefault: true },
      { nameAr: 'حار', nameEn: 'Hot', delta: 0 },
      { nameAr: 'حار جدا', nameEn: 'Very hot', delta: 0 },
    ],
  },
  {
    key: 'sugar',
    nameAr: 'السكر',
    nameEn: 'Sugar',
    selectionType: 'SINGLE',
    minSelect: 1,
    maxSelect: 1,
    isRequired: true,
    options: [
      { nameAr: 'سكر عادي', nameEn: 'Normal sugar', delta: 0, isDefault: true },
      { nameAr: 'سكر زيادة', nameEn: 'Extra sugar', delta: 0 },
      { nameAr: 'بدون سكر', nameEn: 'No sugar', delta: 0 },
    ],
  },
];

interface ItemSeed {
  nameAr: string;
  nameEn: string;
  descAr: string;
  descEn: string;
  price: number;
  prep: number;
  station: string;
  groups: string[];
  /*
   * Facts the guest reads on the row. Only what the kitchen has actually stated:
   * the seed leaves weight, calories and heat empty for a dish whose spec nobody
   * wrote down, and the row then says nothing. Filling these in is the back
   * office's job, not the seed's.
   */
  weightGrams?: number;
  calories?: number;
  heatLevel?: number;
}

const MENU: { nameAr: string; nameEn: string; items: ItemSeed[] }[] = [
  {
    nameAr: 'كشري',
    nameEn: 'Koshari',
    items: [
      {
        nameAr: 'كشري باللحم',
        nameEn: 'Koshari with beef',
        descAr: 'أرز وعدس ومكرونة، صلصة طماطم، بصل مقرمش، وقطع لحم',
        descEn: 'Rice, lentils and pasta with tomato sauce, crisp onions and beef',
        price: 9500,
        prep: 150,
        station: 'fryer',
        groups: ['size', 'extras', 'heat'],
      },
      {
        nameAr: 'كشري سادة',
        nameEn: 'Plain koshari',
        descAr: 'الطبق الأساسي، بدون إضافات',
        descEn: 'The plain bowl, nothing added',
        price: 5500,
        prep: 90,
        station: 'fryer',
        groups: ['size', 'heat'],
      },
      {
        nameAr: 'كشري بالفراخ',
        nameEn: 'Koshari with chicken',
        descAr: 'نفس الطبق مع شاورما فراخ فوقه',
        descEn: 'The same bowl with chicken shawarma on top',
        price: 8000,
        prep: 120,
        station: 'fryer',
        groups: ['size', 'extras', 'heat'],
      },
    ],
  },
  {
    nameAr: 'مشاوي',
    nameEn: 'Grill',
    items: [
      {
        nameAr: 'كفتة مشوية',
        nameEn: 'Grilled kofta',
        descAr: 'لحم مفروم مشوي على الفحم، مع طحينة وسلطة',
        descEn: 'Charcoal grilled minced beef with tahini and salad',
        price: 16000,
        prep: 420,
        station: 'grill',
        groups: ['bread', 'extras', 'without'],
      },
      {
        nameAr: 'شيش طاووق',
        nameEn: 'Shish tawook',
        descAr: 'قطع فراخ متبلة، مشوية على الفحم',
        descEn: 'Marinated chicken skewers, charcoal grilled',
        price: 14500,
        prep: 360,
        station: 'grill',
        groups: ['bread', 'extras', 'without'],
      },
      {
        nameAr: 'ريش ضاني',
        nameEn: 'Lamb chops',
        descAr: 'ريش صغيرة مشوية، ملح وفلفل بس',
        descEn: 'Small chops, grilled with salt and pepper only',
        price: 24000,
        prep: 480,
        station: 'grill',
        groups: ['bread', 'without'],
      },
      {
        nameAr: 'حمام محشي',
        nameEn: 'Stuffed pigeon',
        descAr: 'حمام محشي أرز، بيتاخد وقته',
        descEn: 'Pigeon stuffed with rice, it takes its time',
        price: 21000,
        prep: 600,
        station: 'grill',
        groups: ['without'],
      },
      {
        nameAr: 'شاورما لحم',
        nameEn: 'Beef shawarma',
        descAr: 'لحم شاورما على السيخ، عيش صاج',
        descEn: 'Shawarma off the spit on flatbread',
        price: 9000,
        prep: 180,
        station: 'grill',
        groups: ['size', 'extras', 'without'],
      },
      {
        nameAr: 'شاورما فراخ',
        nameEn: 'Chicken shawarma',
        descAr: 'فراخ شاورما مع ثومية',
        descEn: 'Chicken shawarma with garlic sauce',
        price: 7500,
        prep: 150,
        station: 'grill',
        groups: ['size', 'extras', 'without'],
      },
    ],
  },
  {
    nameAr: 'أكل بيتي',
    nameEn: 'Home cooking',
    items: [
      {
        nameAr: 'فتة باللحمة',
        nameEn: 'Fattah with beef',
        descAr: 'أرز ورغيف محمص، صلصة وثوم، وقطع لحم',
        descEn: 'Rice with toasted bread, garlic tomato sauce and beef',
        price: 13000,
        prep: 300,
        station: 'grill',
        groups: ['size', 'without'],
      },
      {
        nameAr: 'ملوخية بالفراخ',
        nameEn: 'Molokhia with chicken',
        descAr: 'ملوخية بالمرقة، مع ربع فرخة وأرز',
        descEn: 'Molokhia in broth with a chicken quarter and rice',
        price: 11000,
        prep: 240,
        station: 'grill',
        groups: ['size', 'without'],
      },
      {
        nameAr: 'بامية باللحمة',
        nameEn: 'Okra with beef',
        descAr: 'بامية بالصلصة مع قطع لحم صغيرة',
        descEn: 'Okra in tomato sauce with small beef pieces',
        price: 10500,
        prep: 240,
        station: 'grill',
        groups: ['without'],
      },
      {
        nameAr: 'مسقعة',
        nameEn: 'Moussaka',
        descAr: 'باذنجان وطماطم، بيتعمل طازج',
        descEn: 'Aubergine and tomato, made fresh',
        price: 8000,
        prep: 200,
        station: 'grill',
        groups: ['without'],
      },
    ],
  },
  {
    nameAr: 'مقبلات',
    nameEn: 'Sides',
    items: [
      {
        nameAr: 'سلطة بلدي',
        nameEn: 'Baladi salad',
        descAr: 'طماطم وخيار وبصل، ليمون وزيت',
        descEn: 'Tomato, cucumber and onion with lemon and oil',
        price: 3500,
        prep: 60,
        station: 'fryer',
        groups: ['without'],
      },
      {
        nameAr: 'طحينة',
        nameEn: 'Tahini',
        descAr: 'طحينة سمسم بالليمون',
        descEn: 'Sesame tahini with lemon',
        price: 2500,
        prep: 30,
        station: 'fryer',
        groups: [],
      },
      {
        nameAr: 'بابا غنوج',
        nameEn: 'Baba ghanoush',
        descAr: 'باذنجان مشوي على الفحم',
        descEn: 'Charcoal roasted aubergine',
        price: 4000,
        prep: 60,
        station: 'fryer',
        groups: [],
      },
      {
        nameAr: 'محشي ورق عنب',
        nameEn: 'Stuffed vine leaves',
        descAr: 'عشرة أصابع، بيتعمل بالطلب',
        descEn: 'Ten rolls, made to order',
        price: 6000,
        prep: 120,
        station: 'fryer',
        groups: ['without'],
      },
    ],
  },
  {
    nameAr: 'مشروبات',
    nameEn: 'Drinks',
    items: [
      {
        nameAr: 'شاي',
        nameEn: 'Tea',
        descAr: 'شاي كشري في كوباية',
        descEn: 'Koshari tea in a glass',
        price: 1500,
        prep: 45,
        station: 'drinks',
        groups: ['sugar'],
      },
      {
        nameAr: 'شاي بالنعناع',
        nameEn: 'Mint tea',
        descAr: 'شاي طازج مع نعناع بلدي',
        descEn: 'Fresh tea with baladi mint',
        price: 2000,
        prep: 60,
        station: 'drinks',
        groups: ['sugar'],
      },
      {
        nameAr: 'عرقسوس',
        nameEn: 'Erk soos',
        descAr: 'عرقسوس بارد في كوباية كبيرة',
        descEn: 'Chilled liquorice in a tall glass',
        price: 2500,
        prep: 30,
        station: 'drinks',
        groups: [],
      },
      {
        nameAr: 'عصير مانجو',
        nameEn: 'Mango juice',
        descAr: 'مانجو طازج، من غير سكر زيادة',
        descEn: 'Fresh mango, nothing added',
        price: 4000,
        prep: 60,
        station: 'drinks',
        groups: ['sugar'],
      },
      {
        nameAr: 'مياه',
        nameEn: 'Water',
        descAr: 'زجاجة ٦٠٠ مل',
        descEn: '600 ml bottle',
        price: 1000,
        prep: 10,
        station: 'drinks',
        groups: [],
        // The bottle is the one portion the menu itself states in grams.
        weightGrams: 600,
      },
    ],
  },
  {
    nameAr: 'حلويات',
    nameEn: 'Desserts',
    items: [
      {
        nameAr: 'أم علي',
        nameEn: 'Om Ali',
        descAr: 'بالمكسرات والقشطة، بيتعمل في الطلب',
        descEn: 'With nuts and cream, baked to order',
        price: 6500,
        prep: 180,
        station: 'pastry',
        groups: [],
      },
      {
        nameAr: 'رز بلبن',
        nameEn: 'Rice pudding',
        descAr: 'بالقرفة، ساقع',
        descEn: 'With cinnamon, served cold',
        price: 4500,
        prep: 60,
        station: 'pastry',
        groups: [],
      },
    ],
  },
];

/** One printer per station, as design 7.1 routes them; fixed ids so a dev agent can name one. */
const STATION_PRINTERS: Record<string, string> = {
  grill: 'a0000000-0000-4000-8000-000000000001',
  fryer: 'a0000000-0000-4000-8000-000000000002',
  drinks: 'a0000000-0000-4000-8000-000000000003',
  pastry: 'a0000000-0000-4000-8000-000000000004',
};

const TABLES_TO_TRUNCATE = [
  'idempotency_key',
  'payment_allocation',
  'refund',
  'discount',
  'payment',
  'kitchen_ticket_item',
  'kitchen_ticket',
  'print_job',
  'order_item_modifier',
  'order_item',
  'order',
  'service_request',
  'table_session',
  'restaurant_table',
  'station',
  'item_modifier_group',
  'modifier_option',
  'modifier_group',
  'branch_menu_item',
  'menu_item',
  'category',
  'shift',
  'audit_event',
  'outbox_event',
  'device',
  'membership',
  'user',
  'branch',
  'tax_rate',
  'tenant',
];

async function main(): Promise<void> {
  await prisma.$executeRawUnsafe(
    `TRUNCATE TABLE ${TABLES_TO_TRUNCATE.map((table) => `"${table}"`).join(', ')} RESTART IDENTITY CASCADE`,
  );

  const tenant = await prisma.tenant.create({
    data: { name: 'مطعم الدار', slug: 'dar', currency: 'EGP', timezone: 'Africa/Cairo' },
  });

  const branch = await prisma.branch.create({
    data: {
      tenantId: tenant.id,
      name: 'فرع المهندسين',
      slug: 'mohandessin',
      address: 'شارع جامعة الدول العربية، المهندسين، الجيزة',
      timezone: 'Africa/Cairo',
      phone: '+20 100 000 0000',
      // Development branch: a QR order fires straight to the kitchen, because
      // this round has no waiter app to confirm it. The default for a real
      // branch is staff confirmation (design decision 5).
      autoConfirmOrders: true,
    },
  });

  const taxRate = await prisma.taxRate.create({
    data: { tenantId: tenant.id, name: 'ض.ق.م', rateBps: 1400, isDefault: true },
  });

  const stations = new Map<string, string>();
  for (const [index, station] of STATIONS.entries()) {
    const row = await prisma.station.create({
      data: {
        tenantId: tenant.id,
        branchId: branch.id,
        name: station.name,
        sortOrder: index,
        printerId: STATION_PRINTERS[station.key] ?? null,
      },
    });
    stations.set(station.key, row.id);
  }

  const groups = new Map<string, { id: string; options: { id: string }[] }>();
  for (const [index, group] of GROUPS.entries()) {
    const row = await prisma.modifierGroup.create({
      data: {
        tenantId: tenant.id,
        nameAr: group.nameAr,
        nameEn: group.nameEn,
        selectionType: group.selectionType,
        minSelect: group.minSelect,
        maxSelect: group.maxSelect,
        isRequired: group.isRequired,
        sortOrder: index,
        options: {
          create: group.options.map((option, optionIndex) => ({
            tenantId: tenant.id,
            nameAr: option.nameAr,
            nameEn: option.nameEn,
            priceDeltaMinor: option.delta,
            isDefault: option.isDefault ?? false,
            sortOrder: optionIndex,
          })),
        },
      },
      include: { options: { select: { id: true } } },
    });
    groups.set(group.key, { id: row.id, options: row.options });
  }

  for (const [categoryIndex, category] of MENU.entries()) {
    const categoryRow = await prisma.category.create({
      data: {
        tenantId: tenant.id,
        nameAr: category.nameAr,
        nameEn: category.nameEn,
        sortOrder: categoryIndex,
      },
    });

    for (const [itemIndex, item] of category.items.entries()) {
      const stationId = stations.get(item.station);
      if (!stationId) throw new Error(`Unknown station ${item.station}`);

      const itemRow = await prisma.menuItem.create({
        data: {
          tenantId: tenant.id,
          categoryId: categoryRow.id,
          nameAr: item.nameAr,
          nameEn: item.nameEn,
          descriptionAr: item.descAr,
          descriptionEn: item.descEn,
          basePriceMinor: item.price,
          taxRateId: taxRate.id,
          stationId,
          prepSeconds: item.prep,
          weightGrams: item.weightGrams ?? null,
          calories: item.calories ?? null,
          heatLevel: item.heatLevel ?? null,
          sortOrder: itemIndex,
        },
      });

      await prisma.branchMenuItem.create({
        data: {
          tenantId: tenant.id,
          branchId: branch.id,
          menuItemId: itemRow.id,
          isAvailable: true,
        },
      });

      for (const [linkIndex, groupKey] of item.groups.entries()) {
        const group = groups.get(groupKey);
        if (!group) throw new Error(`Unknown modifier group ${groupKey}`);
        await prisma.itemModifierGroup.create({
          data: {
            tenantId: tenant.id,
            menuItemId: itemRow.id,
            groupId: group.id,
            sortOrder: linkIndex,
          },
        });
      }
    }
  }

  for (const [index, table] of TABLES.entries()) {
    await prisma.restaurantTable.create({
      data: {
        tenantId: tenant.id,
        branchId: branch.id,
        label: table.label,
        seats: table.seats,
        zone: table.zone,
        qrTokenHash: hashToken(`devtable${table.label}`),
        qrRotatedAt: new Date(),
        sortOrder: index,
      },
    });
  }

  // Staff rows exist so the schema is exercised end to end. Sign-in itself is
  // Phase 2; the hash below is a placeholder, not a credential.
  const owner = await prisma.user.create({
    data: {
      tenantId: tenant.id,
      email: 'owner@dar.example',
      name: 'صاحب المطعم',
      passwordHash: 'phase-2-argon2id-pending',
    },
  });
  await prisma.membership.create({
    data: { userId: owner.id, tenantId: tenant.id, role: 'OWNER', isActive: true },
  });

  const manager = await prisma.user.create({
    data: {
      tenantId: tenant.id,
      email: 'manager@dar.example',
      name: 'مدير الفرع',
      passwordHash: 'phase-2-argon2id-pending',
    },
  });
  await prisma.membership.create({
    data: { userId: manager.id, tenantId: tenant.id, branchId: branch.id, role: 'MANAGER' },
  });

  const itemCount = await prisma.menuItem.count();
  console.log(`Seeded ${tenant.name} / ${branch.name}`);
  console.log(`  ${itemCount} menu items, ${MENU.length} categories, ${TABLES.length} tables`);
  console.log(`  Menu for table 12: http://localhost:3000/t/devtable12`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
