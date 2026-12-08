<!-- Badge: counts and plain labels in each variant; one with an onclick, which makes it a button. -->
<script lang="ts">
	import { Badge } from '@parasolui/ui/badge'

	let unread = $state(12)
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap items-center gap-2">
		<Badge>New</Badge>
		<Badge variant="secondary">Beta</Badge>
		<Badge variant="outline">v2.4</Badge>
		<Badge variant="destructive">3 errors</Badge>
		<Badge variant="ghost">Ghost</Badge>
		<Badge variant="link">Link</Badge>
	</div>
	<div class="flex items-center gap-2 text-(length:--parasol-type-body)">
		Inbox
		<Badge variant="secondary" aria-label="Mark one as read, {unread} unread" onclick={() => (unread = unread > 0 ? unread - 1 : 12)}>{unread}</Badge>
	</div>
	<p class="m-0 text-(length:--parasol-type-label) text-muted-foreground">The six variants. The Inbox count has an onclick, so it is a button: press it to mark one as read.</p>
</div>
