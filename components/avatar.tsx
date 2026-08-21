"use client";

import { colorForId, initialsOf } from "@/lib/money";
import type { User } from "@/lib/types";

export function Avatar({
  user,
  size = "md",
}: {
  user: Pick<User, "name" | "color" | "id"> | null;
  size?: "sm" | "md" | "lg";
}) {
  const cls =
    size === "sm"
      ? "w-7 h-7 text-[10px]"
      : size === "lg"
        ? "w-14 h-14 text-lg"
        : "w-10 h-10 text-xs";
  const name = user?.name ?? "?";
  return (
    <div
      className={`${cls} shrink-0 rounded-full flex items-center justify-center font-semibold text-white select-none`}
      style={{ backgroundColor: user?.color || colorForId(user?.id ?? "x") }}
      aria-label={name}
    >
      {initialsOf(name)}
    </div>
  );
}

export function AvatarStack({
  users,
  max = 4,
}: {
  users: Array<Pick<User, "name" | "color" | "id">>;
  max?: number;
}) {
  const shown = users.slice(0, max);
  const rest = users.length - shown.length;
  return (
    <div className="flex -space-x-2">
      {shown.map((u) => (
        <div key={u.id} className="ring-2 ring-background rounded-full">
          <Avatar user={u} size="sm" />
        </div>
      ))}
      {rest > 0 && (
        <div className="w-7 h-7 rounded-full bg-zinc-300 dark:bg-zinc-700 ring-2 ring-background flex items-center justify-center text-[10px] font-semibold">
          +{rest}
        </div>
      )}
    </div>
  );
}
