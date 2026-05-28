import mongoose from 'mongoose';

const subComponentSchema = new mongoose.Schema({
  itemId: { type: String, required: true },
  qtyRequired: { type: Number, required: true }
}, { _id: false });

const itemSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  category: { type: String, required: true },
  quantity: { type: Number, required: true, default: 0 },
  unit: { type: String, required: true, default: 'pcs' },
  unitCost: { type: Number, required: true, default: 0 },
  lowStockThreshold: { type: Number, required: true, default: 10 },
  subComponents: [subComponentSchema]
}, { timestamps: true });

const productionOrderSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  itemId: { type: String, required: true },
  itemName: { type: String, required: true },
  quantity: { type: Number, required: true },
  totalCost: { type: Number, default: 0 },
  status: { type: String, required: true },
  useSubAssemblyStock: { type: Boolean, default: true },
  reason: { type: String, default: '' },
  startedAt: { type: Date },
  completedAt: { type: Date }
}, { timestamps: true });

export const Item = mongoose.model('Item', itemSchema);
export const ProductionOrder = mongoose.model('ProductionOrder', productionOrderSchema);
