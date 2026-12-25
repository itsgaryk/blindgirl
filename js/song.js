// The sing button, drawn like the circle in the corner of the originals: the notes of the song on a stave that
// runs around the button. Those found so far are green, the others faded, and what has been sung gets darker.

/** The 22 notes as in the originals: the degrees clockwise from the top, and the line or gap of the stave, from the lowest line */
const NOTES = [
	[8, -.5], [25, -.2], [44, 1.4], [60, 1], [76, -.1], [92, -.6], [111, 0], [126, 1.1], [142, .5], [157, -.3], [174, .2],
	[187, -1.1], [205, .2], [221, 1.6], [237, 1.1], [251, 0], [266, -1.1], [285, 0], [302, 1], [318, .4], [335, -.6], [352, -.1]
];
const STEP = 360 / NOTES.length;
const RADIUS = 68;
const CENTRE = 30;
const GAP = 6.2;
const LOWEST = RADIUS - 4 * GAP;
const lines = [0, 1, 2, 3, 4].map(i => LOWEST + i * GAP);

const element = document.getElementById('sing');

const at = (degrees, radius) => {
	const angle = degrees * Math.PI / 180;
	return `${(Math.sin(angle) * radius).toFixed(2)} ${(-Math.cos(angle) * radius).toFixed(2)}`;
};
/** An arc clockwise from the top. A whole circle has no end to draw to, so it stops just before. */
const arc = (radius, degrees) => {
	const end = Math.min(degrees, 359.9);
	return `M${at(0, radius)}A${radius} ${radius} 0 ${end > 180 ? 1 : 0} 1 ${at(end, radius)}`;
};
const slice = (radius, degrees) => degrees ? `${arc(radius, degrees)}L0 0Z` : '';

function head([degrees, line]) {
	const radius = Math.max(CENTRE + 5.2, LOWEST + line * GAP);
	return `<ellipse rx="4.6" ry="3.4" transform="translate(${at(degrees, radius)}) rotate(${degrees - 22})"/>`;
}

function stem([degrees, line]) {
	const radius = Math.max(CENTRE + 5.2, LOWEST + line * GAP);
	return `M${at(degrees + 4.5, radius)}L${at(degrees + 4.5, Math.min(RADIUS, radius + GAP * 2.6))}`;
}

const bars = (from, to) => {
	let path = '';
	for (let i = from; i < to; i++) path += `M${at(i * STEP, LOWEST)}L${at(i * STEP, RADIUS)}`;
	return path;
};

let shade = null;
let drawn = -1;

function draw(count) {
	drawn = count;
	const end = count * STEP;
	const found = NOTES.slice(0, count);
	element.innerHTML = `<svg viewBox="-70 -70 140 140" aria-hidden="true">
		<g class="missing">${lines.map(radius => `<circle r="${radius}"/>`).join('')}<path d="${bars(0, NOTES.length)}"/>${NOTES.slice(count).map(head).join('')}</g>
		${count ? `<g class="found"><path class="area" d="${count < NOTES.length ? slice(RADIUS, end) : ''}"/><path class="stave" d="${lines.map(radius => arc(radius, end)).join('')}"/><path class="bars" d="${bars(0, count < NOTES.length ? count + 1 : count)}"/><path class="stems" d="${found.map(stem).join('')}"/>${found.map(head).join('')}</g>` : ''}
		<path class="shade"/>
		<circle class="centre" r="${CENTRE}"/>
		<g class="symbol" transform="scale(26)"><path d="M-.22 .42V-.5L.42 -.62V.28"/><ellipse rx=".19" ry=".14" transform="translate(-.38 .42) rotate(-23)"/><ellipse rx=".19" ry=".14" transform="translate(.26 .28) rotate(-23)"/></g>
	</svg>`;
	shade = element.querySelector('.shade');
}

/** How many notes there are to sing, how much of the song is over, from 0 to 1, and whether singing is possible. */
export function showSong(count, progress, canSing) {
	if (drawn !== count) draw(count);
	shade.setAttribute('d', slice(RADIUS + 1, progress * 360));
	element.classList.toggle('mute', !canSing);
}

draw(0);
