<script lang="ts">
	import type { LayoutProps } from './$types';

	let { children, data }: LayoutProps = $props();
</script>

<div class="min-h-screen bg-gray-50" class:winter-backdrop={data.winterHoliday}>
	{@render children()}
</div>
