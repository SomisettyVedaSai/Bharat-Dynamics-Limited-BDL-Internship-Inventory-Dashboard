import { useState } from 'react';
import { 
  Search, 
  Plus, 
  Edit3, 
  Trash2, 
  Layers, 
  IndianRupee, 
  AlertTriangle, 
  X,
  Boxes,
  Activity
} from 'lucide-react';

export default function RawMaterialsInventory({ items, setItems, addToast }) {
  // --- STATE ---
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL', 'IN_STOCK', 'LOW_STOCK', 'OUT_OF_STOCK'
  
  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState('add'); // 'add' or 'edit'
  const [editingItem, setEditingItem] = useState(null);

  // Form State
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState(0);
  const [unitCost, setUnitCost] = useState(0);
  const [unit, setUnit] = useState('pcs');
  const [lowStockThreshold, setLowStockThreshold] = useState(10);

  // --- DERIVED RAW MATERIALS ---
  const rawMaterials = items.filter(item => item.category === 'Raw Materials');

  // --- STATS COMPUTATIONS ---
  const totalCount = rawMaterials.length;
  
  const totalValuation = rawMaterials.reduce((sum, item) => {
    return sum + (item.quantity * item.unitCost);
  }, 0);

  const lowStockItems = rawMaterials.filter(item => {
    return item.quantity > 0 && item.quantity <= (item.lowStockThreshold || 10);
  });

  const outOfStockItems = rawMaterials.filter(item => item.quantity === 0);



  // --- HANDLERS ---
  const handleOpenAddModal = () => {
    setModalMode('add');
    setEditingItem(null);
    setName('');
    setQuantity(0);
    setUnitCost(0);
    setUnit('pcs');
    setLowStockThreshold(10);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (item) => {
    setModalMode('edit');
    setEditingItem(item);
    setName(item.name);
    setQuantity(item.quantity);
    setUnitCost(item.unitCost);
    setUnit(item.unit);
    setLowStockThreshold(item.lowStockThreshold || 10);
    setIsModalOpen(true);
  };

  const handleDeleteItem = async (itemId, itemName) => {
    if (window.confirm(`Are you sure you want to delete the raw material "${itemName}" (${itemId})? This will also remove it from any assembly BOM trees.`)) {
      try {
        const res = await fetch(`/api/items/${itemId}`, {
          method: 'DELETE'
        });
        if (res.ok) {
          // Re-fetch all items to keep state in sync
          const itemsRes = await fetch('/api/items');
          if (itemsRes.ok) {
            const dataItems = await itemsRes.json();
            setItems(dataItems);
          }
          if (addToast) {
            addToast(`Raw material "${itemName}" deleted successfully.`, 'info');
          }
        } else {
          if (addToast) addToast("Failed to delete raw material on server.", "error");
        }
      } catch (err) {
        console.error(err);
        if (addToast) addToast("Network error deleting raw material.", "error");
      }
    }
  };

  const generateNextId = () => {
    const ids = items.map(item => {
      const match = item.id.match(/^ITEM-(\d+)$/);
      return match ? parseInt(match[1]) : 0;
    });
    const maxVal = ids.length > 0 ? Math.max(...ids) : 0;
    return `ITEM-${(maxVal + 1).toString().padStart(3, '0')}`;
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;

    if (modalMode === 'add') {
      const newId = generateNextId();
      const newItem = {
        id: newId,
        name: name.trim(),
        category: 'Raw Materials',
        quantity: Number(quantity),
        unitCost: Number(unitCost),
        unit: unit.trim(),
        lowStockThreshold: Number(lowStockThreshold),
        subComponents: []
      };

      try {
        const res = await fetch('/api/items', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(newItem)
        });
        if (res.ok) {
          const created = await res.json();
          setItems(prev => [...prev, created]);
          if (addToast) {
            addToast(`Raw material "${name.trim()}" added successfully.`, 'success');
          }
        } else {
          if (addToast) addToast("Failed to create raw material on server.", "error");
        }
      } catch (err) {
        console.error(err);
        if (addToast) addToast("Network error creating raw material.", "error");
      }
    } else {
      // Edit mode
      const updatedItem = {
        ...editingItem,
        name: name.trim(), 
        quantity: Number(quantity), 
        unitCost: Number(unitCost), 
        unit: unit.trim(),
        lowStockThreshold: Number(lowStockThreshold)
      };

      try {
        const res = await fetch(`/api/items/${editingItem.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(updatedItem)
        });
        if (res.ok) {
          const saved = await res.json();
          setItems(prev => prev.map(item => item.id === editingItem.id ? saved : item));
          if (addToast) {
            addToast(`Raw material "${name.trim()}" updated successfully.`, 'success');
          }
        } else {
          if (addToast) addToast("Failed to update raw material on server.", "error");
        }
      } catch (err) {
        console.error(err);
        if (addToast) addToast("Network error updating raw material.", "error");
      }
    }

    setIsModalOpen(false);
  };

  // --- FILTERING LOGIC ---
  const filteredMaterials = rawMaterials.filter(item => {
    // Search term
    const matchesSearch = 
      item.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
      item.id.toLowerCase().includes(searchTerm.toLowerCase());
    
    if (!matchesSearch) return false;

    // Status filter
    const threshold = item.lowStockThreshold || 10;
    if (statusFilter === 'IN_STOCK') {
      return item.quantity > threshold;
    } else if (statusFilter === 'LOW_STOCK') {
      return item.quantity > 0 && item.quantity <= threshold;
    } else if (statusFilter === 'OUT_OF_STOCK') {
      return item.quantity === 0;
    }

    return true;
  });

  const formatCurrency = (val) => {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(val);
  };

  const getStockStatus = (qty, threshold) => {
    if (qty === 0) return { label: 'Out of Stock', colorClass: 'bg-rose-50 border-rose-200 text-rose-700' };
    if (qty <= threshold) return { label: 'Low Stock', colorClass: 'bg-amber-50 border-amber-200 text-amber-700' };
    return { label: 'In Stock', colorClass: 'bg-emerald-50 border-emerald-200 text-emerald-700' };
  };

  return (
    <div className="space-y-6">
      
      {/* 1. TOP METRICS CARDS */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        
        {/* Total Raw Materials */}
        <div className="p-5 rounded-2xl border border-slate-100 bg-white shadow-sm flex items-center space-x-4 hover:shadow-md hover:-translate-y-0.5 transition-all duration-300">
          <div className="p-3 bg-indigo-50 rounded-xl text-indigo-600">
            <Layers className="h-6 w-6" />
          </div>
          <div>
            <p className="text-sm font-medium text-slate-500">Total Materials</p>
            <h3 className="text-2xl font-bold text-slate-900 mt-0.5">{totalCount} items</h3>
          </div>
        </div>

        {/* Total Valuation */}
        <div className="p-5 rounded-2xl border border-slate-100 bg-white shadow-sm flex items-center space-x-4 hover:shadow-md hover:-translate-y-0.5 transition-all duration-300">
          <div className="p-3 bg-emerald-50 rounded-xl text-emerald-600">
            <IndianRupee className="h-6 w-6" />
          </div>
          <div>
            <p className="text-sm font-medium text-slate-500">Stock Valuation</p>
            <h3 className="text-2xl font-bold text-slate-900 mt-0.5">{formatCurrency(totalValuation)}</h3>
          </div>
        </div>

        {/* Low Stock Warning */}
        <div 
          onClick={() => setStatusFilter(statusFilter === 'LOW_STOCK' ? 'ALL' : 'LOW_STOCK')}
          className={`p-5 rounded-2xl border cursor-pointer transition-all duration-300 flex items-center space-x-4 ${
            statusFilter === 'LOW_STOCK' ? 'ring-2 ring-amber-500 border-transparent bg-amber-50/10' : 'border-slate-100 bg-white shadow-sm hover:shadow-md hover:-translate-y-0.5'
          }`}
        >
          <div className="p-3 bg-amber-50 rounded-xl text-amber-600">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <div>
            <p className="text-sm font-medium text-slate-500">Low Stock Parts</p>
            <h3 className="text-2xl font-bold text-slate-900 mt-0.5">{lowStockItems.length} warning{lowStockItems.length !== 1 && 's'}</h3>
          </div>
        </div>

        {/* Out of Stock Warning */}
        <div 
          onClick={() => setStatusFilter(statusFilter === 'OUT_OF_STOCK' ? 'ALL' : 'OUT_OF_STOCK')}
          className={`p-5 rounded-2xl border cursor-pointer transition-all duration-300 flex items-center space-x-4 ${
            statusFilter === 'OUT_OF_STOCK' ? 'ring-2 ring-rose-500 border-transparent bg-rose-50/10' : 'border-slate-100 bg-white shadow-sm hover:shadow-md hover:-translate-y-0.5'
          }`}
        >
          <div className="p-3 bg-rose-50 rounded-xl text-rose-600">
            <Activity className="h-6 w-6" />
          </div>
          <div>
            <p className="text-sm font-medium text-slate-500">Out of Stock</p>
            <h3 className="text-2xl font-bold text-slate-900 mt-0.5">{outOfStockItems.length} critical</h3>
          </div>
        </div>

      </div>

      {/* 2. FILTER & ACTION BAR */}
      <div className="bg-white border border-slate-100 rounded-2xl p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        
        {/* Search */}
        <div className="flex-1 relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input 
            type="text"
            placeholder="Search raw materials by name or ID..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition text-sm text-slate-700 bg-slate-50/50"
          />
        </div>

        {/* Filters and Add button */}
        <div className="flex flex-wrap items-center gap-3">
          
          {/* Status selector */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Status:</span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 bg-white cursor-pointer hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 transition-all duration-200"
            >
              <option value="ALL">All Materials</option>
              <option value="IN_STOCK">In Stock Only</option>
              <option value="LOW_STOCK">Low Stock Only</option>
              <option value="OUT_OF_STOCK">Out of Stock Only</option>
            </select>
          </div>

          <button 
            onClick={handleOpenAddModal}
            className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-4 py-2.5 rounded-xl shadow-sm hover:shadow transition flex items-center gap-1.5"
          >
            <Plus className="h-4 w-4" /> Add Raw Material
          </button>
        </div>
      </div>

      {/* 3. TABLE GRID */}
      <div className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50/70">
              <tr>
                <th scope="col" className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">Item ID</th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">Material Name</th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">Available Stock</th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">Unit Cost</th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">Valuation</th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">Threshold</th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">Status</th>
                <th scope="col" className="px-6 py-3 text-right text-xs font-bold text-slate-500 uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-200">
              {filteredMaterials.length === 0 ? (
                <tr>
                  <td colSpan="8" className="text-center py-16 text-slate-400 text-sm">
                    No matching raw materials found.
                  </td>
                </tr>
              ) : (
                filteredMaterials.map(item => {
                  const stockValue = item.quantity * item.unitCost;
                  const threshold = item.lowStockThreshold || 10;
                  const status = getStockStatus(item.quantity, threshold);

                  return (
                    <tr key={item.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-mono text-slate-500 font-medium">
                        {item.id}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-bold text-slate-900">
                        {item.name}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-bold text-slate-700">
                        {item.quantity} <span className="text-slate-400 text-xs font-normal">{item.unit}</span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-slate-600">
                        {formatCurrency(item.unitCost)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-extrabold text-slate-900">
                        {formatCurrency(stockValue)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500">
                        {threshold} <span className="text-slate-400 text-xs">{item.unit}</span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm">
                        <span className={`px-2.5 py-1 rounded-full border text-xs font-bold ${status.colorClass}`}>
                          {status.label}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => handleOpenEditModal(item)}
                            title="Edit Stock & Pricing"
                            className="text-slate-600 hover:text-slate-800 p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteItem(item.id, item.name)}
                            title="Delete Material"
                            className="text-rose-500 hover:text-rose-700 p-1.5 rounded-lg hover:bg-rose-50 transition-colors"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. MODAL DIALOG */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm transition-all duration-300">
          <div className="relative bg-white rounded-2xl max-w-md w-full shadow-2xl overflow-hidden border border-slate-200 flex flex-col">
            
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <div>
                <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <Boxes className="h-5 w-5 text-indigo-600" />
                  {modalMode === 'add' ? 'Add Raw Material' : `Edit Raw Material: ${editingItem?.name}`}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Define the base material details for physical stock and unit price calculations.
                </p>
              </div>
              <button 
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSave} className="p-6 space-y-4">
              
              {/* Item Name */}
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                  Material Name
                </label>
                <input 
                  type="text"
                  required
                  placeholder="e.g. Aluminum Tube 20mm"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-sm text-slate-700 bg-slate-50/50"
                />
              </div>

              {/* Quantity and Unit */}
              <div className="grid grid-cols-2 gap-4">
                 <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                    Available Stock {unit ? `(${unit})` : ''}
                  </label>
                  <input 
                    type="number"
                    min="0"
                    required
                    value={quantity}
                    onChange={(e) => setQuantity(Math.max(0, Number(e.target.value)))}
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-sm text-slate-800 font-bold bg-slate-50/50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                    Measurement Unit
                  </label>
                  <input 
                    type="text"
                    required
                    placeholder="pcs, kg, meters"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-sm text-slate-700 bg-slate-50/50"
                  />
                </div>
              </div>

              {/* Price and Stock threshold */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                    Unit Price (₹)
                  </label>
                  <input 
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={unitCost}
                    onChange={(e) => setUnitCost(Math.max(0, parseFloat(e.target.value) || 0))}
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-sm text-slate-800 font-bold bg-slate-50/50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                    Low Stock Threshold {unit ? `(${unit})` : ''}
                  </label>
                  <input 
                    type="number"
                    min="0"
                    required
                    value={lowStockThreshold}
                    onChange={(e) => setLowStockThreshold(Math.max(0, Number(e.target.value)))}
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-sm text-slate-700 bg-slate-50/50"
                  />
                </div>
              </div>

              {/* Info alert */}
              <div className="text-[11px] text-slate-500 bg-slate-50 border border-slate-100 p-3 rounded-xl">
                Note: Setting the unit price propagates dynamically across all BOM calculations and assemblies referencing this raw material.
              </div>

              {/* Actions */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
                <button 
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 text-sm font-semibold transition"
                >
                  Cancel
                </button>
                <button 
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm hover:shadow transition"
                >
                  {modalMode === 'add' ? 'Create Material' : 'Save Changes'}
                </button>
              </div>

            </form>

          </div>
        </div>
      )}

    </div>
  );
}
