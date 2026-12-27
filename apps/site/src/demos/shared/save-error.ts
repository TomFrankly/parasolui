import type { ToasterStore } from '@parasolui/ui/toast'

// #region save-error
/** For persistSource's `onError`: says that changes aren't being saved, and stays until it's closed. */
export const sayUnsaved = (toaster: ToasterStore) => (): void => {
	toaster.show({
		id: 'unsaved',
		status: 'error',
		title: 'Couldn’t save your changes',
		description: 'Keep this tab open. This browser’s storage may be full.',
		duration: Infinity,
	})
}
// #endregion
