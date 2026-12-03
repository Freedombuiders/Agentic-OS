// Registry of Agentic OS blueprints. Founder (live) first, then Vietnam, then the global ones copied from the reference shorts.
import type { OsTemplate } from '../os-template'
import { FOUNDER } from '../architecture-data'
import { VN_1 } from './vn-1'
import { VN_2 } from './vn-2'
import { GLOBAL_1 } from './global-1'
import { GLOBAL_2 } from './global-2'
import { GLOBAL_3 } from './global-3'

export const OS_TEMPLATES: OsTemplate[] = [FOUNDER, ...VN_1, ...VN_2, ...GLOBAL_1, ...GLOBAL_2, ...GLOBAL_3]
export const findTemplate = (id: string | undefined) => OS_TEMPLATES.find((t) => t.id === id)
