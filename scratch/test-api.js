import assert from 'assert';

const API_BASE = 'http://localhost:5000/api';

async function runTests() {
  console.log('=== STARTING INTEGRATION TESTS ===\n');

  try {
    // 1. Get initial items list
    console.log('Step 1: Fetching initial items list...');
    const itemsRes = await fetch(`${API_BASE}/items`);
    assert.strictEqual(itemsRes.status, 200, 'Failed to fetch items');
    const initialItems = await itemsRes.json();
    console.log(`Successfully fetched ${initialItems.length} items from MongoDB.\n`);

    // 2. Create raw material: ITEM-TEST-RM
    console.log('Step 2: Creating raw material ITEM-TEST-RM...');
    const rmData = {
      id: 'ITEM-TEST-RM',
      name: 'Test Carbon Fiber',
      category: 'Raw Materials',
      quantity: 100,
      unit: 'pcs',
      unitCost: 10,
      lowStockThreshold: 5,
      subComponents: []
    };
    const rmRes = await fetch(`${API_BASE}/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(rmData)
    });
    assert.strictEqual(rmRes.status, 201, 'Failed to create ITEM-TEST-RM');
    const createdRm = await rmRes.json();
    console.log(`Created RM: ${createdRm.name} with stock ${createdRm.quantity}.\n`);

    // 3. Create sub-assembly: ITEM-TEST-SA
    console.log('Step 3: Creating sub-assembly ITEM-TEST-SA...');
    const saData = {
      id: 'ITEM-TEST-SA',
      name: 'Test Core Frame',
      category: 'Sub-Assembly',
      quantity: 0,
      unit: 'pcs',
      unitCost: 50,
      lowStockThreshold: 2,
      subComponents: [
        { itemId: 'ITEM-TEST-RM', qtyRequired: 5 }
      ]
    };
    const saRes = await fetch(`${API_BASE}/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(saData)
    });
    assert.strictEqual(saRes.status, 201, 'Failed to create ITEM-TEST-SA');
    const createdSa = await saRes.json();
    console.log(`Created SA: ${createdSa.name} linked to ITEM-TEST-RM.\n`);

    // 4. Create finished good: ITEM-TEST-FG
    console.log('Step 4: Creating finished good ITEM-TEST-FG...');
    const fgData = {
      id: 'ITEM-TEST-FG',
      name: 'Test Superbike',
      category: 'Finished Goods',
      quantity: 0,
      unit: 'pcs',
      unitCost: 100,
      lowStockThreshold: 1,
      subComponents: [
        { itemId: 'ITEM-TEST-SA', qtyRequired: 2 }
      ]
    };
    const fgRes = await fetch(`${API_BASE}/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(fgData)
    });
    assert.strictEqual(fgRes.status, 201, 'Failed to create ITEM-TEST-FG');
    const createdFg = await fgRes.json();
    console.log(`Created FG: ${createdFg.name} linked to ITEM-TEST-SA.\n`);

    // 5. Create production order: MFG-TEST-01 (Qty = 2, useSubAssemblyStock = false)
    console.log('Step 5: Enqueuing production order MFG-TEST-01 (Qty = 2, no sub-assembly stock)...');
    const order1Data = {
      id: 'MFG-TEST-01',
      itemId: 'ITEM-TEST-FG',
      itemName: 'Test Superbike',
      quantity: 2,
      totalCost: 200,
      status: 'Planned',
      useSubAssemblyStock: false,
      reason: ''
    };
    const order1Res = await fetch(`${API_BASE}/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(order1Data)
    });
    assert.strictEqual(order1Res.status, 201, 'Failed to create MFG-TEST-01');
    const createdOrder1 = await order1Res.json();
    console.log(`Order 1 enqueued. ID: ${createdOrder1.id}, Status: ${createdOrder1.status}.\n`);

    // 6. Complete production order: MFG-TEST-01
    console.log('Step 6: Transitioning MFG-TEST-01 to Completed...');
    const complete1Res = await fetch(`${API_BASE}/orders/MFG-TEST-01`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'Completed' })
    });
    assert.strictEqual(complete1Res.status, 200, 'Failed to complete MFG-TEST-01');
    const completedOrder1 = await complete1Res.json();
    assert.strictEqual(completedOrder1.status, 'Completed', 'Status should be Completed');

    // 7. Verify stock levels after first completion
    console.log('Step 7: Verifying stock levels in DB...');
    const check1Res = await fetch(`${API_BASE}/items`);
    const check1Items = await check1Res.json();
    
    const itemRm1 = check1Items.find(i => i.id === 'ITEM-TEST-RM');
    const itemSa1 = check1Items.find(i => i.id === 'ITEM-TEST-SA');
    const itemFg1 = check1Items.find(i => i.id === 'ITEM-TEST-FG');

    console.log(`  RM (Carbon Fiber) stock remaining: ${itemRm1.quantity} (Expected: 80)`);
    console.log(`  SA (Core Frame) stock remaining: ${itemSa1.quantity} (Expected: 0)`);
    console.log(`  FG (Superbike) stock remaining: ${itemFg1.quantity} (Expected: 2)`);
    
    assert.strictEqual(itemRm1.quantity, 80, 'RM stock deduction incorrect');
    assert.strictEqual(itemSa1.quantity, 0, 'SA stock deduction incorrect');
    assert.strictEqual(itemFg1.quantity, 2, 'FG stock increment incorrect');
    console.log('Stock checks passed!\n');

    // 8. Put 1 unit of sub-assembly ITEM-TEST-SA into stock directly
    console.log('Step 8: Artificially setting ITEM-TEST-SA stock quantity to 1...');
    const updateSaRes = await fetch(`${API_BASE}/items/ITEM-TEST-SA`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...itemSa1, quantity: 1 })
    });
    assert.strictEqual(updateSaRes.status, 200, 'Failed to update ITEM-TEST-SA');
    const updatedSaItem = await updateSaRes.json();
    assert.strictEqual(updatedSaItem.quantity, 1, 'Failed to set SA stock to 1');
    console.log('Successfully set SA stock to 1.\n');

    // 9. Create production order: MFG-TEST-02 (Qty = 1, useSubAssemblyStock = true)
    console.log('Step 9: Enqueuing production order MFG-TEST-02 (Qty = 1, USE sub-assembly stock)...');
    const order2Data = {
      id: 'MFG-TEST-02',
      itemId: 'ITEM-TEST-FG',
      itemName: 'Test Superbike',
      quantity: 1,
      totalCost: 100,
      status: 'Planned',
      useSubAssemblyStock: true,
      reason: ''
    };
    const order2Res = await fetch(`${API_BASE}/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(order2Data)
    });
    assert.strictEqual(order2Res.status, 201, 'Failed to create MFG-TEST-02');
    console.log('Order 2 enqueued successfully.\n');

    // 10. Complete production order: MFG-TEST-02
    console.log('Step 10: Transitioning MFG-TEST-02 to Completed...');
    const complete2Res = await fetch(`${API_BASE}/orders/MFG-TEST-02`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'Completed' })
    });
    assert.strictEqual(complete2Res.status, 200, 'Failed to complete MFG-TEST-02');
    console.log('Order 2 completed.\n');

    // 11. Verify stock levels after second completion (using sub-assembly stock)
    console.log('Step 11: Checking stock levels after MFG-TEST-02 completion...');
    const check2Res = await fetch(`${API_BASE}/items`);
    const check2Items = await check2Res.json();
    
    const itemRm2 = check2Items.find(i => i.id === 'ITEM-TEST-RM');
    const itemSa2 = check2Items.find(i => i.id === 'ITEM-TEST-SA');
    const itemFg2 = check2Items.find(i => i.id === 'ITEM-TEST-FG');

    console.log(`  RM (Carbon Fiber) stock remaining: ${itemRm2.quantity} (Expected: 75)`);
    console.log(`  SA (Core Frame) stock remaining: ${itemSa2.quantity} (Expected: 0)`);
    console.log(`  FG (Superbike) stock remaining: ${itemFg2.quantity} (Expected: 3)`);
    
    assert.strictEqual(itemRm2.quantity, 75, 'RM stock deduction incorrect');
    assert.strictEqual(itemSa2.quantity, 0, 'SA stock deduction incorrect');
    assert.strictEqual(itemFg2.quantity, 3, 'FG stock increment incorrect');
    console.log('Stock checks with sub-assembly consumption passed!\n');

    // 12. Test shortage validation error
    console.log('Step 12: Creating order MFG-TEST-03 with massive quantity (100 Superbikes) to trigger shortage...');
    const order3Data = {
      id: 'MFG-TEST-03',
      itemId: 'ITEM-TEST-FG',
      itemName: 'Test Superbike',
      quantity: 100,
      totalCost: 10000,
      status: 'Planned',
      useSubAssemblyStock: false,
      reason: ''
    };
    const order3Res = await fetch(`${API_BASE}/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(order3Data)
    });
    assert.strictEqual(order3Res.status, 201, 'Failed to create MFG-TEST-03');
    
    console.log('Attempting to complete MFG-TEST-03 (should fail due to insufficient raw materials)...');
    const complete3Res = await fetch(`${API_BASE}/orders/MFG-TEST-03`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'Completed' })
    });
    
    console.log(`Transition response status: ${complete3Res.status}`);
    assert.strictEqual(complete3Res.status, 400, 'MFG-TEST-03 completion should fail with 400');
    const resBody = await complete3Res.json();
    console.log('Shortage validation response:', resBody);
    console.log('');

    // 13. Clean up database records
    console.log('Step 13: Cleaning up test data...');
    
    await fetch(`${API_BASE}/items/ITEM-TEST-FG`, { method: 'DELETE' });
    await fetch(`${API_BASE}/items/ITEM-TEST-SA`, { method: 'DELETE' });
    await fetch(`${API_BASE}/items/ITEM-TEST-RM`, { method: 'DELETE' });
    
    await fetch(`${API_BASE}/orders/MFG-TEST-01`, { method: 'DELETE' });
    await fetch(`${API_BASE}/orders/MFG-TEST-02`, { method: 'DELETE' });
    await fetch(`${API_BASE}/orders/MFG-TEST-03`, { method: 'DELETE' });

    console.log('Cleanup completed successfully.\n');
    console.log('=== ALL INTEGRATION TESTS PASSED SUCCESSFULLY! ===');
  } catch (err) {
    console.error('=== INTEGRATION TESTS FAILED ===');
    console.error(err);
    process.exit(1);
  }
}

runTests();
