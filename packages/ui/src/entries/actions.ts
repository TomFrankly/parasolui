/**
 * `@parasolui/ui/actions`: the action registry (every command with its label, shortcuts and when it
 * applies) and reading a key press as a shortcut to bind.
 */
export { ActionRegistry, ACTIVATES, ARROW_OWNERS, bindingKeys, focusKeeps, formatKey, hostPlatform, inField, isAltGr, keySearchText, keyWords, labelOf, matchesKey, normalBinding, OVERLAY, TEXT_FIELD } from '../actions'
export type { Action, Context, Item, KeyEventLike, KeyOverrides, KeySource, Page, Platform, Preview, PreviewMore, RegistryOptions } from '../actions'
export { keyWarning, recordedKey, recordKey, RESERVED_KEYS, reservedReason, WARN_KEYS } from '../shortcut-record'
export type { Recorded, RecordOptions, ReservedKey } from '../shortcut-record'
