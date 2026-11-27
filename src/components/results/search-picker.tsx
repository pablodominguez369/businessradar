"use client";

import { useRouter } from "next/navigation";

import { NativeSelect } from "@/components/ui/native-select";

export function SearchPicker({ currentId, options }: { currentId: string; options: Array<{ id: string; label: string }> }) {
  const router = useRouter();
  return (
    <div className="w-full sm:w-80">
      <NativeSelect
        aria-label="Búsqueda"
        value={currentId}
        onChange={(event) => router.push(`/resultados?search=${event.target.value}`)}
      >
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </NativeSelect>
    </div>
  );
}
