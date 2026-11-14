import { prisma } from './lib/prisma.js'

const seedData = [
    {
        category: 'SHOES',
        sizeType: 'SHOES',
        sizes: ['40', '41', '42'],
        colors: ['Black', 'White', 'Neon Blue'],
        items: [
            "Mecha High-Tops", "Shinobi Stealth Runners", "Space Cowboy Sneakers",
            "Neo-Tokyo Kicks", "Cyber-Punk Boots", "Titan Stompers",
            "Phantom Walkers", "Astral Gliders", "Quantum Runners", "Void Sneakers"
        ]
    },
    {
        category: 'DRESS',
        sizeType: 'CLOTHING',
        sizes: ['S', 'M', 'L'],
        colors: ['Crimson', 'Midnight', 'White'],
        items: [
            "Lunar Maiden Dress", "Cyber-Geisha Maxi", "Tokyo Midnight Slip",
            "Astral Silk Dress", "Neo-Gothic Sundress", "Nebula Flare Dress",
            "Syndicate Velvet Dress", "Holographic Mini", "Celestial Gown", "Echo Tech Dress"
        ]
    },
    {
        category: 'TSHIRT',
        sizeType: 'CLOTHING',
        sizes: ['M', 'L', 'XL'],
        colors: ['Black', 'White', 'Heather Grey'],
        items: [
            "Bebop Jazz Graphic Tee", "Shinigami Oversized Tee", "Mecha Core T-Shirt",
            "Tokyo Nightfall Tee", "Bounty Hunter Tee", "Cybernetic Glitch Shirt",
            "Titan Regiment Tee", "Pixel Ronin T-Shirt", "Void Walker Tee", "Astral Echo Tee"
        ]
    },
    {
        category: 'JACKET',
        sizeType: 'CLOTHING',
        sizes: ['M', 'L', 'XL'],
        colors: ['Black', 'Olive', 'Navy'],
        items: [
            "Capsule Bomber", "Shinobi Windbreaker", "Cyber-Punk Leather Jacket",
            "Space Cowboy Trench", "Mecha Armor Parka", "Syndicate Puffer",
            "Neon Rider Jacket", "Void Techwear Coat", "Hologram Track Jacket", "Dragon Bomber"
        ]
    },
    {
        category: 'PANTS',
        sizeType: 'PANTS',
        sizes: ['30', '32', '34'],
        colors: ['Black', 'Khaki', 'Charcoal'],
        items: [
            "Techwear Cargo Pants", "Urban Samurai Joggers", "Cybernetic Denim",
            "Stealth Ninja Trousers", "Mecha Pilot Slacks", "Neo-Tokyo Sweatpants",
            "Bounty Hunter Jeans", "Syndicate Chinos", "Void Tactical Pants", "Astral Track Pants"
        ]
    },
    {
        category: 'SHIRT',
        sizeType: 'CLOTHING',
        sizes: ['S', 'M', 'L'],
        colors: ['White', 'Black', 'Blue'],
        items: [
            "Yakuza Silk Button-Up", "Corporate Mecha Oxford", "Space Cowboy Flannel",
            "Cyber-Punk Bowling Shirt", "Neon City Guayabera", "Syndicate Dress Shirt",
            "Holographic Resort Shirt", "Ronin Linen Shirt", "Astral Camp Collar", "Tech-Core Overshirt"
        ]
    },
    {
        category: 'JERSEY',
        sizeType: 'CLOTHING',
        sizes: ['M', 'L', 'XL'],
        colors: ['Red/White', 'Blue/Black', 'Neon Green'],
        items: [
            "Tokyo Neon Strikers Jersey", "Neo-Kyoto Dragons Kit", "Cyber-City FC Home",
            "Mecha-United Away Jersey", "Astral Athletics Kit", "Quantum FC Jersey",
            "Titan eSports Jersey", "Void Runners Track Kit", "Syndicate Hockey Jersey", "Shinobi Baseball Jersey"
        ]
    }
];

async function main() {
    console.log('Clearing existing products and variants...');
    // Delete in correct order to respect foreign key constraints
    await prisma.productVariant.deleteMany();
    await prisma.product.deleteMany();

    console.log('Seeding 70 new products (including Jerseys)...');

    for (const group of seedData) {
        for (let i = 0; i < group.items.length; i++) {
            const productName = group.items[i];
            const basePrice = Math.floor(Math.random() * (150 - 20 + 1) + 20);

            // Create a guaranteed unique slug for the seed data
            const rawSlug = productName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
            const uniqueSlug = `${rawSlug}-${Math.floor(Math.random() * 10000)}`;

            const isFeatured = Math.random() > 0.8;
            const isHotSale = Math.random() > 0.8;
            const isNewArrival = Math.random() > 0.7;

            // Generate fake ratings between 3.5 and 5.0
            const randomRating = (Math.random() * (5 - 3.5) + 3.5).toFixed(2);
            const randomReviewCount = Math.floor(Math.random() * 300);

            const variantsToCreate = [
                {
                    sizeType: group.sizeType,
                    size: group.sizes[0],
                    color: group.colors[0],
                    price: basePrice,
                    stock: Math.floor(Math.random() * 50) + 10,
                    sku: `${uniqueSlug}-${group.sizes[0]}`.toUpperCase()
                },
                {
                    sizeType: group.sizeType,
                    size: group.sizes[1],
                    color: group.colors[1],
                    price: basePrice + 10, // Make the larger size slightly more expensive for testing
                    stock: Math.floor(Math.random() * 50) + 10,
                    sku: `${uniqueSlug}-${group.sizes[1]}`.toUpperCase()
                }
            ];

            await prisma.product.create({
                data: {
                    name: productName,
                    slug: uniqueSlug, // Injecting the required slug
                    description: `High-quality ${group.category.toLowerCase()} perfect for your daily rotation.`,
                    category: group.category,
                    brand: "AniWear",
                    images: [
                        "https://i.pinimg.com/1200x/18/95/57/189557e3f1d6a761a18be36931163bbd.jpg",
                        "https://i.pinimg.com/736x/f8/da/a1/f8daa1da96bdaca6b520f63f84c95a78.jpg"
                    ],
                    isFeatured,
                    isHotSale,
                    isNewArrival,
                    isActive: true,
                    basePrice: basePrice, // Injecting the required basePrice
                    averageRating: randomRating, // Injecting realistic test ratings
                    reviewCount: randomReviewCount,
                    variants: {
                        create: variantsToCreate
                    }
                }
            });
        }
        console.log(`Seeded 10 items for ${group.category}`);
    }

    console.log('Seeding complete! 🚀');
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });