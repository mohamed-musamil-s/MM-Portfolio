"use client";

import { topFields, type CollectionPage } from "@/lib/shared/database/view";
import { cn } from "@/lib/shared/cn";
import type { StudioShellContent } from "@/lib/shared/content/studio-shell-schema";
import { Scalar } from "./ValueTree";

/*
 * Table view (docs/screens/STUDIO_DATABASE_BUSINESS.md §3): one column per top-level
 * field, one line per document; a row opens the document drawer. With `selection`, each row
 * starts with a checkbox for bulk delete (§5).
 */

type Copy = StudioShellContent["database"];
export type Row = CollectionPage["documents"][number];

/** The rows ticked for bulk delete; absent where the collection is read-only. */
export type Selection = {
  isSelected: (row: Row) => boolean;
  toggle: (row: Row) => void;
  /** Ticks every row, or clears them all when every row is ticked. */
  toggleAll: () => void;
};

const CHECKBOX = "size-4 cursor-pointer rounded accent-primary align-middle";

/** The header box: ticked when every row is, a dash when only some are. */
const AllBox = ({ rows, selection, label }: { rows: Row[]; selection: Selection; label: string }) => {
  const ticked = rows.filter(selection.isSelected).length;
  return (
    <input
      type="checkbox"
      aria-label={label}
      checked={ticked > 0 && ticked === rows.length}
      ref={(box) => {
        if (box) {
          box.indeterminate = ticked > 0 && ticked < rows.length;
        }
      }}
      onChange={selection.toggleAll}
      className={CHECKBOX}
    />
  );
};

export const DocumentTable = ({
  rows,
  columns,
  copy,
  onOpen,
  selection,
}: {
  rows: Row[];
  columns: string[];
  copy: Copy;
  onOpen: (row: Row) => void;
  selection?: Selection;
}) => (
  <div className="max-h-160 overflow-auto">
    <table className="w-full border-separate border-spacing-0 text-left font-code text-xs">
      <thead>
        <tr>
          {selection ? (
            <th scope="col" className="sticky top-0 z-10 w-10 border-b border-border bg-card py-2.5 pr-0 pl-5">
              <AllBox rows={rows} selection={selection} label={copy.bulk.selectAll} />
            </th>
          ) : null}
          {columns.map((column) => (
            <th
              key={column}
              scope="col"
              className="sticky top-0 z-10 border-b border-border bg-card px-4 py-2.5 font-sans font-medium whitespace-nowrap text-muted-foreground"
            >
              {column}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => {
          const values = topFields(row.tree);
          const ticked = selection?.isSelected(row) ?? false;
          return (
            <tr
              key={index}
              onClick={() => onOpen(row)}
              aria-selected={selection ? ticked : undefined}
              className={cn(
                "group cursor-pointer transition-colors hover:bg-muted/50",
                ticked && "bg-primary/5 hover:bg-primary/10",
              )}
            >
              {selection ? (
                <td
                  className="border-b border-border/60 py-2.5 pr-0 pl-5 group-last:border-b-0"
                  onClick={(event) => event.stopPropagation()}
                >
                  <input
                    type="checkbox"
                    aria-label={`${copy.bulk.select} ${index + 1}`}
                    checked={ticked}
                    onChange={() => selection.toggle(row)}
                    className={CHECKBOX}
                  />
                </td>
              ) : null}
              {columns.map((column, at) => {
                const value = values.get(column);
                return (
                  <td key={column} className="border-b border-border/60 px-4 py-2.5 group-last:border-b-0">
                    {/* Cells clip to one line; the drawer shows the full value. */}
                    <div className="max-w-64 truncate whitespace-nowrap">
                      {at === 0 ? (
                        // The first cell is the row's keyboard handle.
                        <button
                          type="button"
                          aria-label={`${copy.explore.open} ${index + 1}`}
                          onClick={(event) => {
                            event.stopPropagation();
                            onOpen(row);
                          }}
                          className="max-w-full truncate rounded text-left focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none"
                        >
                          {value ? <Scalar value={value} copy={copy.documents} compact /> : null}
                        </button>
                      ) : value ? (
                        <Scalar value={value} copy={copy.documents} compact />
                      ) : null}
                    </div>
                  </td>
                );
              })}
            </tr>
          );
        })}
      </tbody>
    </table>
  </div>
);
