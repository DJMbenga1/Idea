import type { Company } from './campaign'

export function post(c: Company, text: string, amount: number) {
  c.funds += amount
  c.ledger.unshift({ text, amount, day: c.day })
}
