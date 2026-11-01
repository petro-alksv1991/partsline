import type { MaintenanceCategoryOption } from "@/actions/admin/maintenance-category.action"
export function MaintenanceCategoryImage({
  category,
}: {
  category: Pick<MaintenanceCategoryOption, "name" | "imageUrl">
}) {
  if (!category.imageUrl) return null
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={category.imageUrl}
      alt={category.name}
      width={16}
      height={16}
      className="size-4 shrink-0 rounded-sm object-cover"
    />
  )
}

type SelectedChild = {
  category: MaintenanceCategoryOption
  depth: number
}

function collectSelected(
  nodes: MaintenanceCategoryOption[],
  selected: Set<number>,
  depth: number,
): SelectedChild[] {
  return nodes.flatMap((node) => [
    ...(selected.has(node.id) ? [{ category: node, depth }] : []),
    ...collectSelected(node.children, selected, depth + 1),
  ])
}

type MaintenanceWorkCategoryListProps = {
  categories: MaintenanceCategoryOption[]
  selectedIds: number[]
}

export function MaintenanceWorkCategoryList({
  categories,
  selectedIds,
}: MaintenanceWorkCategoryListProps) {
  const selected = new Set(selectedIds)
  const groups = categories
    .map((root) => ({
      root,
      children: collectSelected(root.children, selected, 1),
    }))
    .filter(({ root, children }) => selected.has(root.id) || children.length > 0)

  if (groups.length === 0) return null

  return (
    <ul className="space-y-3">
      {groups.map(({ root, children }) => (
        <li key={root.id} className="space-y-2">
          <div className="flex items-center gap-3">
            <MaintenanceCategoryImage category={root} />
            <span className="text-sm font-medium">{root.name}</span>
          </div>
          {children.length > 0 && (
            <ul className="space-y-2">
              {children.map(({ category, depth }) => (
                <li
                  key={category.id}
                  className="flex items-center gap-3"
                  style={{ paddingLeft: `${depth * 1}rem` }}
                >
                  <MaintenanceCategoryImage category={category} />
                  <span className="text-sm text-muted-foreground">{category.name}</span>
                </li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ul>
  )
}
