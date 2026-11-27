<script lang="ts">
	import Workspace from '$lib/elements/workspace.svelte';
	import type { LayoutProps } from './$types';

	let { children, data }: LayoutProps = $props();
</script>

{#if data.user}
	<Workspace user={data.user}>
		{@render children()}
	</Workspace>
{/if}
