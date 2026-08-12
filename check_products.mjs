import mongoose from 'mongoose';

const uri = process.env.PRODUCT_MONGO_URI;

if (!uri) {
  console.error('Set PRODUCT_MONGO_URI environment variable.');
  process.exit(1);
}

try {
  await mongoose.connect(uri);
  console.log('Connected');

  const schema = new mongoose.Schema({
    name: String, category: String, price: Number,
    discount: Number, discountPrice: Number,
    description: String, images: [String], rating: Number,
    bestseller: Boolean, isShown: Boolean, isDeleted: Boolean,
    subCategory: String, sizes: Array, productCode: String,
    brand: String, createdAt: Date
  }, { collection: 'products', strict: false });

  const Product = mongoose.models.Product || mongoose.model('Product', schema, 'products');

  const total = await Product.countDocuments();
  console.log('Total products:', total);

  const active = await Product.countDocuments({ isDeleted: { $ne: true }, isShown: true });
  console.log('Active & shown:', active);

  const samples = await Product.find({ isDeleted: { $ne: true } }).limit(5).lean();
  for (const p of samples) {
    console.log(` - ${p.name} | ${p.category} | $${p.price} | rating: ${p.rating}`);
  }

  await mongoose.disconnect();
} catch (e) {
  console.error(e);
}
