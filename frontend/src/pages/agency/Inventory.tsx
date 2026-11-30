import { useEffect, useState, type FormEvent } from "react";
import { Package, Boxes, AlertTriangle, Search, PackagePlus, RefreshCw } from "lucide-react";
import { listInventory, createInventory, updateInventory, type InventoryItem, type InventoryInput } from "../../services/inventoryService";

type MovementType = "Stock Received" | "Stock Distributed" | "Stock Adjustment";
interface StockMovement {
  id: string; item: string; type: MovementType; quantity: number; date: string; notes: string;
}

const inputClass = "w-full rounded-lg border border-gray-300 p-3";
const panelClass = "mb-8 rounded-xl bg-white p-6 shadow-sm";
const emptyItem = { name: "", category: "", county: "", quantity: "0", unit: "units", minimum: "0" };
const getError = (error: unknown) => error instanceof Error ? error.message : "An unexpected error occurred.";

export default function Inventory() {
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [newItem, setNewItem] = useState({ ...emptyItem });
  const [search, setSearch] = useState("");
  const [itemId, setItemId] = useState("");
  const [movementType, setMovementType] = useState<MovementType>("Stock Received");
  const [quantity, setQuantity] = useState("1");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true); setError("");
      try {
        const items: InventoryItem[] = [];
        let page = 1;
        while (true) {
          const result = await listInventory(page, 100);
          items.push(...result.items);
          if (items.length >= result.total || result.items.length === 0) break;
          page++;
        }
        if (active) setInventory(items);
      } catch (err) {
        if (active) { setInventory([]); setError(getError(err)); }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [refreshKey]);

  const refresh = () => setRefreshKey(value => value + 1);
  const selectedItem = inventory.find(item => String(item.id) === itemId);
  const query = search.trim().toLowerCase();
  const visible = inventory.filter(item =>
    [item.reference ?? String(item.id), item.name, item.category, item.county]
      .some(value => value.toLowerCase().includes(query))
  );

  const totalUnits = inventory.reduce((sum, item) => sum + item.quantity, 0);
  const lowStock = inventory.filter(item => item.quantity <= item.minimum).length;

  const stats = [
    { title: "Inventory Items", value: inventory.length, icon: Package, color: "text-green-600" },
    { title: "Total Stock Units", value: totalUnits, icon: Boxes, color: "text-blue-600" },
    { title: "Low Stock Alerts", value: lowStock, icon: AlertTriangle, color: "text-red-600" }
  ];

  async function addInventory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setSuccess("");
    const data: InventoryInput = {
      name: newItem.name.trim(),
      category: newItem.category.trim(),
      county: newItem.county.trim(),
      quantity: Number(newItem.quantity),
      unit: newItem.unit.trim(),
      minimum: Number(newItem.minimum)
    };

    if (!data.name || !data.category || !data.county || !data.unit ||
        !Number.isInteger(data.quantity) || data.quantity < 0 ||
        !Number.isInteger(data.minimum) || data.minimum < 0) {
      setError("Complete all fields and enter valid stock quantities.");
      return;
    }

    setSaving(true);
    try {
      await createInventory(data);
      setSuccess(`${data.name} successfully added to agency inventory.`);
      setNewItem({ ...emptyItem });
      refresh();
    } catch (err) {
      setError(getError(err));
    } finally {
      setSaving(false);
    }
  }

  async function recordMovement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setSuccess("");
    const amount = Number(quantity);

    if (!selectedItem || !Number.isInteger(amount) || amount < 0 ||
        (amount === 0 && movementType !== "Stock Adjustment")) {
      setError("Choose a resource and enter a valid whole-number quantity.");
      return;
    }

    const newQuantity = movementType === "Stock Received"
      ? selectedItem.quantity + amount
      : movementType === "Stock Distributed"
        ? selectedItem.quantity - amount
        : amount;

    if (newQuantity < 0) {
      setError("Cannot distribute more stock than is available.");
      return;
    }

    setSaving(true);
    try {
      await updateInventory(selectedItem.id, { quantity: newQuantity });
      setMovements(prev => [{
        id: crypto.randomUUID(),
        item: selectedItem.name,
        type: movementType,
        quantity: amount,
        date: new Date().toLocaleString(),
        notes: notes.trim()
      }, ...prev]);

      setSuccess(`${selectedItem.name} stock successfully updated.`);
      setItemId(""); setQuantity("1"); setNotes("");
      refresh();
    } catch (err) {
      setError(getError(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="min-h-screen bg-gray-100 p-6">
      <header className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-800">Inventory Management</h1>
          <p className="mt-2 text-gray-600">Monitor humanitarian supplies, donations, and stock movements.</p>
          <p className="mt-2 text-sm text-green-700">Connected to agency inventory database.</p>
        </div>
        <button type="button" onClick={refresh} disabled={loading || saving}
          className="flex items-center gap-2 rounded-lg bg-white px-4 py-3 shadow-sm hover:bg-gray-50 disabled:opacity-50">
          <RefreshCw size={18} className={loading ? "animate-spin" : ""} /> Refresh
        </button>
      </header>

      {error && <div role="alert" className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">{error}</div>}
      {success && <div role="status" className="mb-6 rounded-lg border border-green-200 bg-green-50 p-4 text-green-700">{success}</div>}

      <section className="mb-8 grid grid-cols-1 gap-6 md:grid-cols-3">
        {stats.map(({ title, value, icon: Icon, color }) => (
          <div key={title} className="rounded-xl bg-white p-6 shadow-sm">
            <Icon size={22} className={`mb-3 ${color}`} />
            <p className="text-gray-600">{title}</p>
            <h2 className="mt-2 text-3xl font-bold">{loading ? "..." : value}</h2>
            {title === "Total Stock Units" && <p className="mt-1 text-xs text-gray-500">Combined count across different resource types</p>}
          </div>
        ))}
      </section>

      <section className={panelClass}>
        <h2 className="mb-5 flex items-center gap-2 text-xl font-semibold">
          <PackagePlus size={22} className="text-green-600" /> Add Inventory Resource
        </h2>
        <form onSubmit={addInventory} className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {(["name", "category", "county", "unit"] as const).map(field => (
            <label key={field} className="block font-medium">
              {field === "name" ? "Resource Name" : field.charAt(0).toUpperCase() + field.slice(1)}
              <input required value={newItem[field]}
                onChange={e => setNewItem(prev => ({ ...prev, [field]: e.target.value }))}
                placeholder={field === "name" ? "e.g. food packages" : field === "category" ? "e.g. Food Security" : field === "county" ? "e.g. Garissa" : "e.g. units"}
                className={`mt-2 ${inputClass}`} />
            </label>
          ))}
          <label className="block font-medium">
            Initial Quantity
            <input required type="number" min="0" step="1" value={newItem.quantity}
              onChange={e => setNewItem(prev => ({ ...prev, quantity: e.target.value }))}
              className={`mt-2 ${inputClass}`} />
          </label>
          <label className="block font-medium">
            Minimum Stock
            <input required type="number" min="0" step="1" value={newItem.minimum}
              onChange={e => setNewItem(prev => ({ ...prev, minimum: e.target.value }))}
              className={`mt-2 ${inputClass}`} />
          </label>
          <div className="md:col-span-2">
            <button type="submit" disabled={saving || loading}
              className="rounded-lg bg-green-600 px-5 py-3 text-white hover:bg-green-700 disabled:opacity-50">
              {saving ? "Saving..." : "Add Resource"}
            </button>
          </div>
        </form>
      </section>

      <section className={panelClass}>
        <div className="mb-6 flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <h2 className="text-xl font-semibold">Available Inventory</h2>
          <div className="relative">
            <Search size={18} className="absolute left-3 top-3 text-gray-400" />
            <input value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Search inventory..." aria-label="Search inventory"
              className={`${inputClass} pl-10`} />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50">
              <tr>{["Item ID", "Resource", "Category", "County", "Quantity", "Status"].map(h =>
                <th key={h} className="p-4">{h}</th>)}</tr>
            </thead>
            <tbody>
              {visible.map(item => (
                <tr key={item.id} className="border-b hover:bg-gray-50">
                  <td className="p-4 font-semibold">{item.reference || `INV-${item.id}`}</td>
                  <td className="p-4">{item.name}</td>
                  <td className="p-4">{item.category}</td>
                  <td className="p-4">{item.county}</td>
                  <td className="p-4">{item.quantity} {item.unit}</td>
                  <td className="p-4">
                    <span className={`rounded-full px-3 py-1 ${
                      item.quantity <= item.minimum ? "bg-red-100 text-red-700" : "bg-green-100 text-green-700"
                    }`}>
                      {item.quantity <= item.minimum ? "Low Stock" : "Available"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {loading && <p className="py-8 text-center text-gray-500">Loading inventory...</p>}
          {!loading && !visible.length && <p className="py-8 text-center text-gray-500">No inventory items found.</p>}
        </div>
      </section>

      <section className={panelClass}>
        <h2 className="mb-5 flex items-center gap-2 text-xl font-semibold">
          <PackagePlus size={22} className="text-green-600" /> Record Stock Movement
        </h2>
        <form onSubmit={recordMovement} className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <label className="block font-medium">
            Select Resource
            <select required value={itemId} onChange={e => setItemId(e.target.value)} className={`mt-2 ${inputClass}`}>
              <option value="">Select inventory item</option>
              {inventory.map(item => (
                <option key={item.id} value={String(item.id)}>
                  {item.name} — {item.county} ({item.quantity} {item.unit})
                </option>
              ))}
            </select>
          </label>
          <label className="block font-medium">
            Movement Type
            <select value={movementType} onChange={e => setMovementType(e.target.value as MovementType)}
              className={`mt-2 ${inputClass}`}>
              {(["Stock Received", "Stock Distributed", "Stock Adjustment"] as MovementType[]).map(type =>
                <option key={type}>{type}</option>)}
            </select>
          </label>
          <label className="block font-medium">
            {movementType === "Stock Adjustment" ? "New Stock Quantity" : "Quantity"}
            <input type="number" required min={movementType === "Stock Adjustment" ? 0 : 1}
              step="1" value={quantity} onChange={e => setQuantity(e.target.value)}
              className={`mt-2 ${inputClass}`} />
          </label>
          <label className="block font-medium">
            Notes (session only)
            <input value={notes} onChange={e => setNotes(e.target.value)}
              placeholder="Reference or reason" className={`mt-2 ${inputClass}`} />
          </label>
          <div className="md:col-span-2">
            <button type="submit" disabled={saving || loading}
              className="rounded-lg bg-green-600 px-5 py-3 text-white hover:bg-green-700 disabled:opacity-50">
              {saving ? "Saving..." : "Record Movement"}
            </button>
          </div>
        </form>
        <p className="mt-3 text-xs text-gray-500">
          Stock quantities are saved to the database. Do not record Resource Matching allocations again as manual distributions.
        </p>
      </section>

      <section className={panelClass}>
        <h2 className="mb-2 text-xl font-semibold">Stock Movement History (This Session)</h2>
        <p className="mb-5 text-sm text-gray-500">
          Recent actions are shown for this browser session only. Stock quantities are persisted in PostgreSQL.
        </p>
        {!movements.length ? <p className="text-gray-500">No stock movements recorded during this session.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50">
                <tr>{["Date", "Resource", "Movement Type", "Quantity", "Notes"].map(h =>
                  <th key={h} className="p-4">{h}</th>)}</tr>
              </thead>
              <tbody>{movements.map(m => (
                <tr key={m.id} className="border-b">
                  <td className="p-4">{m.date}</td>
                  <td className="p-4">{m.item}</td>
                  <td className="p-4">{m.type}</td>
                  <td className="p-4">{m.quantity}</td>
                  <td className="p-4">{m.notes || "—"}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
