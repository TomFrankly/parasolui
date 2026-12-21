<!-- Data views in the main area. How a row opens is each view's own setting: these three each start with a different one. -->
<script lang="ts">
	import { ViewHost, persistedViews } from '@parasolui/views'
	import { makeView } from '@parasolui/views/core'
	import Shell from './Shell.svelte'
	import { inFolder, source } from './notes'

	let page = $state('all')
	// #region views
	const views = persistedViews('notebook:views', () => source.fields, () => [
		makeView(source.fields, { name: 'Table', openIn: 'side' }),
		makeView(source.fields, { name: 'Gallery', kind: 'gallery', openIn: 'center' }),
		makeView(source.fields, { name: 'List', kind: 'list', openIn: 'page' }),
	])
	// #endregion
	// The sidebar's folder: the rows the view starts from, under the person's own filters.
	$effect(() => {
		views.view.scope = inFolder(page)
	})
</script>

<Shell bind:page>
	<!-- #region host -->
	<ViewHost {source} view={views.view} {views} pageWidth={{ default: 520, min: 360, max: 900 }} paneId="notebook-peek" />
	<!-- #endregion -->
</Shell>
