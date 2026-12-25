// Pictures of the buttons, for the game's own screens and for the buttons on a touch screen.
// White lines on black like the games' drawings, with their colours: singing is green, screaming is blue.

const GREEN = '#3f4';
const BLUE = '#48f';
const YELLOW = '#fd3';
const WHITE = '#fff';

/** The numbers of ControlMode in WebPage.cs */
export const Mode = { KEYBOARD: 0, TOUCH: 1, CONTROLLER: 2 };

/** For each of the game's pictures: the key, the symbol for touch, and the place on a controller. */
const PROMPTS = {
	xbox_button_a: { key: 'Space', symbol: 'accept', place: 'bottom' },
	xbox_button_b: { key: 'Esc', symbol: 'back', place: 'right' },
	xbox_button_x: { key: 'X', symbol: 'scream', place: 'left' },
	xbox_button_y: { key: 'Tab', symbol: 'swap', place: 'top' },
	xbox_start: { key: 'Esc', symbol: 'pause', place: 'menu' },
	sing: { key: 'Space', symbol: 'note', place: 'bottom' },
	yes: { key: 'Enter', symbol: 'accept', place: 'bottom' },
	no: { key: 'Esc', symbol: 'back', place: 'right' }
};

/** All symbols are drawn in a square from -1 to 1. */
const symbols = {
	note(c) {
		c.strokeStyle = c.fillStyle = GREEN;
		line(c, [-.22, .42], [-.22, -.5], [.42, -.62], [.42, .28]);
		for (const [x, y] of [[-.38, .42], [.26, .28]]) {
			c.beginPath();
			c.ellipse(x, y, .19, .14, -.4, 0, 7);
			c.fill();
		}
	},
	accept(c) {
		c.strokeStyle = GREEN;
		line(c, [-.42, .04], [-.12, .36], [.46, -.34]);
	},
	scream(c) {
		c.strokeStyle = BLUE;
		c.beginPath();
		c.ellipse(0, .02, .2, .3, 0, 0, 7);
		c.stroke();
		for (const side of [0, Math.PI]) for (const radius of [.44, .64]) {
			c.beginPath();
			c.arc(0, 0, radius, side - .55, side + .55);
			c.stroke();
		}
	},
	swap(c) {
		c.strokeStyle = YELLOW;
		line(c, [-.5, -.2], [.46, -.2], [.2, -.46]);
		line(c, [.5, .2], [-.46, .2], [-.2, .46]);
	},
	back(c) {
		c.strokeStyle = WHITE;
		line(c, [.12, -.44], [-.32, 0], [.12, .44]);
		line(c, [-.32, 0], [.5, 0]);
	},
	pause(c) {
		c.strokeStyle = WHITE;
		line(c, [-.2, -.36], [-.2, .36]);
		line(c, [.2, -.36], [.2, .36]);
	}
};

function line(c, ...points) {
	c.beginPath();
	for (const [x, y] of points) c.lineTo(x, y);
	c.stroke();
}

function disc(c, x, y, radius, isFilled) {
	c.beginPath();
	c.arc(x, y, radius, 0, 7);
	c[isFilled ? 'fill' : 'stroke']();
}

function prepare(c, size) {
	c.setTransform(size / 2, 0, 0, size / 2, size / 2, size / 2);
	c.clearRect(-1, -1, 2, 2);
	c.lineCap = c.lineJoin = 'round';
	c.lineWidth = .09;
	c.fillStyle = '#000';
	c.strokeStyle = WHITE;
}

/** One of the symbols in a circle, on a canvas of the page. */
export function drawButton(canvas, symbol) {
	const c = canvas.getContext('2d');
	prepare(c, canvas.width);
	symbols[symbol](c);
}

function drawKey(c, label, isPressed) {
	const width = label.length > 1 ? .94 : .66;
	const top = -.56;
	c.beginPath();
	c.roundRect(-width, top, width * 2, 1.12, .2);
	c.fill();
	c.stroke();
	if (!isPressed) line(c, [-width + .2, .72], [width - .2, .72]);
	c.fillStyle = isPressed ? GREEN : WHITE;
	c.textAlign = 'center';
	c.textBaseline = 'middle';
	c.font = `600 ${label.length > 1 ? .56 : .84}px system-ui, sans-serif`;
	c.fillText(label, 0, .03, width * 2 - .24);
}

/** The four buttons under the right thumb, with the one that is meant. That fits every make of controller. */
function drawController(c, place, isPressed) {
	if (place === 'menu') {
		disc(c, 0, 0, .7, true);
		disc(c, 0, 0, .7);
		for (const y of [-.26, 0, .26]) line(c, [-.3, y], [.3, y]);
		return;
	}
	for (const [name, x, y] of [['top', 0, -.56], ['left', -.56, 0], ['right', .56, 0], ['bottom', 0, .56]]) {
		c.fillStyle = name !== place ? '#000' : isPressed ? GREEN : WHITE;
		c.strokeStyle = name === place ? c.fillStyle : '#999';
		disc(c, x, y, .3, true);
		disc(c, x, y, .3);
	}
}

/** What moves the player. The game shifts the "top" picture with the stick. */
function drawStick(c, isTop, mode) {
	if (mode !== Mode.KEYBOARD) {
		if (isTop) {
			c.fillStyle = mode === Mode.TOUCH ? WHITE : '#000';
			disc(c, 0, 0, .42, true);
			disc(c, 0, 0, .42);
		} else {
			disc(c, 0, 0, .86, true);
			disc(c, 0, 0, .86);
		}
		return;
	}
	if (isTop) return;
	c.lineWidth = .07;
	for (const [x, y, angle] of [[0, -.4, 0], [-.62, .24, -Math.PI / 2], [0, .24, Math.PI], [.62, .24, Math.PI / 2]]) {
		c.beginPath();
		c.roundRect(x - .28, y - .28, .56, .56, .1);
		c.fill();
		c.stroke();
		c.save();
		c.translate(x, y);
		c.rotate(angle);
		line(c, [-.1, .06], [0, -.08], [.1, .06]);
		c.restore();
	}
}

const scratch = document.createElement('canvas').getContext('2d', { willReadFrequently: true });

/** The pixels of one of the game's pictures. The games know them by the names of Xbox buttons. */
export function draw(name, mode, size) {
	scratch.canvas.width = scratch.canvas.height = size;
	prepare(scratch, size);
	const isPressed = name.endsWith('_pressed');
	const prompt = PROMPTS[isPressed ? name.slice(0, -'_pressed'.length) : name];
	if (name.startsWith('xbox_stick')) drawStick(scratch, name.endsWith('_top'), mode);
	else if (!prompt) console.warn('no picture for', name);
	else if (mode === Mode.KEYBOARD) drawKey(scratch, prompt.key, isPressed);
	else if (mode === Mode.CONTROLLER) drawController(scratch, prompt.place, isPressed);
	else {
		if (isPressed) scratch.fillStyle = '#444';
		disc(scratch, 0, 0, .9, true);
		disc(scratch, 0, 0, .9);
		symbols[prompt.symbol](scratch);
	}
	return new Uint8Array(scratch.getImageData(0, 0, size, size).data.buffer);
}
