// The menus of the games as boxes. The game runs them (Platform/WebMenu.cs) and says what they show.
import { frame } from './boxes.js';

const element = document.getElementById('menu');
const heading = element.querySelector('h2');
const message = element.querySelector('p');
const list = element.querySelector('div');

/** The note beside the selected line, which shows without its colour too */
const NOTE = '<svg class="note" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 17V5l9-2v12"/><ellipse cx="6.6" cy="17.4" rx="2.7" ry="2" transform="rotate(-20 6.6 17.4)"/><ellipse cx="15.6" cy="15.4" rx="2.7" ry="2" transform="rotate(-20 15.6 15.4)"/></svg>';

const menu = {
	kind: '',
	/** What the program of the game offers for the menus */
	game: null
};
export default menu;

let lines = [];
let selected = 0;
let shape = '';

function box(text, onPress) {
	const button = document.createElement('button');
	button.type = 'button';
	button.classList.toggle('long', text.length > 16);
	button.tabIndex = -1; // the game has its own selection
	button.append(Object.assign(document.createElement('span'), { textContent: text }));
	frame(button);
	button.addEventListener('mousedown', e => e.preventDefault());
	button.addEventListener('click', onPress);
	return button;
}

function line(text, index) {
	if (menu.kind !== 'options') {
		const button = box(text, () => menu.game.Choose(index, 0));
		button.insertAdjacentHTML('beforeend', NOTE);
		return button;
	}
	const [name, , hasSteps] = text.split('\t');
	const row = document.createElement('div');
	row.className = 'option';
	row.innerHTML = NOTE;
	row.append(Object.assign(document.createElement('span'), { textContent: name }));
	if (hasSteps) {
		const less = box('', () => menu.game.Choose(index, -1));
		const more = box('', () => menu.game.Choose(index, 1));
		less.ariaLabel = `${name}: less`;
		more.ariaLabel = `${name}: more`;
		less.insertAdjacentHTML('beforeend', '<svg class="sign" viewBox="0 0 24 24"><path d="M4 12h16"/></svg>');
		more.insertAdjacentHTML('beforeend', '<svg class="sign" viewBox="0 0 24 24"><path d="M4 12h16M12 4v16"/></svg>');
		const value = document.createElement('output');
		row.append(less, value, more);
	} else {
		const button = box('', () => menu.game.Choose(index, 0));
		button.querySelector('span').className = 'value';
		row.append(button);
	}
	return row;
}

function mark() {
	lines.forEach((item, i) => item.classList.toggle('selected', i === selected));
}

export function showMenu(kind, title, text, texts, index) {
	menu.kind = kind;
	element.hidden = !kind;
	element.dataset.kind = kind;
	heading.textContent = title;
	message.textContent = text;
	message.hidden = !text;
	// the values change while a finger is on a box, which has to stay then
	const names = texts.map(item => item.split('\t')[0]);
	const wanted = [kind, title, ...names].join('\n');
	if (shape !== wanted) {
		shape = wanted;
		lines = texts.map(line);
		list.replaceChildren(...lines);
		list.classList.toggle('odd', lines.length % 2 === 1);
		// "no" is the safe answer
		selected = kind === 'question' ? lines.length - 1 : index;
	} else if (kind !== 'question') selected = index;
	if (kind === 'options') texts.forEach((item, i) => { lines[i].querySelector('output, .value').textContent = item.split('\t')[1]; });
	mark();
}

/** Moves the selection to the next box in a direction, wherever the boxes are at this size of screen. */
export function move(dx, dy) {
	const place = item => {
		const { offsetLeft: x, offsetTop: y, offsetWidth: width, offsetHeight: height } = item;
		return [x + width / 2, y + height / 2];
	};
	const [x, y] = place(lines[selected]);
	let best = -1;
	let shortest = Infinity;
	lines.forEach((item, i) => {
		const [toX, toY] = place(item);
		const ahead = (toX - x) * dx + (toY - y) * dy;
		const aside = Math.abs((toX - x) * dy) + Math.abs((toY - y) * dx);
		// the first of two that are as near, such as the pair under a wide box
		if (ahead > 4 && (!dx || aside < 4) && ahead + aside * .5 < shortest - 4) {
			shortest = ahead + aside * .5;
			best = i;
		}
	});
	if (best < 0) return;
	if (menu.kind === 'question') {
		selected = best;
		mark();
	} else menu.game.Select(best);
}

/** The accepting button, for a question. The game itself has one button for each answer. */
export function accept() {
	menu.game.Choose(selected, 0);
}
