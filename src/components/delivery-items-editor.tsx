import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus, Trash2 } from "lucide-react";
import type { DeliveryItem } from "@/lib/store";

export function ItemsEditor({ items, setItems }: { items: DeliveryItem[]; setItems: (i: DeliveryItem[]) => void }) {
  const update = (i: number, patch: Partial<DeliveryItem>) => setItems(items.map((x, k) => (k === i ? { ...x, ...patch } : x)));
  return (
    <div>
      <div className="mb-2 flex items-center justify-between"><span className="text-sm font-semibold">Items</span>
        <Button size="sm" variant="outline" onClick={() => setItems([...items, { description: "", qty: 1, unit: "Pcs" }])}><Plus className="h-4 w-4" /> Add Item</Button></div>
      <div className="space-y-2">
        {items.map((r, i) => (
          <div key={i} className="grid grid-cols-[minmax(0,1fr)_80px_80px_40px] gap-2">
            <Input placeholder="Description" value={r.description} onChange={(e) => update(i, { description: e.target.value })} />
            <Input type="number" min={0} value={r.qty} onChange={(e) => update(i, { qty: +e.target.value })} />
            <Input placeholder="Unit" value={r.unit} onChange={(e) => update(i, { unit: e.target.value })} />
            <Button size="icon" variant="ghost" className="text-destructive" onClick={() => setItems(items.filter((_, k) => k !== i))}><Trash2 className="h-4 w-4" /></Button>
          </div>
        ))}
      </div>
    </div>
  );
}
