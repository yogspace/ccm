import type { ComponentProps } from "react";
import { cn } from "../cn";

/**
 * A heading as a line across with its word in the middle – “—— TEMPLATES
 * ——”, “—— SAVE ——”, “—— SHARE ——”: over the drawing area's templates
 * (draw-templates.tsx) and the editor's ways to save and share
 * (export-buttons.tsx), the lines the same as the fine tuning's
 * (parameter-panel.tsx).
 */
const RuleHeading = ({ className, ...props }: ComponentProps<"div">) => (
  <div
    className={cn(
      "flex items-center gap-3 text-small font-bold tracking-label text-muted uppercase before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border",
      className
    )}
    {...props}
  />
);

export default RuleHeading;
