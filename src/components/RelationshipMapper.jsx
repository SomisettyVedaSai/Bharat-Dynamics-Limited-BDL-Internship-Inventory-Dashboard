import { useState, Fragment } from 'react';
import { 
  GitBranch, 
  Link, 
  Trash2, 
  Plus, 
  ChevronRight, 
  ChevronDown, 
  Package, 
  Check, 
  FolderOpen
} from 'lucide-react';

export default function RelationshipMapper({ 
  items, 
  onUpdateSubComponents 
}) {
  const [selectedParentId, setSelectedParentId] = useState(items[0]?.id || '');
  const [expandedParents, setExpandedParents] = useState({});
  const [newSubId, setNewSubId] = useState('');
  const [newQty, setNewQty] = useState(1);
  const [activeParentForEdit, setActiveParentForEdit] = useState(null);

  // Filter items that can be parents (Finished Goods or Sub-Assemblies)
  const parentCandidates = items.filter(
    item => item.category === 'Finished Goods' || item.category === 'Sub-Assembly'
  );

  const toggleParent = (id) => {
    setExpandedParents(prev => ({ ...prev, [id]: !prev[id] }));
  };

  // Helper: check if a child item already belongs to the parent
  const isAlreadyMapped = (parentId, childId) => {
    const parent = items.find(item => item.id === parentId);
    return parent?.subComponents.some(sub => sub.itemId === childId) || false;
  };

  // Helper: detect loops / circular dependency
  const wouldCreateCycle = (parentId, childId) => {
    if (parentId === childId) return true;
    const isDescendant = (pId, cId) => {
      const childItem = items.find(item => item.id === cId);
      if (!childItem || !childItem.subComponents) return false;
      if (childItem.subComponents.some(sub => sub.itemId === pId)) return true;
      return childItem.subComponents.some(sub => isDescendant(pId, sub.itemId));
    };
    return isDescendant(parentId, childId);
  };

  // Filter children that can be mapped to selected parent
  const getAvailableChildren = (parentId) => {
    return items.filter(item => {
      // Cannot map to self
      if (item.id === parentId) return false;
      // Cannot map if already mapped
      if (isAlreadyMapped(parentId, item.id)) return false;
      // Cannot map if it creates a cycle
      if (wouldCreateCycle(parentId, item.id)) return false;
      return true;
    });
  };

  const handleAddMapping = (parentId) => {
    const parsedQty = parseFloat(newQty);
    if (!newSubId || isNaN(parsedQty) || parsedQty <= 0) {
      alert("Please enter a valid quantity greater than 0.");
      return;
    }

    const parent = items.find(item => item.id === parentId);
    if (!parent) return;

    const updatedSubs = [
      ...parent.subComponents,
      { itemId: newSubId, qtyRequired: parsedQty }
    ];

    onUpdateSubComponents(parentId, updatedSubs);
    setNewSubId('');
    setNewQty(1);
    setActiveParentForEdit(null);
  };

  const handleRemoveMapping = (parentId, childId) => {
    const parent = items.find(item => item.id === parentId);
    if (!parent) return;

    const updatedSubs = parent.subComponents.filter(sub => sub.itemId !== childId);
    onUpdateSubComponents(parentId, updatedSubs);
  };

  // Find all parent items for a given child item (to prove a child can have multiple parents)
  const getParentsOfChild = (childId) => {
    return items.filter(item => 
      item.subComponents?.some(sub => sub.itemId === childId)
    );
  };

  // RECURSIVE RELATIONSHIP TREE VISUALIZER
  const [treeExpanded, setTreeExpanded] = useState({});
  const toggleTreeBranch = (nodeId) => {
    setTreeExpanded(prev => ({ ...prev, [nodeId]: !prev[nodeId] }));
  };

  const RenderVisualTree = ({ nodeId, qty = null, depth = 0 }) => {
    const item = items.find(i => i.id === nodeId);
    if (!item) return null;

    const hasChildren = item.subComponents && item.subComponents.length > 0;
    const isExpanded = treeExpanded[item.id] !== false; // Default expanded
    const sharedParents = getParentsOfChild(item.id);
    const isShared = sharedParents.length > 1;

    return (
      <div className="ml-4 border-l border-slate-200 pl-4 py-1 relative">
        {/* Horizontal connector line */}
        <div className="absolute left-0 top-5 w-4 border-t border-slate-200" />
        
        <div className="flex items-center space-x-2 bg-white border border-slate-100 p-2.5 rounded-xl shadow-sm hover:shadow transition max-w-sm">
          {hasChildren && (
            <button 
              type="button"
              onClick={() => toggleTreeBranch(item.id)}
              className="text-slate-400 hover:text-slate-600"
            >
              {isExpanded ? (
                <ChevronDown className="h-4 w-4" />
              ) : (
                <ChevronRight className="h-4 w-4" />
              )}
            </button>
          )}

          <Package className={`h-4 w-4 shrink-0 ${
            item.category === 'Finished Goods' ? 'text-indigo-500' :
            item.category === 'Sub-Assembly' ? 'text-amber-500' : 'text-slate-400'
          }`} />

          <div className="min-w-0 flex-1">
            <h4 className="text-sm font-semibold text-slate-800 truncate">{item.name}</h4>
            <p className="text-[10px] text-slate-400 font-mono">
              {item.id} &bull; {item.category}
            </p>
          </div>

          <div className="text-right shrink-0">
            {qty !== null && (
              <span className="text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                x{qty}
              </span>
            )}
            {isShared && (
              <span 
                title={`Shared by ${sharedParents.length} parent components`}
                className="ml-1 text-[10px] bg-indigo-50 text-indigo-700 px-1.5 py-0.5 rounded-full border border-indigo-100 font-bold"
              >
                Shared
              </span>
            )}
          </div>
        </div>

        {hasChildren && isExpanded && (
          <div className="mt-1 space-y-1">
            {item.subComponents.map((sub, index) => (
              <RenderVisualTree 
                key={`${sub.itemId}-${index}`}
                nodeId={sub.itemId} 
                qty={sub.qtyRequired} 
                depth={depth + 1} 
              />
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 h-full items-start">
      
      {/* LEFT COLUMN: PARENT-CHILD MAPPING TABLE */}
      <div className="bg-white border border-slate-100 rounded-2xl p-5 shadow-sm space-y-6">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Link className="h-5 w-5 text-indigo-500" />
            BOM Linkage Mapper
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Map components and sub-assemblies to parent products. Items can belong to multiple parents simultaneously.
          </p>
        </div>

        <div className="border border-slate-100 rounded-xl overflow-hidden">
          <table className="min-w-full divide-y divide-slate-100">
            <thead className="bg-slate-50">
              <tr>
                <th scope="col" className="w-10"></th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Parent Component</th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Category</th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Sub-components</th>
                <th scope="col" className="px-6 py-3 text-right text-xs font-semibold text-slate-500 uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-200">
              {parentCandidates.map(parent => {
                const isExpanded = !!expandedParents[parent.id];
                const activeEdit = activeParentForEdit === parent.id;
                const availableChildren = getAvailableChildren(parent.id);

                return (
                  <Fragment key={parent.id}>
                    <tr className="hover:bg-slate-50/50 transition">
                      <td className="px-4 py-4 text-center">
                        <button 
                          onClick={() => toggleParent(parent.id)}
                          className="text-slate-400 hover:text-slate-600 transition"
                        >
                          {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                        </button>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-bold text-slate-800">{parent.name}</div>
                        <div className="text-xs text-slate-400 font-mono">{parent.id}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 text-slate-600">
                          {parent.category}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500">
                        {parent.subComponents?.length || 0} mapped
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                        <button
                          onClick={() => {
                            setActiveParentForEdit(activeEdit ? null : parent.id);
                            setNewSubId('');
                          }}
                          className="text-indigo-600 bg-indigo-50 border border-indigo-100 hover:bg-indigo-100 hover:text-indigo-900 px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ml-auto"
                        >
                          <Plus className="h-3.5 w-3.5" /> Link Part
                        </button>
                      </td>
                    </tr>

                    {/* Expand Mapped Sub-Components */}
                    {isExpanded && (
                      <tr>
                        <td colSpan="5" className="px-8 py-3 bg-slate-50/40">
                          {parent.subComponents?.length === 0 ? (
                            <p className="text-xs text-slate-400 italic">No sub-components currently linked.</p>
                          ) : (
                            <div className="space-y-1.5">
                              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wide">Linked Sub-Components</p>
                              {parent.subComponents.map((sub, idx) => {
                                const subItem = items.find(i => i.id === sub.itemId);
                                if (!subItem) return null;
                                const parentsList = getParentsOfChild(subItem.id);

                                return (
                                  <div key={`${sub.itemId}-${idx}`} className="flex items-center justify-between bg-white border border-slate-200 p-2 rounded-xl text-sm">
                                    <div className="flex-1 min-w-0">
                                      <span className="font-semibold text-slate-700">{subItem.name}</span>
                                      <span className="text-slate-400 text-xs font-mono ml-1">({subItem.id})</span>
                                      {parentsList.length > 1 && (
                                        <span className="ml-2 text-[9px] bg-indigo-50 text-indigo-700 px-1 rounded-full border border-indigo-100">
                                          Used in {parentsList.length} products
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex items-center gap-4">
                                      <span className="text-xs text-slate-500 font-medium">Qty Req: {sub.qtyRequired} {subItem.unit}</span>
                                      <button
                                        onClick={() => handleRemoveMapping(parent.id, sub.itemId)}
                                        className="text-rose-500 hover:text-rose-700 p-1 rounded hover:bg-rose-50 transition"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </td>
                      </tr>
                    )}

                    {/* Link Part Inline Form */}
                    {activeEdit && (
                      <tr>
                        <td colSpan="5" className="px-8 py-4 bg-indigo-50/30 border-y border-indigo-100/50">
                          <div className="space-y-3">
                            <h4 className="text-xs font-bold text-indigo-900 uppercase">Link New Component to {parent.name}</h4>
                            <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                              <div className="flex-1">
                                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Select Part</label>
                                <select
                                  value={newSubId}
                                  onChange={(e) => setNewSubId(e.target.value)}
                                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-xs text-slate-700 bg-white"
                                >
                                  <option value="">-- Choose a Component --</option>
                                  {availableChildren.map(child => (
                                    <option key={child.id} value={child.id}>
                                      {child.name} ({child.id}) [{child.category}]
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div className="w-24">
                                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Qty Required</label>
                                <input 
                                  type="number"
                                  min="0.001"
                                  step="any"
                                  value={newQty}
                                  onChange={(e) => setNewQty(e.target.value)}
                                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-xs text-slate-700 text-center"
                                />
                              </div>
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleAddMapping(parent.id)}
                                  disabled={!newSubId || newQty <= 0}
                                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1 ${
                                    !newSubId || newQty <= 0
                                      ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                                      : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                                  }`}
                                >
                                  <Check className="h-3.5 w-3.5" /> Save Link
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setActiveParentForEdit(null)}
                                  className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-500 bg-slate-100 hover:bg-slate-200 transition"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          </div>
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

      {/* RIGHT COLUMN: RELATIONSHIP TREE VISUALIZER */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-6 flex flex-col h-full min-h-[600px] text-slate-100">
        <div className="border-b border-slate-800 pb-4">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <GitBranch className="h-5 w-5 text-indigo-400" />
            Live Tree representation
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Visual recursive layout of the entire tree. Select a parent product from the selector to load its relationship schema.
          </p>
        </div>

        {/* Product selector for tree visualizer */}
        <div className="relative">
          <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1.5">Selected Root Assembly</label>
          <select
            value={selectedParentId}
            onChange={(e) => setSelectedParentId(e.target.value)}
            className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-sm text-slate-200 cursor-pointer"
          >
            {parentCandidates.map(p => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.id}) [{p.category}]
              </option>
            ))}
          </select>
        </div>

        {/* Tree Render Canvas */}
        <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 flex-1 overflow-auto max-h-[500px] custom-scrollbar">
          {selectedParentId ? (
            <div className="py-2 pr-2">
              <RenderVisualTree nodeId={selectedParentId} />
            </div>
          ) : (
            <div className="text-center py-12 text-slate-500 text-sm flex flex-col items-center justify-center gap-2">
              <FolderOpen className="h-8 w-8 text-slate-700" />
              <span>Select an assembly above to display its BOM relational tree.</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
