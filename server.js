import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import dotenv from 'dotenv';
import { Item, ProductionOrder } from './models.js';
import { initialItems } from './src/mockData.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/bdl_bom';

app.use(cors());
app.use(express.json());

// Log requests
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// Seed data function
async function seedDatabase() {
  try {
    const itemCount = await Item.countDocuments();
    if (itemCount === 0) {
      console.log('Seeding items...');
      await Item.insertMany(initialItems);
      console.log('Items seeded successfully.');
    }

    const orderCount = await ProductionOrder.countDocuments();
    if (orderCount === 0) {
      console.log('Seeding production orders...');
      const initialOrders = [
        {
          id: "MFG-001",
          itemId: "ITEM-001",
          itemName: "Bicycle",
          quantity: 2,
          totalCost: 300,
          status: "Completed",
          createdAt: new Date("2026-05-20T10:15:00Z"),
          startedAt: new Date("2026-05-20T10:15:00Z"),
          completedAt: new Date("2026-05-20T10:45:00Z"),
          useSubAssemblyStock: true,
          reason: ""
        },
        {
          id: "MFG-002",
          itemId: "ITEM-050",
          itemName: "Drone",
          quantity: 5,
          totalCost: 1750,
          status: "Blocked",
          createdAt: new Date("2026-05-20T11:45:00Z"),
          useSubAssemblyStock: false,
          reason: "Critical shortage: ESC (Speed Controller) (need 20 pcs, have 0)"
        }
      ];
      await ProductionOrder.insertMany(initialOrders);
      console.log('Production orders seeded successfully.');
    }
  } catch (err) {
    console.error('Error seeding database:', err);
  }
}

// MongoDB connection
mongoose.connect(MONGODB_URI)
  .then(async () => {
    console.log(`Connected to MongoDB at ${MONGODB_URI}`);
    await seedDatabase();
  })
  .catch((err) => {
    console.error('MongoDB connection error:', err);
  });

// --- API ROUTES ---

// 1. Items Endpoints
app.get('/api/items', async (req, res) => {
  try {
    const items = await Item.find({});
    res.json(items);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Bulk sync items
app.put('/api/items/sync', async (req, res) => {
  try {
    const items = req.body;
    if (!Array.isArray(items)) {
      return res.status(400).json({ error: 'Body must be an array of items' });
    }

    // Replace items atomically
    await Item.deleteMany({});
    const result = await Item.insertMany(items);
    res.json({ success: true, count: result.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/items', async (req, res) => {
  try {
    const itemData = req.body;
    const newItem = new Item(itemData);
    await newItem.save();
    res.status(201).json(newItem);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/items/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const updated = await Item.findOneAndUpdate({ id }, req.body, { new: true });
    if (!updated) {
      return res.status(404).json({ error: 'Item not found' });
    }
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/items/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await Item.deleteOne({ id });
    // Remove component associations from other items
    await Item.updateMany(
      { 'subComponents.itemId': id },
      { $pull: { subComponents: { itemId: id } } }
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


// 2. Orders Endpoints
app.get('/api/orders', async (req, res) => {
  try {
    const orders = await ProductionOrder.find({}).sort({ createdAt: -1 });
    res.json(orders);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/orders', async (req, res) => {
  try {
    const orderData = req.body;
    if (orderData.status === 'In Progress') {
      orderData.startedAt = new Date();
    } else if (orderData.status === 'Completed') {
      orderData.startedAt = new Date();
      orderData.completedAt = new Date();
    }
    const newOrder = new ProductionOrder(orderData);
    await newOrder.save();
    res.status(201).json(newOrder);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update order status & deduct stock if completed
app.put('/api/orders/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { status, reason } = req.body;

    const order = await ProductionOrder.findOne({ id });
    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    const previousStatus = order.status;
    order.status = status;
    if (reason !== undefined) {
      order.reason = reason;
    }

    if (status === 'In Progress' && !order.startedAt) {
      order.startedAt = new Date();
    } else if (status === 'Completed') {
      if (!order.startedAt) {
        order.startedAt = new Date();
      }
      order.completedAt = new Date();
    }

    // If order was not Completed before, and is being set to Completed now
    if (previousStatus !== 'Completed' && status === 'Completed') {
      const items = await Item.find({});
      
      // Stock updates traversal
      const reqs = {
        rawMaterials: {},
        subAssemblies: {}
      };

      const traverse = (itemId, multiplier, isRoot = false) => {
        if (multiplier <= 0) return;
        const item = items.find(i => i.id === itemId);
        if (!item) return;

        if (!isRoot && order.useSubAssemblyStock && item.category !== 'Raw Materials' && item.quantity > 0) {
          const availableStock = item.quantity;
          const consumedFromStock = Math.min(availableStock, multiplier);

          if (consumedFromStock > 0) {
            reqs.subAssemblies[itemId] = (reqs.subAssemblies[itemId] || 0) + consumedFromStock;
          }

          const remainder = multiplier - consumedFromStock;
          if (remainder > 0) {
            if (item.subComponents && item.subComponents.length > 0) {
              item.subComponents.forEach(sub => {
                traverse(sub.itemId, remainder * sub.qtyRequired);
              });
            } else {
              reqs.rawMaterials[itemId] = (reqs.rawMaterials[itemId] || 0) + remainder;
            }
          }
        } else {
          if (item.subComponents && item.subComponents.length > 0) {
            item.subComponents.forEach(sub => {
              traverse(sub.itemId, multiplier * sub.qtyRequired);
            });
          } else {
            reqs.rawMaterials[itemId] = (reqs.rawMaterials[itemId] || 0) + multiplier;
          }
        }
      };

      traverse(order.itemId, order.quantity, true);

      // Check for shortages first
      const shortages = [];
      for (const [rmId, qty] of Object.entries(reqs.rawMaterials)) {
        const item = items.find(i => i.id === rmId);
        if (!item || item.quantity < qty) {
          shortages.push({
            id: rmId,
            name: item ? item.name : rmId,
            required: qty,
            available: item ? item.quantity : 0
          });
        }
      }
      for (const [saId, qty] of Object.entries(reqs.subAssemblies)) {
        const item = items.find(i => i.id === saId);
        if (!item || item.quantity < qty) {
          shortages.push({
            id: saId,
            name: item ? item.name : saId,
            required: qty,
            available: item ? item.quantity : 0
          });
        }
      }

      if (shortages.length > 0) {
        return res.status(400).json({
          error: `Insufficient stock to complete manufacturing. Missing components: ${shortages.map(s => `${s.name} (Need ${s.required}, Have ${s.available})`).join(', ')}`,
          shortages
        });
      }

      // Apply updates to DB
      // 1. Deduct raw materials
      for (const [rmId, qty] of Object.entries(reqs.rawMaterials)) {
        await Item.updateOne(
          { id: rmId },
          { $inc: { quantity: -qty } }
        );
      }

      // 2. Deduct sub-assemblies
      for (const [saId, qty] of Object.entries(reqs.subAssemblies)) {
        await Item.updateOne(
          { id: saId },
          { $inc: { quantity: -qty } }
        );
      }

      // 3. Increment finished product/manufactured item
      await Item.updateOne(
        { id: order.itemId },
        { $inc: { quantity: order.quantity } }
      );
    }

    await order.save();
    res.json(order);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/orders/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await ProductionOrder.deleteOne({ id });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
