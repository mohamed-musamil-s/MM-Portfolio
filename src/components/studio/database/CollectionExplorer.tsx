"use client";

import { SearchX } from "lucide-react";
import { useState } from "react";
import { lockReason } from "@/lib/shared/database/edit";
import { atlasHref, type AtlasQuery } from "@/lib/shared/database/query";
import { fill, type CollectionPage } from "@/lib/shared/database/view";
import type { StudioShellContent } from "@/lib/shared/content/studio-shell-schema";
import { useAtlasNavigation } from "./AtlasNavigation";
import { DocumentList } from "./DocumentList";
import { DocumentDrawer, idKey } from "./DocumentDrawer";
import { BulkDeleteBar } from "./BulkDeleteBar";
import { DocumentTable, type Row, type Selection } from "./DocumentTable";
import { ExploreToolbar } from "./ExploreToolbar";
import { AtlasLoader } from "./ExplorerSkeleton";
import { Pager } from "./Pager";

/*
 * The selected collection (docs/screens/STUDIO_DATABASE_BUSINESS.md §3–4): its name and
 * count, the toolbar, the table or document list, the drawer and the pager. Every change
 * goes through the address, so the server reads and filters the data.
 */

type Copy = StudioShellContent["database"];

const NUMBER = new Intl.NumberFormat("en");

export const Empty = ({ text, icon = false }: { text: string; icon?: boolean }) => (
  <div className="flex flex-col items-center gap-3 px-5 py-16 text-center text-sm text-muted-foreground">
    {icon ? <SearchX aria-hidden className="size-6" /> : null}
    {text}
  </div>
);

export const CollectionExplorer = ({ page, copy }: { page: CollectionPage; copy: Copy }) => {
  const { pending, navigate } = useAtlasNavigation();
  const [row, setRow] = useState<Row | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  // Ticked rows belong to the page shown: a new page, search, filter, sort or view starts empty.
  const pageKey = JSON.stringify([page.name, page.query, page.page, page.documents.map(idKey)]);
  const [ticked, setTicked] = useState<{ pageKey: string; ids: string[] }>({ pageKey, ids: [] });
  const selectedIds = ticked.pageKey === pageKey ? ticked.ids : [];
  const editable = lockReason(page.name) === null;
  // Opened from the table: follow the page's copy. Once saved, the drawer shows the saved
  // document, which may have left the filtered list.
  const shown = row && !saved ? (page.documents.find((document) => idKey(document) === idKey(row)) ?? row) : row;

  /** A new search, filter, sort or view: back to page 1. */
  const go = (next: Partial<AtlasQuery>) => navigate(atlasHref(page.name, { ...page.query, page: 1, ...next }));

  const filtered = page.query.q !== "" || page.query.filters.length > 0;
  const open = (next: Row, edit = false) => {
    setRow(next);
    setSaved(false);
    setEditing(edit);
    setDrawerOpen(true);
  };

  const setSelected = (ids: string[]) => setTicked({ pageKey, ids });
  const selection: Selection = {
    isSelected: (next) => selectedIds.includes(idKey(next)),
    toggle: (next) => {
      const key = idKey(next);
      setSelected(selectedIds.includes(key) ? selectedIds.filter((id) => id !== key) : [...selectedIds, key]);
    },
    toggleAll: () =>
      setSelected(
        selectedIds.length === page.documents.length ? [] : page.documents.map((document) => idKey(document)),
      ),
  };

  return (
    <div aria-busy={pending} className="relative flex min-w-0 flex-col">
      <div className="flex flex-col gap-4 border-b border-border px-5 pt-4 pb-4">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-2">
          <h2 className="font-code text-base font-semibold">{page.name}</h2>
          <span className="text-xs text-muted-foreground tabular-nums" aria-live="polite">
            {filtered
              ? fill(copy.explore.matching, { n: NUMBER.format(page.matched), total: NUMBER.format(page.total) })
              : fill(page.total === 1 ? copy.documents.countOne : copy.documents.count, {
                  n: NUMBER.format(page.total),
                })}
          </span>
          {page.indexes.length > 0 ? (
            <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground sm:ml-auto">
              {copy.documents.indexes}
              {page.indexes.map((index) => (
                <span key={index} className="rounded-md bg-muted px-1.5 py-0.5 font-code text-[11px]">
                  {index}
                </span>
              ))}
            </p>
          ) : null}
        </div>
        <ExploreToolbar query={page.query} fields={page.fields} copy={copy.explore} go={go} />
      </div>

      <div>
        {pending ? (
          <AtlasLoader label={copy.explore.loading} />
        ) : page.total === 0 ? (
          <Empty text={copy.documents.empty} />
        ) : page.documents.length === 0 ? (
          <Empty text={copy.explore.noResults} icon />
        ) : page.query.view === "list" ? (
          <div className="p-4">
            <DocumentList
              rows={page.documents}
              copy={copy.documents}
              editLabel={editable ? copy.edit.edit : null}
              onEdit={(next) => open(next, true)}
            />
          </div>
        ) : (
          <>
            {selectedIds.length > 0 ? (
              <BulkDeleteBar
                collection={page.name}
                ids={selectedIds}
                copy={copy}
                onClear={() => setSelected([])}
                onDeleted={() => setSelected([])}
              />
            ) : null}
            <DocumentTable
              rows={page.documents}
              columns={page.columns}
              copy={copy}
              onOpen={open}
              selection={editable ? selection : undefined}
            />
          </>
        )}
      </div>

      <Pager
        page={page.page}
        pages={page.pages}
        hrefFor={(target) => atlasHref(page.name, { ...page.query, page: target })}
        copy={copy.documents}
      />
      <DocumentDrawer
        row={shown}
        open={drawerOpen}
        editing={editing}
        onOpenChange={setDrawerOpen}
        onEditingChange={setEditing}
        onSaved={(next) => {
          setRow(next);
          setSaved(true);
        }}
        onDeleted={() => setDrawerOpen(false)}
        collection={page.name}
        copy={copy}
      />
    </div>
  );
};
