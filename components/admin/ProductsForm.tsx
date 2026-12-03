"use client";

import { useState, useTransition, useEffect, useRef } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";

import { toast } from "sonner";
import ProductImageField from "@/components/admin/ProductImageField";
import CategoryPicker from "@/components/admin/CategoryPicker";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel, FieldDescription, FieldError, FieldGroup, FieldTitle } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Spinner } from "@/components/ui/spinner";
import { applyGoogleTranslateFix } from "@/utils/common/apply-google-translate";
import { Status } from "@/utils/common/status-action.utils";
import { runAdminAction } from "@/utils/admin/admin-action.client";
import { productSchema, type ProductFormValues, type ProductFormInput } from "@/validators/product.schema";
import { canonicalizeCrossCodeText } from "@/lib/cross-codes";
import { PRODUCT_SIDES, type ProductSideValue } from "@/lib/product-sides";
import ProductAttributesField from "@/components/admin/ProductAttributesField";
import type { ProductAttributeSelection } from "@/types/product-attribute";

const ReactQuill = dynamic(() => import("react-quill-new"), { ssr: false });

applyGoogleTranslateFix();

const modules = {
  toolbar: [
    ["bold", "italic", "underline", "strike"],
    [
      { list: "ordered" },
      { list: "bullet" },
      { indent: "-1" },
      { indent: "+1" },
    ],
    ["clean"],
  ],
};
const formats = ["bold", "italic", "underline", "strike", "list", "indent"];

const selectedSideClass =
  "aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground hover:aria-pressed:border-primary hover:aria-pressed:bg-primary hover:aria-pressed:text-primary-foreground";

function initialSide(product: { side?: string | null } | null): ProductSideValue | null {
  const side = product?.side;
  if (!side) return null;
  return PRODUCT_SIDES.find((item) => item.value === side)?.value ?? null;
}

function pastedCrossCodeNeedsTemplate(text: string): boolean {
  return /[,;:\n\r]|\s+[-–—]\s+/.test(text);
}

export default function ProductsForm({
  normalizedCategories,
  handleAction,
  initialCategoryId = null,
  initialParentId = null,
  product = null,
  initialTitle = "",
  onSuccess = null,
}: {
  normalizedCategories: any[];
  handleAction: (
    urls: string[],
    longDescription: string,
    formData: FormData,
  ) => Promise<any>;
  initialCategoryId?: number | null;
  initialParentId?: number | null;
  product?: any;
  initialTitle?: string;
  onSuccess?: ((data?: any) => void) | null;
}) {
  const initImages = product?.images
    ? product.images.map((item: { url: string }) => item.url)
    : [];
  const [urls, setUrls] = useState<string[]>(initImages);
  const [attributeSelections, setAttributeSelections] = useState<ProductAttributeSelection[]>(
    Array.isArray(product?.attributes) ? product.attributes : [],
  );
  const [longDescription, setLongDescription] = useState<string>(
    product?.longDescription ?? "",
  );
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  type ProductSuggestion = { id: number; title: string; slug: string };
  const [suggestions, setSuggestions] = useState<ProductSuggestion[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);
  const autocompleteRef = useRef<HTMLDivElement>(null);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    control,
    formState: { errors },
  } = useForm<ProductFormInput, unknown, ProductFormValues>({
    resolver: zodResolver(productSchema),
    defaultValues: {
      title: product?.title ?? initialTitle,
      sku: product?.sku ?? "",
      slug: product?.slug ?? "",
      price: product?.price ?? 0,
      code: product?.code ?? "",
      quantityStore: product?.quantityStore ?? 0,
      quantityStock: product?.quantityStock ?? 0,
      crossCode: canonicalizeCrossCodeText(product?.crossCode ?? ""),
      description: product?.description ?? "",
      side: initialSide(product),
      categoryId: initialCategoryId ?? undefined,
    },
  });

  const titleValue = watch("title");

  useEffect(() => {
    const trimmed = titleValue?.trim() ?? "";
    if (trimmed.length < 2) {
      setSuggestions([]);
      setShowSuggestions(false);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/admin/products?q=${encodeURIComponent(trimmed)}`,
        );
        if (!res.ok) return;
        const data: ProductSuggestion[] = await res.json();
        const filtered = product
          ? data.filter((p) => p.id !== Number(product.id))
          : data;
        setSuggestions(filtered);
        setShowSuggestions(filtered.length > 0);
        setActiveSuggestion(-1);
      } catch {
        // ignore
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [titleValue, product]);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (
        autocompleteRef.current &&
        !autocompleteRef.current.contains(e.target as Node)
      ) {
        setShowSuggestions(false);
      }
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  function handleSuggestionSelect(s: ProductSuggestion) {
    setShowSuggestions(false);
    router.push(`/admin/products/${s.id}`);
  }

  const crossCodeRegister = register("crossCode");

  function handleCrossCodeKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key !== "Enter") return;

    const textarea = e.currentTarget;
    const { value, selectionStart, selectionEnd } = textarea;

    if (selectionStart !== selectionEnd) return;

    const beforeCursor = value.slice(0, selectionStart);
    const afterCursor = value.slice(selectionStart);
    const lineStart = beforeCursor.lastIndexOf("\n") + 1;
    const currentLine = value.slice(lineStart, selectionStart);

    if (!currentLine.trim()) return;

    e.preventDefault();

    const lineCanonical = canonicalizeCrossCodeText(currentLine);
    const newValue =
      value.slice(0, lineStart) + lineCanonical + "\n" + afterCursor;

    setValue("crossCode", newValue, { shouldValidate: true });

    const newCursorPos = lineStart + lineCanonical.length + 1;
    requestAnimationFrame(() => {
      textarea.setSelectionRange(newCursorPos, newCursorPos);
    });
  }

  function handleCrossCodePaste(e: React.ClipboardEvent<HTMLTextAreaElement>) {
    const pasted = e.clipboardData.getData("text");
    if (!pastedCrossCodeNeedsTemplate(pasted)) return;

    e.preventDefault();

    const textarea = e.currentTarget;
    const { value, selectionStart, selectionEnd } = textarea;
    const formattedPasted = canonicalizeCrossCodeText(pasted);
    const newValue =
      value.slice(0, selectionStart) +
      formattedPasted +
      value.slice(selectionEnd);

    setValue("crossCode", newValue, { shouldValidate: true });

    const newCursorPos = selectionStart + formattedPasted.length;
    requestAnimationFrame(() => {
      textarea.setSelectionRange(newCursorPos, newCursorPos);
    });
  }

  function handleTitleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!showSuggestions) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveSuggestion((prev) => Math.min(prev + 1, suggestions.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveSuggestion((prev) => Math.max(prev - 1, 0));
    } else if (e.key === "Enter" && activeSuggestion >= 0) {
      e.preventDefault();
      handleSuggestionSelect(suggestions[activeSuggestion]);
    } else if (e.key === "Escape") {
      setShowSuggestions(false);
    }
  }

  function onSubmit(data: ProductFormValues) {
    const formData = new FormData();
    formData.set("title", data.title);
    formData.set("price", String(data.price));
    formData.set("sku", data.sku ?? "");
    formData.set("slug", data.slug ?? "");
    formData.set("code", data.code ?? "");
    formData.set(
      "crossCode",
      data.crossCode ? canonicalizeCrossCodeText(data.crossCode) : "",
    );
    formData.set("description", data.description ?? "");
    formData.set("categoryId", String(data.categoryId));
    formData.set("quantityStore", String(data.quantityStore ?? 0));
    formData.set("quantityStock", String(data.quantityStock ?? 0));
    formData.set("side", data.side ?? "");
    formData.set("attributes", JSON.stringify(attributeSelections));

    startTransition(async () => {
      const result = await runAdminAction(() =>
        handleAction(urls, longDescription, formData),
      );
      if (!result) return;

      if (result.status === Status.SUCCESS) {
        toast.success(result.message);
        router.push("/admin/products");
        return;
      }

      if (result.status === Status.ERROR) {
        toast.error(result.message);
        return;
      }

      if (result.status === Status.UNAUTHORIZED) {
        toast.error(result.message);
        return;
      }

      if (onSuccess) {
        onSuccess(result?.data);
      }
    });
  }

  return (
    <div className="rounded-md border bg-white p-4">
      <form onSubmit={handleSubmit(onSubmit)}>
        <FieldGroup>
          <Field data-invalid={errors.title ? true : undefined}>
            <FieldLabel>Назва *</FieldLabel>
            <div ref={autocompleteRef} className="relative">
              <Input
                {...register("title")}
                aria-invalid={!!errors.title}
                autoComplete="off"
                onFocus={() => suggestions.length > 0 && setShowSuggestions(true)}
                onKeyDown={handleTitleKeyDown}
              />
              {showSuggestions && (
                <ul className="absolute z-50 mt-1 w-full rounded-md border border-gray-200 bg-white py-1 shadow-lg">
                  {suggestions.map((s, i) => (
                    <li
                      key={s.id}
                      onMouseDown={() => handleSuggestionSelect(s)}
                      className={`flex cursor-pointer items-center justify-between px-3 py-2 text-sm hover:bg-blue-50 ${
                        i === activeSuggestion ? "bg-blue-50" : ""
                      }`}
                    >
                      <span>{s.title}</span>
                      <span className="ml-3 text-xs text-blue-600">
                        Перейти до редагування →
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <FieldError>{errors.title?.message}</FieldError>
          </Field>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field data-invalid={errors.sku ? true : undefined}>
              <FieldLabel>SKU (необов'язково)</FieldLabel>
              <Input {...register("sku")} />
              <FieldError>{errors.sku?.message}</FieldError>
            </Field>

            <Field data-invalid={errors.slug ? true : undefined}>
              <FieldLabel>Slug (необов'язково)</FieldLabel>
              <Input
                {...register("slug")}
                placeholder="якщо порожньо — згенеруємо з назви"
              />
              <FieldError>{errors.slug?.message}</FieldError>
            </Field>

            <Field data-invalid={errors.price ? true : undefined}>
              <FieldLabel>Ціна (€) *</FieldLabel>
              <Input
                type="number"
                step="0.01"
                min="0"
                {...register("price")}
                aria-invalid={!!errors.price}
              />
              <FieldError>{errors.price?.message}</FieldError>
            </Field>

            <Field data-invalid={errors.code ? true : undefined}>
              <FieldLabel>Код товару</FieldLabel>
              <Input {...register("code")} />
              <FieldError>{errors.code?.message}</FieldError>
            </Field>

            <Field data-invalid={errors.quantityStore ? true : undefined}>
              <FieldLabel>Кількість в магазині</FieldLabel>
              <Input
                type="number"
                min="0"
                {...register("quantityStore")}
                aria-invalid={!!errors.quantityStore}
              />
              <FieldError>{errors.quantityStore?.message}</FieldError>
            </Field>

            <Field data-invalid={errors.quantityStock ? true : undefined}>
              <FieldLabel>Кількість на складі</FieldLabel>
              <Input
                type="number"
                min="0"
                {...register("quantityStock")}
                aria-invalid={!!errors.quantityStock}
              />
              <FieldError>{errors.quantityStock?.message}</FieldError>
            </Field>
          </div>

          <Field>
            <FieldTitle id="product-sides-label">Сторона</FieldTitle>
            <Controller
              name="side"
              control={control}
              render={({ field }) => (
                <ToggleGroup
                  variant="outline"
                  spacing={2}
                  aria-labelledby="product-sides-label"
                  value={field.value ? [field.value] : []}
                  onValueChange={(value) => {
                    const next = PRODUCT_SIDES.find((side) => side.value === value[0])?.value ?? null;
                    field.onChange(next);
                  }}
                  className="w-full flex-wrap"
                >
                  {PRODUCT_SIDES.map((side) => (
                    <ToggleGroupItem
                      key={side.value}
                      value={side.value}
                      aria-label={side.label}
                      className={selectedSideClass}
                    >
                      {side.label}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              )}
            />
          </Field>

          <Field>
            <FieldLabel>Зображення</FieldLabel>
            <ProductImageField urls={urls} setUrls={setUrls} />
          </Field>

          <Field data-invalid={errors.crossCode ? true : undefined}>
            <FieldLabel>Крос-код</FieldLabel>
            <Textarea
              {...crossCodeRegister}
              rows={3}
              placeholder="VW: 4E0 411 317D"
              onKeyDown={handleCrossCodeKeyDown}
              onPaste={handleCrossCodePaste}
              onBlur={(e) => {
                crossCodeRegister.onBlur(e);
                const formatted = canonicalizeCrossCodeText(e.target.value);
                if (formatted !== e.target.value) {
                  setValue("crossCode", formatted, { shouldValidate: true });
                }
              }}
            />
            <FieldDescription>
              Кожен рядок у форматі Бренд: код. Наприклад, VW: 4E0 411 317D.
            </FieldDescription>
            <FieldError>{errors.crossCode?.message}</FieldError>
          </Field>

          <Field data-invalid={errors.description ? true : undefined}>
            <FieldLabel>Короткий опис</FieldLabel>
            <Textarea {...register("description")} rows={3} />
            <FieldError>{errors.description?.message}</FieldError>
          </Field>

          <Field>
            <FieldLabel>Опис</FieldLabel>
            <ReactQuill
              theme="snow"
              modules={modules}
              formats={formats}
              value={longDescription}
              onChange={(value) => setLongDescription(value)}
              className="w-full py-2"
            />
          </Field>

          <Field data-invalid={errors.categoryId ? true : undefined}>
            <CategoryPicker
              roots={normalizedCategories}
              name="categoryId"
              onCategoryChange={(id) =>
                setValue("categoryId", id as number, { shouldValidate: true })
              }
              initialCategoryId={initialCategoryId}
              initialParentId={initialParentId}
            />
            <FieldError>{errors.categoryId?.message}</FieldError>
          </Field>

          <ProductAttributesField value={attributeSelections} onChange={setAttributeSelections} />

          <Button
            type="submit"
            className="w-full"
            size="lg"
            disabled={isPending}
          >
            {isPending && <Spinner data-icon="inline-start" />}
            Зберегти
          </Button>
        </FieldGroup>
      </form>
    </div>
  );
}
