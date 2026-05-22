import { useState, useEffect, useMemo } from 'react';
import { 
  Wrench, 
  Plus, 
  CheckCircle2, 
  AlertTriangle, 
  Clock, 
  Boxes, 
  AlertCircle, 
  X,
  ShieldCheck,
  TrendingUp
} from 'lucide-react';

export default function ProductionControl({ 
  items, 
  setItems, 
  productionOrders, 
  setProductionOrders, 
  addToast 
}) {
  // --- STATE ---
  const [selectedProductId, setSelectedProductId] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [activeFilter, setActiveFilter] = useState('ALL'); // 'ALL', 'Planned', 'In Progress', 'Completed', 'Blocked'
  const [useSubAssemblyStock, setUseSubAssemblyStock] = useState(false);

  // Filter list of final products and sub-assemblies (everything except Raw Materials)
  const manufacturableItems = useMemo(() => {
    return items.filter(item => item.category !== 'Raw Materials');
  }, [items]);

  useEffect(() => {
    if (selectedProductId && !manufacturableItems.some(item => item.id === selectedProductId)) {
      const timer = setTimeout(() => {
        setSelectedProductId(manufacturableItems[0]?.id || '');
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [selectedProductId, manufacturableItems]);

  const currentSelectedId = selectedProductId && manufacturableItems.some(item => item.id === selectedProductId)
    ? selectedProductId
    : (manufacturableItems[0]?.id || '');

  const selectedProduct = items.find(item => item.id === currentSelectedId);

  // --- HELPER: RESOLVE MANUFACTURING REQUIREMENTS ---
  // Calculates what raw materials and sub-assemblies are required, checking stock levels.
  const getManufacturingRequirements = (startItemId, orderQty, allItems, useSubStock) => {
    const reqs = {}; // Maps itemId -> requirement object
    const subAssemblyStockUsed = {}; // Maps itemId -> quantity consumed from stock

    const traverse = (id, multiplier) => {
      if (multiplier <= 0) return;
      const item = allItems.find(i => i.id === id);
      if (!item) return;

      const isRoot = (id === startItemId);

      // If useSubStock is enabled, and the item is an intermediate sub-assembly (not root),
      // and we have it in stock, consume as much as possible from stock
      if (!isRoot && useSubStock && item.category !== 'Raw Materials' && item.quantity > 0) {
        const availableStock = item.quantity;
        const consumedFromStock = Math.min(availableStock, multiplier);

        if (consumedFromStock > 0) {
          subAssemblyStockUsed[id] = (subAssemblyStockUsed[id] || 0) + consumedFromStock;
        }

        const remainder = multiplier - consumedFromStock;
        if (remainder > 0) {
          if (item.subComponents && item.subComponents.length > 0) {
            item.subComponents.forEach(sub => {
              traverse(sub.itemId, remainder * sub.qtyRequired);
            });
          } else {
            accumulate(id, remainder);
          }
        }
      } else {
        // Normal recursion down to leaf nodes
        if (item.subComponents && item.subComponents.length > 0) {
          item.subComponents.forEach(sub => {
            traverse(sub.itemId, multiplier * sub.qtyRequired);
          });
        } else {
          accumulate(id, multiplier);
        }
      }
    };

    const accumulate = (id, qty) => {
      const item = allItems.find(i => i.id === id);
      if (!item) return;
      if (!reqs[id]) {
        reqs[id] = {
          id: item.id,
          name: item.name,
          category: item.category,
          unit: item.unit || 'pcs',
          available: item.quantity || 0,
          threshold: item.lowStockThreshold || 0,
          required: 0,
          unitCost: item.unitCost || 0
        };
      }
      reqs[id].required += qty;
    };

    traverse(startItemId, orderQty);

    return {
      rawMaterials: Object.values(reqs),
      subAssemblies: Object.entries(subAssemblyStockUsed).map(([id, qty]) => {
        const item = allItems.find(i => i.id === id);
        return {
          id,
          name: item?.name || '',
          quantity: qty,
          unit: item?.unit || 'pcs',
          available: item?.quantity || 0
        };
      })
    };
  };

  // Compute requirements for current selection
  const requirements = selectedProduct 
    ? getManufacturingRequirements(currentSelectedId, quantity, items, useSubAssemblyStock)
    : { rawMaterials: [], subAssemblies: [] };

  // --- SHORTAGE ANALYSIS ---
  // A shortage occurs if:
  // 1. Critical Shortage: available < required (physical stock is insufficient)
  // 2. Safety Shortage: available - required < threshold (violates safety stock threshold)
  const checkShortages = (reqList) => {
    const critical = [];
    const safety = [];

    reqList.rawMaterials.forEach(rm => {
      const remainingStock = rm.available - rm.required;
      if (rm.available < rm.required) {
        critical.push({
          ...rm,
          missing: rm.required - rm.available
        });
      } else if (remainingStock < rm.threshold) {
        safety.push({
          ...rm,
          remaining: remainingStock,
          shortageOfThreshold: rm.threshold - remainingStock
        });
      }
    });

    return { critical, safety, hasShortage: critical.length > 0 || safety.length > 0 };
  };

  const currentShortages = checkShortages(requirements);

  // --- ACTIONS ---
  
  // Create a new production run
  const handleCreateOrder = async (e) => {
    e.preventDefault();
    if (!selectedProduct) return;

    if (currentShortages.hasShortage) {
      const lowMaterials = [];
      
      // Critical shortages
      currentShortages.critical.forEach(c => {
        lowMaterials.push(`${c.name} (${c.required - c.available} missing)`);
      });

      // Safety stock shortages
      currentShortages.safety.forEach(s => {
        lowMaterials.push(`${s.name} (${s.threshold - (s.available - s.required)} below safety)`);
      });

      const warningText = `Cannot add to queue. Stock levels are low for: ${lowMaterials.join(', ')}`;
      addToast(warningText, "error");
      return;
    }

    const totalCost = (selectedProduct.unitCost || 0) * quantity;
    const maxMFG = productionOrders.reduce((max, o) => {
      const match = o.id.match(/^MFG-(\d+)$/);
      return match ? Math.max(max, parseInt(match[1])) : max;
    }, 0);
    const orderId = `MFG-${(maxMFG + 1).toString().padStart(3, '0')}`;

    const newOrder = {
      id: orderId,
      itemId: currentSelectedId,
      itemName: selectedProduct.name,
      quantity: quantity,
      totalCost: totalCost,
      status: 'Planned',
      createdAt: new Date().toISOString(),
      useSubAssemblyStock: useSubAssemblyStock,
      reason: ''
    };

    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newOrder)
      });
      if (res.ok) {
        const savedOrder = await res.json();
        setProductionOrders(prev => [savedOrder, ...prev]);
        addToast(`Manufacturing order ${orderId} added to the queue.`, 'success');
        setQuantity(1);
      } else {
        const errorData = await res.json().catch(() => ({}));
        const errMsg = errorData.error || errorData.message || `Server returned status ${res.status}`;
        addToast(`Failed to save manufacturing order: ${errMsg}`, "error");
      }
    } catch (err) {
      console.error(err);
      addToast(`Network error creating production run: ${err.message || err}`, "error");
    }
  };

  // Delete an order log/run
  const handleDeleteOrder = async (orderId) => {
    if (window.confirm(`Are you sure you want to remove manufacturing order "${orderId}"?`)) {
      try {
        const res = await fetch(`/api/orders/${orderId}`, {
          method: 'DELETE'
        });
        if (res.ok) {
          setProductionOrders(prev => prev.filter(o => o.id !== orderId));
          addToast(`Order "${orderId}" removed from history.`, 'info');
        } else {
          const errorData = await res.json().catch(() => ({}));
          const errMsg = errorData.error || errorData.message || `Server returned status ${res.status}`;
          addToast(`Failed to delete order: ${errMsg}`, "error");
        }
      } catch (err) {
        console.error(err);
        addToast(`Network error deleting order: ${err.message || err}`, "error");
      }
    }
  };

  // Change the status of a manufacturing order
  const handleUpdateStatus = async (orderId, newStatus) => {
    const order = productionOrders.find(o => o.id === orderId);
    if (!order) return;

    if (order.status === newStatus) return;

    if (newStatus === 'Cancel Order') {
      if (!window.confirm(`Are you sure you want to cancel production order "${orderId}"? This action is permanent.`)) {
        return;
      }
    }

    if (newStatus === 'Planned' || newStatus === 'In Progress' || newStatus === 'Completed') {
      const reqs = getManufacturingRequirements(order.itemId, order.quantity, items, order.useSubAssemblyStock);
      const shortages = checkShortages(reqs);

      if (shortages.hasShortage) {
        const lowMaterials = [...shortages.critical, ...shortages.safety].map(c => c.name).join(', ');
        addToast(`Cannot update status: Stock levels are below safety thresholds for: ${lowMaterials}`, "error");
        return;
      }
    }

    let enteredReason = '';
    if (newStatus === 'Blocked') {
      const reason = window.prompt("Enter reason for blocking this order:", order.reason || "");
      if (reason === null) {
        // User cancelled, do not update the status
        return;
      }
      enteredReason = reason.trim() || 'Blocked manually';
    }

    if (newStatus === 'Completed') {
      // Perform final check before completing
      const reqs = getManufacturingRequirements(order.itemId, order.quantity, items, order.useSubAssemblyStock);
      const shortages = checkShortages(reqs);

      if (shortages.critical.length > 0) {
        addToast(`Cannot complete order: Insufficient stock of raw materials. Missing: ${shortages.critical.map(c => `${c.missing} ${c.unit} of ${c.name}`).join(', ')}`, 'error');
        return;
      }
    }

    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus, reason: enteredReason })
      });
      if (res.ok) {
        const updatedOrder = await res.json();
        setProductionOrders(prev => prev.map(o => o.id === orderId ? updatedOrder : o));
        
        if (newStatus === 'Completed') {
          // Re-fetch all items since server deducted inventory stock
          const itemsRes = await fetch('/api/items');
          if (itemsRes.ok) {
            const dataItems = await itemsRes.json();
            setItems(dataItems);
          }
          addToast(`Production order ${orderId} completed successfully! Stock levels updated.`, 'success');
        } else {
          addToast(`Production order status updated to ${newStatus}.`, 'success');
        }
      } else {
        const errorData = await res.json().catch(() => ({}));
        const errMsg = errorData.error || errorData.message || `Server returned status ${res.status}`;
        addToast(`Failed to update status: ${errMsg}`, "error");
      }
    } catch (err) {
      console.error(err);
      addToast(`Network error updating status: ${err.message || err}`, "error");
    }
  };

  // --- UTILS ---
  const formatCurrency = (val) => {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(val);
  };

  const getStatusBadgeClass = (status) => {
    switch (status) {
      case 'Completed': return 'bg-emerald-50 border-emerald-200 text-emerald-700';
      case 'In Progress': return 'bg-purple-50 border-purple-200 text-purple-700';
      case 'Blocked': return 'bg-rose-50 border-rose-200 text-rose-700';
      case 'Planned': return 'bg-blue-50 border-blue-200 text-blue-700';
      case 'Cancel Order': return 'bg-slate-50 border-slate-200 text-slate-500';
      default: return 'bg-slate-100 border-slate-200 text-slate-700';
    }
  };

  // Filter orders
  const filteredOrders = productionOrders.filter(order => {
    if (activeFilter === 'ALL') return true;
    return order.status === activeFilter;
  });

  return (
    <div className="space-y-8">
      
      {/* HEADER SUMMARY METRICS */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        
        {/* Active Orders */}
        <div className="p-5 rounded-2xl border border-slate-100 bg-white shadow-sm flex items-center space-x-4 hover:shadow-md hover:-translate-y-0.5 transition-all duration-300">
          <div className="p-3 bg-blue-50 rounded-xl text-blue-600">
            <Clock className="h-6 w-6" />
          </div>
          <div>
            <p className="text-sm font-medium text-slate-500">Active Queue</p>
            <h3 className="text-2xl font-bold text-slate-900 mt-0.5">
              {productionOrders.filter(o => o.status === 'Planned' || o.status === 'In Progress').length} orders
            </h3>
          </div>
        </div>

        {/* Completed Manufacture */}
        <div className="p-5 rounded-2xl border border-slate-100 bg-white shadow-sm flex items-center space-x-4 hover:shadow-md hover:-translate-y-0.5 transition-all duration-300">
          <div className="p-3 bg-emerald-50 rounded-xl text-emerald-600">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <div>
            <p className="text-sm font-medium text-slate-500">Completed Runs</p>
            <h3 className="text-2xl font-bold text-slate-900 mt-0.5">
              {productionOrders.filter(o => o.status === 'Completed').length} done
            </h3>
          </div>
        </div>

        {/* Blocked Orders */}
        <div className="p-5 rounded-2xl border border-slate-100 bg-white shadow-sm flex items-center space-x-4 hover:shadow-md hover:-translate-y-0.5 transition-all duration-300">
          <div className="p-3 bg-rose-50 rounded-xl text-rose-600">
            <AlertCircle className="h-6 w-6" />
          </div>
          <div>
            <p className="text-sm font-medium text-slate-500">Blocked Shortages</p>
            <h3 className="text-2xl font-bold text-slate-900 mt-0.5">
              {productionOrders.filter(o => o.status === 'Blocked').length} blocked
            </h3>
          </div>
        </div>

        {/* Manufacturing Value */}
        <div className="p-5 rounded-2xl border border-slate-100 bg-white shadow-sm flex items-center space-x-4 hover:shadow-md hover:-translate-y-0.5 transition-all duration-300">
          <div className="p-3 bg-indigo-50 rounded-xl text-indigo-600">
            <TrendingUp className="h-6 w-6" />
          </div>
          <div>
            <p className="text-sm font-medium text-slate-500">Total Run Cost</p>
            <h3 className="text-2xl font-bold text-slate-900 mt-0.5">
              {formatCurrency(productionOrders.reduce((sum, o) => sum + (o.status !== 'Cancel Order' ? o.totalCost : 0), 0))}
            </h3>
          </div>
        </div>

      </div>

      {/* DUAL CARD LAYOUT */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* LEFT COLUMN: NEW MANUFACTURING RUN FORM */}
        <div className="lg:col-span-5 space-y-6">
          
          <div className="bg-white border border-slate-100 rounded-2xl p-6 shadow-sm space-y-6">
            <div>
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Wrench className="h-5 w-5 text-indigo-600" />
                Configure Production
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Select an assembly, enter quantities, and preview material requirements against thresholds.
              </p>
            </div>

            <form onSubmit={handleCreateOrder} className="space-y-4">
              
              {/* Product Selection */}
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                  Select Target Assembly
                </label>
                <select
                  value={currentSelectedId}
                  onChange={(e) => {
                    setSelectedProductId(e.target.value);
                    setUseSubAssemblyStock(false);
                  }}
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-sm font-semibold text-slate-700 bg-slate-50/50 cursor-pointer"
                >
                  {manufacturableItems.map(item => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
                {selectedProduct && (
                  <p className="text-xs font-medium text-slate-400 mt-1.5 px-1">
                    Current Inventory: <strong>{selectedProduct.quantity} {selectedProduct.unit}</strong>
                  </p>
                )}
              </div>

              {/* Quantity Selector */}
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                  Quantity to Manufacture
                </label>
                <div className="flex gap-2">
                  <input 
                    type="number"
                    min="1"
                    required
                    value={quantity}
                    onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                    className="flex-1 px-3.5 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-sm font-bold text-slate-800 bg-slate-50/50"
                  />
                  <div className="flex rounded-xl border border-slate-200 overflow-hidden bg-slate-50">
                    <button 
                      type="button"
                      onClick={() => setQuantity(q => Math.max(1, q - 1))}
                      className="px-3.5 hover:bg-slate-100 transition text-slate-600 font-bold"
                    >
                      -
                    </button>
                    <button 
                      type="button"
                      onClick={() => setQuantity(q => q + 1)}
                      className="px-3.5 border-l border-slate-200 hover:bg-slate-100 transition text-slate-600 font-bold"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              {/* Sub-Assembly Stock Toggle */}
              <div className="flex items-center space-x-3 p-3 bg-slate-50 border border-slate-200 rounded-xl">
                <input
                  id="useSubAssemblyStock"
                  type="checkbox"
                  checked={useSubAssemblyStock}
                  onChange={(e) => setUseSubAssemblyStock(e.target.checked)}
                  className="h-4 w-4 text-indigo-600 focus:ring-indigo-500/20 border-slate-300 rounded cursor-pointer accent-indigo-600"
                />
                <div className="flex flex-col cursor-pointer select-none" onClick={() => setUseSubAssemblyStock(!useSubAssemblyStock)}>
                  <label htmlFor="useSubAssemblyStock" className="text-xs font-bold text-slate-700 cursor-pointer">
                    Use existing Sub-Assembly stock if available
                  </label>
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    Consume pre-assembled parts from stock instead of their raw components.
                  </p>
                </div>
              </div>

              {/* PRE-CHECK SUMMARY ALERT */}
              {selectedProduct && (
                <div className={`p-4 rounded-2xl border flex gap-3 ${
                  currentShortages.critical.length > 0 
                    ? 'bg-rose-50 border-rose-200 text-rose-800' 
                    : currentShortages.safety.length > 0 
                    ? 'bg-amber-50 border-amber-200 text-amber-800'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                }`}>
                  {currentShortages.critical.length > 0 ? (
                    <AlertCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
                  ) : currentShortages.safety.length > 0 ? (
                    <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                  ) : (
                    <ShieldCheck className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider">
                      {currentShortages.critical.length > 0 ? 'Production Blocked' : currentShortages.safety.length > 0 ? 'Safety Stock Warning (Cannot Manufacture)' : 'Ready to Manufacture'}
                    </h4>
                    <p className="text-[11px] mt-0.5 opacity-90 leading-relaxed">
                      {currentShortages.critical.length > 0 ? (
                        <span>
                          I won't be able to manufacture because stock levels are low. Critically short: <strong>{currentShortages.critical.map(c => `${c.name} (need ${c.required} ${c.unit}, have ${c.available} ${c.unit})`).join(', ')}</strong>.
                        </span>
                      ) : currentShortages.safety.length > 0 ? (
                        <span>
                          I won't be able to manufacture because stock levels are low (safety stock threshold violated). Below threshold: <strong>{currentShortages.safety.map(s => `${s.name} (need ${s.required} ${s.unit}, have ${s.available} ${s.unit}, threshold: ${s.threshold} ${s.unit})`).join(', ')}</strong>.
                        </span>
                      ) : (
                        'All components and safety thresholds are verified and fully available in raw materials inventory.'
                      )}
                    </p>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={currentShortages.hasShortage}
                className={`w-full py-3 rounded-xl text-white font-bold text-sm shadow-sm transition flex items-center justify-center gap-1.5 ${
                  currentShortages.hasShortage
                    ? 'bg-slate-300 text-slate-500 cursor-not-allowed border-slate-200'
                    : 'bg-indigo-600 hover:bg-indigo-700 shadow-indigo-600/10 hover:shadow-lg'
                }`}
              >
                <Plus className="h-4 w-4" /> Add to Manufacturing Queue
              </button>

            </form>
          </div>

        </div>

        {/* RIGHT COLUMN: MANUFACTURING QUEUE */}
        <div className="lg:col-span-7 space-y-6">
          
          <div className="bg-white border border-slate-100 rounded-2xl p-6 shadow-sm space-y-6">
            
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <Boxes className="h-5 w-5 text-indigo-600" />
                  Manufacturing Dashboard
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Monitor the lifecycle of active production orders and execute completion.
                </p>
              </div>

              {/* Status filter buttons */}
              <div className="flex flex-wrap gap-1.5 p-1 bg-slate-50 border border-slate-100 rounded-xl">
                {['ALL', 'Planned', 'In Progress', 'Completed', 'Blocked', 'Cancel Order'].map(filter => (
                  <button
                    key={filter}
                    onClick={() => setActiveFilter(filter)}
                    className={`px-2.5 py-1.5 rounded-lg text-[10px] font-bold transition-all ${
                      activeFilter === filter 
                        ? 'bg-slate-900 text-white shadow-sm' 
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {filter}
                  </button>
                ))}
              </div>
            </div>

            {/* QUEUE/ORDERS TABLE */}
            <div className="border border-slate-100 rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200">
                  <thead className="bg-slate-50/70">
                    <tr>
                      <th className="px-5 py-3 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">Run ID</th>
                      <th className="px-5 py-3 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">Item Details</th>
                      <th className="px-5 py-3 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">Total Valuation</th>
                      <th className="px-5 py-3 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">Status</th>
                      <th className="px-5 py-3 text-right text-xs font-bold text-slate-500 uppercase tracking-wider">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-slate-200 text-xs">
                    {filteredOrders.length === 0 ? (
                      <tr>
                        <td colSpan="5" className="text-center py-16 text-slate-400">
                          No production runs in this category.
                        </td>
                      </tr>
                    ) : (
                      filteredOrders.map(order => {
                        const isTerminal = order.status === 'Completed' || order.status === 'Cancel Order';
                        
                        return (
                          <tr key={order.id} className="hover:bg-slate-50/30 transition-colors">
                            
                            {/* Run ID */}
                            <td className="px-5 py-4 whitespace-nowrap">
                              <span className="font-mono font-bold text-slate-500">{order.id}</span>
                              <span className="text-[9px] text-slate-400 block font-medium mt-0.5">
                                {new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            </td>

                            {/* Item Details */}
                            <td className="px-5 py-4">
                              <div className="font-bold text-slate-900 text-sm">{order.itemName}</div>
                              <div className="text-[10px] text-slate-500 mt-0.5 flex gap-2">
                                <span>Qty: <strong>{order.quantity} units</strong></span>
                              </div>
                            </td>

                            {/* Total Valuation */}
                            <td className="px-5 py-4 whitespace-nowrap">
                              <span className="font-extrabold text-slate-800 text-sm">{formatCurrency(order.totalCost)}</span>
                              <span className="text-[9px] text-slate-400 block font-medium mt-0.5">
                                {order.quantity} × {formatCurrency(order.totalCost / order.quantity)}
                              </span>
                            </td>

                            {/* Status */}
                            <td className="px-5 py-4 whitespace-nowrap">
                              <span className={`px-2.5 py-1 rounded-full border text-[10px] font-bold ${getStatusBadgeClass(order.status)}`}>
                                {order.status}
                              </span>
                              
                              {/* Blocked Reason */}
                              {order.status === 'Blocked' && order.reason && (
                                <p className="text-[9px] text-rose-500 mt-1 max-w-[200px] whitespace-normal font-medium leading-relaxed">
                                  {order.reason}
                                </p>
                              )}
                            </td>

                            {/* Actions */}
                            <td className="px-5 py-4 whitespace-nowrap text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                
                                {/* Status updates dropdown for active states */}
                                {!isTerminal ? (
                                  <>
                                    <select
                                      value={order.status}
                                      onChange={(e) => handleUpdateStatus(order.id, e.target.value)}
                                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 font-bold bg-white text-[11px] text-slate-700 cursor-pointer focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                    >
                                      <option value="Planned" disabled={order.status === 'Blocked' && !order.reason}>Planned</option>
                                      <option value="In Progress">In Progress</option>
                                      <option value="Completed">Completed</option>
                                      <option value="Blocked">Blocked</option>
                                      <option value="Cancel Order">Cancel Order</option>
                                    </select>
                                  </>
                                ) : (
                                  <span className="text-[10px] text-slate-400 font-semibold px-2">
                                    Archived
                                  </span>
                                )}

                                {/* Delete log option */}
                                <button
                                  onClick={() => handleDeleteOrder(order.id)}
                                  className="text-slate-400 hover:text-rose-500 p-1.5 rounded-lg hover:bg-slate-100 transition"
                                  title="Delete Record"
                                >
                                  <X className="h-4 w-4" />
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

            {/* Footer usage tip */}
            <div className="text-[10px] text-slate-400 bg-slate-50/50 p-4 rounded-xl border border-slate-100 leading-relaxed">
              💡 <strong>How deduction works:</strong> Transitioning an order status to <strong>"Completed"</strong> will automatically deduct the required raw materials and stocked intermediate sub-assemblies (if selected) from the inventory state, and increment the manufactured item's stock. Completed runs become permanent records and cannot be reverted to prevent stock rollbacks.
            </div>

          </div>

        </div>

      </div>

    </div>
  );
}
