import mongoose from 'mongoose';
import { SearchIndex } from '../search-services/src/models/search.model.js';

async function main() {
  const prodUri = 'mongodb+srv://monuku821110:1qyqD6xzRDPtn5Sr@cluster0.yvwwzxz.mongodb.net/product_services';
  const searchUri = 'mongodb+srv://sandeepku821110:gIb5wY15Ic87StJZ@cluster0.fjczx0m.mongodb.net/auth_serviceses';

  const prodConn = await mongoose.createConnection(prodUri).asPromise();
  const schema = new mongoose.Schema({}, { collection: 'products', strict: false });
  const Product = prodConn.model('Product', schema);

  const products = await Product.find({ isDeleted: { $ne: true }, isShown: true }).lean();
  console.log(`Found ${products.length} products`);

  if (products.length === 0) {
    console.log('No products to index');
    process.exit(0);
  }

  await mongoose.connect(searchUri, { serverSelectionTimeoutMS: 30000 });
  console.log('Connected to search DB');

  const docs = products.map(p => ({
    productId: String(p._id),
    name: p.name || '',
    description: p.description || '',
    category: p.category || '',
    subCategory: p.subCategory || '',
    price: p.price || 0,
    discount: p.discount || 0,
    discountPrice: p.discountPrice ?? (p.price - (p.price * (p.discount || 0) / 100)),
    images: p.images || [],
    rating: p.rating || 0,
    sizes: p.sizes || [],
    bestseller: p.bestseller || false,
    isShown: p.isShown !== false,
    isDeleted: false,
    createdAt: p.createdAt || new Date(),
    lastIndexed: new Date(),
  }));

  const ops = docs.map(doc => ({
    updateOne: {
      filter: { productId: doc.productId },
      update: { $set: doc },
      upsert: true,
    }
  }));

  const result = await SearchIndex.bulkWrite(ops, { ordered: false });
  console.log(`Inserted: ${result.upsertedCount}, Updated: ${result.modifiedCount}`);
  console.log('Done!');
  process.exit(0);
}

main().catch(e => { console.error('Error:', e); process.exit(1); });
