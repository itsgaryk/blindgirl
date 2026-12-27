// Keyboard, touch and controllers, put together into the two controllers that the games know.
import menu, { accept, move } from './menu.js';
import { Mode, drawButton } from './prompts.js';

/** XNA's Buttons */
const Button = { UP: 0x1, DOWN: 0x2, LEFT: 0x4, RIGHT: 0x8, START: 0x10, A: 0x1000, B: 0x2000, X: 0x4000, Y: 0x8000 };

/** Leaves a menu or opens it: each screen of the games listens to one of the two. */
const ESCAPE = Button.START | Button.B;

const KEYS = {
	Space: Button.A, Enter: Button.A, NumpadEnter: Button.A,
	KeyX: Button.X, Tab: Button.Y,
	Escape: ESCAPE, Backspace: ESCAPE, KeyP: ESCAPE
};
const MOVES = {
	ArrowUp: [0, 1], KeyW: [0, 1], ArrowDown: [0, -1], KeyS: [0, -1],
	ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0]
};

/** The order of a standard controller in the browser */
const PAD_BUTTONS = [[0, Button.A], [1, Button.B], [2, Button.X], [3, Button.Y], [9, Button.START],
	[12, Button.UP], [13, Button.DOWN], [14, Button.LEFT], [15, Button.RIGHT]];
const PAD_DEAD_ZONE = .24;

/** How to go on from the title, for each mode */
const INTRO = { [Mode.KEYBOARD]: 'Press any key to continue', [Mode.TOUCH]: 'Tap the screen to continue', [Mode.CONTROLLER]: 'Press any button to continue' };

/** How far the finger moves for full speed, in CSS pixels, and how far before the player moves at all */
const STICK_REACH = 60;
const STICK_DEAD_ZONE = .15;

/** With Shift the player walks this fast. Slow steps are quiet. */
const QUIET_WALK = .45;

const held = new Set();
/** Pressed since the last frame, so that a press shorter than a frame counts */
const tapped = new Set();
/** The same for the buttons on the screen: from the pointer or the word that holds them to XNA's button */
const pressed = new Map();
let pulses = 0;

let screen = 'loading';
let stick = null;

const input = {
	mode: matchMedia('(pointer: coarse)').matches ? Mode.TOUCH : Mode.KEYBOARD,
	/** While false, nothing reaches the game. */
	isActive: false,
	onUse() {}
};
export default input;

const stickElement = document.getElementById('stick');
const knob = document.getElementById('knob');

function use(mode) {
	input.onUse();
	if (input.mode === mode) return;
	input.mode = mode;
	updateButtons();
}

/** The selected box is marked only for those who select it with keys or a controller. */
let isNewToKeys = false;

function useKeys(mode) {
	use(mode);
	if (document.body.classList.contains('keys')) return;
	document.body.classList.add('keys');
	isNewToKeys = true;
}

export function usePointer() {
	document.body.classList.remove('keys');
}

// ---- keyboard ----

let ignoreEscapeUntil = 0;

/** Escape also leaves full screen, and should not open the menu then. */
export function ignoreEscape() {
	ignoreEscapeUntil = performance.now() + 300;
	held.delete('Escape');
	tapped.delete('Escape');
}

addEventListener('keydown', e => {
	if (!input.isActive || e.ctrlKey || e.metaKey || e.altKey) return;
	if (e.code === 'Escape' && (document.fullscreenElement || performance.now() < ignoreEscapeUntil)) return;
	if (screen === 'intro' && !e.repeat && !/^(F\d|Shift|Control|Alt|Meta|OS)/.test(e.code)) {
		// any key
		e.preventDefault();
		useKeys(Mode.KEYBOARD);
		pulses |= Button.A;
		return;
	}
	if (!KEYS[e.code] && !MOVES[e.code] && !e.code.startsWith('Shift')) return;
	e.preventDefault();
	if (e.repeat) return;
	useKeys(Mode.KEYBOARD);
	held.add(e.code);
	tapped.add(e.code);
});
addEventListener('keyup', e => held.delete(e.code));
addEventListener('blur', () => { held.clear(); releaseTouches(); });

function readKeyboard() {
	let buttons = 0;
	let x = 0;
	let y = 0;
	const moves = new Set();
	for (const code of new Set([...held, ...tapped])) {
		buttons |= KEYS[code] ?? 0;
		if (MOVES[code]) moves.add(MOVES[code].join());
	}
	tapped.clear();
	for (const move of moves) {
		const [dx, dy] = move.split(',').map(Number);
		x += dx;
		y += dy;
	}
	const isQuiet = screen === 'play' && (held.has('ShiftLeft') || held.has('ShiftRight'));
	const length = Math.hypot(x, y) / (isQuiet ? QUIET_WALK : 1);
	return length ? { buttons, x: x / length, y: y / length } : { buttons, x: 0, y: 0 };
}

// ---- touch ----

const screenButtons = {
	sing: { button: Button.A }, // song.js draws it
	scream: { button: Button.X, symbol: 'scream' },
	swap: { button: Button.Y, symbol: 'swap' }
};
for (const [id, { button, symbol }] of Object.entries(screenButtons)) {
	const element = document.getElementById(id);
	if (symbol) drawButton(element.querySelector('canvas'), symbol);
	element.addEventListener('pointerdown', e => {
		e.preventDefault();
		e.stopPropagation();
		element.setPointerCapture(e.pointerId);
		use(Mode.TOUCH);
		element.classList.add('held');
		pressed.set(e.pointerId, button);
		pulses |= button;
	});
	for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) element.addEventListener(type, e => {
		element.classList.remove('held');
		pressed.delete(e.pointerId);
	});
}

function releaseTouches() {
	pressed.clear();
	for (const id in screenButtons) document.getElementById(id).classList.remove('held');
	endStick();
}

/** The pause button of the page, and Back outside of the levels */
export function escape() {
	// the picture at the end of a game is left with X
	pulses |= screen === 'end' ? Button.X : ESCAPE;
}

/** Opens the pause menu, if a level is played. */
export function pause() {
	if (screen === 'play') pulses |= Button.START;
}

/** The stick appears where the finger comes down. Positions are those of the game, not of a turned page. */
export function startStick(id, x, y) {
	if (stick || screen !== 'play') return;
	stick = { id, x, y, dx: 0, dy: 0 };
	stickElement.style.left = `${x}px`;
	stickElement.style.top = `${y}px`;
	stickElement.hidden = false;
	moveStick(id, x, y);
}

export function moveStick(id, x, y) {
	if (stick?.id !== id) return;
	let dx = (x - stick.x) / STICK_REACH;
	let dy = (y - stick.y) / STICK_REACH;
	const length = Math.hypot(dx, dy);
	if (length > 1) { dx /= length; dy /= length; }
	stick.dx = dx;
	stick.dy = dy;
	knob.style.transform = `translate(${dx * STICK_REACH}px, ${dy * STICK_REACH}px)`;
}

export function endStick(id) {
	if (!stick || (id !== undefined && stick.id !== id)) return;
	stick = null;
	stickElement.hidden = true;
}

export function isStick(id) {
	return stick?.id === id;
}

export function useTouch() {
	use(Mode.TOUCH);
}

export function useMouse() {
	if (input.mode === Mode.TOUCH) use(Mode.KEYBOARD); else input.onUse();
}

// ---- controllers ----

function readPads() {
	const pads = [];
	for (const pad of navigator.getGamepads?.() ?? []) {
		if (!pad?.connected || pad.mapping !== 'standard') continue;
		let buttons = 0;
		for (const [index, button] of PAD_BUTTONS) if (pad.buttons[index]?.pressed) buttons |= button;
		let [x, y] = pad.axes;
		const length = Math.hypot(x, y);
		if (length < PAD_DEAD_ZONE) x = y = 0;
		else {
			const wanted = Math.min(1, (length - PAD_DEAD_ZONE) / (1 - PAD_DEAD_ZONE));
			x *= wanted / length;
			y *= wanted / length;
		}
		pads.push({ buttons, x, y: -y, actuator: pad.vibrationActuator });
	}
	return pads;
}

export function rumble(player, low, high) {
	const actuator = readPads()[player]?.actuator;
	// the game sends a new strength when it changes, so this lasts until then
	if (low || high) actuator?.playEffect?.('dual-rumble', { duration: 5000, strongMagnitude: Math.min(1, low), weakMagnitude: Math.min(1, high) }).catch(() => {});
	else actuator?.reset?.().catch?.(() => {});
}

// ---- together ----

export function setScreen(name, canScream, canSwap) {
	screen = name;
	if (name !== 'play') releaseTouches();
	document.body.dataset.screen = name;
	document.getElementById('scream').hidden = !canScream;
	document.getElementById('swap').hidden = !canSwap;
	updateButtons();
}

function updateButtons() {
	document.body.classList.toggle('touch', input.mode === Mode.TOUCH);
	document.getElementById('intro').textContent = INTRO[input.mode];
}

/** What both players press now. */
export function read() {
	const pads = readPads();
	if (pads.some(pad => pad.buttons || pad.x || pad.y)) useKeys(Mode.CONTROLLER);
	const first = readKeyboard();
	first.buttons |= pulses | (pads[0]?.buttons ?? 0);
	pulses = 0;
	if (screen === 'intro' && pads.some(pad => pad.buttons)) first.buttons |= Button.A;
	for (const button of pressed.values()) first.buttons |= button;
	if (pads[0]) { first.x += pads[0].x; first.y += pads[0].y; }
	if (stick && Math.hypot(stick.dx, stick.dy) > STICK_DEAD_ZONE) { first.x += stick.dx; first.y -= stick.dy; }
	steer(first);
	return [first, pads[1]];
}

/** What was pressed the last time, to notice what is new */
let before = 0;

/**
 * The boxes of a menu lie beside each other too, which the games don't know: their menus are lists. So the page
 * moves the selection. The options are a list, where left and right change the value.
 */
function steer(pad) {
	const now = pad.buttons | (pad.y > .5 ? Button.UP : 0) | (pad.y < -.5 ? Button.DOWN : 0) | (pad.x < -.5 ? Button.LEFT : 0) | (pad.x > .5 ? Button.RIGHT : 0);
	const fresh = now & ~before;
	before = now;
	const wasNew = isNewToKeys;
	isNewToKeys = false;
	if (!menu.kind) return;
	const ways = Button.UP | Button.DOWN | Button.LEFT | Button.RIGHT;
	// the first press only shows where the selection is
	if (menu.kind !== 'options' || (wasNew && fresh & ways)) {
		pad.buttons &= ~ways;
		pad.x = pad.y = 0;
	}
	if (menu.kind === 'options') return;
	if (!wasNew) {
		if (fresh & Button.UP) move(0, -1);
		else if (fresh & Button.DOWN) move(0, 1);
		else if (fresh & Button.LEFT) move(-1, 0);
		else if (fresh & Button.RIGHT) move(1, 0);
	}
	if (menu.kind === 'question') {
		if (fresh & Button.A && !wasNew) accept();
		pad.buttons &= ~Button.A;
	}
}
