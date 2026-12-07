import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Joins class names (clsx: strings, arrays, { cls: condition }) and resolves Tailwind conflicts
 * (twMerge: "px-4 px-2" -> "px-2"), so a component's defaults can be overridden by className.
 */
export const cn = (...inputs) => twMerge(clsx(inputs));
