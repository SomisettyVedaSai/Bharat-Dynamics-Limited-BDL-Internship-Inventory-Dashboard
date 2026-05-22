import { useState, useEffect, useRef, Fragment } from 'react';
import { 
  ChevronRight, 
  ChevronDown, 
  Search, 
  Plus, 
  Edit3, 
  Trash2,
  CheckCircle2
} from 'lucide-react';

const formatCurrency = (val) => {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(val);
};

// RECURSIVE NESTED SUB-COMPONENTS TABLE (No Available Stock, pure BOM planning)
const NestedSubComponents = ({ parentId, items }) => {
  const [nestedExpanded, setNestedExpanded] = useState({});

  const parent = items.find(i => i.id === parentId);
  if (!parent || !parent.subComponents || parent.subComponents.length === 0) return null;

  const toggleNested = (subId) => {
    setNestedExpanded(prev => ({
      ...prev,
      [subId]: !prev[subId]
    }));
  };

  return (
    <div className="pl-6 pr-4 py-3 bg-slate-50/80 border-t border-slate-100/80">
      <div className="rounded-xl border border-slate-200 overflow-hidden shadow-inner bg-white">
        <table className="min-w-full divide-y divide-slate-200">
          <thead className="bg-slate-100/60">
            <tr>
              <th scope="col" className="w-10"></th>
              <th scope="col" className="px-4 py-2.5 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">Sub-Component</th>
              <th scope="col" className="px-4 py-2.5 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">Qty Req. (per parent)</th>
              <th scope="col" className="px-4 py-2.5 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">Unit Price</th>
              <th scope="col" className="px-4 py-2.5 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">Total Cost</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-slate-100">
            {parent.subComponents.map((sub, index) => {
              const subItem = items.find(i => i.id === sub.itemId);
              if (!subItem) return null;
              const costContribution = sub.qtyRequired * subItem.unitCost;
              const isSubExpanded = !!nestedExpanded[sub.itemId];
              const hasSubChildren = subItem.subComponents && subItem.subComponents.length > 0;

              return (
                <Fragment key={`${sub.itemId}-${index}`}>
                  <tr className="hover:bg-slate-50/50 transition-colors">
                    {/* Expand Toggle */}
                    <td className="px-4 py-2 text-center w-10">
                      {hasSubChildren && (
                        <button 
                          onClick={() => toggleNested(sub.itemId)}
                          className="text-slate-400 hover:text-slate-600 transition"
                        >
                          {isSubExpanded ? (
                            <ChevronDown className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5" />
                          )}
                        </button>
                      )}
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap text-sm font-medium text-slate-800">
                      {subItem.name}
                      <span className="ml-1.5 text-xs text-slate-400 font-mono">({subItem.id})</span>
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap text-sm text-slate-600">
                      {sub.qtyRequired} <span className="text-xs text-slate-400">{subItem.unit}</span>
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap text-sm text-slate-500">
                      {formatCurrency(subItem.unitCost)}
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap text-sm text-slate-900 font-bold">
                      <div className="flex items-center gap-1.5">
                        <span>{formatCurrency(costContribution)}</span>
                        {hasSubChildren && (
                          <span className="text-[9px] text-indigo-500 bg-indigo-50 border border-indigo-100 px-1 py-0.5 rounded font-bold font-mono" title="BOM computed cost summation">BOM</span>
                        )}
                      </div>
                    </td>
                  </tr>
                  {/* Recursive Level (Grandchildren, etc.) */}
                  {hasSubChildren && isSubExpanded && (
                    <tr>
                      <td colSpan="5" className="p-0 border-b border-slate-100">
                        <NestedSubComponents parentId={sub.itemId} items={items} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default function InventoryTable({
  items,
  selectedCategory,
  setSelectedCategory,
  selectedRootProductId,
  setSelectedRootProductId,
  highlightedItemId,
  onEditItem,
  onDeleteItem,
  onOpenAddItemModal,
  viewMode = 'finished_goods'
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [onlyShowBOMComponents, setOnlyShowBOMComponents] = useState(true);
  const [expandedRows, setExpandedRows] = useState({});
  const rowRefs = useRef({});

  // Auto-scroll to highlighted item and expand it if selected from other panels
  useEffect(() => {
    if (highlightedItemId && rowRefs.current[highlightedItemId]) {
      rowRefs.current[highlightedItemId].scrollIntoView({
        behavior: 'smooth',
        block: 'center'
      });
      setExpandedRows(prev => ({
        ...prev,
        [highlightedItemId]: true
      }));
    }
  }, [highlightedItemId]);



  // Helper to compute consolidated requirements for exactly 1 unit of rootId
  const getConsolidatedRequirements = (rootId) => {
    const reqs = {};
    const queue = [{ itemId: rootId, multiplier: 1 }];
    
    while (queue.length > 0) {
      const { itemId, multiplier } = queue.shift();
      const item = items.find(i => i.id === itemId);
      if (!item) continue;
      
      if (itemId !== rootId) {
        reqs[itemId] = (reqs[itemId] || 0) + multiplier;
      }
      
      if (item.subComponents) {
        item.subComponents.forEach(sub => {
          queue.push({
            itemId: sub.itemId,
            multiplier: multiplier * sub.qtyRequired
          });
        });
      }
    }
    return reqs;
  };

  const requirements = getConsolidatedRequirements(selectedRootProductId);

  // Filter items
  const filteredItems = items.filter(item => {
    // 1. View Mode Category segregation
    const isFinishedGood = item.category === 'Finished Goods';
    const matchesViewMode = viewMode === 'finished_goods' ? isFinishedGood : !isFinishedGood;
    if (!matchesViewMode) return false;

    // 2. Search filter
    const matchesSearch = 
      item.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
      item.id.toLowerCase().includes(searchTerm.toLowerCase());
    if (!matchesSearch) return false;

    // 3. Category Filter (for materials mode)
    if (viewMode === 'materials' && selectedCategory !== 'ALL') {
      if (item.category !== selectedCategory) return false;
    }

    // 4. BOM Component filter (if enabled in materials mode)
    if (viewMode === 'materials' && onlyShowBOMComponents) {
      if (!requirements[item.id] || requirements[item.id] <= 0) return false;
    }

    return true;
  });

  const toggleRow = (itemId) => {
    setExpandedRows(prev => ({
      ...prev,
      [itemId]: !prev[itemId]
    }));
  };



  const activeParentProduct = items.find(i => i.id === selectedRootProductId);

  return (
    <div className="bg-white border border-slate-100 rounded-2xl p-5 shadow-sm flex flex-col h-full">
      
      {/* Top Search & Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        
        {/* Left Search input */}
        <div className="flex-1 relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input 
            type="text"
            placeholder={viewMode === 'finished_goods' ? "Search finished goods..." : "Search components..."}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition text-sm text-slate-700 bg-slate-50/50"
          />
        </div>

        {/* Right contextual filters */}
        <div className="flex flex-wrap items-center gap-3">
          {viewMode === 'finished_goods' && (
            <span className="text-xs text-indigo-600 bg-indigo-50 border border-indigo-100 px-3 py-2 rounded-xl font-medium flex items-center gap-1.5 shadow-sm">
              <CheckCircle2 className="h-4 w-4 text-indigo-600" />
              Click any product to set active BOM context
            </span>
          )}

          {viewMode === 'materials' && (
            <>
              {/* Parent BOM Context dropdown */}
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">For Product:</span>
                <select
                  value={selectedRootProductId}
                  onChange={(e) => setSelectedRootProductId(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 bg-white cursor-pointer hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 transition-all duration-200"
                >
                  {items.filter(i => i.category === 'Finished Goods').map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>

              {/* Only show parts checkbox */}
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 cursor-pointer bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl hover:bg-slate-100/70 transition">
                <input 
                  type="checkbox"
                  checked={onlyShowBOMComponents}
                  onChange={(e) => setOnlyShowBOMComponents(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500/20 h-4 w-4 cursor-pointer"
                />
                Show only BOM components
              </label>

              {/* Category selector */}
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 bg-white cursor-pointer hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 transition-all duration-200"
              >
                <option value="ALL">All Categories</option>
                <option value="Sub-Assembly">Sub-Assembly</option>
                <option value="Raw Materials">Raw Materials</option>
              </select>
            </>
          )}

          <button 
            onClick={onOpenAddItemModal}
            className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-4 py-2.5 rounded-xl shadow-sm hover:shadow transition flex items-center gap-1.5"
          >
            <Plus className="h-4 w-4" /> Add Item
          </button>
        </div>
      </div>

      {/* Main Table Container */}
      <div className="overflow-x-auto border border-slate-100 rounded-2xl">
        <table className="min-w-full divide-y divide-slate-200">
          <thead className="bg-slate-50/70">
            <tr>
              <th scope="col" className="w-12 px-4 py-3 text-center"></th>
              <th scope="col" className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">Item ID</th>
              <th scope="col" className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">Item Name</th>
              <th scope="col" className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">Category</th>
              <th scope="col" className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">
                {viewMode === 'finished_goods' ? 'Quantity' : 'Qty Required'}
              </th>
              <th scope="col" className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">Unit Price</th>
              <th scope="col" className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">Total Cost</th>
              <th scope="col" className="px-6 py-3 text-right text-xs font-bold text-slate-500 uppercase tracking-wider">Actions</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-slate-200">
            {filteredItems.length === 0 ? (
              <tr>
                <td colSpan="8" className="text-center py-16 text-slate-400 text-sm">
                  {viewMode === 'materials' && onlyShowBOMComponents 
                    ? `No components are required for ${activeParentProduct?.name || 'this item'}'s BOM.`
                    : "No Bill of Materials items found."
                  }
                </td>
              </tr>
            ) : (
              filteredItems.map(item => {
                const isExpanded = !!expandedRows[item.id];
                const isHighlighted = highlightedItemId === item.id;
                const hasChildren = item.subComponents && item.subComponents.length > 0;
                
                // Active Root Selection Highlight in finished_goods mode
                const isActiveRoot = viewMode === 'finished_goods' && item.id === selectedRootProductId;

                // Calculate quantities and prices based on hierarchy rules
                let displayQty;
                let displayUnitPrice;
                let displayTotalCost;

                if (viewMode === 'finished_goods') {
                  // Fixed to 1 for Bicycle/Finished Goods
                  displayQty = 1;
                  displayUnitPrice = null; // Remove Unit Cost at Bicycle level
                  displayTotalCost = item.unitCost; // Dynamically rolled up total cost
                } else {
                  // Materials & Parts mode: calculate consolidated requirements per 1 unit of root
                  displayQty = requirements[item.id] || 0;
                  displayUnitPrice = item.unitCost;
                  displayTotalCost = displayQty * displayUnitPrice;
                }

                return (
                  <Fragment key={item.id}>
                    <tr 
                      ref={el => rowRefs.current[item.id] = el}
                      onClick={() => {
                        if (viewMode === 'finished_goods') {
                          setSelectedRootProductId(item.id);
                        }
                      }}
                      className={`hover:bg-slate-50/50 transition-all duration-200 cursor-pointer ${
                        isActiveRoot ? 'bg-indigo-50/30 ring-2 ring-indigo-500 ring-inset' : ''
                      } ${
                        isHighlighted ? 'bg-indigo-50/40 border-l-4 border-l-indigo-600 animate-pulse' : ''
                      }`}
                    >
                      {/* Expand Chevron Column */}
                      <td className="px-4 py-4 text-center whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        {hasChildren && (
                          <button 
                            onClick={() => toggleRow(item.id)}
                            className="text-slate-400 hover:text-indigo-600 p-1.5 rounded-lg hover:bg-slate-100 transition"
                          >
                            {isExpanded ? (
                              <ChevronDown className="h-4 w-4" />
                            ) : (
                              <ChevronRight className="h-4 w-4" />
                            )}
                          </button>
                        )}
                      </td>
                      
                      {/* ID Column */}
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-mono text-slate-400">
                        {item.id}
                      </td>

                      {/* Name Column */}
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-bold text-slate-900">
                        <div className="flex items-center gap-2">
                          <span>{item.name}</span>
                          {isActiveRoot && (
                            <span className="text-[10px] bg-indigo-600 text-white border border-indigo-700 px-2 py-0.5 rounded-full font-semibold shadow-sm">
                              Active BOM
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Category Column */}
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500">
                        <span className="px-2 py-0.8 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold">
                          {item.category}
                        </span>
                      </td>

                      {/* Quantity Required Column */}
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-700 font-medium">
                        {displayQty} <span className="text-slate-400 text-xs font-normal">{item.unit}</span>
                      </td>

                      {/* Unit Price Column (Blank for finished goods) */}
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500 font-semibold">
                        {displayUnitPrice !== null ? formatCurrency(displayUnitPrice) : <span className="text-slate-300 italic text-xs">Fixed (BOM)</span>}
                      </td>

                      {/* Total Cost Column */}
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-900 font-extrabold">
                        <div className="flex items-center gap-1.5">
                          <span>{formatCurrency(displayTotalCost)}</span>
                          {viewMode === 'finished_goods' && hasChildren && (
                            <span className="text-[9px] text-indigo-500 bg-indigo-50 border border-indigo-100 px-1 py-0.5 rounded font-bold font-mono" title="Dynamic recursive cost roll-up">ROLL-UP</span>
                          )}
                        </div>
                      </td>

                      {/* Action buttons (stopPropagation prevents active BOM selection trigger) */}
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-semibold" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => onEditItem(item)}
                            title="Edit BOM Tree & Info"
                            className="text-slate-500 hover:text-slate-800 p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => onDeleteItem(item.id)}
                            title="Delete Item"
                            className="text-rose-500 hover:text-rose-800 p-1.5 rounded-lg hover:bg-rose-50 transition-colors"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                    
                    {/* Nested Tree Table */}
                    {hasChildren && isExpanded && (
                      <tr onClick={(e) => e.stopPropagation()}>
                        <td colSpan="8" className="p-0 bg-slate-50/30">
                          <NestedSubComponents parentId={item.id} items={items} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
