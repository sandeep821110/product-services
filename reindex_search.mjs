import mongoose from 'mongoose';
import { getESClient, getIndexName, ensureIndex } from '../search-services/src/config/elasticsearch.js';
import { SearchIndex } from '../search-services/src/models/search.model.js';

const productUri = process.env.PRODUCT_MONGO_URI;
const searchUri = process.env.SEARCH_MONGO_URI;

if (!productUri || !searchUri) {
  console.error('Set PRODUCT_MONGO_URI and SEARCH_MONGO_URI environment variables.');
  process.exit(1);
}

try {
  // Connect to product DB
  const prodConn = await mongoose.createConnection(productUri).asPromise();
  const schema = new mongoose.Schema({}, { collection: 'products', strict: false });
  const Product = prodConn.model('Product', schema);

  // Get all active products
  const products = await Product.find({ isDeleted: { $ne: true }, isShown: true }).lean();
  console.log(`Found ${products.length} products to index`);

  if (products.length === 0) {
    console.log('No products to index');
    process.exit(0);
  }

  // Connect to search DB
  await mongoose.connect(searchUri);
  console.log('Connected to search DB');

  // Prepare docs for SearchIndex + ES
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

  // Bulk upsert into MongoDB SearchIndex
  const ops = docs.map(doc => ({
    updateOne: {
      filter: { productId: doc.productId },
      update: { $set: doc },
      upsert: true,
    }
  }));
  const mongoResult = await SearchIndex.bulkWrite(ops, { ordered: false });
  console.log(`MongoDB: ${mongoResult.upsertedCount} inserted, ${mongoResult.modifiedCount} updated`);

  // Index into Elasticsearch
  const client = getESClient();
  if (client) {
    await ensureIndex();
    const esOps = docs.flatMap(doc => [
      { index: { _index: getIndexName(), _id: doc.productId } },
      {
        productId: doc.productId, name: doc.name, description: doc.description,
        category: doc.category, subCategory: doc.subCategory,
        price: doc.price, discount: doc.discount, discountPrice: doc.discountPrice,
        images: doc.images, rating: doc.rating, sizes: doc.sizes,
        bestseller: doc.bestseller, isShown: doc.isShown, isDeleted: doc.isDeleted,
        createdAt: doc.createdAt,
      }
    ]);
    const bulkResponse = await client.bulk({ operations: esOps, refresh: 'wait_for' });
    console.log(`Elasticsearch: ${bulkResponse.items.length} indexed`);
  } else {
    console.log('Elasticsearch not available, skipping ES index');
  }

  console.log('Reindexing complete!');
  process.exit(0);
} catch (e) {
  console.error('Error:', e);
  process.exit(1);
}
