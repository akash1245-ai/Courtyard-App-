import clsx from "clsx";
import { type ButtonHTMLAttributes, forwardRef, type ReactNode } from "react";
import styles from "./IconButton.module.css";

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Accessible name — required since the button is icon-only. */
  "aria-label": string;
  variant?: "ghost" | "outlined" | "danger";
  children: ReactNode;
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { variant = "ghost", className, children, ...rest },
  ref,
) {
  return (
    <button ref={ref} className={clsx(styles.iconButton, styles[variant], className)} {...rest}>
      {children}
    </button>
  );
});
