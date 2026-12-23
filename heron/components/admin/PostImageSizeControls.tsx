"use client";

import { useState } from "react";
import {
  IMAGE_SIZE_BOUNDS,
  IMAGE_SIZE_PRESETS,
  imageDisplayCssWidth,
  parseImageDisplaySize,
  sizesEqual,
  type ImageDisplaySize
} from "@/lib/markdown-images";
import {
  adminInputClass as inputClass,
  adminLabelClass as labelClass
} from "@/lib/admin-ui";

type SizeUnit = ImageDisplaySize["unit"];
const SIZE_OPTIONS = [...IMAGE_SIZE_PRESETS, { id: "custom", label: "Custom" }];

function presetIdForSize(size: ImageDisplaySize | null): string {
  const match = IMAGE_SIZE_PRESETS.find((preset) => sizesEqual(preset.size, size));
  return match?.id ?? "custom";
}

export function usePostImageSize(initialSize: ImageDisplaySize | null) {
  const [presetId, setPresetId] = useState(() => presetIdForSize(initialSize));
  const [customValue, setCustomValue] = useState(
    initialSize ? String(initialSize.value) : "320"
  );
  const [customUnit, setCustomUnit] = useState<SizeUnit>(initialSize?.unit ?? "px");
  const [showError, setShowError] = useState(false);

  const isCustom = presetId === "custom";
  const size = isCustom
    ? parseImageDisplaySize(`${customValue}${customUnit}`)
    : IMAGE_SIZE_PRESETS.find((preset) => preset.id === presetId)?.size ?? null;
  const isInvalid = isCustom && !size;

  const applyPreset = (id: string) => {
    setPresetId(id);
    setShowError(false);
  };

  const applyCustom = (value: string, unit: SizeUnit) => {
    setCustomValue(value);
    setCustomUnit(unit);
    setShowError(true);
  };

  return {
    presetId,
    isCustom,
    size,
    customValue,
    customUnit,
    isInvalid,
    showError,
    applyPreset,
    applyCustom,
    revealError: () => setShowError(true)
  };
}

type SizeOptions = ReturnType<typeof usePostImageSize>;

export function PostImageSizeError({ options }: { options: SizeOptions }) {
  if (!options.showError || !options.isInvalid) return null;
  const { customUnit } = options;
  const { min, max } = IMAGE_SIZE_BOUNDS[customUnit];
  return (
    <p className="text-sm text-copper dark:text-copper-light">
      Enter a width from {min}{customUnit} to {max}{customUnit}.
    </p>
  );
}

export default function PostImageSizeControls({ options }: { options: SizeOptions }) {
  const { presetId, isCustom, isInvalid, size, customValue, customUnit, applyPreset, applyCustom } = options;
  const { min, max } = IMAGE_SIZE_BOUNDS[customUnit];

  return (
    <fieldset>
      <legend className={labelClass}>Display size</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {SIZE_OPTIONS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            onClick={() => applyPreset(id)}
            className={`rounded-lg border px-3 py-1.5 text-sm transition ${
              presetId === id
                ? "border-chestnut bg-chestnut text-desert-tan dark:border-dark-text dark:bg-dark-text dark:text-dark-bg"
                : "border-chestnut bg-transparent text-chestnut hover:bg-chestnut/5 dark:border-dark-text dark:text-dark-text dark:hover:bg-dark-bg"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {isCustom && (
        <div className="mt-3 flex items-end gap-2">
          <div className="flex-1">
            <label htmlFor="post-image-custom-width" className={labelClass}>
              Width
            </label>
            <input
              id="post-image-custom-width"
              className={inputClass}
              type="number"
              min={min}
              max={max}
              value={customValue}
              onChange={(event) => applyCustom(event.target.value, customUnit)}
            />
          </div>
          <div>
            <label htmlFor="post-image-custom-unit" className={labelClass}>
              Unit
            </label>
            <select
              id="post-image-custom-unit"
              className={inputClass}
              value={customUnit}
              onChange={(event) => applyCustom(customValue, event.target.value as SizeUnit)}
            >
              <option value="px">px</option>
              <option value="%">%</option>
            </select>
          </div>
        </div>
      )}
      {!isInvalid && (
        <p className="mt-2 text-xs text-olive dark:text-dark-muted">
          {size
            ? `The image will display at ${imageDisplayCssWidth(size)} wide.`
            : "The image will use the full content width."}
        </p>
      )}
    </fieldset>
  );
}
