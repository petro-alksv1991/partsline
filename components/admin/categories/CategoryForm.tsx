"use client";

import { useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Category } from "@prisma/client";

import CategoryImageField from "@/components/admin/CategoryImageField";
import { SelectCategory } from "@/components/admin/categories/SelectCategory";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldLabel, FieldError, FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Spinner } from "@/components/ui/spinner";
import { applyGoogleTranslateFix } from "@/utils/common/apply-google-translate";
import { Status } from "@/utils/common/status-action.utils";
import { runAdminAction } from "@/utils/admin/admin-action.client";
import {
  categorySchema,
  type CategoryFormValues,
  type CategoryFormInput,
} from "@/validators/category.schema";

applyGoogleTranslateFix();

interface CategorySelectItem {
  id: number;
  name: string;
  children?: CategorySelectItem[];
}

export function CategoryForm({
  category,
  parentCategory,
  handleAction,
  backHref = "/admin/categories",
}: {
  category?: Category;
  parentCategory: CategorySelectItem[];
  handleAction: (formData: FormData) => Promise<any>;
  backHref?: string;
}) {
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<CategoryFormInput, unknown, CategoryFormValues>({
    resolver: zodResolver(categorySchema),
    defaultValues: {
      name: category?.name ?? "",
      slug: category?.slug ?? "",
      description: category?.description ?? "",
      image: category?.image ?? "",
      showOnHome: category?.showOnHome ?? false,
      sort: category?.sort ?? 0,
      parentId: category?.parentId ?? undefined,
    },
  });

  const watchShowOnHome = watch("showOnHome");
  const watchParentId = watch("parentId");

  function onSubmit(data: CategoryFormValues) {
    const formData = new FormData();
    formData.set("name", data.name);
    formData.set("slug", data.slug ?? "");
    formData.set("description", data.description ?? "");
    formData.set("image", data.image ?? "");
    if (data.showOnHome) formData.set("showOnHome", "on");
    formData.set("sort", String(data.sort ?? 0));
    if (data.parentId !== undefined) {
      formData.set("parentId", String(data.parentId));
    }

    startTransition(async () => {
      const result = await runAdminAction(() => handleAction(formData));
      if (!result) return;

      if (result.status === Status.SUCCESS) {
        toast.success(result.message);
        router.push(backHref);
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
    });
  }

  return (
    <div className="rounded-md border bg-white p-4">
      <form onSubmit={handleSubmit(onSubmit)}>
        <FieldGroup>
          <Field data-invalid={errors.name ? true : undefined}>
            <FieldLabel>Назва *</FieldLabel>
            <Input {...register("name")} aria-invalid={!!errors.name} />
            <FieldError>{errors.name?.message}</FieldError>
          </Field>

          <Field data-invalid={errors.description ? true : undefined}>
            <FieldLabel>Опис</FieldLabel>
            <Textarea {...register("description")} rows={4} />
            <FieldError>{errors.description?.message}</FieldError>
          </Field>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field data-invalid={errors.slug ? true : undefined}>
              <FieldLabel>Slug (необов&apos;язково)</FieldLabel>
              <Input
                {...register("slug")}
                placeholder="якщо порожньо — згенеруємо з назви"
              />
              <FieldError>{errors.slug?.message}</FieldError>
            </Field>

            <Field data-invalid={errors.sort ? true : undefined}>
              <FieldLabel>Сортування</FieldLabel>
              <Input type="number" {...register("sort")} />
              <FieldError>{errors.sort?.message}</FieldError>
            </Field>
          </div>

          <Field>
            <CategoryImageField
              initial={category?.image ?? null}
              onUrlChange={(url) => setValue("image", url)}
            />
          </Field>

          <Field orientation="horizontal" className="items-center gap-3">
            <Checkbox
              id="showOnHome"
              checked={watchShowOnHome}
              onCheckedChange={(checked) =>
                setValue("showOnHome", checked === true)
              }
            />
            <FieldLabel htmlFor="showOnHome" className="cursor-pointer font-normal">
              Показувати на головній
            </FieldLabel>
          </Field>

          <Field data-invalid={errors.parentId ? true : undefined}>
            <FieldLabel>Батьківська категорія</FieldLabel>
            <SelectCategory
              categories={parentCategory}
              value={watchParentId}
              onValueChange={(id) =>
                setValue("parentId", id, { shouldValidate: true })
              }
            />
            <FieldError>{errors.parentId?.message}</FieldError>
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
