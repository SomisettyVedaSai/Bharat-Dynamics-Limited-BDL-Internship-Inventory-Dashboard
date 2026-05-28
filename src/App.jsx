import { useState, useEffect } from 'react';
import { getComputedItems } from './utils/bomHelpers';
import DashboardSummary from './components/DashboardSummary';
import InventoryTable from './components/InventoryTable';
import AddEditModal from './components/AddEditModal';
import RelationshipMapper from './components/RelationshipMapper';
import RawMaterialsInventory from './components/RawMaterialsInventory';
import SubAssemblyStock from './components/SubAssemblyStock';
import ManufacturedGoods from './components/ManufacturedGoods';
import ProductionControl from './components/ProductionControl';
import { 
  Layers, 
  GitCompare, 
  AlertCircle, 
  CheckCircle2, 
  Info,
  X,
  Package,
  Wrench,
  ChevronLeft,
  ChevronRight,
  Lock,
  User,
  LogOut,
  Cpu,
  Factory
} from 'lucide-react';

export default function App() {
  // --- AUTHENTICATION STATE ---
  const [isAuthenticated, setIsAuthenticated] = useState(() => {
    return localStorage.getItem('bdl_authenticated') === 'true';
  });
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [loginError, setLoginError] = useState('');

  // --- CORE STATE ---
  const [items, setItems] = useState([]);
  const [activeTab, setActiveTab] = useState('inventory'); // 'inventory' (final products), 'mapper'
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [selectedRootProductId, setSelectedRootProductId] = useState('ITEM-001'); // Default to ITEM-001 (Bicycle)
  const [selectedCategory, setSelectedCategory] = useState('ALL'); // 'ALL', 'Sub-Assembly', 'Raw Materials'

  // --- PRODUCTION ORDERS STATE ---
  const [productionOrders, setProductionOrders] = useState([]);

  // --- MODALS STATE ---
  const [isAddEditOpen, setIsAddEditOpen] = useState(false);
  const [editItem, setEditItem] = useState(null);

  // --- TOAST NOTIFICATIONS ---
  const [toasts, setToasts] = useState([]);

  // --- LOADING STATE ---
  const [isLoading, setIsLoading] = useState(true);

  // --- UTILITY FETCH HELPERS ---
  const fetchWithTimeout = async (resource, options = {}) => {
    const { timeout = 8000 } = options;
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), timeout);
    try {
      const response = await fetch(resource, {
        ...options,
        signal: controller.signal
      });
      clearTimeout(id);
      return response;
    } catch (err) {
      clearTimeout(id);
      throw err;
    }
  };

  const getErrorMessage = async (res) => {
    try {
      const errorData = await res.json();
      return errorData.message || errorData.error || `Server returned status ${res.status}`;
    } catch {
      return `Server returned status ${res.status}`;
    }
  };

  const addToast = (message, type = 'success') => {
    const id = Date.now();
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 4500);
  };

  const removeToast = (id) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  };

  // Load database items & production orders on mount
  useEffect(() => {
    const fetchData = async () => {
      try {
        const itemsRes = await fetchWithTimeout('/api/items');
        if (itemsRes.ok) {
          const itemsData = await itemsRes.json();
          setItems(itemsData);
        } else {
          const errMsg = await getErrorMessage(itemsRes);
          addToast(`Failed to load items: ${errMsg}`, "error");
        }
        
        const ordersRes = await fetchWithTimeout('/api/orders');
        if (ordersRes.ok) {
          const ordersData = await ordersRes.json();
          setProductionOrders(ordersData);
        } else {
          const errMsg = await getErrorMessage(ordersRes);
          addToast(`Failed to load orders: ${errMsg}`, "error");
        }
      } catch (err) {
        console.error("Failed to load initial data:", err);
        addToast(`Connection error loading database: ${err.message || err}`, "error");
      } finally {
        setIsLoading(false);
      }
    };
    fetchData();
  }, []);

  // Resolve recursive costs dynamically
  const computedItems = getComputedItems(items);

  const handleLogin = (e) => {
    e.preventDefault();
    if (usernameInput.trim().toLowerCase() === 'admin' && passwordInput === 'admin') {
      setIsAuthenticated(true);
      localStorage.setItem('bdl_authenticated', 'true');
      setLoginError('');
      addToast('Welcome back, Admin! Access granted.', 'success');
    } else {
      setLoginError('Invalid corporate credentials. Please try again.');
      addToast('Access denied: Invalid credentials.', 'error');
    }
  };

  const handleLogout = () => {
    if (window.confirm("Are you sure you want to securely log out of the BDL BOM Portal?")) {
      setIsAuthenticated(false);
      localStorage.removeItem('bdl_authenticated');
      setUsernameInput('');
      setPasswordInput('');
      addToast('You have been securely logged out.', 'info');
    }
  };

  // --- HELPERS ---
  const generateNextId = () => {
    const ids = items.map(item => {
      const match = item.id.match(/^ITEM-(\d+)$/);
      return match ? parseInt(match[1]) : 0;
    });
    const maxVal = ids.length > 0 ? Math.max(...ids) : 0;
    return `ITEM-${(maxVal + 1).toString().padStart(3, '0')}`;
  };

  const handleSaveItem = async (savedData, updatedAllItems) => {
    try {
      if (updatedAllItems) {
        // Sync the entire items list
        const res = await fetchWithTimeout('/api/items/sync', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(updatedAllItems)
        });
        if (res.ok) {
          setItems(updatedAllItems);
          const isNew = !savedData.id;
          addToast(
            isNew 
              ? `Successfully created item "${savedData.name}" and saved BOM tree.`
              : `Successfully updated item "${savedData.name}" and saved BOM tree.`,
            'success'
          );
        } else {
          const errMsg = await getErrorMessage(res);
          addToast(`Failed to sync items with server: ${errMsg}`, "error");
        }
      } else if (savedData.id) {
        // Editing item
        const res = await fetchWithTimeout(`/api/items/${savedData.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(savedData)
        });
        if (res.ok) {
          const updatedItem = await res.json();
          setItems(prev => prev.map(item => item.id === savedData.id ? updatedItem : item));
          addToast(`Item "${savedData.name}" updated successfully.`, 'info');
        } else {
          const errMsg = await getErrorMessage(res);
          addToast(`Failed to update item: ${errMsg}`, "error");
        }
      } else {
        // Creating item
        const newItem = {
          ...savedData,
          id: generateNextId()
        };
        const res = await fetchWithTimeout('/api/items', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(newItem)
        });
        if (res.ok) {
          const created = await res.json();
          setItems(prev => [...prev, created]);
          addToast(`Created new item "${created.name}" (${created.id}).`, 'success');
        } else {
          const errMsg = await getErrorMessage(res);
          addToast(`Failed to create item: ${errMsg}`, "error");
        }
      }
    } catch (err) {
      console.error(err);
      addToast(`Network/Timeout error saving item: ${err.message || err}`, "error");
    }
    setIsAddEditOpen(false);
    setEditItem(null);
  };

  const handleDeleteItem = async (itemId) => {
    const itemToDelete = items.find(i => i.id === itemId);
    if (!itemToDelete) return;

    if (window.confirm(`Are you sure you want to delete "${itemToDelete.name}" (${itemId})? This will also remove its linkages from all assembly bills of materials.`)) {
      try {
        const res = await fetchWithTimeout(`/api/items/${itemId}`, {
          method: 'DELETE'
        });
        if (res.ok) {
          // Re-fetch all items to ensure local state has the cascaded subcomponent updates
          const fetchRes = await fetchWithTimeout('/api/items');
          if (fetchRes.ok) {
            const data = await fetchRes.json();
            setItems(data);
          }
          addToast(`Item "${itemToDelete.name}" and parent associations deleted.`, 'info');
        } else {
          const errMsg = await getErrorMessage(res);
          addToast(`Failed to delete item: ${errMsg}`, "error");
        }
      } catch (err) {
        console.error(err);
        addToast(`Network/Timeout error deleting item: ${err.message || err}`, "error");
      }
    }
  };

  const handleUpdateSubComponents = async (parentId, updatedSubs) => {
    try {
      const parent = items.find(i => i.id === parentId);
      if (!parent) return;

      const res = await fetchWithTimeout(`/api/items/${parentId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...parent, subComponents: updatedSubs })
      });
      if (res.ok) {
        const updatedItem = await res.json();
        setItems(prev => prev.map(item => item.id === parentId ? updatedItem : item));
        addToast(`BOM linkages for "${parent.name}" updated.`, 'info');
      } else {
        const errMsg = await getErrorMessage(res);
        addToast(`Failed to update BOM linkages: ${errMsg}`, "error");
      }
    } catch (err) {
      console.error(err);
      addToast(`Network/Timeout error updating BOM linkages: ${err.message || err}`, "error");
    }
  };



  // Determine current viewMode context for AddEditModal and InventoryTable
  const currentViewMode = 'finished_goods';

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center relative overflow-hidden font-sans">
        {/* Background Glowing Gradients */}
        <div className="absolute top-1/4 left-1/4 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-indigo-500/10 rounded-full blur-[100px] pointer-events-none" />
        <div className="absolute bottom-1/4 right-1/4 translate-x-1/2 translate-y-1/2 w-96 h-96 bg-emerald-500/10 rounded-full blur-[100px] pointer-events-none" />
        
        {/* Login Container */}
        <div className="w-full max-w-md p-8 relative z-10">
          {/* Brand Logo & Name */}
          <div className="flex flex-col items-center mb-8">
            <div className="bg-gradient-to-tr from-indigo-600 to-violet-600 p-4 rounded-2xl text-white shadow-xl shadow-indigo-600/20 transform hover:scale-105 transition-transform duration-300 mb-4 flex items-center justify-center">
              <svg viewBox="0 0 24 24" className="h-10 w-10 text-white" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" className="opacity-25" />
                <path d="M4 20C8 17 12 12 16 9" className="text-indigo-200" strokeWidth="2.5" />
                <path d="M8 20C11 18 14 14 17 11" className="opacity-40" strokeWidth="1.5" />
                <path d="M15 10l6-6-2 5-2 2-2-1z" fill="currentColor" stroke="none" />
                <path d="M14 11l-2 2 1-3z" fill="currentColor" stroke="none" />
              </svg>
            </div>
            <h1 className="text-2xl font-black tracking-tight text-white font-sans text-center">
              BHARAT DYNAMICS LIMITED
            </h1>
            <p className="text-xs text-indigo-400 font-mono tracking-widest uppercase font-bold mt-1">
              BOM Portal Access Gate
            </p>
          </div>

          {/* Glassmorphic Login Card */}
          <div className="backdrop-blur-xl bg-slate-900/60 border border-slate-800/80 rounded-3xl p-8 shadow-2xl shadow-slate-950/80 transition-all duration-300">
            <h2 className="text-lg font-bold text-slate-100 mb-6 flex items-center gap-2">
              <Lock className="h-5 w-5 text-indigo-400" />
              <span>Secure Authentication</span>
            </h2>

            <form onSubmit={handleLogin} className="space-y-6">
              {loginError && (
                <div className="flex gap-2.5 items-start p-3.5 bg-rose-500/10 border border-rose-500/20 rounded-xl text-rose-300 text-xs font-semibold animate-pulse">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{loginError}</span>
                </div>
              )}

              {/* Username Field */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-400 uppercase tracking-wider block">Username</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-500">
                    <User className="h-4 w-4" />
                  </div>
                  <input
                    type="text"
                    required
                    value={usernameInput}
                    onChange={(e) => setUsernameInput(e.target.value)}
                    placeholder="Enter corporate username"
                    className="w-full bg-slate-950/40 border border-slate-800 focus:border-indigo-500 rounded-xl py-3 pl-11 pr-4 text-sm text-slate-100 placeholder-slate-600 outline-none transition-all duration-200 focus:ring-2 focus:ring-indigo-500/20 text-white"
                  />
                </div>
              </div>

              {/* Password Field */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-400 uppercase tracking-wider block">Password</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-500">
                    <Lock className="h-4 w-4" />
                  </div>
                  <input
                    type="password"
                    required
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="Enter security password"
                    className="w-full bg-slate-950/40 border border-slate-800 focus:border-indigo-500 rounded-xl py-3 pl-11 pr-4 text-sm text-slate-100 placeholder-slate-600 outline-none transition-all duration-200 focus:ring-2 focus:ring-indigo-500/20 text-white"
                  />
                </div>
              </div>

              {/* Login Button */}
              <button
                type="submit"
                className="w-full py-3.5 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white rounded-xl text-xs font-bold uppercase tracking-wider shadow-lg shadow-indigo-600/30 hover:shadow-indigo-500/40 transition-all duration-200 transform active:scale-98 hover:-translate-y-0.5 cursor-pointer mt-2"
              >
                Authenticate &amp; Enter
              </button>
            </form>

            {/* Credentials tip */}
            <div className="mt-6 border-t border-slate-800/50 pt-4 text-center">
              <span className="text-[10px] text-slate-500">
                Authorized access only. Default credentials: <code className="font-mono text-indigo-400 bg-indigo-500/5 px-1.5 py-0.5 rounded border border-indigo-500/10">admin</code> / <code className="font-mono text-indigo-400 bg-indigo-500/5 px-1.5 py-0.5 rounded border border-indigo-500/10">admin</code>
              </span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="absolute bottom-5 text-center text-[10px] text-slate-600 select-none">
          Bharat Dynamics Limited &bull; Secure Systems Portal
        </div>

        {/* Toast notifications on Login page */}
        <div className="fixed bottom-5 right-5 z-55 flex flex-col gap-2 max-w-sm w-full">
          {toasts.map(toast => (
            <div 
              key={toast.id}
              className={`p-4 rounded-xl border shadow-lg flex items-start justify-between gap-3 animate-slide-in transition-all duration-300 ${
                toast.type === 'success' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' :
                toast.type === 'error' ? 'bg-rose-50 border-rose-200 text-rose-800' :
                'bg-indigo-50 border-indigo-200 text-indigo-800'
              }`}
            >
              <div className="flex gap-2.5 items-start">
                {toast.type === 'success' && <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />}
                {toast.type === 'error' && <AlertCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />}
                {toast.type === 'info' && <Info className="h-5 w-5 text-indigo-600 shrink-0 mt-0.5" />}
                <span className="text-sm font-semibold">{toast.message}</span>
              </div>
              <button 
                onClick={() => removeToast(toast.id)}
                className="text-slate-400 hover:text-slate-600 p-0.5 rounded transition"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex font-sans overflow-x-hidden">
      
      {/* SIDEBAR NAVIGATION */}
      <aside className={`bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 text-white flex flex-col border-r border-slate-800 shrink-0 min-h-screen sticky top-0 transition-all duration-300 ease-in-out relative z-30 ${
        isSidebarCollapsed ? 'w-[78px]' : 'w-64'
      }`}>
        
        {/* Toggle Button */}
        <button
          type="button"
          onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
          className="absolute -right-3 top-7 bg-white text-slate-800 hover:text-slate-950 border border-slate-200 rounded-full p-1 shadow-md z-20 hover:scale-110 active:scale-95 transition-all duration-200 cursor-pointer"
        >
          {isSidebarCollapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
        </button>

        {/* Title / Logo */}
        <div className={`flex items-center border-b border-slate-800/60 mb-6 py-6 transition-all duration-300 ${
          isSidebarCollapsed ? 'justify-center px-2' : 'space-x-3 px-6'
        }`}>
          <div className="bg-gradient-to-tr from-indigo-700 to-indigo-600 p-2.5 rounded-xl text-white shadow-md shadow-indigo-600/30 shrink-0 transform hover:rotate-12 transition-transform duration-200 flex items-center justify-center">
            <svg viewBox="0 0 24 24" className="h-5.5 w-5.5 text-white" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              {/* Outer circular ring representing shield/defense */}
              <circle cx="12" cy="12" r="10" className="opacity-25" />
              {/* Trajectory sweep path */}
              <path d="M4 20C8 17 12 12 16 9" className="text-indigo-200" strokeWidth="2.5" />
              <path d="M8 20C11 18 14 14 17 11" className="opacity-40" strokeWidth="1.5" />
              {/* Stylized flying projectile (missile/arrow) */}
              <path d="M15 10l6-6-2 5-2 2-2-1z" fill="currentColor" stroke="none" />
              {/* Tail fin */}
              <path d="M14 11l-2 2 1-3z" fill="currentColor" stroke="none" />
            </svg>
          </div>
          {!isSidebarCollapsed && (
            <div className="min-w-0 transition-all duration-300">
              <h1 className="text-base font-bold tracking-tight bg-gradient-to-r from-white to-slate-300 bg-clip-text text-transparent truncate font-sans">BDL BOM</h1>
              <p className="text-[9px] text-indigo-400 font-mono tracking-widest uppercase font-bold">Inventory Control</p>
            </div>
          )}
        </div>

        {/* Navigation Tabs */}
        <nav className={`flex-1 space-y-2 transition-all duration-300 ${isSidebarCollapsed ? 'px-2.5' : 'px-4'}`}>
          <button
            onClick={() => setActiveTab('inventory')}
            className={`w-full flex items-center rounded-xl text-xs font-bold transition-all duration-200 group relative text-left ${
              isSidebarCollapsed ? 'justify-center p-3.5' : 'gap-3 px-4 py-3.5'
            } ${
              activeTab === 'inventory'
                ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-600/30'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/40'
            }`}
            title={isSidebarCollapsed ? 'Final Products Catalog' : ''}
          >
            <Package className={`h-5 w-5 transition-colors shrink-0 ${activeTab === 'inventory' ? 'text-white' : 'text-slate-400 group-hover:text-white'}`} />
            {!isSidebarCollapsed && <span className="truncate">Final Products</span>}
            {activeTab === 'inventory' && !isSidebarCollapsed && (
              <span className="absolute right-3.5 w-1.5 h-1.5 rounded-full bg-white shadow shadow-white" />
            )}
          </button>

          <button
            onClick={() => setActiveTab('manufactured-goods')}
            className={`w-full flex items-center rounded-xl text-xs font-bold transition-all duration-200 group relative text-left ${
              isSidebarCollapsed ? 'justify-center p-3.5' : 'gap-3 px-4 py-3.5'
            } ${
              activeTab === 'manufactured-goods'
                ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-600/30'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/40'
            }`}
            title={isSidebarCollapsed ? 'Manufactured Goods' : ''}
          >
            <Factory className={`h-5 w-5 transition-colors shrink-0 ${activeTab === 'manufactured-goods' ? 'text-white' : 'text-slate-400 group-hover:text-white'}`} />
            {!isSidebarCollapsed && <span className="truncate">Manufactured Goods</span>}
            {activeTab === 'manufactured-goods' && !isSidebarCollapsed && (
              <span className="absolute right-3.5 w-1.5 h-1.5 rounded-full bg-white shadow shadow-white" />
            )}
          </button>

          <button
            onClick={() => setActiveTab('raw-materials')}
            className={`w-full flex items-center rounded-xl text-xs font-bold transition-all duration-200 group relative text-left ${
              isSidebarCollapsed ? 'justify-center p-3.5' : 'gap-3 px-4 py-3.5'
            } ${
              activeTab === 'raw-materials'
                ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-600/30'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/40'
            }`}
            title={isSidebarCollapsed ? 'Raw Materials Inventory' : ''}
          >
            <Layers className={`h-5 w-5 transition-colors shrink-0 ${activeTab === 'raw-materials' ? 'text-white' : 'text-slate-400 group-hover:text-white'}`} />
            {!isSidebarCollapsed && <span className="truncate">Raw Materials</span>}
            {activeTab === 'raw-materials' && !isSidebarCollapsed && (
              <span className="absolute right-3.5 w-1.5 h-1.5 rounded-full bg-white shadow shadow-white" />
            )}
          </button>

          <button
            onClick={() => setActiveTab('sub-assembly-stock')}
            className={`w-full flex items-center rounded-xl text-xs font-bold transition-all duration-200 group relative text-left ${
              isSidebarCollapsed ? 'justify-center p-3.5' : 'gap-3 px-4 py-3.5'
            } ${
              activeTab === 'sub-assembly-stock'
                ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-600/30'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/40'
            }`}
            title={isSidebarCollapsed ? 'Sub-Assembly Stock' : ''}
          >
            <Cpu className={`h-5 w-5 transition-colors shrink-0 ${activeTab === 'sub-assembly-stock' ? 'text-white' : 'text-slate-400 group-hover:text-white'}`} />
            {!isSidebarCollapsed && <span className="truncate">Sub-Assembly Stock</span>}
            {activeTab === 'sub-assembly-stock' && !isSidebarCollapsed && (
              <span className="absolute right-3.5 w-1.5 h-1.5 rounded-full bg-white shadow shadow-white" />
            )}
          </button>

          <button
            onClick={() => setActiveTab('production')}
            className={`w-full flex items-center rounded-xl text-xs font-bold transition-all duration-200 group relative text-left ${
              isSidebarCollapsed ? 'justify-center p-3.5' : 'gap-3 px-4 py-3.5'
            } ${
              activeTab === 'production'
                ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-600/30'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/40'
            }`}
            title={isSidebarCollapsed ? 'Production Control' : ''}
          >
            <Wrench className={`h-5 w-5 transition-colors shrink-0 ${activeTab === 'production' ? 'text-white' : 'text-slate-400 group-hover:text-white'}`} />
            {!isSidebarCollapsed && <span className="truncate">Production Control</span>}
            {activeTab === 'production' && !isSidebarCollapsed && (
              <span className="absolute right-3.5 w-1.5 h-1.5 rounded-full bg-white shadow shadow-white" />
            )}
          </button>

          <button
            onClick={() => setActiveTab('mapper')}
            className={`w-full flex items-center rounded-xl text-xs font-bold transition-all duration-200 group relative text-left ${
              isSidebarCollapsed ? 'justify-center p-3.5' : 'gap-3 px-4 py-3.5'
            } ${
              activeTab === 'mapper'
                ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-600/30'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/40'
            }`}
            title={isSidebarCollapsed ? 'Relationship Mapper' : ''}
          >
            <GitCompare className={`h-5 w-5 transition-colors shrink-0 ${activeTab === 'mapper' ? 'text-white' : 'text-slate-400 group-hover:text-white'}`} />
            {!isSidebarCollapsed && <span className="truncate">Relationship Mapper</span>}
            {activeTab === 'mapper' && !isSidebarCollapsed && (
              <span className="absolute right-3.5 w-1.5 h-1.5 rounded-full bg-white shadow shadow-white" />
            )}
          </button>
        </nav>

        {/* Sidebar Footer */}
        <div className={`border-t border-slate-800/60 mt-auto transition-all duration-300 ${isSidebarCollapsed ? 'p-2' : 'p-4'}`}>
          <div className={`flex items-center justify-between bg-slate-900/60 rounded-xl border border-slate-800/50 transition-all duration-300 ${
            isSidebarCollapsed ? 'justify-center p-2' : 'gap-3 px-3.5 py-2.5'
          }`}>
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-8.5 w-8.5 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center font-black text-xs font-mono select-none shrink-0">
                BDL
              </div>
              {!isSidebarCollapsed && (
                <div className="text-left min-w-0 transition-all duration-300">
                  <p className="text-xs font-bold text-white leading-none truncate font-sans">BDL Systems</p>
                  <p className="text-[9px] text-slate-400 mt-1 leading-none font-mono">v1.2.0 &bull; Enterprise</p>
                </div>
              )}
            </div>
            {!isSidebarCollapsed && (
              <button
                onClick={handleLogout}
                className="text-slate-400 hover:text-rose-400 p-1.5 rounded-lg hover:bg-slate-800 transition duration-200 cursor-pointer flex items-center justify-center"
                title="Logout Securely"
              >
                <LogOut className="h-4 w-4" />
              </button>
            )}
          </div>
          {isSidebarCollapsed && (
            <button
              onClick={handleLogout}
              className="w-full mt-2 flex justify-center items-center text-slate-400 hover:text-rose-400 p-2.5 rounded-xl hover:bg-slate-800 transition duration-200 cursor-pointer"
              title="Logout Securely"
            >
              <LogOut className="h-5 w-5" />
            </button>
          )}
        </div>

      </aside>

      {/* MAIN CONTAINER */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        
        {/* Top Header inside main area for branding & tab title context */}
        <header className="bg-white border-b border-slate-200 h-20 shrink-0 flex items-center justify-between px-8 select-none shadow-sm z-10">
          <div>
            <div className="flex items-center gap-2 text-[10px] font-bold text-slate-400 uppercase tracking-widest font-mono">
              <span>BOM Dashboard</span>
              <span>&bull;</span>
              <span className="text-indigo-600 font-bold">
                {activeTab === 'inventory' && 'Final Goods'}
                {activeTab === 'manufactured-goods' && 'Manufactured Goods'}
                {activeTab === 'raw-materials' && 'Raw Materials'}
                {activeTab === 'sub-assembly-stock' && 'Sub-Assembly Stock'}
                {activeTab === 'production' && 'Manufacturing Queue'}
                {activeTab === 'mapper' && 'BOM Links'}
              </span>
            </div>
            <h2 className="text-lg font-extrabold text-slate-900 capitalize tracking-tight font-sans mt-0.5">
              {activeTab === 'inventory' && 'Final Products Catalog & BOM'}
              {activeTab === 'manufactured-goods' && 'Manufactured Goods Analytics'}
              {activeTab === 'raw-materials' && 'Raw Materials & Parts Inventory'}
              {activeTab === 'sub-assembly-stock' && 'Sub-Assembly Stock & Valuation'}
              {activeTab === 'production' && 'Production Control Dashboard'}
              {activeTab === 'mapper' && 'BOM Relationship Mapper'}
            </h2>
          </div>
          
          <div className="flex items-center space-x-2.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-[10px] font-bold text-slate-600 uppercase tracking-wider font-mono bg-slate-100 border border-slate-200 px-3 py-1.5 rounded-lg shadow-sm">
              Live Database Connected
            </span>
          </div>
        </header>

        {/* Content Panel */}
        <main className="flex-1 px-8 py-8 overflow-y-auto">
          {isLoading ? (
            <div className="flex-1 flex flex-col items-center justify-center min-h-[50vh] text-slate-500 font-medium">
              <div className="flex flex-col items-center gap-3">
                <svg className="animate-spin h-10 w-10 text-indigo-600" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                <span className="text-xs uppercase font-bold tracking-widest text-slate-400 animate-pulse">Loading BDL database...</span>
              </div>
            </div>
          ) : (
            <>
              {activeTab === 'inventory' && (
                <div className="space-y-6">
                  <DashboardSummary 
                    allItems={computedItems}
                    viewMode="finished_goods"
                    selectedRootProductId={selectedRootProductId}
                    selectedCategory={selectedCategory}
                    setSelectedCategory={setSelectedCategory}
                  />
                  <InventoryTable 
                    items={computedItems}
                    selectedCategory={selectedCategory}
                    setSelectedCategory={setSelectedCategory}
                    selectedRootProductId={selectedRootProductId}
                    setSelectedRootProductId={setSelectedRootProductId}
                    viewMode={currentViewMode}
                    onEditItem={(item) => {
                      setEditItem(item);
                      setIsAddEditOpen(true);
                    }}
                    onDeleteItem={handleDeleteItem}
                    onOpenAddItemModal={() => {
                      setEditItem(null);
                      setIsAddEditOpen(true);
                    }}
                  />
                </div>
              )}

              {activeTab === 'raw-materials' && (
                <RawMaterialsInventory 
                  items={computedItems}
                  setItems={setItems}
                  addToast={addToast}
                />
              )}

              {activeTab === 'sub-assembly-stock' && (
                <SubAssemblyStock 
                  items={computedItems}
                  setItems={setItems}
                  addToast={addToast}
                />
              )}

              {activeTab === 'manufactured-goods' && (
                <ManufacturedGoods 
                  items={computedItems}
                  productionOrders={productionOrders}
                />
              )}

              {activeTab === 'production' && (
                <ProductionControl 
                  items={computedItems}
                  setItems={setItems}
                  productionOrders={productionOrders}
                  setProductionOrders={setProductionOrders}
                  addToast={addToast}
                />
              )}

              {activeTab === 'mapper' && (
                <RelationshipMapper 
                  items={computedItems}
                  onUpdateSubComponents={handleUpdateSubComponents}
                  addToast={addToast}
                />
              )}
            </>
          )}
        </main>
        
        {/* FOOTER */}
        <footer className="bg-white border-t border-slate-200/60 py-4 text-center text-[10px] text-slate-400 mt-auto shrink-0 select-none">
          Bharat Dynamics Limited (BDL) Bill of Materials (BOM) Inventory Control Dashboard &bull; Google DeepMind Pair Programming
        </footer>

      </div>

      {/* --- FLOATING MODALS --- */}
      <AddEditModal 
        isOpen={isAddEditOpen}
        onClose={() => {
          setIsAddEditOpen(false);
          setEditItem(null);
        }}
        onSave={handleSaveItem}
        editItem={editItem}
        allItems={items}
        viewMode={currentViewMode}
        addToast={addToast}
      />

      {/* --- TOASTS NOTIFICATIONS BANNER --- */}
      <div className="fixed bottom-5 right-5 z-55 flex flex-col gap-2 max-w-sm w-full">
        {toasts.map(toast => (
          <div 
            key={toast.id}
            className={`p-4 rounded-xl border shadow-lg flex items-start justify-between gap-3 animate-slide-in transition-all duration-300 ${
              toast.type === 'success' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' :
              toast.type === 'error' ? 'bg-rose-50 border-rose-200 text-rose-800' :
              'bg-indigo-50 border-indigo-200 text-indigo-800'
            }`}
          >
            <div className="flex gap-2.5 items-start">
              {toast.type === 'success' && <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />}
              {toast.type === 'error' && <AlertCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />}
              {toast.type === 'info' && <Info className="h-5 w-5 text-indigo-600 shrink-0 mt-0.5" />}
              <span className="text-sm font-semibold">{toast.message}</span>
            </div>
            <button 
              onClick={() => removeToast(toast.id)}
              className="text-slate-400 hover:text-slate-600 p-0.5 rounded transition"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>

    </div>
  );
}
