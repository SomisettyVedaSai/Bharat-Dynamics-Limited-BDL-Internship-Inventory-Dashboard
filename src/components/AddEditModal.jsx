import { useState, useEffect, useRef } from 'react';
import { X, Plus, Trash2, Search, ChevronDown, ChevronRight, Package, Cpu, Layers } from 'lucide-react';
import { wouldCreateCycle } from '../utils/bomHelpers';

export default function AddEditModal({
  isOpen,
  onClose,
  onSave,
  editItem,
  allItems,
  viewMode = 'finished_goods',
  addToast
}) {
  // --- CORE STATE ---
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [quantity, setQuantity] = useState(0);
  const [unit, setUnit] = useState('pcs');
  const [unitCost, setUnitCost] = useState(0.0);
  const [lowStockThreshold, setLowStockThreshold] = useState(10);
  
  // Local duplicate of the items database for in-modal draft modifications
  const [localItems, setLocalItems] = useState([]);
  const [activeItemId, setActiveItemId] = useState('');
  
  // Tree UI expansion state
  const [treeExpanded, setTreeExpanded] = useState({});

  // Saving state to prevent double click
  const [isSaving, setIsSaving] = useState(false);

  // State for the "Add Sub-component" overlay modal
  const [addSubOpen, setAddSubOpen] = useState(false);
  const [addSubParentId, setAddSubParentId] = useState(null);
  
  // Overlay fields state
  const [compSearchQuery, setCompSearchQuery] = useState('');
  const [selectedCompId, setSelectedCompId] = useState('');
  const [isNewComponent, setIsNewComponent] = useState(false);
  
  // New component fields
  const [newCompName, setNewCompName] = useState('');
  const [newCompCategory, setNewCompCategory] = useState('Raw Materials');
  const [newCompUnitCost, setNewCompUnitCost] = useState(0.0);
  const [newCompUnit, setNewCompUnit] = useState('pcs');
  
  // Quantity required field
  const [qtyRequiredInput, setQtyRequiredInput] = useState(1);

  // Inline tree node editing state
  const [editingNodeId, setEditingNodeId] = useState(null);
  const [editNodeName, setEditNodeName] = useState('');
  const [editNodeCategory, setEditNodeCategory] = useState('');
  const [editNodeUnit, setEditNodeUnit] = useState('');

  // Ref to track modal open session to prevent draft reset on parent updates
  const lastEditItemIdRef = useRef(null);

  // Sync state on open/editItem change
  useEffect(() => {
    if (!isOpen) {
      lastEditItemIdRef.current = null;
      setIsSaving(false);
      return;
    }

    const editItemId = editItem ? editItem.id : 'new';
    if (lastEditItemIdRef.current === editItemId) {
      // Already initialized for this item session, do not overwrite user's local edits!
      return;
    }
    lastEditItemIdRef.current = editItemId;

    let itemsCopy = allItems.map(item => ({
      ...item,
      subComponents: item.subComponents ? item.subComponents.map(sub => ({ ...sub })) : []
    }));
    
    let activeId;

    if (editItem) {
      activeId = editItem.id;
      setName(editItem.name);
      setCategory(editItem.category);
      setQuantity(editItem.quantity);
      setUnit(editItem.unit);
      setUnitCost(editItem.unitCost);
      setLowStockThreshold(editItem.lowStockThreshold || 10);
    } else {
      // Generate next code-based ID
      const ids = itemsCopy.map(item => {
        const match = item.id.match(/^ITEM-(\d+)$/);
        return match ? parseInt(match[1]) : 0;
      });
      const maxVal = ids.length > 0 ? Math.max(...ids) : 0;
      const nextId = `ITEM-${(maxVal + 1).toString().padStart(3, '0')}`;
      
      activeId = nextId;
      setName('');
      setCategory(viewMode === 'finished_goods' ? 'Finished Goods' : 'Raw Materials');
      setQuantity(0);
      setUnit('pcs');
      setUnitCost(0.0);
      setLowStockThreshold(10);

      // Append draft item to copy so it exists in our local tree
      itemsCopy.push({
        id: nextId,
        name: '',
        category: viewMode === 'finished_goods' ? 'Finished Goods' : 'Raw Materials',
        quantity: 0,
        unit: 'pcs',
        unitCost: 0.0,
        lowStockThreshold: 10,
        subComponents: []
      });
    }

    setLocalItems(itemsCopy);
    setActiveItemId(activeId);
    setTreeExpanded({});
    setAddSubOpen(false);
    setAddSubParentId(null);
  }, [editItem, isOpen, viewMode, allItems]);

  if (!isOpen) return null;

  // Retrieve active item and its subcomponents
  const activeItem = localItems.find(i => i.id === activeItemId);
  const subComponents = activeItem?.subComponents || [];

  // Recursive cost calculator inside the modal using localItems
  const calculateLocalUnitCost = (itemId, visited = new Set()) => {
    if (visited.has(itemId)) return 0;
    visited.add(itemId);
    
    const item = localItems.find(i => i.id === itemId);
    if (!item) return 0;
    
    if (!item.subComponents || item.subComponents.length === 0) {
      visited.delete(itemId);
      return item.unitCost || 0;
    }
    
    const cost = item.subComponents.reduce((sum, sub) => {
      const childCost = calculateLocalUnitCost(sub.itemId, visited);
      return sum + (sub.qtyRequired * childCost);
    }, 0);
    
    visited.delete(itemId);
    return cost;
  };

  // Cycle detection inside modal local state
  const wouldCreateCycleInLocal = (parentId, childId) => {
    return wouldCreateCycle(parentId, childId, localItems);
  };

  // Generate on-the-fly local IDs
  const generateLocalNextId = () => {
    const ids = localItems.map(item => {
      const match = item.id.match(/^ITEM-(\d+)$/);
      return match ? parseInt(match[1]) : 0;
    });
    const maxVal = ids.length > 0 ? Math.max(...ids) : 0;
    return `ITEM-${(maxVal + 1).toString().padStart(3, '0')}`;
  };

  const getCandidateComponents = (parentId) => {
    if (!parentId) return [];
    return localItems.filter(item => {
      if (item.id === parentId) return false;
      const parentItem = localItems.find(p => p.id === parentId);
      if (parentItem?.subComponents?.some(sub => sub.itemId === item.id)) return false;
      if (wouldCreateCycleInLocal(parentId, item.id)) return false;
      return true;
    });
  };

  const handleAddSubSubmit = () => {
    if (!addSubParentId) return;

    // Check quantity input first
    const parsedQty = parseFloat(qtyRequiredInput);
    if (isNaN(parsedQty) || parsedQty <= 0) {
      if (addToast) {
        addToast("Quantity required must be a valid number greater than 0.", "error");
      } else {
        alert("Quantity required must be a valid number greater than 0.");
      }
      return;
    }

    if (isNewComponent) {
      if (!newCompName.trim()) {
        if (addToast) {
          addToast("Please enter a component name.", "error");
        } else {
          alert("Please enter a component name.");
        }
        return;
      }
      if (!newCompUnit.trim()) {
        if (addToast) {
          addToast("Please enter a measurement unit (e.g. pcs, kg).", "error");
        } else {
          alert("Please enter a measurement unit (e.g. pcs, kg).");
        }
        return;
      }
      const parsedCost = parseFloat(newCompUnitCost);
      if (isNaN(parsedCost) || parsedCost < 0) {
        if (addToast) {
          addToast("Unit cost must be a valid non-negative number.", "error");
        } else {
          alert("Unit cost must be a valid non-negative number.");
        }
        return;
      }

      const nextId = generateLocalNextId();
      const newSubItem = {
        id: nextId,
        name: newCompName.trim(),
        category: newCompCategory,
        quantity: 0,
        unit: newCompUnit.trim(),
        unitCost: parsedCost,
        lowStockThreshold: 10,
        subComponents: []
      };

      setLocalItems(prev => {
        const updated = [...prev, newSubItem];
        return updated.map(item => {
          if (item.id === addSubParentId) {
            return {
              ...item,
              subComponents: [...(item.subComponents || []), { itemId: nextId, qtyRequired: parsedQty }]
            };
          }
          return item;
        });
      });
    } else {
      if (!selectedCompId) {
        if (addToast) {
          addToast("Please select a component from the list.", "error");
        } else {
          alert("Please select a component from the list.");
        }
        return;
      }

      setLocalItems(prev => prev.map(item => {
        if (item.id === addSubParentId) {
          return {
            ...item,
            subComponents: [...(item.subComponents || []), { itemId: selectedCompId, qtyRequired: parsedQty }]
          };
        }
        return item;
      }));
    }

    setAddSubOpen(false);
  };

  // Compile category recommendations
  const categorySuggestions = Array.from(
    new Set([
      'Finished Goods',
      'Sub-Assembly',
      'Raw Materials',
      ...localItems.map(item => item.category).filter(Boolean)
    ])
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (isSaving) return;

    setIsSaving(true);
    try {
      const hasSub = subComponents.length > 0;
      const finalUnitCost = hasSub ? calculateLocalUnitCost(activeItemId) : parseFloat(unitCost) || 0.0;

      const updatedActiveItem = {
        id: activeItemId,
        name: name.trim(),
        category: category.trim(),
        quantity: Number(quantity) || 0,
        unit: unit.trim(),
        unitCost: finalUnitCost,
        lowStockThreshold: Number(lowStockThreshold) || 0,
        subComponents: subComponents
      };

      // Save final updated list
      const finalItems = localItems.map(item => 
        item.id === activeItemId ? updatedActiveItem : item
      );

      await onSave(updatedActiveItem, finalItems);
    } catch (err) {
      console.error(err);
    } finally {
      setIsSaving(false);
    }
  };

  // RECURSIVE NODE COMPONENT
  const RenderTreeNode = ({ nodeId, parentId, qtyRequired, depth }) => {
    const item = localItems.find(i => i.id === nodeId);
    if (!item) return null;

    const isRoot = !parentId;
    const hasChildren = item.subComponents && item.subComponents.length > 0;
    const isExpanded = treeExpanded[nodeId] !== false; // Default expanded
    const nodeUnitCost = hasChildren ? calculateLocalUnitCost(item.id) : item.unitCost;
    const isAddingToThis = addSubOpen && addSubParentId === nodeId;

    // Category border class helper
    let borderAccentClass = 'border-l-slate-400';
    if (item.category === 'Finished Goods') {
      borderAccentClass = 'border-l-indigo-500';
    } else if (item.category === 'Sub-Assembly') {
      borderAccentClass = 'border-l-amber-500';
    }

    // Category icon helper
    const getItemIcon = () => {
      if (item.category === 'Finished Goods') {
        return <Package className="h-4 w-4 text-indigo-500 shrink-0 mt-0.5" />;
      }
      if (item.category === 'Sub-Assembly') {
        return <Cpu className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />;
      }
      return <Layers className="h-4 w-4 text-slate-500 shrink-0 mt-0.5" />;
    };

    return (
      <div className="relative pl-5 border-l border-dashed border-slate-200 ml-2 py-1.5 w-fit">
        {/* Connection guide lines */}
        <div className="absolute left-0 top-7 w-3 border-t border-dashed border-slate-200" />

        <div className={`w-[480px] shrink-0 p-4 rounded-xl shadow-sm hover:shadow-md transition flex flex-col gap-3.5 bg-white border border-l-4 ${borderAccentClass} ${
          isAddingToThis
            ? 'ring-2 ring-indigo-500 bg-indigo-50/15'
            : isRoot 
            ? 'ring-2 ring-indigo-500/10' 
            : 'border-slate-200'
        }`}>
          
          {/* 1. TOP SECTION: IDENTITY & STOCK */}
          {editingNodeId === nodeId ? (
            /* Editing identity form */
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider flex items-center gap-1.5">
                  {getItemIcon()} Editing Item ({item.id})
                </span>
                {isRoot && (
                  <span className="text-[9px] uppercase font-extrabold px-1.5 py-0.5 rounded bg-indigo-600 text-white shadow-sm tracking-wider">
                    Root
                  </span>
                )}
              </div>
              <div className="flex flex-col gap-3">
                <div className="w-full">
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Item Name</label>
                  <input
                    type="text"
                    value={editNodeName}
                    onChange={(e) => setEditNodeName(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-200 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 rounded-lg text-xs text-slate-800 bg-white font-medium transition-all"
                  />
                </div>
                <div className="flex gap-2 flex-wrap sm:flex-nowrap">
                  <div className="flex-1 min-w-[120px]">
                    <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Category</label>
                    <input
                      type="text"
                      list="categories-datalist"
                      value={editNodeCategory}
                      onChange={(e) => setEditNodeCategory(e.target.value)}
                      className="w-full px-3 py-1.5 border border-slate-200 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 rounded-lg text-xs text-slate-800 bg-white font-medium transition-all"
                    />
                  </div>
                  <div className="w-20">
                    <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Unit</label>
                    <input
                      type="text"
                      value={editNodeUnit}
                      onChange={(e) => setEditNodeUnit(e.target.value)}
                      className="w-full px-3 py-1.5 border border-slate-200 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 rounded-lg text-xs text-slate-800 bg-white font-medium text-center transition-all"
                    />
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* Static identity info */
            <div className="flex items-start gap-2.5 min-w-0">
              {hasChildren && (
                <button
                  type="button"
                  onClick={() => setTreeExpanded(prev => ({ ...prev, [nodeId]: !isExpanded }))}
                  className="text-slate-400 hover:text-slate-700 p-0.5 rounded transition shrink-0 mt-0.5"
                >
                  {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                </button>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0 flex-grow">
                    {getItemIcon()}
                    {isRoot && (
                      <span className="text-[9px] uppercase font-extrabold px-1.5 py-0.5 rounded bg-indigo-600 text-white shadow-sm tracking-wider whitespace-nowrap">
                        Root Assembly
                      </span>
                    )}
                    <span className="font-bold text-slate-800 text-sm leading-snug truncate min-w-[120px] flex-grow flex items-center gap-1.5" title={`${item.name || '(unnamed)'} (${item.id})`}>
                      <span className="truncate">{item.name || '(unnamed)'}</span>
                      <span className="text-[10px] text-slate-400 font-mono font-bold shrink-0 bg-slate-50 px-1 py-0.5 border border-slate-100 rounded">
                        ({item.id})
                      </span>
                    </span>
                  </div>
                  <span className="text-[9px] px-1.5 py-0.5 rounded font-bold bg-slate-100 text-slate-600 border border-slate-200/50 shrink-0 whitespace-nowrap">
                    {item.category}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Divider line */}
          <div className="border-t border-slate-100 my-0.5" />

          {/* 2. MIDDLE SECTION: STATS & PARAMETERS */}
          {editingNodeId !== nodeId && (
            <div className="grid grid-cols-3 gap-3 items-end">
              {/* Available Stock */}
              <div className="flex flex-col gap-1">
                <span className="text-[9px] font-extrabold text-slate-400 uppercase tracking-wider whitespace-nowrap select-none">Available Stock</span>
                <div className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-bold whitespace-nowrap select-none ${
                  item.quantity <= (item.lowStockThreshold || 0)
                    ? 'bg-amber-50 text-amber-700 border-amber-200/60'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200/40'
                }`}>
                  <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                    item.quantity <= (item.lowStockThreshold || 0) ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'
                  }`} />
                  <span className="truncate">{item.quantity} {item.unit}</span>
                </div>
              </div>

              {/* Unit Cost */}
              <div className="flex flex-col gap-1">
                <span className="text-[9px] font-extrabold text-slate-400 uppercase tracking-wider whitespace-nowrap select-none">Unit Cost</span>
                <div>
                  {!hasChildren && !isRoot ? (
                    <div className="relative flex items-center">
                      <span className="absolute left-2 text-xs text-slate-400 font-bold select-none">₹</span>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={item.unitCost}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value) || 0;
                          setLocalItems(prev => prev.map(itm => 
                            itm.id === nodeId ? { ...itm, unitCost: val } : itm
                          ));
                        }}
                        className="w-full pl-5 pr-1.5 py-1 border border-slate-200 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 rounded-lg text-xs text-slate-700 font-bold transition-all bg-white"
                      />
                    </div>
                  ) : (
                    <div className="px-2.5 py-1.5 text-indigo-700 bg-indigo-50 border border-indigo-200/40 rounded-lg text-xs font-bold truncate whitespace-nowrap" title="BOM computed assembly cost">
                      ₹{nodeUnitCost.toFixed(2)}
                    </div>
                  )}
                </div>
              </div>

              {/* Qty Needed (Only if parentId exists) */}
              {parentId ? (
                <div className="flex flex-col gap-1">
                  <span className="text-[9px] font-extrabold text-slate-400 uppercase tracking-wider whitespace-nowrap select-none">Qty Needed</span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min="0.001"
                      step="any"
                      value={qtyRequired}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value) || 0;
                        setLocalItems(prev => prev.map(itm => {
                          if (itm.id === parentId) {
                            return {
                              ...itm,
                              subComponents: itm.subComponents.map(sub => 
                                sub.itemId === nodeId ? { ...sub, qtyRequired: val } : sub
                              )
                            };
                          }
                          return itm;
                        }));
                      }}
                      className="w-16 px-1.5 py-1 text-center border border-slate-200 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 rounded-lg text-xs text-slate-700 font-bold transition-all bg-white"
                    />
                    <span className="text-[10px] text-slate-500 font-medium truncate whitespace-nowrap">{item.unit}</span>
                  </div>
                </div>
              ) : (
                <div className="h-[34px] flex items-center justify-center bg-slate-50 border border-slate-200/50 rounded-lg text-[10px] font-bold text-slate-400 uppercase tracking-wider px-2 text-center whitespace-nowrap select-none">
                  Root Component
                </div>
              )}
            </div>
          )}

          {/* 3. BOTTOM SECTION: ACTIONS */}
          <div className="flex items-center justify-between gap-3 pt-0.5">
            {editingNodeId === nodeId ? (
              /* Edit Save/Cancel buttons */
              <div className="flex items-center justify-between w-full flex-wrap gap-2">
                <span className="text-[10px] text-slate-400 font-medium font-mono">
                  Modify fields above and save.
                </span>
                <div className="flex items-center gap-1.5 ml-auto">
                  <button
                    type="button"
                    onClick={() => {
                      if (!editNodeName.trim()) {
                        if (addToast) {
                          addToast("Item name cannot be empty.", "error");
                        } else {
                          alert("Item name cannot be empty.");
                        }
                        return;
                      }
                      setLocalItems(prev => prev.map(itm => {
                        if (itm.id === nodeId) {
                          return {
                            ...itm,
                            name: editNodeName.trim(),
                            category: editNodeCategory.trim(),
                            unit: editNodeUnit.trim()
                          };
                        }
                        return itm;
                      }));
                      if (nodeId === activeItemId) {
                        setName(editNodeName.trim());
                        setCategory(editNodeCategory.trim());
                        setUnit(editNodeUnit.trim());
                      }
                      setEditingNodeId(null);
                    }}
                    className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition shadow-sm"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingNodeId(null)}
                    className="px-3 py-1 border border-slate-200 hover:bg-slate-100 text-slate-600 rounded-lg text-xs font-semibold transition"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              /* Normal controls */
              <>
                <div className="flex items-center gap-1.5 text-[10px] text-slate-400 font-bold font-mono whitespace-nowrap select-none">
                  <span className={`h-1 w-1 rounded-full ${hasChildren ? 'bg-indigo-400 animate-pulse' : 'bg-slate-300'}`} />
                  {hasChildren ? `${item.subComponents.length} subcomponents` : 'Leaf component'}
                </div>
                <div className="flex items-center gap-1.5 ml-auto shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setAddSubParentId(nodeId);
                      setSelectedCompId('');
                      setIsNewComponent(false);
                      setNewCompName('');
                      setNewCompCategory('Raw Materials');
                      setNewCompUnitCost(0.0);
                      setNewCompUnit('pcs');
                      setQtyRequiredInput(1);
                      setCompSearchQuery('');
                      setAddSubOpen(true);
                    }}
                    className="text-indigo-600 bg-indigo-50 hover:bg-indigo-100 hover:text-indigo-900 border border-indigo-100 hover:border-indigo-200 px-2.5 py-1 rounded-lg text-[10px] font-extrabold tracking-wide uppercase transition flex items-center gap-1.5 whitespace-nowrap shadow-sm active:scale-[0.98]"
                  >
                    <Plus className="h-3.5 w-3.5" /> Sub-part
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setEditingNodeId(nodeId);
                      setEditNodeName(item.name || '');
                      setEditNodeCategory(item.category || '');
                      setEditNodeUnit(item.unit || 'pcs');
                    }}
                    className="text-slate-500 hover:text-indigo-600 hover:bg-indigo-50/50 p-1.5 rounded-lg transition border border-slate-200 hover:border-indigo-200 active:scale-[0.98]"
                    title="Edit item name, category, and unit"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                    </svg>
                  </button>

                  {parentId && (
                    <button
                      type="button"
                      onClick={() => {
                        setLocalItems(prev => prev.map(itm => {
                          if (itm.id === parentId) {
                            return {
                              ...itm,
                              subComponents: itm.subComponents.filter(sub => sub.itemId !== nodeId)
                            };
                          }
                          return itm;
                        }));
                      }}
                      className="text-rose-500 hover:text-rose-700 hover:bg-rose-50/50 p-1.5 rounded-lg transition border border-slate-200 hover:border-rose-200 active:scale-[0.98]"
                      title="Remove sub-part from this assembly"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Child branches */}
        {hasChildren && isExpanded && (
          <div className="mt-1.5 space-y-1.5">
            {item.subComponents.map((sub, idx) => (
              <RenderTreeNode
                key={`${sub.itemId}-${idx}`}
                nodeId={sub.itemId}
                parentId={nodeId}
                qtyRequired={sub.qtyRequired}
                depth={depth + 1}
              />
            ))}
          </div>
        )}
      </div>
    );
  };

  const hasSubComponents = subComponents.length > 0;
  const computedRootCost = hasSubComponents ? calculateLocalUnitCost(activeItemId) : parseFloat(unitCost) || 0.0;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm transition-all duration-300">
      <div className="relative bg-slate-50 rounded-2xl max-w-6xl w-full shadow-2xl overflow-hidden border border-slate-200 flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-white border-b border-slate-200">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              {editItem ? `Edit BOM Item: ${editItem.name}` : 'Create BOM Assembly / Part'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Configure parameters on the left and construct its hierarchical tree on the right.
            </p>
          </div>
          <button 
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Modal Panels Container */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-hidden flex flex-col">
          <div className="grid grid-cols-1 lg:grid-cols-12 overflow-y-auto flex-1 p-6 gap-6">
            
            {/* LEFT COLUMN: BASE GENERAL FIELDS */}
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-5 h-fit">
              <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100 pb-2">
                Item Configuration
              </h3>
              
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                  Item Name
                </label>
                <input 
                  type="text"
                  required
                  placeholder="e.g. Mountain Bicycle Frame"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setLocalItems(prev => prev.map(item => 
                      item.id === activeItemId ? { ...item, name: e.target.value } : item
                    ));
                  }}
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-sm text-slate-700"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                  Category
                </label>
                <input 
                  type="text"
                  list="categories-datalist"
                  required
                  placeholder="Select category or type custom..."
                  value={category}
                  onChange={(e) => {
                    setCategory(e.target.value);
                    setLocalItems(prev => prev.map(item => 
                      item.id === activeItemId ? { ...item, category: e.target.value } : item
                    ));
                  }}
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-sm text-slate-700 bg-white"
                />
                <datalist id="categories-datalist">
                  {categorySuggestions.map(cat => (
                    <option key={cat} value={cat} />
                  ))}
                </datalist>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5 flex items-center gap-1">
                    Unit Cost (₹)
                  </label>
                  <input 
                    type="number"
                    min="0"
                    step="0.01"
                    value={hasSubComponents ? computedRootCost.toFixed(2) : unitCost}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value) || 0.0;
                      setUnitCost(e.target.value);
                      setLocalItems(prev => prev.map(item => 
                        item.id === activeItemId ? { ...item, unitCost: val } : item
                      ));
                    }}
                    disabled={hasSubComponents}
                    className={`w-full px-3.5 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-sm ${
                      hasSubComponents ? 'bg-indigo-50 text-indigo-700 font-bold border-indigo-200 cursor-not-allowed' : 'text-slate-700 bg-white'
                    }`}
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
                    onChange={(e) => {
                      setUnit(e.target.value);
                      setLocalItems(prev => prev.map(item => 
                        item.id === activeItemId ? { ...item, unit: e.target.value } : item
                      ));
                    }}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-sm text-slate-700"
                  />
                </div>
              </div>



              {hasSubComponents && (
                <div className="text-xs bg-indigo-50 border border-indigo-100 text-indigo-700 p-3 rounded-xl">
                  💡 <strong>BOM Cost Summation Lock:</strong> Unit cost is automatically calculated by summing the costs of its components recursively. Add or edit components on the right to adjust cost.
                </div>
              )}
            </div>

            {/* RIGHT COLUMN: HIERARCHICAL TREE BUILDER */}
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex flex-col min-h-[400px]">
              <div className="border-b border-slate-100 pb-3 mb-4">
                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  Bill of Materials (BOM) Tree Builder
                </h3>
                <p className="text-[11px] text-slate-400 mt-1">
                  Define the parent-child structure. Search existing materials/assemblies or type to create components on-the-fly.
                </p>
              </div>

              {/* Tree Canvas */}
              <div className="flex-1 overflow-auto max-h-[450px] border border-slate-200 rounded-xl p-4 bg-slate-50/50">
                {activeItemId && (
                  <div className="w-max min-w-full">
                    <RenderTreeNode
                      nodeId={activeItemId}
                      parentId={null}
                      qtyRequired={null}
                      depth={0}
                    />
                  </div>
                )}
              </div>

              {/* Sub-part Addition Panel */}
              {addSubOpen && (() => {
                const parentItem = localItems.find(i => i.id === addSubParentId);
                const candidates = getCandidateComponents(addSubParentId);
                const filteredCandidates = candidates.filter(item => {
                  const q = compSearchQuery.toLowerCase();
                  return (
                    item.name.toLowerCase().includes(q) ||
                    item.id.toLowerCase().includes(q) ||
                    item.category.toLowerCase().includes(q)
                  );
                });

                return (
                  <div className="mt-4 border border-indigo-100 bg-indigo-50/20 rounded-xl p-4 transition-all duration-300">
                    <div className="flex justify-between items-center mb-3">
                      <div>
                        <h4 className="text-xs font-bold text-indigo-900 uppercase tracking-wider flex items-center gap-1.5">
                          <Plus className="h-3.5 w-3.5 text-indigo-600" /> Adding Sub-part to: <span className="underline decoration-indigo-300">{parentItem?.name || '(unnamed)'}</span>
                        </h4>
                        <p className="text-[10px] text-slate-400 font-medium">({parentItem?.id})</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setAddSubOpen(false);
                          setAddSubParentId(null);
                        }}
                        className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-200/50 transition"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    {/* Mode Toggle Tabs */}
                    <div className="flex border-b border-slate-200 mb-3.5">
                      <button
                        type="button"
                        onClick={() => setIsNewComponent(false)}
                        className={`pb-2 px-3 text-xs font-bold transition-all relative ${
                          !isNewComponent 
                            ? 'text-indigo-600 border-b-2 border-indigo-600' 
                            : 'text-slate-400 hover:text-slate-600'
                        }`}
                      >
                        Link Existing Component
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsNewComponent(true)}
                        className={`pb-2 px-3 text-xs font-bold transition-all relative ${
                          isNewComponent 
                            ? 'text-indigo-600 border-b-2 border-indigo-600' 
                            : 'text-slate-400 hover:text-slate-600'
                        }`}
                      >
                        Create New Part
                      </button>
                    </div>

                    {!isNewComponent ? (
                      /* LINK EXISTING PANEL */
                      <div className="space-y-3">
                        <div className="flex gap-2">
                          <div className="relative flex-1">
                            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                            <input
                              type="text"
                              placeholder="Search by name, ID or category..."
                              value={compSearchQuery}
                              onChange={(e) => setCompSearchQuery(e.target.value)}
                              className="w-full pl-9 pr-3.5 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-xs text-slate-700 bg-white"
                            />
                          </div>
                        </div>

                        {/* Search Results list */}
                        <div className="max-h-[140px] overflow-y-auto border border-slate-200 rounded-lg bg-white divide-y divide-slate-100">
                          {filteredCandidates.length === 0 ? (
                            <div className="p-3 text-center text-xs text-slate-400">
                              No compatible components found.
                            </div>
                          ) : (
                            filteredCandidates.map(item => (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => setSelectedCompId(item.id)}
                                className={`w-full text-left p-2.5 transition flex items-center justify-between text-xs ${
                                  selectedCompId === item.id 
                                    ? 'bg-indigo-50/50 hover:bg-indigo-50' 
                                    : 'hover:bg-slate-50'
                                }`}
                              >
                                <div className="flex items-center gap-2">
                                  <input
                                    type="radio"
                                    checked={selectedCompId === item.id}
                                    readOnly
                                    className="text-indigo-600 focus:ring-indigo-500 h-3.5 w-3.5 border-slate-300"
                                  />
                                  <div>
                                    <div className="font-semibold text-slate-800 flex items-center gap-1.5 flex-wrap">
                                      {item.name || '(unnamed)'} 
                                      <span className="text-[10px] text-slate-400 font-mono">({item.id})</span>
                                    </div>
                                    <div className="text-[10px] text-slate-400 font-medium">{item.category}</div>
                                  </div>
                                </div>
                                <div className="text-right">
                                  <div className="font-bold text-slate-700">₹{item.unitCost?.toFixed(2)}</div>
                                  <div className="text-[10px] text-slate-400">per {item.unit}</div>
                                </div>
                              </button>
                            ))
                          )}
                        </div>
                      </div>
                    ) : (
                      /* CREATE NEW PANEL */
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                            New Component Name
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. Steel Bracket"
                            value={newCompName}
                            onChange={(e) => setNewCompName(e.target.value)}
                            className="w-full px-3 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-xs text-slate-700 bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                            Category
                          </label>
                          <select
                            value={newCompCategory}
                            onChange={(e) => setNewCompCategory(e.target.value)}
                            className="w-full px-3 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-xs text-slate-700 bg-white font-medium"
                          >
                            <option value="Raw Materials">Raw Materials</option>
                            <option value="Sub-Assembly">Sub-Assembly</option>
                            <option value="Finished Goods">Finished Goods</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                            Unit Cost (₹)
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={newCompUnitCost}
                            onChange={(e) => setNewCompUnitCost(parseFloat(e.target.value) || 0)}
                            className="w-full px-3 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-xs text-slate-700 bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                            Measurement Unit
                          </label>
                          <input
                            type="text"
                            placeholder="pcs, kg, meters"
                            value={newCompUnit}
                            onChange={(e) => setNewCompUnit(e.target.value)}
                            className="w-full px-3 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-xs text-slate-700 bg-white"
                          />
                        </div>
                      </div>
                    )}

                    {/* Quantity Required field for both modes */}
                    <div className="mt-4 pt-3 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                          Quantity Required:
                        </label>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min="0.001"
                            step="any"
                            value={qtyRequiredInput}
                            onChange={(e) => setQtyRequiredInput(parseFloat(e.target.value) || 1)}
                            className="w-20 px-2.5 py-1 text-center border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-xs text-slate-700 font-semibold bg-white"
                          />
                          <span className="text-xs text-slate-400 font-medium">
                            {isNewComponent ? newCompUnit : (candidates.find(i => i.id === selectedCompId)?.unit || 'pcs')}
                          </span>
                        </div>
                      </div>

                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setAddSubOpen(false);
                            setAddSubParentId(null);
                          }}
                          className="px-3.5 py-1.5 border border-slate-200 hover:bg-slate-50 text-slate-600 hover:text-slate-800 rounded-lg text-xs font-semibold transition"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleAddSubSubmit}
                          className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold shadow-sm transition"
                        >
                          {isNewComponent ? 'Create & Add' : 'Link Component'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>

          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-3 px-6 py-4 bg-white border-t border-slate-200">
            <button 
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 text-sm font-semibold transition"
            >
              Cancel
            </button>
            <button 
              type="submit"
              disabled={isSaving}
              className={`px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm hover:shadow transition flex items-center gap-2 ${
                isSaving ? 'opacity-50 cursor-not-allowed' : ''
              }`}
            >
              {isSaving && (
                <svg className="animate-spin h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
              )}
              {isSaving ? 'Saving...' : (editItem ? 'Save BOM & Close' : 'Create BOM & Close')}
            </button>
          </div>
        </form>

      </div>


    </div>
  );
}
