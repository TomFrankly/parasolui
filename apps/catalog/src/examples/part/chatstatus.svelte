<!-- ChatStatus: the working line. Sparkles for a model (rule 11), no icon for a person typing. The dots stand still under reduced motion. -->
<script lang="ts">
	import { ChatStatus } from '@parasolui/ui/chat'
</script>

<div class="flex flex-col gap-2">
	<ChatStatus label="Thinking" />
	<ChatStatus label="Reading the page" />
	<ChatStatus
		label="Ana is typing"
		icon={null} />
</div>
