import { useEffect, useState } from "react";
import type { PackOffer } from "@island/contracts";
import { api } from "../api";
import { packPlacePath } from "../routes";

// Fetch on opening the map. The destination also checks membership on entry.
export function PackDestinations({
  go,
  homeId,
}: {
  homeId?: string;
  go: (path: string) => void;
}) {
  const [list, setList] = useState<PackOffer[]>([]);
  useEffect(() => {
    let live = true;
    void api<PackOffer[]>("/learning/packs")
      .then((rows) => {
        if (live)
          setList(rows.filter((o) => o.added && !o.disabled && o.mapEntry));
      })
      .catch(() => {}); // Learning is optional on self-hosted sites.
    return () => {
      live = false;
    };
  }, []);
  return (
    <>
      {list.map((row) => (
        <button
          key={row.id}
          onClick={() => go(packPlacePath(row.id, row.mapEntry!, homeId))}
        >
          {row.title}
          <small>
            {row.author} · v{row.version}
          </small>
        </button>
      ))}
    </>
  );
}
