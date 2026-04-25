/**
 * Utility Functions
 * ─────────────────
 * Shared helper functions used across the application.
 */

import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

/**
 * Merge Tailwind CSS classes with conflict resolution.
 * Combines clsx for conditional classes with tailwind-merge
 * for deduplication of conflicting Tailwind utilities.
 *
 * @example cn('px-2 py-1', isActive && 'bg-brand-red', 'px-4')
 * // => 'py-1 px-4 bg-brand-red' (px-2 is overridden by px-4)
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}

/**
 * Slugify a string for use in URLs or filenames.
 * Useful for converting assignment names to URL-safe slugs.
 *
 * @example slugify('Bài tập 01: Hello World')
 * // => 'bai-tap-01-hello-world'
 */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // Remove diacritics
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-z0-9\s-]/g, '')   // Remove special chars
    .replace(/\s+/g, '-')            // Spaces to hyphens
    .replace(/-+/g, '-')             // Collapse hyphens
    .replace(/^-|-$/g, '')           // Trim hyphens
}
