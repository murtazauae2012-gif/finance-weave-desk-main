import { useState, type DragEvent } from "react";
import { GripVertical, Minus, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import {
  clampDocumentFontSize,
  clampRowsPerPage,
  moveDocumentColumn,
  STANDARD_COLUMN_NAMES,
  type DocumentColumn,
  type DocumentLayoutSettings,
  type DocumentRowDensity,
} from "@/lib/typography-layout";

const PRESETS = ["11", "14", "18"];

export function TypographyLayoutSettings({
  value,
  onChange,
  onReset,
}: {
  value: DocumentLayoutSettings;
  onChange: (value: DocumentLayoutSettings) => void;
  onReset: () => void;
}) {
  const [draggedId, setDraggedId] = useState("");
  const setFontSize = (fontSize: number) => onChange({ ...value, fontSize: clampDocumentFontSize(fontSize) });
  const setColumns = (columns: DocumentColumn[]) => onChange({ ...value, columns });
  const preset = PRESETS.includes(String(value.fontSize)) ? String(value.fontSize) : "custom";

  const dropColumn = (event: DragEvent<HTMLDivElement>, targetId: string) => {
    event.preventDefault();
    if (draggedId) setColumns(moveDocumentColumn(value.columns, draggedId, targetId));
    setDraggedId("");
  };

  const addCustomColumn = () => {
    const number = value.columns.filter((column) => column.custom).length + 1;
    setColumns([...value.columns, {
      id: `custom-${Date.now()}`,
      label: `Custom Column ${number}`,
      visible: true,
      custom: true,
    }]);
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0">
        <CardTitle className="text-base">Typography &amp; Layout</CardTitle>
        <Button type="button" variant="outline" size="sm" onClick={onReset}>Reset to Default</Button>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-4">
            <div>
              <Label>Document Font Size</Label>
              <p className="text-xs text-muted-foreground">Applies to document details, body text and item tables.</p>
            </div>
            <div className="flex items-center gap-1">
              <Button type="button" variant="outline" size="icon" aria-label="Decrease font size" disabled={value.fontSize <= 10} onClick={() => setFontSize(value.fontSize - 1)}><Minus className="h-4 w-4" /></Button>
              <Input aria-label="Document font size" type="number" min={10} max={20} value={value.fontSize} onChange={(event) => setFontSize(Number(event.target.value))} className="w-16 text-center" />
              <span className="text-xs text-muted-foreground">px</span>
              <Button type="button" variant="outline" size="icon" aria-label="Increase font size" disabled={value.fontSize >= 20} onClick={() => setFontSize(value.fontSize + 1)}><Plus className="h-4 w-4" /></Button>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-[1fr_180px] sm:items-center">
            <Slider aria-label="Document font size slider" min={10} max={20} step={1} value={[value.fontSize]} onValueChange={(values) => setFontSize(values[0] ?? value.fontSize)} />
            <div>
              <Label className="sr-only">Font size preset</Label>
              <Select value={preset} onValueChange={(selected) => { if (selected !== "custom") setFontSize(Number(selected)); }}>
                <SelectTrigger aria-label="Font size preset"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="11">Small · 11px</SelectItem>
                  <SelectItem value="14">Standard · 14px</SelectItem>
                  <SelectItem value="18">Large · 18px</SelectItem>
                  {preset === "custom" && <SelectItem value="custom">Custom · {value.fontSize}px</SelectItem>}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        <div className="space-y-3 border-t pt-5">
          <div>
            <Label>Table Columns Visibility &amp; Ordering</Label>
            <p className="text-xs text-muted-foreground">Drag chips to reorder columns. Price and VAT columns stay excluded from Delivery Notes.</p>
          </div>
          <div className="space-y-2" aria-label="Document table columns">
            {value.columns.map((column) => {
              const name = column.custom ? column.label : STANDARD_COLUMN_NAMES[column.id] ?? column.label;
              return (
                <div
                  key={column.id}
                  data-testid={`column-chip-${column.id}`}
                  draggable
                  onDragStart={() => setDraggedId(column.id)}
                  onDragEnd={() => setDraggedId("")}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => dropColumn(event, column.id)}
                  className="flex min-h-10 cursor-grab items-center gap-2 rounded-md border bg-card px-3 py-2 active:cursor-grabbing"
                >
                  <GripVertical className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <Checkbox
                    id={`column-visible-${column.id}`}
                    aria-label={`Show ${name}`}
                    checked={column.visible}
                    onCheckedChange={(checked) => setColumns(value.columns.map((item) => item.id === column.id ? { ...item, visible: checked === true } : item))}
                  />
                  {column.custom ? (
                    <div className="min-w-0 flex-1 space-y-1">
                      <Input aria-label={`Name for ${name}`} maxLength={60} value={column.label} onChange={(event) => setColumns(value.columns.map((item) => item.id === column.id ? { ...item, label: event.target.value } : item))} className="h-7" />
                      <Input aria-label={`Default text for ${name}`} placeholder="Default text (optional)" maxLength={200} value={column.defaultValue ?? ""} onChange={(event) => setColumns(value.columns.map((item) => item.id === column.id ? { ...item, defaultValue: event.target.value } : item))} className="h-7" />
                    </div>
                  ) : (
                    <Label htmlFor={`column-visible-${column.id}`} className="flex-1 cursor-pointer font-normal">{name}</Label>
                  )}
                  {column.custom && (
                    <Button type="button" variant="ghost" size="icon" className="h-7 w-7" aria-label={`Remove ${name}`} onClick={() => setColumns(value.columns.filter((item) => item.id !== column.id))}><X className="h-4 w-4" /></Button>
                  )}
                </div>
              );
            })}
          </div>
          <Button type="button" variant="outline" size="sm" onClick={addCustomColumn}><Plus className="h-4 w-4" /> Add Custom Column</Button>
        </div>

        <div className="grid gap-5 border-t pt-5 sm:grid-cols-[1fr_180px]">
          <div className="space-y-2">
            <Label>Row Density &amp; Spacing</Label>
            <div className="grid grid-cols-3 rounded-md border bg-muted p-1">
              {([
                ["compact", "Compact"],
                ["comfort", "Comfort (Default)"],
                ["relaxed", "Relaxed / Wide"],
              ] as [DocumentRowDensity, string][]).map(([density, label]) => (
                <Button key={density} type="button" variant={value.rowDensity === density ? "default" : "ghost"} size="sm" aria-pressed={value.rowDensity === density} onClick={() => onChange({ ...value, rowDensity: density })} className="px-2 text-xs">{label}</Button>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="document-rows-per-page">Items per page / Rows</Label>
            <Input id="document-rows-per-page" type="number" min={1} max={100} value={value.rowsPerPage} onChange={(event) => onChange({ ...value, rowsPerPage: clampRowsPerPage(Number(event.target.value)) })} />
          </div>
        </div>
        <p className="text-xs text-muted-foreground">Click Save Changes to keep these preferences across refreshes. Rows per page is a maximum; tall rows may need extra printed pages.</p>
      </CardContent>
    </Card>
  );
}
