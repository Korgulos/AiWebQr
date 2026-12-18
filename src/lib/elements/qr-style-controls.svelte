<script lang="ts">
	import {
		bodyShapes,
		bodyPolygon,
		eyeFrameShapes,
		cornerShapePath,
		eyeShapes,
		patternedBodyPath,
		type BodyShape,
		type EyeShape
	} from '$lib/qr-design';
	import EyeColorControl from './eye-color-control.svelte';
	import EyeShapePreview from './eye-shape-preview.svelte';

	let {
		mainColor = $bindable(),
		backgroundColor = $bindable(),
		gradientColor1 = $bindable(),
		gradientColor2 = $bindable(),
		eyeFrameColor = $bindable(),
		eyeBallColor = $bindable(),
		eyeFrameEndColor = $bindable(),
		eyeBallEndColor = $bindable(),
		transparent = $bindable(),
		useGradient = $bindable(),
		customEyes = $bindable(),
		gradientRotation = $bindable(),
		eyeFrameRotation = $bindable(),
		eyeBallRotation = $bindable(),
		gradientType = $bindable(),
		eyeFrameMode = $bindable(),
		eyeBallMode = $bindable(),
		bodyStyle = $bindable(),
		frameStyle = $bindable(),
		ballStyle = $bindable(),
		lowContrast
	}: {
		mainColor: string;
		backgroundColor: string;
		gradientColor1: string;
		gradientColor2: string;
		eyeFrameColor: string;
		eyeBallColor: string;
		eyeFrameEndColor: string;
		eyeBallEndColor: string;
		transparent: boolean;
		useGradient: boolean;
		customEyes: boolean;
		gradientRotation: number;
		eyeFrameRotation: number;
		eyeBallRotation: number;
		gradientType: 'linear' | 'radial';
		eyeFrameMode: 'solid' | 'linear' | 'radial';
		eyeBallMode: 'solid' | 'linear' | 'radial';
		bodyStyle: BodyShape;
		frameStyle: (typeof eyeFrameShapes)[number];
		ballStyle: EyeShape;
		lowContrast: boolean;
	} = $props();
</script>

<div class="flex flex-wrap gap-4 text-sm">
	<label class="flex items-center gap-2"
		><input
			type="radio"
			name="qr-color-mode"
			checked={!useGradient}
			onchange={() => (useGradient = false)}
		/>Single color</label
	><label class="flex items-center gap-2"
		><input
			type="radio"
			name="qr-color-mode"
			checked={useGradient}
			onchange={() => (useGradient = true)}
		/>Color gradient</label
	>
</div>
<div class="grid grid-cols-2 gap-4">
	{#if useGradient}
		<label class="color-field"
			>Start color<input type="color" bind:value={gradientColor1} /><span>{gradientColor1}</span
			></label
		>
		<label class="color-field"
			>End color<input type="color" bind:value={gradientColor2} /><span>{gradientColor2}</span
			></label
		>
	{:else}
		<label class="color-field"
			>Foreground<input type="color" bind:value={mainColor} /><span>{mainColor}</span></label
		>
	{/if}
	<label class="color-field"
		>Background<input type="color" bind:value={backgroundColor} disabled={transparent} /><span
			>{transparent ? 'Transparent' : backgroundColor}</span
		></label
	>
</div>
{#if useGradient}<div class="grid grid-cols-2 gap-4">
		<label class="field-label"
			>Gradient type<select bind:value={gradientType} class="mt-2 w-full"
				><option value="linear">Linear</option><option value="radial">Radial</option></select
			></label
		><label class="field-label"
			>Rotation · {gradientRotation}°<input
				type="range"
				min="0"
				max="360"
				bind:value={gradientRotation}
				class="mt-4 w-full"
			/></label
		>
	</div>{/if}
<label class="flex items-center gap-2 text-sm text-slate-700"
	><input type="checkbox" bind:checked={transparent} />Transparent background</label
>
{#if lowContrast}<p
		role="status"
		class="rounded-lg bg-amber-50 p-3 text-sm leading-6 text-amber-900"
	>
		Low contrast can make your QR code harder to scan. Use darker foreground colors and a lighter
		background.
	</p>{/if}
<div class="space-y-5 border-t border-slate-200 pt-5">
	<div>
		<p class="field-label mb-3">Body shape</p>
		<div class="flex flex-wrap gap-2">
			{#each bodyShapes as shape}<button
					type="button"
					class="shape-choice"
					class:chosen={bodyStyle === shape}
					aria-label={`Body: ${shape}`}
					aria-pressed={bodyStyle === shape}
					onclick={() => (bodyStyle = shape)}
					><svg viewBox="0 0 36 36" class="size-9" aria-hidden="true">
						{#each [0, 1, 2] as row}{#each [0, 1, 2] as col}
								{#if shape === 'alternating-lines' || shape === 'square-dot-mosaic'}
									<path
										d={patternedBodyPath(shape, 3 + col * 11, 3 + row * 11, 8, row, col)}
										fill="currentColor"
									/>
								{:else if shape === 'diamond' || shape === 'star' || shape === 'cross'}
									<polygon
										points={bodyPolygon(shape, 3 + col * 11, 3 + row * 11, 8, 8)}
										fill="currentColor"
									/>
								{:else if shape === 'chamfered'}
									<path
										d={cornerShapePath(3 + col * 11, 3 + row * 11, 8, 1.76)}
										fill="currentColor"
									/>
								{:else if shape === 'small-dots'}
									<circle cx={7 + col * 11} cy={7 + row * 11} r="3" fill="currentColor" />
								{:else}
									<rect
										x={3 + col * 11}
										y={3 + row * 11 + (shape === 'pill-dots' ? 1 : 0)}
										width={shape === 'vertical-bars' ? 5 : 8}
										height={shape === 'horizontal-bars' ? 5 : shape === 'pill-dots' ? 6 : 8}
										rx={shape === 'square' || shape.includes('bars')
											? 0
											: shape === 'dots' || shape === 'extra-rounded' || shape === 'pill-dots'
												? 4
												: shape === 'rounded' || shape === 'rounded-tiles'
													? 2
													: (row + col) % 2
														? 0
														: 4}
										fill="currentColor"
									/>
								{/if}
							{/each}{/each}</svg
					><span>{shape.replaceAll('-', ' ')}</span></button
				>{/each}
		</div>
	</div>
	<div>
		<p class="field-label mb-3">Eye frame shape</p>
		<div class="flex flex-wrap gap-2">
			{#each eyeFrameShapes as shape}<button
					type="button"
					class="shape-choice"
					class:chosen={frameStyle === shape}
					aria-label={`Eye frame: ${shape}`}
					aria-pressed={frameStyle === shape}
					onclick={() => (frameStyle = shape)}
					><EyeShapePreview {shape} ring={true} /><span>{shape.replaceAll('-', ' ')}</span></button
				>{/each}
		</div>
	</div>
	<div>
		<p class="field-label mb-3">Eye center shape</p>
		<div class="flex flex-wrap gap-2">
			{#each eyeShapes as shape}<button
					type="button"
					class="shape-choice"
					class:chosen={ballStyle === shape}
					aria-label={`Eye center: ${shape}`}
					aria-pressed={ballStyle === shape}
					onclick={() => (ballStyle = shape)}
					><EyeShapePreview {shape} /><span>{shape.replaceAll('-', ' ')}</span></button
				>{/each}
		</div>
	</div>
	<label class="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200"
		><input type="checkbox" bind:checked={customEyes} />Custom Eye Color</label
	>
	{#if customEyes}
		<div class="grid gap-4 sm:grid-cols-2">
			<EyeColorControl
				label="Eye frame"
				bind:mode={eyeFrameMode}
				bind:color={eyeFrameColor}
				bind:endColor={eyeFrameEndColor}
				bind:rotation={eyeFrameRotation}
			/>
			<EyeColorControl
				label="Eye center"
				bind:mode={eyeBallMode}
				bind:color={eyeBallColor}
				bind:endColor={eyeBallEndColor}
				bind:rotation={eyeBallRotation}
			/>
		</div>
	{/if}
	<p class="text-xs text-slate-500 dark:text-slate-400">
		When disabled, eyes follow the foreground color or gradient.
	</p>
</div>

<style>
	.field-label {
		font-size: 0.875rem;
		font-weight: 500;
		color: #334155;
	}
	.color-field {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
		font-size: 0.8rem;
		color: #475569;
	}
	.color-field input {
		width: 3rem;
		height: 2.5rem;
		padding: 0.15rem;
		border: 1px solid #e2e8f0;
		border-radius: 0.5rem;
		cursor: pointer;
	}
	.color-field span {
		font-family: ui-monospace, monospace;
		font-size: 0.75rem;
	}
	.shape-choice {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.4rem;
		min-width: 4.5rem;
		border: 2px solid #e2e8f0;
		border-radius: 0.65rem;
		padding: 0.65rem;
		color: #475569;
	}
	.shape-choice:hover,
	.shape-choice.chosen {
		border-color: #6366f1;
		background: #eef2ff;
		color: #4338ca;
	}
	.shape-choice span {
		font-size: 0.6rem;
		text-transform: capitalize;
	}
	@media (prefers-color-scheme: dark) {
		.field-label,
		.color-field,
		.shape-choice {
			color: #cbd5e1;
		}
		.color-field input,
		.shape-choice {
			border-color: #475569;
		}
		.shape-choice:hover,
		.shape-choice.chosen {
			background: #252e52;
			color: #c7d2fe;
		}
	}
</style>
