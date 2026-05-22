# Bharat-Dynamics-Limited-BDL-Internship-Inventory-Dashboard

A full-stack enterprise-grade Bill of Materials (BOM) and Inventory Management Dashboard built during the BDL internship. This application allows recursive BOM costing, visual tree building, raw materials management, safety stock thresholds check, and real-time stock deduction powered by a Node.js/Express server and MongoDB.

## 🚀 Key Features

* **Visual BOM Tree Builder**: Interactive visual representation of product hierarchies (Assemblies, Sub-Assemblies, Raw Materials) with drag/drop, inline node editing, and linked item search.
* **Recursive Cost Calculation**: Dynamically computes assembly unit costs based on the recursive sum of nested components in Indian Rupees (₹).
* **Production Control Dashboard**: 
  - Real-time stock shortage analyzer (Critical & Safety Thresholds).
  - Configurable sub-assembly stock usage (uses intermediate stock if available, or falls back to raw materials recursion).
  - Status updates queue (`Planned` ➔ `In Progress` ➔ `Completed` ➔ `Blocked` ➔ `Cancel Order`).
  - Automatic inventory deduction upon completing production runs.
* **Raw Materials Inventory Management**: Custom panel for CRUD actions, low stock alerts, and safety threshold definitions.
* **Left-Sidebar Navigation**: Premium, collapsible sidebar layout with smooth glassmorphic UI elements and responsive controls.
* **Full-Stack Persistence**: Connected to MongoDB via Mongoose, with automatic database seeding.

---

## 🛠️ Technology Stack

* **Frontend**: React (v19), Vite, TailwindCSS, Lucide React
* **Backend**: Node.js, Express, Cors, Dotenv, Nodemon
* **Database**: MongoDB, Mongoose ODM
* **Build Utility**: Concurrently (runs frontend & backend simultaneously)

---

## 📋 Installation & Prerequisites

1. **Prerequisites**:
   - Install [Node.js](https://nodejs.org/) (v18+)
   - Ensure a local [MongoDB](https://www.mongodb.com/) instance is running on port `27017` (e.g. `mongodb://127.0.0.1:27017`).

2. **Clone and Install Dependencies**:
   ```bash
   git clone https://github.com/SomisettyVedaSai/Bharat-Dynamics-Limited-BDL-Internship-Inventory-Dashboard.git
   cd Bharat-Dynamics-Limited-BDL-Internship-Inventory-Dashboard
   npm install
   ```

3. **Configure Environment**:
   Create a `.env` file in the root directory (optional, defaults are set in `server.js`):
   ```env
   PORT=5000
   MONGODB_URI=mongodb://127.0.0.1:27017/antigravity_bom
   ```

---

## ⚡ Running the Application

To start both the Express backend and the Vite dev server concurrently, run:

```bash
npm run dev
```

- **Frontend client**: http://localhost:5174/ (or next available port)
- **Backend API**: http://localhost:5000/

---

## 🧪 Running Integration Tests

To run the automated test suite and verify the full-stack database operations, run:
```bash
node scratch/test-api.js
```
