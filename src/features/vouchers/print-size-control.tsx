"use client";

import { Ruler } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import {
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { browserApi } from "@/lib/browser-api";

import {
  isPrintSize,
  PRINT_SIZE_LABELS,
  PRINT_SIZES,
  type PrintDefaults,
  type PrintSize,
  type PrintType,
} from "./print-sizes";

const storageKey = (type: PrintType) => `print-size:${type}`;

/**
 * The chosen print size for a document type: remembered per browser, else the
 * Company default. Null until known; the PDF request then omits ?size= and the
 * backend applies the same default.
 */
export function usePrintSize(type: PrintType) {
  const [size, setSizeState] = useState<PrintSize | null>(null);

  useEffect(() => {
    let stored: string | null = null;
    try {
      stored = localStorage.getItem(storageKey(type));
    } catch {
      // Storage blocked: fall through to the Company default.
    }
    let cancelled = false;
    const resolved: Promise<unknown> = isPrintSize(stored)
      ? Promise.resolve(stored)
      : browserApi<{ printDefaults?: PrintDefaults }>("/company").then(
          (result) => (result.ok ? result.data.printDefaults?.[type] : null),
        );
    void resolved.then((value) => {
      if (!cancelled && isPrintSize(value)) setSizeState(value);
    });
    return () => {
      cancelled = true;
    };
  }, [type]);

  const setSize = useCallback(
    (next: PrintSize) => {
      setSizeState(next);
      try {
        localStorage.setItem(storageKey(type), next);
      } catch {
        // Not remembered; still used for this session.
      }
    },
    [type],
  );

  return { size, setSize };
}

interface ControlProps {
  size: PrintSize | null;
  onChange: (size: PrintSize) => void;
}

/** Size dropdown beside Print / Download PDF. */
export function PrintSizeSelect({ size, onChange }: ControlProps) {
  return (
    <Select
      value={size}
      onValueChange={(value) => isPrintSize(value) && onChange(value)}
      items={PRINT_SIZE_LABELS}
    >
      <SelectTrigger className="w-32" aria-label="Print size">
        <SelectValue placeholder="Size" />
      </SelectTrigger>
      <SelectContent>
        {PRINT_SIZES.map((value) => (
          <SelectItem key={value} value={value}>
            {PRINT_SIZE_LABELS[value]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Same choice as a sub-menu, for row action menus. */
export function PrintSizeMenu({ size, onChange }: ControlProps) {
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        <Ruler /> Print size
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent>
        <DropdownMenuRadioGroup
          value={size ?? ""}
          onValueChange={(value) => isPrintSize(value) && onChange(value)}
        >
          {PRINT_SIZES.map((value) => (
            <DropdownMenuRadioItem key={value} value={value}>
              {PRINT_SIZE_LABELS[value]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}
