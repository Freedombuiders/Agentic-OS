// Thành phần dùng chung của CRM (khách, công ty, hoạt động, việc). Các màn khác import từ '../../shared'.
export { LifecycleBadge, LifecycleSelect, OptionSelect, ComboInput, OwnerPicker, TagsInput, MoneyInput, CustomFieldsForm, FormField } from './fields'
export { ContactPicker, CompanyPicker } from './pickers'
export { ActivityTimeline, type ActivityTimelineProps } from './activity-timeline'
export { TaskList } from './task-list'
export { DealList, ContractList, QuickDealForm } from './linked'
export { ContactCreateDialog } from './contact-dialog'
export { toLocalInput, fromLocalInput, LIFECYCLE_TONE } from './util'
