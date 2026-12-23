import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Eye,
  Pencil,
  Plus,
  Search,
  Send,
  Trash2,
} from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import Modal from '../components/Modal';
import {
  createInventoryItem,
  createResourceDistribution,
  deleteInventoryItem,
  deleteResourceDistribution,
  listInventory,
  listResourceDistributions,
  updateInventoryItem,
} from '../services/inventoryService';

const CATEGORIES = [
  'Food & Water',
  'Medical Aid',
  'Clothing',
  'Education',
  'Shelter',
  'Equipment',
];

const CONDITIONS = [
  { value: 'new', label: 'New' },
  { value: 'good', label: 'Good' },
  { value: 'fair', label: 'Fair' },
  { value: 'needs_inspection', label: 'Needs Inspection' },
];

const todayStr = () => new Date().toISOString().slice(0, 10);

const EMPTY_ITEM_FORM = {
  item_name: '',
  category: 'Food & Water',
  quantity: 0,
  unit: 'units',
  condition: 'new',
};

const EMPTY_DIST_FORM = {
  inventory_id: '',
  quantity_distributed: 1,
  distribution_date: todayStr(),
  recipient_name: '',
};

export default function InventoryPage() {
  const [inventory, setInventory] = useState([]);
  const [distributions, setDistributions] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [stockFilter, setStockFilter] = useState('all');
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [itemForm, setItemForm] = useState(EMPTY_ITEM_FORM);
  const [itemFormError, setItemFormError] = useState('');
  const [savingItem, setSavingItem] = useState(false);

  const [distModalOpen, setDistModalOpen] = useState(false);
  const [distForm, setDistForm] = useState(EMPTY_DIST_FORM);
  const [distFormError, setDistFormError] = useState('');
  const [savingDist, setSavingDist] = useState(false);

  const [viewItem, setViewItem] = useState(null);
  const [deleteItemTarget, setDeleteItemTarget] = useState(null);
  const [deleteDistTarget, setDeleteDistTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [invRows, distRows] = await Promise.all([
        listInventory(),
        listResourceDistributions(),
      ]);
      setInventory(invRows);
      setDistributions(distRows);
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err?.message || 'Unable to load inventory data from Supabase.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const lowStockItems = useMemo(
    () => inventory.filter((i) => Number(i.quantity) <= 10),
    [inventory]
  );

  const filteredInventory = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inventory.filter((i) => {
      const qty = Number(i.quantity) || 0;
      const matchesSearch =
        !q ||
        i.item_name.toLowerCase().includes(q) ||
        i.category.toLowerCase().includes(q) ||
        i.condition.toLowerCase().includes(q);
      const matchesCat = categoryFilter === 'all' || i.category === categoryFilter;
      const matchesStock =
        stockFilter === 'all' ||
        (stockFilter === 'in_stock' && qty > 10) ||
        (stockFilter === 'low_stock' && qty > 0 && qty <= 10) ||
        (stockFilter === 'out_of_stock' && qty === 0);
      return matchesSearch && matchesCat && matchesStock;
    });
  }, [inventory, search, categoryFilter, stockFilter]);

  const selectedDistItem = useMemo(
    () => inventory.find((i) => i.id === distForm.inventory_id) || null,
    [inventory, distForm.inventory_id]
  );

  const distQtyNum = Number(distForm.quantity_distributed) || 0;
  const availableStock = selectedDistItem ? Number(selectedDistItem.quantity) || 0 : 0;
  const remainingAfterDist = availableStock - distQtyNum;
  const exceedsStock = Boolean(selectedDistItem) && distQtyNum > availableStock;

  const openCreateItem = () => {
    setEditingItem(null);
    setItemForm(EMPTY_ITEM_FORM);
    setItemFormError('');
    setItemModalOpen(true);
  };

  const openEditItem = (item) => {
    setEditingItem(item);
    setItemForm({
      item_name: item.item_name,
      category: item.category,
      quantity: item.quantity,
      unit: item.unit,
      condition: item.condition,
    });
    setItemFormError('');
    setItemModalOpen(true);
  };

  const openDistributeModal = (item = null) => {
    const firstAvailable = item || inventory.find((i) => Number(i.quantity) > 0) || inventory[0];
    setDistForm({
      ...EMPTY_DIST_FORM,
      inventory_id: firstAvailable?.id || '',
      distribution_date: todayStr(),
    });
    setDistFormError('');
    setDistModalOpen(true);
  };

  const handleSaveItem = async (e) => {
    e.preventDefault();
    if (!itemForm.item_name.trim()) {
      setItemFormError('Item name is required.');
      return;
    }
    if (Number(itemForm.quantity) < 0 || Number.isNaN(Number(itemForm.quantity))) {
      setItemFormError('Quantity must be 0 or greater.');
      return;
    }
    if (!itemForm.unit.trim()) {
      setItemFormError('Unit is required (e.g., kits, boxes, kg).');
      return;
    }

    setSavingItem(true);
    setItemFormError('');
    try {
      if (editingItem) {
        await updateInventoryItem(editingItem.id, itemForm);
        setFeedback({
          type: 'success',
          message: `Inventory item "${itemForm.item_name.trim()}" updated in Supabase.`,
        });
      } else {
        await createInventoryItem(itemForm);
        setFeedback({
          type: 'success',
          message: `Inventory item "${itemForm.item_name.trim()}" added to Supabase.`,
        });
      }
      setItemModalOpen(false);
      await loadAll();
    } catch (err) {
      setItemFormError(err?.message || 'Failed to save inventory item.');
    } finally {
      setSavingItem(false);
    }
  };

  const handleConfirmDeleteItem = async () => {
    if (!deleteItemTarget) return;
    setDeleting(true);
    try {
      await deleteInventoryItem(deleteItemTarget.id);
      setFeedback({
        type: 'success',
        message: `Inventory item "${deleteItemTarget.item_name}" deleted.`,
      });
      setDeleteItemTarget(null);
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err?.message ||
          'Cannot delete inventory item because distribution logs reference it.',
      });
      setDeleteItemTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleSaveDistribution = async (e) => {
    e.preventDefault();
    if (!selectedDistItem) {
      setDistFormError('Please select an inventory item.');
      return;
    }
    if (distQtyNum <= 0) {
      setDistFormError('Quantity distributed must be at least 1.');
      return;
    }
    if (distQtyNum > availableStock) {
      setDistFormError(
        `Cannot distribute ${distQtyNum} ${selectedDistItem.unit}: only ${availableStock} ${selectedDistItem.unit} available in stock.`
      );
      return;
    }
    if (!distForm.recipient_name.trim()) {
      setDistFormError('Recipient name is required.');
      return;
    }
    if (!distForm.distribution_date) {
      setDistFormError('Distribution date is required.');
      return;
    }

    setSavingDist(true);
    setDistFormError('');
    try {
      await createResourceDistribution(distForm);
      setFeedback({
        type: 'success',
        message: `Distributed ${distQtyNum} ${selectedDistItem.unit} of "${selectedDistItem.item_name}" to ${distForm.recipient_name.trim()}. Remaining stock: ${remainingAfterDist} ${selectedDistItem.unit}.`,
      });
      setDistModalOpen(false);
      await loadAll();
    } catch (err) {
      setDistFormError(err?.message || 'Failed to record resource distribution.');
    } finally {
      setSavingDist(false);
    }
  };

  const handleConfirmDeleteDist = async () => {
    if (!deleteDistTarget) return;
    setDeleting(true);
    try {
      await deleteResourceDistribution(deleteDistTarget.id);
      setFeedback({
        type: 'success',
        message: 'Distribution reverted and inventory stock restored automatically.',
      });
      setDeleteDistTarget(null);
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err?.message || 'Failed to revert distribution record.',
      });
      setDeleteDistTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const viewItemDistributions = useMemo(() => {
    if (!viewItem) return [];
    return distributions.filter((d) => d.inventory_id === viewItem.id);
  }, [viewItem, distributions]);

  return (
    <DashboardLayout
      title="Resource & Inventory Management"
      subtitle="Add items, monitor low-stock alerts, and distribute resources with automatic stock validation"
      actions={
        <>
          <button
            type="button"
            onClick={() => openDistributeModal()}
            disabled={inventory.every((i) => Number(i.quantity) <= 0)}
            className="inline-flex items-center gap-2 rounded-xl border border-ngo-200 bg-ngo-50 px-4 py-2 text-xs font-semibold text-ngo-800 hover:bg-ngo-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            Distribute Item
          </button>
          <button
            type="button"
            onClick={openCreateItem}
            className="inline-flex items-center gap-2 rounded-xl bg-ngo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-ngo-700"
          >
            <Plus className="h-4 w-4" />
            Add Inventory Item
          </button>
        </>
      }
    >
      {feedback.message && (
        <div
          className={`mb-4 flex items-start gap-2.5 rounded-xl border p-3.5 text-xs ${
            feedback.type === 'error'
              ? 'border-red-200 bg-red-50 text-red-800'
              : 'border-ngo-200 bg-ngo-50 text-ngo-900'
          }`}
        >
          {feedback.type === 'error' ? (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-ngo-600" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Low-Stock Alerts Banner */}
      {lowStockItems.length > 0 && (
        <div className="mb-5 flex flex-col justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 p-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="text-sm font-bold text-amber-900">
                Low Stock Alert: {lowStockItems.length} item(s) at or below 10 units
              </p>
              <p className="mt-0.5 text-xs text-amber-800">
                {lowStockItems
                  .slice(0, 4)
                  .map((i) => `${i.item_name} (${i.quantity} ${i.unit})`)
                  .join(', ')}
                {lowStockItems.length > 4 ? ` +${lowStockItems.length - 4} more` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setStockFilter(stockFilter === 'low_stock' ? 'all' : 'low_stock')}
            className="self-start rounded-xl border border-amber-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 sm:self-auto"
          >
            {stockFilter === 'low_stock' ? 'Show All Items' : 'Filter Low Stock'}
          </button>
        </div>
      )}

      {/* Inventory Table */}
      <div className="card-surface p-5">
        <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search item, category, condition..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2 pl-9 pr-3 text-sm outline-none focus:border-ngo-500 focus:bg-white"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
              className="rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm outline-none focus:border-ngo-500"
            >
              <option value="all">All Categories</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              value={stockFilter}
              onChange={(e) => setStockFilter(e.target.value)}
              aria-label="Filter by stock status"
              className="rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm outline-none focus:border-ngo-500"
            >
              <option value="all">All Stock Levels</option>
              <option value="in_stock">In Stock (&gt; 10)</option>
              <option value="low_stock">Low Stock (1 – 10)</option>
              <option value="out_of_stock">Out of Stock (0)</option>
            </select>
          </div>

          <span className="text-xs font-medium text-slate-500">
            Showing {filteredInventory.length} of {inventory.length} item(s)
          </span>
        </div>

        <div className="mt-5 overflow-x-auto">
          {loading ? (
            <p className="py-10 text-center text-sm text-slate-500">Loading inventory...</p>
          ) : filteredInventory.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-xs text-slate-500">
              No inventory items match your search/filters.
            </p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-xs uppercase text-slate-500">
                  <th className="py-3 pr-4">Item Name</th>
                  <th className="py-3 pr-4">Category</th>
                  <th className="py-3 pr-4">Remaining Qty</th>
                  <th className="py-3 pr-4">Condition</th>
                  <th className="py-3 pr-4">Updated</th>
                  <th className="py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredInventory.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-4 font-semibold text-slate-900">{item.item_name}</td>
                    <td className="py-3 pr-4 text-slate-600">{item.category}</td>
                    <td className="py-3 pr-4">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums ${
                          item.quantity === 0
                            ? 'bg-red-50 text-red-700'
                            : item.quantity <= 10
                            ? 'bg-amber-50 text-amber-800'
                            : 'bg-ngo-50 text-ngo-800'
                        }`}
                      >
                        {item.quantity} {item.unit}
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-xs capitalize text-slate-600">
                      {item.condition.replace('_', ' ')}
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-500">
                      {new Date(item.updated_at).toLocaleDateString()}
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setViewItem(item)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          title="View Details"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          disabled={item.quantity <= 0}
                          onClick={() => openDistributeModal(item)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-ngo-50 hover:text-ngo-700 disabled:opacity-40"
                          title="Distribute"
                        >
                          <Send className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditItem(item)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-ngo-50 hover:text-ngo-700"
                          title="Edit"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteItemTarget(item)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                          title="Delete"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Resource Distribution History */}
      <div className="card-surface mt-6 p-5">
        <h2 className="text-base font-bold text-slate-900">Resource Distribution History</h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Every record atomically deducts stock and prevents over-distribution
        </p>

        <div className="mt-4 overflow-x-auto">
          {distributions.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500">
              No distributions logged yet.
            </p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-xs uppercase text-slate-500">
                  <th className="py-3 pr-4">Date</th>
                  <th className="py-3 pr-4">Item</th>
                  <th className="py-3 pr-4">Category</th>
                  <th className="py-3 pr-4">Qty Distributed</th>
                  <th className="py-3 pr-4">Recipient</th>
                  <th className="py-3 text-right">Revert</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {distributions.map((dist) => (
                  <tr key={dist.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-4 text-xs text-slate-600">{dist.distribution_date}</td>
                    <td className="py-3 pr-4 font-semibold text-slate-900">
                      {dist.inventory?.item_name || 'Item'}
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-600">
                      {dist.inventory?.category || '—'}
                    </td>
                    <td className="py-3 pr-4 font-semibold text-ngo-700 tabular-nums">
                      {dist.quantity_distributed} {dist.inventory?.unit || 'units'}
                    </td>
                    <td className="py-3 pr-4 text-slate-700">{dist.recipient_name}</td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setDeleteDistTarget(dist)}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                        title="Delete & Restore Stock"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Add / Edit Inventory Item Modal */}
      <Modal
        open={itemModalOpen}
        onClose={() => setItemModalOpen(false)}
        title={editingItem ? 'Edit Inventory Item' : 'Add Inventory Item'}
        subtitle="Saves directly to public.inventory"
      >
        <form onSubmit={handleSaveItem} className="space-y-4">
          {itemFormError && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
              {itemFormError}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700">Item Name *</label>
            <input
              type="text"
              required
              value={itemForm.item_name}
              onChange={(e) => setItemForm((p) => ({ ...p, item_name: e.target.value }))}
              placeholder="Rice & Dal Ration Kits"
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Category *</label>
              <select
                value={itemForm.category}
                onChange={(e) => setItemForm((p) => ({ ...p, category: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Condition *</label>
              <select
                value={itemForm.condition}
                onChange={(e) => setItemForm((p) => ({ ...p, condition: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500"
              >
                {CONDITIONS.map((cond) => (
                  <option key={cond.value} value={cond.value}>
                    {cond.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Quantity *</label>
              <input
                type="number"
                min="0"
                required
                value={itemForm.quantity}
                onChange={(e) => setItemForm((p) => ({ ...p, quantity: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Unit *</label>
              <input
                type="text"
                required
                value={itemForm.unit}
                onChange={(e) => setItemForm((p) => ({ ...p, unit: e.target.value }))}
                placeholder="kits / boxes / kg"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setItemModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingItem}
              className="rounded-xl bg-ngo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-ngo-700 disabled:opacity-60"
            >
              {savingItem ? 'Saving...' : editingItem ? 'Update Item' : 'Save Item'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Distribute Item Modal (with live remaining stock & over-distribution guard) */}
      <Modal
        open={distModalOpen}
        onClose={() => setDistModalOpen(false)}
        title="Distribute Inventory Item"
        subtitle="Automatically calculates remaining quantity and prevents over-distribution"
      >
        <form onSubmit={handleSaveDistribution} className="space-y-4">
          {distFormError && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
              {distFormError}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700">Inventory Item *</label>
            <select
              required
              value={distForm.inventory_id}
              onChange={(e) => setDistForm((p) => ({ ...p, inventory_id: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500"
            >
              {inventory.map((item) => (
                <option key={item.id} value={item.id} disabled={item.quantity <= 0}>
                  {item.item_name} (Available: {item.quantity} {item.unit})
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Quantity to Distribute *
              </label>
              <input
                type="number"
                min="1"
                max={availableStock || 1}
                required
                value={distForm.quantity_distributed}
                onChange={(e) =>
                  setDistForm((p) => ({ ...p, quantity_distributed: e.target.value }))
                }
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Distribution Date *
              </label>
              <input
                type="date"
                required
                value={distForm.distribution_date}
                onChange={(e) =>
                  setDistForm((p) => ({ ...p, distribution_date: e.target.value }))
                }
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500"
              />
            </div>
          </div>

          {selectedDistItem && (
            <div
              className={`rounded-xl border p-3.5 text-xs ${
                exceedsStock
                  ? 'border-red-200 bg-red-50 text-red-800'
                  : 'border-ngo-200 bg-ngo-50/70 text-ngo-900'
              }`}
            >
              <div className="flex items-center justify-between">
                <span>Available Stock:</span>
                <strong className="tabular-nums">
                  {availableStock} {selectedDistItem.unit}
                </strong>
              </div>
              <div className="mt-1 flex items-center justify-between">
                <span>Remaining Quantity After Distribution:</span>
                <strong className="tabular-nums">
                  {exceedsStock
                    ? 'Exceeds available stock!'
                    : `${Math.max(0, remainingAfterDist)} ${selectedDistItem.unit}`}
                </strong>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700">Recipient Name *</label>
            <input
              type="text"
              required
              value={distForm.recipient_name}
              onChange={(e) => setDistForm((p) => ({ ...p, recipient_name: e.target.value }))}
              placeholder="Ward 12 Community Relief Center"
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setDistModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingDist || exceedsStock || availableStock <= 0}
              className="rounded-xl bg-ngo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-ngo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {savingDist ? 'Distributing...' : 'Confirm Distribution'}
            </button>
          </div>
        </form>
      </Modal>

      {/* View Inventory Item Modal */}
      <Modal
        open={Boolean(viewItem)}
        onClose={() => setViewItem(null)}
        title="Inventory Item Details"
        subtitle="Stock info & distribution history from Supabase"
        maxWidth="max-w-lg"
      >
        {viewItem && (
          <div className="space-y-4">
            <div className="rounded-xl bg-ngo-50/70 p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-lg font-bold text-slate-900">{viewItem.item_name}</p>
                  <p className="text-xs text-slate-600">
                    {viewItem.category} &bull; Condition:{' '}
                    <span className="capitalize">{viewItem.condition.replace('_', ' ')}</span>
                  </p>
                </div>
                <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-ngo-800 shadow-sm tabular-nums">
                  {viewItem.quantity} {viewItem.unit}
                </span>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Distributions for this Item
              </h3>
              <div className="mt-2 max-h-52 overflow-y-auto">
                {viewItemDistributions.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
                    No distributions recorded for this item yet.
                  </p>
                ) : (
                  <ul className="space-y-2 text-xs">
                    {viewItemDistributions.map((d) => (
                      <li
                        key={d.id}
                        className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2"
                      >
                        <div>
                          <p className="font-semibold text-slate-800">{d.recipient_name}</p>
                          <p className="text-slate-500">{d.distribution_date}</p>
                        </div>
                        <span className="font-bold text-ngo-700 tabular-nums">
                          -{d.quantity_distributed} {viewItem.unit}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="flex justify-end border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setViewItem(null)}
                className="rounded-xl bg-ngo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-ngo-700"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Delete Inventory Item Confirmation */}
      <Modal
        open={Boolean(deleteItemTarget)}
        onClose={() => setDeleteItemTarget(null)}
        title="Confirm Item Deletion"
        subtitle="Items referenced by distribution history cannot be deleted."
        maxWidth="max-w-md"
      >
        {deleteItemTarget && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              Delete inventory item{' '}
              <strong className="text-slate-900">{deleteItemTarget.item_name}</strong>?
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteItemTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDeleteItem}
                className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {deleting ? 'Deleting...' : 'Yes, Delete Item'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Revert Distribution Confirmation */}
      <Modal
        open={Boolean(deleteDistTarget)}
        onClose={() => setDeleteDistTarget(null)}
        title="Revert Resource Distribution"
        subtitle="Deleting this record restores the distributed quantity back to inventory."
        maxWidth="max-w-md"
      >
        {deleteDistTarget && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              Revert distribution of{' '}
              <strong className="text-slate-900">
                {deleteDistTarget.quantity_distributed} {deleteDistTarget.inventory?.unit || 'units'}
              </strong>{' '}
              to <strong className="text-slate-900">{deleteDistTarget.recipient_name}</strong>?
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteDistTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDeleteDist}
                className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {deleting ? 'Reverting...' : 'Yes, Revert & Restore Stock'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </DashboardLayout>
  );
}
