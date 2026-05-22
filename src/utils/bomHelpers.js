/**
 * Recursively calculates the unit cost of an item based on its subcomponents.
 * If an item is a leaf (no subcomponents), it returns its own base unitCost.
 */
export function calculateItemUnitCost(item, allItems, visited = new Set()) {
  if (!item) return 0;
  
  // Prevent circular dependency loops
  if (visited.has(item.id)) {
    return 0;
  }
  
  if (!item.subComponents || item.subComponents.length === 0) {
    return item.unitCost || 0;
  }
  
  visited.add(item.id);
  
  const cost = item.subComponents.reduce((sum, sub) => {
    const child = allItems.find(i => i.id === sub.itemId);
    if (!child) return sum;
    const childCost = calculateItemUnitCost(child, allItems, visited);
    return sum + (sub.qtyRequired * childCost);
  }, 0);
  
  visited.delete(item.id);
  return cost;
}

/**
 * Checks if linking a child component under a parent would create a circular reference.
 */
export function wouldCreateCycle(parentId, childId, allItems) {
  if (parentId === childId) return true;
  
  const visited = new Set();
  const isDescendant = (pId, cId) => {
    if (visited.has(cId)) return false;
    visited.add(cId);

    const childItem = allItems.find(item => item.id === cId);
    if (!childItem || !childItem.subComponents) return false;
    
    // Direct link
    if (childItem.subComponents.some(sub => sub.itemId === pId)) return true;
    
    // Indirect link (recurse)
    return childItem.subComponents.some(sub => isDescendant(pId, sub.itemId));
  };
  
  return isDescendant(parentId, childId);
}

/**
 * Finds all parent items that list this childId as a sub-component.
 */
export function getParentsOfChild(childId, allItems) {
  return allItems.filter(item => 
    item.subComponents?.some(sub => sub.itemId === childId)
  );
}

/**
 * Resolves recursive unitCosts database-wide using memoized recursion with cycle safety.
 */
export function getComputedItems(itemsList) {
  const memo = {};
  
  const getCost = (itemId, visited = new Set()) => {
    if (memo[itemId] !== undefined) return memo[itemId];
    
    if (visited.has(itemId)) {
      return 0; // Prevent cycle stack overflow
    }
    
    const item = itemsList.find(i => i.id === itemId);
    if (!item) return 0;
    
    if (!item.subComponents || item.subComponents.length === 0) {
      memo[itemId] = item.unitCost || 0;
      return item.unitCost || 0;
    }
    
    visited.add(itemId);
    
    const cost = item.subComponents.reduce((sum, sub) => {
      const childCost = getCost(sub.itemId, visited);
      return sum + (sub.qtyRequired * childCost);
    }, 0);
    
    visited.delete(itemId);
    
    memo[itemId] = cost;
    return cost;
  };
  
  return itemsList.map(item => ({
    ...item,
    unitCost: getCost(item.id)
  }));
}
