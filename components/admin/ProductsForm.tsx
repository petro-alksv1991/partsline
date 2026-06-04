"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";

import { toast } from "sonner";
import ProductImageField from "@/components/admin/ProductImageField";
import CategoryPicker from "@/components/admin/CategoryPicker";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel, FieldError, FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Spinner } from "@/components/ui/spinner";
import { applyGoogleTranslateFix } from "@/utils/common/apply-google-translate";
import { Status } from "@/utils/common/status-action.utils";
import { runAdminAction } from "@/utils/admin/admin-action.client";
import { productSchema, type ProductFormValues, type ProductFormInput } from "@/validators/product.schema";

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
  const [longDescription, setLongDescription] = useState<string>(
    product?.longDescription ?? "",
  );
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  const {
    register,
    handleSubmit,
    setValue,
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
      crossCode: product?.crossCode ?? "",
      description: product?.description ?? "",
      categoryId: initialCategoryId ?? undefined,
    },
  });

  function onSubmit(data: ProductFormValues) {
    const formData = new FormData();
    formData.set("title", data.title);
    formData.set("price", String(data.price));
    formData.set("sku", data.sku ?? "");
    formData.set("slug", data.slug ?? "");
    formData.set("code", data.code ?? "");
    formData.set("crossCode", data.crossCode ?? "");
    formData.set("description", data.description ?? "");
    formData.set("categoryId", String(data.categoryId));
    formData.set("quantityStore", String(data.quantityStore ?? 0));
    formData.set("quantityStock", String(data.quantityStock ?? 0));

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
            <Input
              {...register("title")}
              aria-invalid={!!errors.title}
            />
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
            <FieldLabel>Зображення</FieldLabel>
            <ProductImageField urls={urls} setUrls={setUrls} />
          </Field>

          <Field data-invalid={errors.crossCode ? true : undefined}>
            <FieldLabel>Крос-код</FieldLabel>
            <Textarea {...register("crossCode")} rows={3} />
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
