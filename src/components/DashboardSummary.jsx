import { Package, IndianRupee, Layers, FolderTree, Settings } from 'lucide-react';

export default function DashboardSummary({ 
  allItems,
  viewMode,
  selectedRootProductId,
  selectedCategory,
  setSelectedCategory 
}) {
  
  const activeProduct = allItems.find(i => i.id === selectedRootProductId) || allItems[0];

  const formatCurrency = (value) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR'
    }).format(value);
  };

  // Helper to count unique components in a BOM recursively
  const getSubcomponentsCount = (itemId) => {
    const visited = new Set();
    const countUnique = (id) => {
      if (visited.has(id)) return;
      visited.add(id);
      const item = allItems.find(i => i.id === id);
      if (item && item.subComponents) {
        item.subComponents.forEach(sub => countUnique(sub.itemId));
      }
    };
    countUnique(itemId);
    return Math.max(0, visited.size - 1); // Exclude root
  };

  // Helper to calculate BOM hierarchy depth recursively
  const getBOMDepth = (itemId) => {
    const item = allItems.find(i => i.id === itemId);
    if (!item || !item.subComponents || item.subComponents.length === 0) return 0;
    const depths = item.subComponents.map(sub => getBOMDepth(sub.itemId));
    return 1 + Math.max(...depths, 0);
  };

  if (viewMode === 'finished_goods') {
    const totalFinishedGoods = allItems.filter(i => i.category === 'Finished Goods').length;
    const activeCost = activeProduct ? activeProduct.unitCost : 0;
    const uniqueSubcomponents = activeProduct ? getSubcomponentsCount(activeProduct.id) : 0;
    const bomDepth = activeProduct ? getBOMDepth(activeProduct.id) : 0;

    return (
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        {/* Finished Goods Count Card */}
        <div className="p-5 rounded-2xl border border-slate-100 bg-white shadow-sm flex items-center space-x-4 hover:shadow-md hover:-translate-y-0.5 transition-all duration-300">
          <div className="p-3 bg-indigo-50 rounded-xl text-indigo-600">
            <Package className="h-6 w-6" />
          </div>
          <div>
            <p className="text-sm font-medium text-slate-500">Products Registry</p>
            <h3 className="text-2xl font-bold text-slate-900 mt-0.5">{totalFinishedGoods} items</h3>
          </div>
        </div>

        {/* Selected Product Unit Cost Card */}
        <div className="p-5 rounded-2xl border border-slate-100 bg-white shadow-sm flex items-center space-x-4 hover:shadow-md hover:-translate-y-0.5 transition-all duration-300">
          <div className="p-3 bg-emerald-50 rounded-xl text-emerald-600">
            <IndianRupee className="h-6 w-6" />
          </div>
          <div>
            <p className="text-sm font-medium text-slate-500">
              {activeProduct ? `${activeProduct.name} Unit Cost` : 'Unit Make Cost'}
            </p>
            <h3 className="text-2xl font-bold text-slate-900 mt-0.5">{formatCurrency(activeCost)}</h3>
          </div>
        </div>

        {/* Unique Sub-parts count Card */}
        <div className="p-5 rounded-2xl border border-slate-100 bg-white shadow-sm flex items-center space-x-4 hover:shadow-md hover:-translate-y-0.5 transition-all duration-300">
          <div className="p-3 bg-amber-50 rounded-xl text-amber-600">
            <Layers className="h-6 w-6" />
          </div>
          <div>
            <p className="text-sm font-medium text-slate-500">Unique BOM Parts</p>
            <h3 className="text-2xl font-bold text-slate-900 mt-0.5">{uniqueSubcomponents} parts</h3>
          </div>
        </div>

        {/* BOM Hierarchy Max Depth Card */}
        <div className="p-5 rounded-2xl border border-slate-100 bg-white shadow-sm flex items-center space-x-4 hover:shadow-md hover:-translate-y-0.5 transition-all duration-300">
          <div className="p-3 bg-sky-50 rounded-xl text-sky-600">
            <FolderTree className="h-6 w-6" />
          </div>
          <div>
            <p className="text-sm font-medium text-slate-500">BOM Levels Depth</p>
            <h3 className="text-2xl font-bold text-slate-900 mt-0.5">{bomDepth} levels</h3>
          </div>
        </div>
      </div>
    );
  }

  // viewMode === 'materials'
  const totalMaterials = allItems.filter(i => i.category !== 'Finished Goods').length;
  const subAssembliesCount = allItems.filter(i => i.category === 'Sub-Assembly').length;
  const rawMaterialsCount = allItems.filter(i => i.category === 'Raw Materials').length;
  const activeCost = activeProduct ? activeProduct.unitCost : 0;

  return (
    <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
      {/* Total Materials Card */}
      <div 
        onClick={() => setSelectedCategory('ALL')}
        className={`p-5 rounded-2xl border cursor-pointer transition-all duration-300 hover:shadow-md hover:-translate-y-0.5 ${
          selectedCategory === 'ALL' ? 'ring-2 ring-indigo-500 border-transparent bg-indigo-50/10' : 'border-slate-100 bg-white'
        }`}
      >
        <div className="p-3 bg-indigo-50 rounded-xl text-indigo-600 mb-4 inline-block">
          <Package className="h-6 w-6" />
        </div>
        <div>
          <p className="text-sm font-medium text-slate-500">All Materials & Parts</p>
          <h3 className="text-2xl font-bold text-slate-900 mt-0.5">{totalMaterials} unique</h3>
        </div>
      </div>

      {/* Sub-Assemblies Card */}
      <div 
        onClick={() => setSelectedCategory('Sub-Assembly')}
        className={`p-5 rounded-2xl border cursor-pointer transition-all duration-300 hover:shadow-md hover:-translate-y-0.5 ${
          selectedCategory === 'Sub-Assembly' ? 'ring-2 ring-amber-500 border-transparent bg-amber-50/10' : 'border-slate-100 bg-white'
        }`}
      >
        <div className="p-3 bg-amber-50 rounded-xl text-amber-600 mb-4 inline-block">
          <Settings className="h-6 w-6" />
        </div>
        <div>
          <p className="text-sm font-medium text-slate-500">Sub-Assemblies</p>
          <h3 className="text-2xl font-bold text-slate-900 mt-0.5">{subAssembliesCount} groups</h3>
        </div>
      </div>

      {/* Raw Materials Card */}
      <div 
        onClick={() => setSelectedCategory('Raw Materials')}
        className={`p-5 rounded-2xl border cursor-pointer transition-all duration-300 hover:shadow-md hover:-translate-y-0.5 ${
          selectedCategory === 'Raw Materials' ? 'ring-2 ring-sky-500 border-transparent bg-sky-50/10' : 'border-slate-100 bg-white'
        }`}
      >
        <div className="p-3 bg-sky-50 rounded-xl text-sky-600 mb-4 inline-block">
          <Layers className="h-6 w-6" />
        </div>
        <div>
          <p className="text-sm font-medium text-slate-500">Raw Materials</p>
          <h3 className="text-2xl font-bold text-slate-900 mt-0.5">{rawMaterialsCount} items</h3>
        </div>
      </div>

      {/* Total Selected Product Unit Cost Card */}
      <div className="p-5 rounded-2xl border border-slate-100 bg-white shadow-sm flex items-center space-x-4 hover:shadow-md hover:-translate-y-0.5 transition-all duration-300">
        <div className="p-3 bg-emerald-50 rounded-xl text-emerald-600">
          <IndianRupee className="h-6 w-6" />
        </div>
        <div>
          <p className="text-sm font-medium text-slate-500">
            {activeProduct ? `${activeProduct.name} BOM Cost` : 'Unit Make Cost'}
          </p>
          <h3 className="text-2xl font-bold text-slate-900 mt-0.5">{formatCurrency(activeCost)}</h3>
        </div>
      </div>
    </div>
  );
}
