import { useState, useMemo } from 'react';
import { 
  Search, 
  Factory, 
  IndianRupee, 
  TrendingUp, 
  Award,
  Package,
  Calendar,
  CheckCircle2
} from 'lucide-react';

export default function ManufacturedGoods({ items, productionOrders }) {
  const [searchTerm, setSearchTerm] = useState('');

  // 1. FILTER FINISHED GOODS CATEGORY
  const finishedGoods = useMemo(() => {
    return items.filter(item => item.category === 'Finished Goods');
  }, [items]);

  // 2. CALCULATE PRODUCTION DATA AND TOTAL VALUE PER FINISHED GOOD
  const goodsWithProduction = useMemo(() => {
    return finishedGoods.map(good => {
      // Find completed orders for this item
      const completedOrders = productionOrders.filter(
        order => order.itemId === good.id && order.status === 'Completed'
      );
      
      const totalUnits = completedOrders.reduce((sum, order) => sum + order.quantity, 0);
      const totalCurrentInStock = good.quantity + totalUnits;
      const totalValue = good.unitCost * totalCurrentInStock;

      return {
        ...good,
        totalUnitsManufactured: totalUnits,
        totalCurrentInStock,
        totalValue
      };
    });
  }, [finishedGoods, productionOrders]);

  // 3. AGGREGATE CALCULATIONS FOR METRICS
  const metrics = useMemo(() => {
    const totalInStock = finishedGoods.reduce((sum, item) => sum + item.quantity, 0);
    
    // Sum of completed production runs for Finished Goods only
    const finishedGoodsIds = new Set(finishedGoods.map(g => g.id));
    const completedOrders = productionOrders.filter(order => 
      order.status === 'Completed' && finishedGoodsIds.has(order.itemId)
    );
    
    const totalUnitsManufactured = completedOrders.reduce((sum, order) => sum + order.quantity, 0);
    
    // Total Valuation = sum of good.totalValue
    const totalValuation = goodsWithProduction.reduce((sum, good) => sum + good.totalValue, 0);
    
    // Find the item with highest manufactured count
    let topProduct = null;
    let maxQty = -1;
    
    goodsWithProduction.forEach(good => {
      if (good.totalUnitsManufactured > maxQty) {
        maxQty = good.totalUnitsManufactured;
        topProduct = good;
      }
    });

    return {
      totalInStock,
      totalUnitsManufactured,
      totalValuation,
      topProductName: topProduct && maxQty > 0 ? topProduct.name : 'None',
      topProductQty: maxQty > 0 ? maxQty : 0
    };
  }, [finishedGoods, productionOrders, goodsWithProduction]);

  // 4. GET RECENT COMPLETED RUNS
  const recentCompletedRuns = useMemo(() => {
    const finishedGoodsIds = new Set(finishedGoods.map(g => g.id));
    return productionOrders
      .filter(order => order.status === 'Completed' && finishedGoodsIds.has(order.itemId))
      .slice(0, 5); // Take the top 5 newest runs
  }, [productionOrders, finishedGoods]);

  // 5. FILTER TABLE ROWS BY SEARCH
  const filteredGoods = goodsWithProduction.filter(good => 
    good.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    good.id.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const formatCurrency = (val) => {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(val);
  };

  return (
    <div className="space-y-6">
      
      {/* 1. METRICS CARDS */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        
        {/* Total In-Stock */}
        <div className="p-5 rounded-2xl border border-slate-100 bg-white shadow-sm flex items-center space-x-4 hover:shadow-md hover:-translate-y-0.5 transition-all duration-300">
          <div className="p-3 bg-indigo-50 rounded-xl text-indigo-600">
            <Package className="h-6 w-6" />
          </div>
          <div>
            <p className="text-sm font-medium text-slate-500">Current Stock</p>
            <h3 className="text-2xl font-bold text-slate-900 mt-0.5">{metrics.totalInStock} units</h3>
          </div>
        </div>

        {/* Total Manufactured */}
        <div className="p-5 rounded-2xl border border-slate-100 bg-white shadow-sm flex items-center space-x-4 hover:shadow-md hover:-translate-y-0.5 transition-all duration-300">
          <div className="p-3 bg-emerald-50 rounded-xl text-emerald-600">
            <Factory className="h-6 w-6" />
          </div>
          <div>
            <p className="text-sm font-medium text-slate-500">Total Manufactured</p>
            <h3 className="text-2xl font-bold text-slate-900 mt-0.5">{metrics.totalUnitsManufactured} units</h3>
          </div>
        </div>

        {/* Total Valuation */}
        <div className="p-5 rounded-2xl border border-slate-100 bg-white shadow-sm flex items-center space-x-4 hover:shadow-md hover:-translate-y-0.5 transition-all duration-300">
          <div className="p-3 bg-violet-50 rounded-xl text-violet-600">
            <IndianRupee className="h-6 w-6" />
          </div>
          <div>
            <p className="text-sm font-medium text-slate-500">Total Valuation</p>
            <h3 className="text-2xl font-bold text-slate-900 mt-0.5">{formatCurrency(metrics.totalValuation)}</h3>
          </div>
        </div>

        {/* Top Performer */}
        <div className="p-5 rounded-2xl border border-slate-100 bg-white shadow-sm flex items-center space-x-4 hover:shadow-md hover:-translate-y-0.5 transition-all duration-300">
          <div className="p-3 bg-amber-50 rounded-xl text-amber-600">
            <Award className="h-6 w-6" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-slate-500">Top Manufactured</p>
            <h3 className="text-xl font-bold text-slate-900 mt-0.5 truncate" title={metrics.topProductName}>
              {metrics.topProductName} 
              {metrics.topProductQty > 0 && (
                <span className="text-xs text-slate-400 font-normal ml-1">({metrics.topProductQty} units)</span>
              )}
            </h3>
          </div>
        </div>

      </div>

      {/* 2. DUAL CARD ANALYTICS ROW */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* LEFT COLUMN: DETAILED GOODS TABLE */}
        <div className="lg:col-span-8 space-y-6">
          <div className="bg-white border border-slate-100 rounded-2xl p-6 shadow-sm space-y-4">
            
            {/* Header with Search */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <TrendingUp className="h-5 w-5 text-indigo-600" />
                  Finished Products & Manufacturing Analytics
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Overview of current physical inventory levels vs. historical units produced.
                </p>
              </div>
              <div className="relative w-full sm:w-72">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input 
                  type="text"
                  placeholder="Search finished products..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-xs text-slate-700 bg-slate-50/50"
                />
              </div>
            </div>

            {/* Table */}
            <div className="border border-slate-100 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-xs">
                  <thead className="bg-slate-50/70">
                    <tr>
                      <th className="px-5 py-3 text-left font-bold text-slate-500 uppercase tracking-wider">Item ID</th>
                      <th className="px-5 py-3 text-left font-bold text-slate-500 uppercase tracking-wider">Product Name</th>
                      <th className="px-5 py-3 text-left font-bold text-slate-500 uppercase tracking-wider">Total Current In Stock</th>
                      <th className="px-5 py-3 text-left font-bold text-slate-500 uppercase tracking-wider">Unit Cost</th>
                      <th className="px-5 py-3 text-right font-bold text-slate-500 uppercase tracking-wider">Total Value</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-slate-200 text-xs">
                    {filteredGoods.length === 0 ? (
                      <tr>
                        <td colSpan="5" className="text-center py-12 text-slate-400 font-medium">
                          No matching finished goods found.
                        </td>
                      </tr>
                    ) : (
                      <>
                        {filteredGoods.map(good => (
                          <tr key={good.id} className="hover:bg-slate-50/40 transition-colors">
                            <td className="px-5 py-3.5 whitespace-nowrap font-mono font-bold text-slate-500">
                              {good.id}
                            </td>
                            <td className="px-5 py-3.5 whitespace-nowrap font-bold text-slate-900">
                              {good.name}
                            </td>
                            <td className="px-5 py-3.5 whitespace-nowrap">
                              <span className="px-2.5 py-1 rounded-full font-bold border text-[10px] bg-indigo-50 border-indigo-200 text-indigo-700">
                                {good.totalCurrentInStock} {good.unit}
                              </span>
                            </td>
                            <td className="px-5 py-3.5 whitespace-nowrap font-semibold text-slate-600">
                              {formatCurrency(good.unitCost)}
                            </td>
                            <td className="px-5 py-3.5 whitespace-nowrap text-right font-black text-slate-900">
                              {formatCurrency(good.totalValue)}
                            </td>
                          </tr>
                        ))}
                        {/* Summary Total Row */}
                        <tr className="bg-slate-50/60 font-bold border-t-2 border-slate-200">
                          <td className="px-5 py-3 whitespace-nowrap text-slate-500 uppercase tracking-wider text-[10px]">Total</td>
                          <td className="px-5 py-3 whitespace-nowrap"></td>
                          <td className="px-5 py-3 whitespace-nowrap text-slate-900 font-black text-sm">
                            {metrics.totalInStock + metrics.totalUnitsManufactured} <span className="text-slate-400 text-xs font-normal">units</span>
                          </td>
                          <td className="px-5 py-3 whitespace-nowrap"></td>
                          <td className="px-5 py-3 whitespace-nowrap text-right text-slate-900 font-black text-sm">
                            {formatCurrency(metrics.totalValuation)}
                          </td>
                        </tr>
                      </>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

          </div>
        </div>

        {/* RIGHT COLUMN: RECENT PRODUCTION RUNS */}
        <div className="lg:col-span-4 space-y-6">
          <div className="bg-white border border-slate-100 rounded-2xl p-6 shadow-sm space-y-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Calendar className="h-5 w-5 text-indigo-600" />
                Recent Runs
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Feed of the latest completed manufacturing orders.
              </p>
            </div>

            {/* Runs list */}
            <div className="space-y-3.5">
              {recentCompletedRuns.length === 0 ? (
                <div className="text-center py-10 border border-dashed border-slate-200 rounded-xl text-xs text-slate-400 font-medium">
                  No completed runs recorded yet.
                </div>
              ) : (
                recentCompletedRuns.map(run => (
                  <div key={run.id} className="p-3 bg-slate-50 border border-slate-100 rounded-xl flex items-start gap-3 hover:shadow-sm hover:bg-slate-50/80 transition-all">
                    <div className="p-2 bg-emerald-100 rounded-lg text-emerald-600 shrink-0">
                      <CheckCircle2 className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-grow">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-xs font-black text-slate-800 truncate leading-tight">
                          {run.itemName}
                        </span>
                        <span className="text-[9px] font-bold text-slate-400 font-mono shrink-0">
                          {run.id}
                        </span>
                      </div>
                      
                      <div className="flex items-center justify-between text-[10px] text-slate-500 mt-1">
                        <span>Produced: <strong>{run.quantity} units</strong></span>
                        <span className="font-semibold text-slate-700">Cost: {formatCurrency(run.totalCost)}</span>
                      </div>
                      
                      <div className="text-[9px] text-slate-400 mt-1.5 flex flex-col gap-0.5 border-t border-slate-100/70 pt-1.5">
                        {run.startedAt && (
                          <div className="flex items-center gap-1">
                            <span className="font-extrabold text-[8px] uppercase text-slate-400/80">Started:</span>
                            <span>{new Date(run.startedAt).toLocaleString('en-IN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                          </div>
                        )}
                        <div className="flex items-center gap-1 text-slate-500 font-medium">
                          <span className="font-extrabold text-[8px] uppercase text-slate-400">Completed:</span>
                          <span>{new Date(run.completedAt || run.createdAt || run.updatedAt).toLocaleString('en-IN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

      </div>

    </div>
  );
}
