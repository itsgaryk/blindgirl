// Hand-drawn frames, like the staves in the games: two uneven strokes along each side.

/** The same frame gets the same strokes each time. */
function random(seed) {
	let value = seed * 7919 % 2147483647 || 1;
	return () => (value = value * 16807 % 2147483647) / 2147483647;
}

/** A rectangle at a distance from the edges, as the path of an SVG. */
function path(width, height, inset, step, next) {
	const shake = amount => (next() - .5) * 2 * amount;
	const far = [width - inset, height - inset];
	// one corner is off, more than the others
	const corners = [[inset + shake(step * .25), inset], [far[0], inset + shake(step * .12)], far, [inset, far[1] + shake(step * .12)]];
	let d = '';
	corners.forEach((from, i) => {
		const to = corners[(i + 1) % 4];
		const parts = Math.max(1, Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / step));
		for (let part = i ? 1 : 0; part <= parts; part++) {
			const [x, y] = [0, 1].map(axis => from[axis] + (to[axis] - from[axis]) * part / parts + shake(step * .05));
			d += `${d ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
		}
	});
	return `${d}Z`;
}

let count = 0;
const seeds = new WeakMap();
const sizes = new ResizeObserver(entries => {
	for (const { target } of entries) draw(target);
});

function draw(element) {
	const { offsetWidth: width, offsetHeight: height } = element;
	if (!width || !height) return;
	const unit = parseFloat(getComputedStyle(element).getPropertyValue('font-size')) / 23;
	const next = random(seeds.get(element));
	const [thick, thin, inner] = element.querySelector('.frame').children;
	const svg = thick.parentNode;
	svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
	thick.setAttribute('d', path(width, height, 2 * unit, 16 * unit, next));
	thin.setAttribute('d', path(width, height, 2 * unit, 16 * unit, next));
	inner.setAttribute('d', path(width, height, 9 * unit, 16 * unit, next));
}

/** Draws a frame around an element and keeps it as large as the element. The third path is for the selection. */
export function frame(element) {
	seeds.set(element, ++count);
	element.insertAdjacentHTML('afterbegin', '<svg class="frame" aria-hidden="true"><path/><path/><path/></svg>');
	sizes.observe(element);
}
