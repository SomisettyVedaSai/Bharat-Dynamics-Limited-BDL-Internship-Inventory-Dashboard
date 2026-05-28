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
  TrendingUp,
  Download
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
  const [shortageModalData, setShortageModalData] = useState(null); // { order, requirements, shortages }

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
        setShortageModalData({
          order,
          requirements: reqs,
          shortages
        });
        addToast(`BOM shortage blocked status update. Report details opened.`, "error");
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
    } else if (newStatus === 'Completed') {
      const remarks = window.prompt("Enter completion remarks / comments (optional):", order.reason || "");
      if (remarks === null) {
        // User cancelled completion
        return;
      }
      enteredReason = remarks.trim();
    }

    if (newStatus === 'Completed') {
      // Perform final check before completing
      const reqs = getManufacturingRequirements(order.itemId, order.quantity, items, order.useSubAssemblyStock);
      const shortages = checkShortages(reqs);

      if (shortages.critical.length > 0) {
        setShortageModalData({
          order,
          requirements: reqs,
          shortages
        });
        addToast(`Cannot complete order: Insufficient stock. Deficiency report opened.`, 'error');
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
          let dataItems = items;
          if (itemsRes.ok) {
            dataItems = await itemsRes.json();
            setItems(dataItems);
          }
          addToast(`Production order ${orderId} completed successfully! Stock levels updated.`, 'success');
          
          setTimeout(() => {
            if (window.confirm(`Production run ${orderId} has been successfully completed! Would you like to generate and download the final materials closure report now?`)) {
              handleDownloadCompletedReport(updatedOrder, dataItems);
            }
          }, 200);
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

  const exportToPDF = (order, requirements, shortages) => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      addToast("Failed to open print window. Please allow popups.", "error");
      return;
    }

    const dateStr = new Date().toLocaleDateString('en-IN', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });

    const isDraft = order.id === 'DRAFT';
    const orderTitle = isDraft ? `Draft Configuration` : `Order ${order.id}`;

    // Combine critical and safety shortages
    const criticalList = shortages.critical || [];
    const safetyList = shortages.safety || [];
    
    // Build HTML table rows
    const allMaterials = requirements.rawMaterials || [];
    const tableRows = allMaterials.map(rm => {
      const isCritical = criticalList.some(c => c.id === rm.id);
      const isSafety = safetyList.some(s => s.id === rm.id);
      
      let deficit = 0;
      let statusText = "Available";
      let statusColor = "#10b981"; // green

      if (isCritical) {
        deficit = rm.required - rm.available;
        statusText = "Critical Shortage";
        statusColor = "#ef4444"; // red
      } else if (isSafety) {
        deficit = rm.threshold - (rm.available - rm.required);
        statusText = "Safety Violation";
        statusColor = "#f59e0b"; // amber
      }

      return `
        <tr style="border-bottom: 1px solid #e2e8f0;">
          <td style="padding: 12px; font-family: monospace; font-size: 11px;">${rm.id}</td>
          <td style="padding: 12px; font-weight: bold; color: #1e293b; font-size: 12px;">${rm.name}</td>
          <td style="padding: 12px; text-align: center; font-size: 12px;">${rm.required} ${rm.unit}</td>
          <td style="padding: 12px; text-align: center; color: #475569; font-size: 12px;">${rm.available} ${rm.unit}</td>
          <td style="padding: 12px; text-align: center; color: #475569; font-size: 12px;">${rm.threshold} ${rm.unit}</td>
          <td style="padding: 12px; text-align: center; font-weight: bold; font-size: 12px; color: ${deficit > 0 ? '#ef4444' : '#10b981'};">
            ${deficit > 0 ? `${deficit.toFixed(1)} ${rm.unit}` : '0'}
          </td>
          <td style="padding: 12px; text-align: right; font-weight: bold; font-size: 11px; color: ${statusColor};">
            ${statusText}
          </td>
        </tr>
      `;
    }).join('');

    const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>BDL BOM Procurement Report - ${order.id}</title>
        <style>
          body {
            font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;
            color: #334155;
            line-height: 1.5;
            padding: 40px;
            background-color: #ffffff;
          }
          .header-table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 30px;
          }
          .logo-cell {
            width: 80px;
            vertical-align: top;
          }
          .brand-logo {
            width: 60px;
            height: 60px;
            background: linear-gradient(135deg, #4f46e5, #7c3aed);
            border-radius: 12px;
            display: flex;
            align-items: center;
            justify-content: center;
            color: white;
            font-weight: 900;
            font-size: 24px;
          }
          .company-details {
            vertical-align: top;
            padding-left: 15px;
          }
          .company-details h1 {
            margin: 0;
            font-size: 20px;
            font-weight: 800;
            letter-spacing: -0.5px;
            color: #0f172a;
          }
          .company-details p {
            margin: 2px 0 0 0;
            font-size: 11px;
            font-weight: bold;
            color: #4f46e5;
            text-transform: uppercase;
            letter-spacing: 1.5px;
          }
          .report-meta {
            text-align: right;
            vertical-align: top;
            font-size: 12px;
            color: #64748b;
          }
          .report-meta strong {
            color: #0f172a;
          }
          .divider {
            border-top: 3px double #cbd5e1;
            margin: 20px 0;
          }
          .title-area {
            text-align: center;
            margin-bottom: 25px;
          }
          .title-area h2 {
            margin: 0;
            font-size: 16px;
            font-weight: 800;
            color: #0f172a;
            letter-spacing: 0.5px;
            text-transform: uppercase;
          }
          .title-area p {
            margin: 5px 0 0 0;
            font-size: 12px;
            color: #64748b;
          }
          .details-box {
            background-color: #f8fafc;
            border: 1px solid #e2e8f0;
            border-radius: 12px;
            padding: 15px 20px;
            margin-bottom: 30px;
          }
          .details-grid {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 15px;
          }
          .details-item h4 {
            margin: 0;
            font-size: 10px;
            color: #94a3b8;
            text-transform: uppercase;
            letter-spacing: 0.5px;
          }
          .details-item p {
            margin: 5px 0 0 0;
            font-size: 14px;
            font-weight: bold;
            color: #1e293b;
          }
          .bom-table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 40px;
          }
          .bom-table th {
            background-color: #f1f5f9;
            color: #475569;
            font-weight: bold;
            font-size: 11px;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            padding: 12px;
            border-bottom: 2px solid #cbd5e1;
          }
          .footer-signs {
            margin-top: 60px;
            width: 100%;
            border-collapse: collapse;
          }
          .sign-cell {
            width: 33%;
            text-align: center;
            vertical-align: top;
          }
          .sign-line {
            width: 150px;
            border-top: 1px solid #94a3b8;
            margin: 40px auto 5px auto;
          }
          .sign-title {
            font-size: 11px;
            font-weight: bold;
            color: #64748b;
            text-transform: uppercase;
          }
          @media print {
            body {
              padding: 0;
            }
            .no-print {
              display: none;
            }
          }
        </style>
      </head>
      <body>
        <table class="header-table">
          <tr>
            <td class="logo-cell">
              <div class="brand-logo">BDL</div>
            </td>
            <td class="company-details">
              <h1>BHARAT DYNAMICS LIMITED</h1>
              <p>Systems Manufacturing Division</p>
            </td>
            <td class="report-meta">
              Report Date: <strong>${dateStr}</strong><br />
              Order Reference: <strong>${orderTitle}</strong>
            </td>
          </tr>
        </table>
        
        <div class="divider"></div>
        
        <div class="title-area">
          <h2>BOM Shortage & Procurement Report</h2>
          <p>Official statement of raw material deficits required for manufacturing clearance.</p>
        </div>
        
        <div class="details-box">
          <div class="details-grid">
            <div class="details-item">
              <h4>Target Assembly</h4>
              <p>${order.itemName}</p>
            </div>
            <div class="details-item">
              <h4>Requested Quantity</h4>
              <p>${order.quantity} units</p>
            </div>
            <div class="details-item">
              <h4>Stock Toggle Mode</h4>
              <p>${order.useSubAssemblyStock ? 'Consume Sub-Assemblies' : 'Full Raw Recursion'}</p>
            </div>
          </div>
        </div>
        
        <table class="bom-table">
          <thead>
            <tr>
              <th style="text-align: left; width: 10%;">ID</th>
              <th style="text-align: left; width: 35%;">Raw Material Name</th>
              <th style="text-align: center; width: 12%;">Qty Required</th>
              <th style="text-align: center; width: 12%;">Available Stock</th>
              <th style="text-align: center; width: 12%;">Safety Stock</th>
              <th style="text-align: center; width: 12%;">Net Deficit</th>
              <th style="text-align: right; width: 17%;">Status</th>
            </tr>
          </thead>
          <tbody>
            ${tableRows}
          </tbody>
        </table>
        
        <div style="font-size: 11px; color: #64748b; margin-top: 20px; border-left: 2px solid #64748b; padding-left: 10px; font-style: italic;">
          * Deficit calculation includes safety stock thresholds. Procured materials must satisfy both the requested quantity and safety stock levels to clear manufacturing blocks.
        </div>
        
        <table class="footer-signs">
          <tr>
            <td class="sign-cell">
              <div class="sign-line"></div>
              <div class="sign-title">Procurement Officer</div>
            </td>
            <td class="sign-cell">
              <div class="sign-line"></div>
              <div class="sign-title">Production Manager</div>
            </td>
            <td class="sign-cell">
              <div class="sign-line"></div>
              <div class="sign-title">Quality Inspector</div>
            </td>
          </tr>
        </table>
        
        <script>
          window.onload = function() {
            setTimeout(function() {
              window.print();
            }, 500);
          }
        </script>
      </body>
      </html>
    `;

    printWindow.document.open();
    printWindow.document.write(htmlContent);
    printWindow.document.close();
  };

  const handleDownloadCompletedReport = (order, itemsList = items) => {
    const comments = window.prompt("Confirm or modify the comments to include in the closure report:", order.reason || "");
    if (comments === null) {
      // User clicked Cancel
      return;
    }

    const reqs = getManufacturingRequirements(order.itemId, order.quantity, itemsList, order.useSubAssemblyStock);
    const materialsUsed = reqs.rawMaterials || [];
    const totalMaterialsCost = materialsUsed.reduce((sum, rm) => sum + (rm.required * (rm.unitCost || 0)), 0);

    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      addToast("Failed to open print window. Please allow popups.", "error");
      return;
    }

    const startStr = order.startedAt 
      ? new Date(order.startedAt).toLocaleString('en-IN', { day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })
      : new Date(order.createdAt).toLocaleString('en-IN', { day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

    const endStr = order.completedAt 
      ? new Date(order.completedAt).toLocaleString('en-IN', { day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })
      : new Date(order.updatedAt).toLocaleString('en-IN', { day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

    const tableRows = materialsUsed.map(rm => `
      <tr style="border-bottom: 1px solid #e2e8f0;">
        <td style="padding: 12px; font-family: monospace; font-size: 11px;">${rm.id}</td>
        <td style="padding: 12px; font-weight: bold; color: #1e293b; font-size: 12px;">${rm.name}</td>
        <td style="padding: 12px; text-align: center; font-size: 12px;">${rm.required} ${rm.unit}</td>
        <td style="padding: 12px; text-align: center; color: #475569; font-size: 12px;">${rm.unitCost ? formatCurrency(rm.unitCost) : '—'}</td>
        <td style="padding: 12px; text-align: right; font-weight: bold; font-size: 12px; color: #1e293b;">
          ${rm.unitCost ? formatCurrency(rm.required * rm.unitCost) : '—'}
        </td>
      </tr>
    `).join('');

    const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>BDL Manufacturing Closure Report - ${order.id}</title>
        <style>
          body {
            font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;
            color: #334155;
            line-height: 1.5;
            padding: 40px;
            background-color: #ffffff;
          }
          .header-table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 30px;
          }
          .logo-cell {
            width: 80px;
            vertical-align: top;
          }
          .brand-logo {
            width: 60px;
            height: 60px;
            background: linear-gradient(135deg, #10b981, #059669);
            border-radius: 12px;
            display: flex;
            align-items: center;
            justify-content: center;
            color: white;
            font-weight: 900;
            font-size: 24px;
          }
          .company-details {
            vertical-align: top;
            padding-left: 15px;
          }
          .company-details h1 {
            margin: 0;
            font-size: 20px;
            font-weight: 800;
            letter-spacing: -0.5px;
            color: #0f172a;
          }
          .company-details p {
            margin: 2px 0 0 0;
            font-size: 11px;
            font-weight: bold;
            color: #059669;
            text-transform: uppercase;
            letter-spacing: 1.5px;
          }
          .report-meta {
            text-align: right;
            vertical-align: top;
            font-size: 12px;
            color: #64748b;
          }
          .report-meta strong {
            color: #0f172a;
          }
          .divider {
            border-top: 3px double #cbd5e1;
            margin: 20px 0;
          }
          .title-area {
            text-align: center;
            margin-bottom: 25px;
          }
          .title-area h2 {
            margin: 0;
            font-size: 16px;
            font-weight: 800;
            color: #0f172a;
            letter-spacing: 0.5px;
            text-transform: uppercase;
          }
          .title-area p {
            margin: 5px 0 0 0;
            font-size: 12px;
            color: #64748b;
          }
          .details-box {
            background-color: #f8fafc;
            border: 1px solid #e2e8f0;
            border-radius: 12px;
            padding: 15px 20px;
            margin-bottom: 30px;
          }
          .details-grid {
            display: grid;
            grid-template-columns: repeat(2, 1fr);
            gap: 15px;
          }
          .details-item h4 {
            margin: 0;
            font-size: 10px;
            color: #94a3b8;
            text-transform: uppercase;
            letter-spacing: 0.5px;
          }
          .details-item p {
            margin: 5px 0 0 0;
            font-size: 13px;
            font-weight: bold;
            color: #1e293b;
          }
          .bom-table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 40px;
          }
          .bom-table th {
            background-color: #f1f5f9;
            color: #475569;
            font-weight: bold;
            font-size: 11px;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            padding: 12px;
            border-bottom: 2px solid #cbd5e1;
          }
          .comments-box {
            background-color: #f8fafc;
            border-left: 4px solid #10b981;
            border-radius: 4px;
            padding: 15px;
            margin-bottom: 40px;
          }
          .comments-box h4 {
            margin: 0 0 5px 0;
            font-size: 11px;
            color: #475569;
            text-transform: uppercase;
            letter-spacing: 0.5px;
          }
          .comments-box p {
            margin: 0;
            font-size: 13px;
            color: #1e293b;
            font-style: italic;
          }
          .footer-signs {
            margin-top: 60px;
            width: 100%;
            border-collapse: collapse;
          }
          .sign-cell {
            width: 33%;
            text-align: center;
            vertical-align: top;
          }
          .sign-line {
            width: 150px;
            border-top: 1px solid #94a3b8;
            margin: 40px auto 5px auto;
          }
          .sign-title {
            font-size: 11px;
            font-weight: bold;
            color: #64748b;
            text-transform: uppercase;
          }
          @media print {
            body {
              padding: 0;
            }
            .no-print {
              display: none;
            }
          }
        </style>
      </head>
      <body>
        <table class="header-table">
          <tr>
            <td class="logo-cell">
              <div class="brand-logo">BDL</div>
            </td>
            <td class="company-details">
              <h1>BHARAT DYNAMICS LIMITED</h1>
              <p>Systems Manufacturing Division</p>
            </td>
            <td class="report-meta">
              Print Date: <strong>${new Date().toLocaleDateString('en-IN')}</strong><br />
              Order Reference: <strong>${order.id}</strong>
            </td>
          </tr>
        </table>
        
        <div class="divider"></div>
        
        <div class="title-area">
          <h2>Manufacturing Completion &amp; Clearance Report</h2>
          <p>Official record verifying successful production and component inventory deduction.</p>
        </div>
        
        <div class="details-box">
          <div class="details-grid">
            <div class="details-item">
              <h4>Target Assembly</h4>
              <p>${order.itemName} (${order.itemId})</p>
            </div>
            <div class="details-item">
              <h4>Manufactured Quantity</h4>
              <p>${order.quantity} units</p>
            </div>
            <div class="details-item">
              <h4>Date Manufacturing Started</h4>
              <p>${startStr}</p>
            </div>
            <div class="details-item">
              <h4>Date Manufacturing Completed</h4>
              <p>${endStr}</p>
            </div>
            <div class="details-item">
              <h4>Sub-Assembly Consumables Mode</h4>
              <p>${order.useSubAssemblyStock ? 'Yes (Consumed Stocked Components)' : 'No (Recursive Raw Materials Only)'}</p>
            </div>
            <div class="details-item">
              <h4>Total Batch Cost Valuation</h4>
              <p>${formatCurrency(order.totalCost)}</p>
            </div>
          </div>
        </div>
        
        <h3 style="font-size: 13px; font-weight: 800; color: #0f172a; text-transform: uppercase; margin-bottom: 10px;">Materials &amp; Components Consumed</h3>
        <table class="bom-table">
          <thead>
            <tr>
              <th style="text-align: left; width: 15%;">Item ID</th>
              <th style="text-align: left; width: 40%;">Material Name</th>
              <th style="text-align: center; width: 15%;">Quantity Consumed</th>
              <th style="text-align: center; width: 15%;">Unit Cost</th>
              <th style="text-align: right; width: 15%;">Total Value</th>
            </tr>
          </thead>
          <tbody>
            ${tableRows}
            <tr style="border-top: 2px solid #cbd5e1; font-weight: bold; background-color: #f8fafc;">
              <td colspan="4" style="padding: 12px; text-align: left; font-size: 12px; color: #0f172a; text-transform: uppercase; font-weight: 800;">Total Cost of Materials Consumed</td>
              <td style="padding: 12px; text-align: right; font-size: 12px; font-weight: 900; color: #0f172a;">
                ${formatCurrency(totalMaterialsCost)}
              </td>
            </tr>
          </tbody>
        </table>
        
        ${comments ? `
        <div class="comments-box">
          <h4>Manager Comments &amp; Closure Notes</h4>
          <p>"${comments}"</p>
        </div>
        ` : ''}
        
        <table class="footer-signs">
          <tr>
            <td class="sign-cell">
              <div class="sign-line"></div>
              <div class="sign-title">Production Supervisor</div>
            </td>
            <td class="sign-cell">
              <div class="sign-line"></div>
              <div class="sign-title">Quality Assurance Lead</div>
            </td>
            <td class="sign-cell">
              <div class="sign-line"></div>
              <div class="sign-title">Plant General Manager</div>
            </td>
          </tr>
        </table>
        
        <script>
          window.onload = function() {
            setTimeout(function() {
              window.print();
            }, 500);
          }
        </script>
      </body>
      </html>
    `;

    printWindow.document.open();
    printWindow.document.write(htmlContent);
    printWindow.document.close();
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
                  <div className="flex-grow min-w-0">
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
                    {currentShortages.hasShortage && (
                      <button
                        type="button"
                        onClick={() => setShortageModalData({
                          order: { id: 'DRAFT', itemName: selectedProduct.name, itemId: selectedProduct.id, quantity: quantity, useSubAssemblyStock: useSubAssemblyStock },
                          requirements: requirements,
                          shortages: currentShortages
                        })}
                        className="mt-2 text-xs font-extrabold underline hover:opacity-80 cursor-pointer block flex items-center gap-1 text-slate-800"
                      >
                        🔎 View detailed shortage report &amp; download PDF
                      </button>
                    )}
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
                      <th className="px-5 py-3 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">Timeline</th>
                      <th className="px-5 py-3 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">Status</th>
                      <th className="px-5 py-3 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">Comments</th>
                      <th className="px-5 py-3 text-right text-xs font-bold text-slate-500 uppercase tracking-wider">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-slate-200 text-xs">
                    {filteredOrders.length === 0 ? (
                      <tr>
                        <td colSpan="7" className="text-center py-16 text-slate-400">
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

                            {/* Timeline */}
                            <td className="px-5 py-4 whitespace-nowrap">
                              <div className="space-y-1">
                                <div className="text-[10px] text-slate-600 flex items-center gap-1">
                                  <span className="font-extrabold text-[8px] uppercase text-slate-400">Started:</span>
                                  <span className="font-medium text-slate-700">
                                    {order.startedAt 
                                      ? new Date(order.startedAt).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
                                      : (order.status === 'In Progress' || order.status === 'Completed') 
                                        ? new Date(order.createdAt).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) 
                                        : '—'
                                    }
                                  </span>
                                </div>
                                <div className="text-[10px] text-slate-600 flex items-center gap-1">
                                  <span className="font-extrabold text-[8px] uppercase text-slate-400">Ended:</span>
                                  <span className="font-medium text-slate-700">
                                    {order.completedAt 
                                      ? new Date(order.completedAt).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
                                      : order.status === 'Completed' 
                                        ? new Date(order.updatedAt).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) 
                                        : '—'
                                    }
                                  </span>
                                </div>
                              </div>
                            </td>

                            {/* Status */}
                            <td className="px-5 py-4 whitespace-nowrap">
                              <div className="flex items-center gap-2">
                                <span className={`px-2.5 py-1 rounded-full border text-[10px] font-bold ${getStatusBadgeClass(order.status)}`}>
                                  {order.status}
                                </span>
                                {order.status === 'Completed' && (
                                  <button
                                    type="button"
                                    onClick={() => handleDownloadCompletedReport(order)}
                                    className="p-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-600 border border-emerald-100 hover:border-emerald-200 transition cursor-pointer flex items-center justify-center shrink-0 shadow-sm"
                                    title="Download Manufacturing Closure Report"
                                  >
                                    <Download className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                              
                              {/* Blocked Shortage Link */}
                              {order.status === 'Blocked' && (
                                <div className="mt-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const reqs = getManufacturingRequirements(order.itemId, order.quantity, items, order.useSubAssemblyStock);
                                      const shortages = checkShortages(reqs);
                                      setShortageModalData({
                                        order,
                                        requirements: reqs,
                                        shortages
                                      });
                                    }}
                                    className="text-[9px] text-indigo-600 hover:text-indigo-800 font-bold underline cursor-pointer block"
                                  >
                                    View shortage &amp; PDF
                                  </button>
                                </div>
                              )}
                            </td>

                            {/* Comments */}
                            <td className="px-5 py-4">
                              {order.reason ? (
                                <p className={`text-[10px] font-medium leading-relaxed max-w-[180px] break-words ${
                                  order.status === 'Blocked' 
                                    ? 'text-rose-500' 
                                    : order.status === 'Completed' 
                                    ? 'text-emerald-600' 
                                    : 'text-slate-500'
                                }`}>
                                  {order.reason}
                                </p>
                              ) : (
                                <span className="text-slate-300 italic">—</span>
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

      {/* SHORTAGE & PROCUREMENT REPORT MODAL */}
      {shortageModalData && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-100 shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className="p-2 bg-rose-500/20 rounded-xl text-rose-400">
                  <AlertCircle className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold tracking-wide uppercase">
                    BOM Shortage &amp; Procurement Report
                  </h3>
                  <p className="text-[10px] text-slate-400 mt-0.5 uppercase tracking-widest font-bold">
                    Bharat Dynamics Limited • Systems Division
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShortageModalData(null)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-6 flex-1">
              
              {/* Order Info & Summary Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-slate-50 p-4 rounded-2xl border border-slate-100">
                <div>
                  <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Order Reference</span>
                  <p className="font-mono font-extrabold text-sm text-slate-800 mt-1">
                    {shortageModalData.order.id === 'DRAFT' ? 'Draft Configuration' : shortageModalData.order.id}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Target Assembly</span>
                  <p className="font-extrabold text-sm text-slate-800 mt-1">
                    {shortageModalData.order.itemName}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Batch Quantity</span>
                  <p className="font-extrabold text-sm text-slate-800 mt-1">
                    {shortageModalData.order.quantity} units
                  </p>
                </div>
              </div>

              {/* Summary Status Box */}
              <div className={`p-4 rounded-xl border flex gap-3 ${
                shortageModalData.shortages.critical.length > 0 
                  ? 'bg-rose-50 border-rose-100 text-rose-800' 
                  : 'bg-amber-50 border-amber-100 text-amber-800'
              }`}>
                {shortageModalData.shortages.critical.length > 0 ? (
                  <AlertCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                )}
                <div className="text-xs">
                  <h4 className="font-bold">
                    {shortageModalData.shortages.critical.length > 0 
                      ? 'Critical Materials Deficit Detected' 
                      : 'Safety Stock Level Violations'
                    }
                  </h4>
                  <p className="mt-1 opacity-90 leading-relaxed">
                    {shortageModalData.shortages.critical.length > 0 
                      ? `Manufacturing clearance is BLOCKED. There are ${shortageModalData.shortages.critical.length} critical raw materials with zero or insufficient physical stock. Total net deficit must be procured before this run can be completed.`
                      : `Manufacturing clearance is in WARNING state. Physical stock is sufficient for the immediate run, but completing it will cause ${shortageModalData.shortages.safety.length} materials to fall below the safety threshold limit.`
                    }
                  </p>
                </div>
              </div>

              {/* Requirements Table */}
              <div>
                <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-3">Component Shortage Analysis</h4>
                <div className="border border-slate-100 rounded-2xl overflow-hidden shadow-sm">
                  <table className="min-w-full divide-y divide-slate-100">
                    <thead className="bg-slate-50">
                      <tr>
                        <th className="px-4 py-3 text-left text-[10px] font-bold text-slate-500 uppercase tracking-wider">ID</th>
                        <th className="px-4 py-3 text-left text-[10px] font-bold text-slate-500 uppercase tracking-wider">Name</th>
                        <th className="px-4 py-3 text-center text-[10px] font-bold text-slate-500 uppercase tracking-wider">Required</th>
                        <th className="px-4 py-3 text-center text-[10px] font-bold text-slate-500 uppercase tracking-wider">Available</th>
                        <th className="px-4 py-3 text-center text-[10px] font-bold text-slate-500 uppercase tracking-wider">Safety Threshold</th>
                        <th className="px-4 py-3 text-center text-[10px] font-bold text-slate-500 uppercase tracking-wider">Net Deficit</th>
                        <th className="px-4 py-3 text-right text-[10px] font-bold text-slate-500 uppercase tracking-wider">Status</th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-slate-100 text-xs">
                      {shortageModalData.requirements.rawMaterials.map(rm => {
                        const isCritical = shortageModalData.shortages.critical.some(c => c.id === rm.id);
                        const isSafety = shortageModalData.shortages.safety.some(s => s.id === rm.id);
                        
                        let deficit = 0;
                        let statusText = "Available";
                        let statusClass = "text-emerald-600 bg-emerald-50 border border-emerald-100";
                        
                        if (isCritical) {
                          deficit = rm.required - rm.available;
                          statusText = "Critical Shortage";
                          statusClass = "text-rose-600 bg-rose-50 border border-rose-100";
                        } else if (isSafety) {
                          deficit = rm.threshold - (rm.available - rm.required);
                          statusText = "Safety Violation";
                          statusClass = "text-amber-600 bg-amber-50 border border-amber-100";
                        }

                        return (
                          <tr key={rm.id} className="hover:bg-slate-50/50 transition-colors">
                            <td className="px-4 py-3 whitespace-nowrap font-mono font-semibold text-slate-500 text-[10px]">{rm.id}</td>
                            <td className="px-4 py-3 whitespace-nowrap font-bold text-slate-800">{rm.name}</td>
                            <td className="px-4 py-3 whitespace-nowrap text-center font-semibold text-slate-700">{rm.required} {rm.unit}</td>
                            <td className="px-4 py-3 whitespace-nowrap text-center text-slate-500">{rm.available} {rm.unit}</td>
                            <td className="px-4 py-3 whitespace-nowrap text-center text-slate-500">{rm.threshold} {rm.unit}</td>
                            <td className="px-4 py-3 whitespace-nowrap text-center font-extrabold">
                              {deficit > 0 ? (
                                <span className="text-rose-600">
                                  {deficit.toFixed(1)} {rm.unit}
                                </span>
                              ) : (
                                <span className="text-slate-400">0</span>
                              )}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap text-right">
                              <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${statusClass}`}>
                                {statusText}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Explanatory notes */}
              <p className="text-[10px] text-slate-400 italic">
                * Note: Net Deficit represents the physical amount that needs to be procured immediately to fulfill the requested build count while preserving BDL safety-stock thresholds.
              </p>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setShortageModalData(null)}
                className="px-4 py-2 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
              >
                Close Report
              </button>
              <button
                type="button"
                onClick={() => exportToPDF(shortageModalData.order, shortageModalData.requirements, shortageModalData.shortages)}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 rounded-xl text-xs font-bold text-white shadow-sm shadow-indigo-600/10 transition flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="h-4 w-4" /> Download PDF Procurement Report
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
