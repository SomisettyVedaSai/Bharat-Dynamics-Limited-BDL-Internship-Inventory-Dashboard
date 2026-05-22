export const initialItems = [
  // --- BICYCLE ASSEMBLY ---
  {
    id: "ITEM-001",
    name: "Bicycle",
    category: "Finished Goods",
    quantity: 12,
    unit: "pcs",
    unitCost: 150.00,
    lowStockThreshold: 5,
    subComponents: [
      { itemId: "ITEM-002", qtyRequired: 1 },
      { itemId: "ITEM-006", qtyRequired: 2 },
      { itemId: "ITEM-013", qtyRequired: 1 },
      { itemId: "ITEM-017", qtyRequired: 1 }
    ]
  },
  {
    id: "ITEM-002",
    name: "Frame Assembly",
    category: "Sub-Assembly",
    quantity: 8,
    unit: "pcs",
    unitCost: 45.00,
    lowStockThreshold: 3,
    subComponents: [
      { itemId: "ITEM-003", qtyRequired: 8 },
      { itemId: "ITEM-004", qtyRequired: 4 },
      { itemId: "ITEM-005", qtyRequired: 1 }
    ]
  },
  {
    id: "ITEM-003",
    name: "Steel Tubes",
    category: "Raw Materials",
    quantity: 40,
    unit: "pcs",
    unitCost: 3.00,
    lowStockThreshold: 10,
    subComponents: []
  },
  {
    id: "ITEM-004",
    name: "Welding Rods",
    category: "Raw Materials",
    quantity: 25,
    unit: "pcs",
    unitCost: 1.00,
    lowStockThreshold: 8,
    subComponents: []
  },
  {
    id: "ITEM-005",
    name: "Paint",
    category: "Raw Materials",
    quantity: 15,
    unit: "liters",
    unitCost: 8.00,
    lowStockThreshold: 5,
    subComponents: []
  },
  {
    id: "ITEM-006",
    name: "Wheel Assembly",
    category: "Sub-Assembly",
    quantity: 6,
    unit: "pcs",
    unitCost: 25.00,
    lowStockThreshold: 4,
    subComponents: [
      { itemId: "ITEM-007", qtyRequired: 1 },
      { itemId: "ITEM-008", qtyRequired: 1 },
      { itemId: "ITEM-009", qtyRequired: 32 },
      { itemId: "ITEM-010", qtyRequired: 1 }
    ]
  },
  {
    id: "ITEM-007",
    name: "Rim",
    category: "Raw Materials",
    quantity: 12,
    unit: "pcs",
    unitCost: 8.00,
    lowStockThreshold: 5,
    subComponents: []
  },
  {
    id: "ITEM-008",
    name: "Tyre",
    category: "Raw Materials",
    quantity: 4,
    unit: "pcs",
    unitCost: 10.00,
    lowStockThreshold: 5, // Low stock: 4 <= 5
    subComponents: []
  },
  {
    id: "ITEM-009",
    name: "Spokes",
    category: "Raw Materials",
    quantity: 150,
    unit: "pcs",
    unitCost: 0.20,
    lowStockThreshold: 60,
    subComponents: []
  },
  {
    id: "ITEM-010",
    name: "Hub",
    category: "Sub-Assembly",
    quantity: 8,
    unit: "pcs",
    unitCost: 5.00,
    lowStockThreshold: 4,
    subComponents: [
      { itemId: "ITEM-011", qtyRequired: 2 },
      { itemId: "ITEM-012", qtyRequired: 1 }
    ]
  },
  {
    id: "ITEM-011",
    name: "Bearings",
    category: "Raw Materials",
    quantity: 30,
    unit: "pcs",
    unitCost: 0.50,
    lowStockThreshold: 10,
    subComponents: []
  },
  {
    id: "ITEM-012",
    name: "Axle",
    category: "Raw Materials",
    quantity: 10,
    unit: "pcs",
    unitCost: 2.00,
    lowStockThreshold: 5,
    subComponents: []
  },
  {
    id: "ITEM-013",
    name: "Handlebar Assembly",
    category: "Sub-Assembly",
    quantity: 5,
    unit: "pcs",
    unitCost: 15.00,
    lowStockThreshold: 3,
    subComponents: [
      { itemId: "ITEM-014", qtyRequired: 2 },
      { itemId: "ITEM-015", qtyRequired: 1 },
      { itemId: "ITEM-016", qtyRequired: 2 }
    ]
  },
  {
    id: "ITEM-014",
    name: "Grips",
    category: "Raw Materials",
    quantity: 14,
    unit: "pairs",
    unitCost: 2.00,
    lowStockThreshold: 5,
    subComponents: []
  },
  {
    id: "ITEM-015",
    name: "Metal Bar",
    category: "Raw Materials",
    quantity: 7,
    unit: "pcs",
    unitCost: 5.00,
    lowStockThreshold: 3,
    subComponents: []
  },
  {
    id: "ITEM-016",
    name: "Brake Levers",
    category: "Raw Materials",
    quantity: 9,
    unit: "pairs",
    unitCost: 4.00,
    lowStockThreshold: 4,
    subComponents: []
  },
  {
    id: "ITEM-017",
    name: "Drive Chain",
    category: "Raw Materials",
    quantity: 18,
    unit: "pcs",
    unitCost: 7.00,
    lowStockThreshold: 5,
    subComponents: []
  },

  // --- ELECTRIC DRILL ASSEMBLY ---
  {
    id: "ITEM-020",
    name: "Electric Drill",
    category: "Finished Goods",
    quantity: 20,
    unit: "pcs",
    unitCost: 60.00,
    lowStockThreshold: 8,
    subComponents: [
      { itemId: "ITEM-021", qtyRequired: 1 },
      { itemId: "ITEM-025", qtyRequired: 1 },
      { itemId: "ITEM-029", qtyRequired: 1 },
      { itemId: "ITEM-033", qtyRequired: 1 }
    ]
  },
  {
    id: "ITEM-021",
    name: "Motor Assembly",
    category: "Sub-Assembly",
    quantity: 15,
    unit: "pcs",
    unitCost: 22.00,
    lowStockThreshold: 5,
    subComponents: [
      { itemId: "ITEM-022", qtyRequired: 1 },
      { itemId: "ITEM-023", qtyRequired: 2 },
      { itemId: "ITEM-024", qtyRequired: 1 }
    ]
  },
  {
    id: "ITEM-022",
    name: "Armature",
    category: "Raw Materials",
    quantity: 18,
    unit: "pcs",
    unitCost: 10.00,
    lowStockThreshold: 5,
    subComponents: []
  },
  {
    id: "ITEM-023",
    name: "Carbon Brushes",
    category: "Raw Materials",
    quantity: 8,
    unit: "pcs",
    unitCost: 1.50,
    lowStockThreshold: 10, // Low stock: 8 <= 10
    subComponents: []
  },
  {
    id: "ITEM-024",
    name: "Copper Coil",
    category: "Raw Materials",
    quantity: 30,
    unit: "pcs",
    unitCost: 4.00,
    lowStockThreshold: 10,
    subComponents: []
  },
  {
    id: "ITEM-025",
    name: "Battery Pack",
    category: "Sub-Assembly",
    quantity: 11,
    unit: "pcs",
    unitCost: 18.00,
    lowStockThreshold: 5,
    subComponents: [
      { itemId: "ITEM-026", qtyRequired: 6 },
      { itemId: "ITEM-027", qtyRequired: 1 },
      { itemId: "ITEM-028", qtyRequired: 1 }
    ]
  },
  {
    id: "ITEM-026",
    name: "Lithium-Ion Cells",
    category: "Raw Materials",
    quantity: 120,
    unit: "pcs",
    unitCost: 1.80,
    lowStockThreshold: 40,
    subComponents: []
  },
  {
    id: "ITEM-027",
    name: "BMS Board",
    category: "Raw Materials",
    quantity: 14,
    unit: "pcs",
    unitCost: 5.00,
    lowStockThreshold: 5,
    subComponents: []
  },
  {
    id: "ITEM-028",
    name: "Plastic Casing",
    category: "Raw Materials",
    quantity: 22,
    unit: "pcs",
    unitCost: 2.00,
    lowStockThreshold: 5,
    subComponents: []
  },
  {
    id: "ITEM-029",
    name: "Gearbox Assembly",
    category: "Sub-Assembly",
    quantity: 8,
    unit: "pcs",
    unitCost: 12.00,
    lowStockThreshold: 4,
    subComponents: [
      { itemId: "ITEM-030", qtyRequired: 4 },
      { itemId: "ITEM-031", qtyRequired: 1 },
      { itemId: "ITEM-032", qtyRequired: 1 }
    ]
  },
  {
    id: "ITEM-030",
    name: "Gears",
    category: "Raw Materials",
    quantity: 45,
    unit: "pcs",
    unitCost: 1.50,
    lowStockThreshold: 15,
    subComponents: []
  },
  {
    id: "ITEM-031",
    name: "Clutch Plate",
    category: "Raw Materials",
    quantity: 12,
    unit: "pcs",
    unitCost: 4.00,
    lowStockThreshold: 5,
    subComponents: []
  },
  {
    id: "ITEM-032",
    name: "Lubricant",
    category: "Raw Materials",
    quantity: 5,
    unit: "tubes",
    unitCost: 3.00,
    lowStockThreshold: 2,
    subComponents: []
  },
  {
    id: "ITEM-033",
    name: "Outer Housing",
    category: "Raw Materials",
    quantity: 25,
    unit: "pcs",
    unitCost: 6.00,
    lowStockThreshold: 8,
    subComponents: [
      { itemId: "ITEM-040", qtyRequired: 1 }
    ]
  },

  // --- SHARED COMPONENTS ---
  {
    id: "ITEM-040",
    name: "Screws Kit",
    category: "Raw Materials",
    quantity: 60,
    unit: "boxes",
    unitCost: 1.20,
    lowStockThreshold: 15,
    subComponents: []
  },

  // --- DRONE ASSEMBLY ---
  {
    id: "ITEM-050",
    name: "Drone",
    category: "Finished Goods",
    quantity: 5,
    unit: "pcs",
    unitCost: 350.00,
    lowStockThreshold: 3,
    subComponents: [
      { itemId: "ITEM-051", qtyRequired: 1 },
      { itemId: "ITEM-054", qtyRequired: 1 },
      { itemId: "ITEM-058", qtyRequired: 1 },
      { itemId: "ITEM-061", qtyRequired: 1 },
      { itemId: "ITEM-062", qtyRequired: 1 }
    ]
  },
  {
    id: "ITEM-051",
    name: "Frame Kit",
    category: "Sub-Assembly",
    quantity: 7,
    unit: "pcs",
    unitCost: 80.00,
    lowStockThreshold: 4,
    subComponents: [
      { itemId: "ITEM-052", qtyRequired: 4 },
      { itemId: "ITEM-053", qtyRequired: 1 },
      { itemId: "ITEM-040", qtyRequired: 2 } // Shared Screws Kit!
    ]
  },
  {
    id: "ITEM-052",
    name: "Carbon Fiber Arms",
    category: "Raw Materials",
    quantity: 12,
    unit: "pcs",
    unitCost: 15.00,
    lowStockThreshold: 8,
    subComponents: []
  },
  {
    id: "ITEM-053",
    name: "Central Plate",
    category: "Raw Materials",
    quantity: 9,
    unit: "pcs",
    unitCost: 20.00,
    lowStockThreshold: 4,
    subComponents: []
  },
  {
    id: "ITEM-054",
    name: "Propulsion System",
    category: "Sub-Assembly",
    quantity: 4,
    unit: "pcs",
    unitCost: 120.00,
    lowStockThreshold: 3,
    subComponents: [
      { itemId: "ITEM-055", qtyRequired: 4 },
      { itemId: "ITEM-056", qtyRequired: 4 },
      { itemId: "ITEM-057", qtyRequired: 8 }
    ]
  },
  {
    id: "ITEM-055",
    name: "Brushless Motors",
    category: "Raw Materials",
    quantity: 16,
    unit: "pcs",
    unitCost: 20.00,
    lowStockThreshold: 10,
    subComponents: []
  },
  {
    id: "ITEM-056",
    name: "ESC (Speed Controller)",
    category: "Raw Materials",
    quantity: 0,
    unit: "pcs",
    unitCost: 12.00,
    lowStockThreshold: 8, // Out of Stock!
    subComponents: []
  },
  {
    id: "ITEM-057",
    name: "Propellers",
    category: "Raw Materials",
    quantity: 48,
    unit: "pcs",
    unitCost: 2.00,
    lowStockThreshold: 20,
    subComponents: []
  },
  {
    id: "ITEM-058",
    name: "Flight Controller (FC)",
    category: "Sub-Assembly",
    quantity: 9,
    unit: "pcs",
    unitCost: 50.00,
    lowStockThreshold: 3,
    subComponents: [
      { itemId: "ITEM-059", qtyRequired: 1 },
      { itemId: "ITEM-060", qtyRequired: 1 }
    ]
  },
  {
    id: "ITEM-059",
    name: "IMU Sensor",
    category: "Raw Materials",
    quantity: 12,
    unit: "pcs",
    unitCost: 15.00,
    lowStockThreshold: 5,
    subComponents: []
  },
  {
    id: "ITEM-060",
    name: "MCU Chip",
    category: "Raw Materials",
    quantity: 15,
    unit: "pcs",
    unitCost: 10.00,
    lowStockThreshold: 5,
    subComponents: []
  },
  {
    id: "ITEM-061",
    name: "Remote Receiver",
    category: "Raw Materials",
    quantity: 6,
    unit: "pcs",
    unitCost: 25.00,
    lowStockThreshold: 3,
    subComponents: []
  },
  {
    id: "ITEM-062",
    name: "LiPo Battery",
    category: "Raw Materials",
    quantity: 3,
    unit: "pcs",
    unitCost: 45.00,
    lowStockThreshold: 4, // Low stock: 3 <= 4
    subComponents: []
  }
];

export const initialLogs = [
  {
    id: "LOG-001",
    timestamp: "2026-05-20T10:15:00Z",
    parentItemName: "Bicycle",
    qtyProduced: 2,
    status: "SUCCESS"
  },
  {
    id: "LOG-002",
    timestamp: "2026-05-20T11:45:00Z",
    parentItemName: "Drone",
    qtyProduced: 5,
    status: "BLOCKED",
    reason: "Insufficient: ESC (Speed Controller) (20 required, 0 available)"
  }
];
