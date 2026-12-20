<script lang="ts">
	import ArtisticGenerator from '$lib/elements/artistic-generator.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Free Artistic & Animated QR Code Generator | QR Gen Me</title>
</svelte:head>
<ArtisticGenerator winterHoliday={data.winterHoliday} />
