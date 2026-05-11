
interface CategorySelect {
  id: number;
  name: string;
  children?: CategorySelect[];
}
export function SelectCategory({
  categories,
  selectedValue,
}: {
  categories: CategorySelect[];
  selectedValue?: number;
}) {
  return (
    <select name="parentId" defaultValue={selectedValue?.toString() || ""} className="w-full rounded border px-3 py-2">
      <option value="" className="font-medium">(Коренева)</option>
      {categories.map((cat) => (
        <OptionCategory key={cat.id} category={cat} />
      ))}
    </select>
  );
}

function OptionCategory({ category, level = 0 }: { category: CategorySelect, level?: number }) {
  return (
    <>
      <option
        value={category.id?.toString()}
        className={category.children.length ? "font-medium": "text-gray-700"}
      >
        {`${"-\u00A0".repeat(level * 1)}${category.name}`}
      </option>
      {category.children &&
        category.children.map((child) => (
          <OptionCategory key={child.id} category={child} level={level + 1} />
        ))}
    </>
  );
}
