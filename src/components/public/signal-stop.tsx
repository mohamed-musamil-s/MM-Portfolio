import { Fragment, type ReactNode } from "react";

/**
 * A trailing full stop becomes the signal-orange accent (presentation only;
 * the text itself is unchanged for screen readers and copy-paste).
 *
 * The result is usually one item in a `lines` array (InkReveal), so the
 * fragment carries a key; without it React warns about a keyless list child.
 */
export const withSignalStop = (line: string): ReactNode =>
  line.endsWith(".") ? (
    <Fragment key={line}>
      {line.slice(0, -1)}
      <span className="text-signal">.</span>
    </Fragment>
  ) : (
    line
  );
