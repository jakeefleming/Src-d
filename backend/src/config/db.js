import mongoose from 'mongoose';

export async function connectDB() {
  const uri = process.env.MONGODB_URI || '';

  if (!uri) {
    console.warn('MONGODB_URI not set. Server will run without DB connection.');
    return;
  }

  mongoose.set('strictQuery', true);
  await mongoose.connect(uri);
  console.log('Connected to MongoDB');
}


