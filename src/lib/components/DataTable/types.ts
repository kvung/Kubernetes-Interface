export type SortValue = string | number | boolean | Date | null | undefined;

export type TableColumn<Row> = {
  key: string;
  label: string;
  title?: string;
  sortValue?: (row: Row) => SortValue;
  align?: "left" | "right";
  class?: string;
};

export type SortDirection = "asc" | "desc";
