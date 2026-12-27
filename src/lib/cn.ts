import { twMerge } from 'tailwind-merge'

/** 合并 Tailwind 类名：后面的类覆盖前面冲突的类 */
export function cn(...inputs: Array<string | false | null | undefined>): string {
  return twMerge(inputs.filter(Boolean).join(' '))
}
