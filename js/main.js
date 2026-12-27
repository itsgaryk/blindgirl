// The page around the games: choosing one, loading and starting it, the frame loop, mouse and touch, full screen.
import * as art from './art.js';
import * as audio from './audio.js';
import * as consent from './consent.js';
import * as files from './files.js';
import * as saves from './saves.js';
import { frame } from './boxes.js';
import menu, { showMenu } from './menu.js';
import { draw } from './prompts.js';
import { showSong } from './song.js';
import input, { endStick, escape, ignoreEscape, isStick, moveStick, pause, read, rumble, setScreen, startStick, useMouse, usePointer, useTouch } from './input.js';

const root = document.documentElement;
const { body } = document;
const canvas = document.getElementById('canvas');
const loading = document.getElementById('loading');
const message = document.getElementById('message');
const bar = document.getElementById('bar');
const cancel = document.getElementById('cancel');
const back = document.getElementById('back');
const fullscreen = document.getElementById('fullscreen');
/** index.html, around this page. It stays when this page loads again, so it is what fills the screen. */
const outer = window.parent;
const parameters = new URLSearchParams(location.search);

/** The games draw 1280x720, scaled up to the canvas. */
const WIDTH = 1280;
const HEIGHT = 720;
const FRAME = 1000 / 60;

const isPhone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600;

/** One program holds both games, each in an assembly of its own. */
const PROGRAMS = { 1: 'BlindGiRl', 2: 'BlindGiRl2' };

/** What the program of the game offers (Program.cs) */
let game = null;

// ---- loading and starting ----

input.onUse = audio.unlock;

/** Asks for the download of both games if something is missing, and then lets the player choose one. */
async function open() {
	let isByKey = false;
	try {
		for (let missing; (missing = await files.check()).files.length;) {
			setScreen('download', false, false);
			isByKey = await consent.ask(missing);
			loading.hidden = false;
			const isDone = await download(missing);
			loading.hidden = true;
			if (isDone) break;
		}
	} catch (error) {
		fail('The download stopped. Check your connection and try again. Files that are complete are kept.');
		console.error(error);
		cancel.textContent = 'try again';
		cancel.onclick = () => location.reload();
		cancel.hidden = false;
		return;
	}
	// a link can name the game
	const named = outer.nextGame ?? parameters.get('game');
	outer.nextGame = null;
	if (named in PROGRAMS) choose(named);
	else {
		audio.hide(true);
		setScreen('choose', false, false);
		if (isByKey) document.querySelector('[data-game]').focus();
	}
	await start();
}

/** Returns false if the player stops it. */
async function download({ files: missing, size }) {
	const stopping = new AbortController();
	const show = loaded => {
		bar.value = loaded / size;
		message.textContent = `Downloading ${(loaded / 1e6).toFixed(1)} of ${consent.megabytes(size)} MB`;
	};
	show(0);
	cancel.hidden = false;
	cancel.onclick = () => stopping.abort();
	try {
		await files.download(missing, show, stopping.signal);
		return true;
	} catch (error) {
		// the others need not go on after one has failed
		const isStopped = stopping.signal.aborted;
		stopping.abort();
		if (isStopped) return false;
		throw error;
	} finally {
		cancel.hidden = true;
	}
}

/** The game that the player has chosen */
let chosen = null;
let tellChoice;
const choice = new Promise(resolve => { tellChoice = resolve; });

/** The game that is started. After "choose another game" it is the other one, behind the choice, so that it is there at once. */
let started = null;

/** What the started game shows, for when the player chooses it */
let shown = null;
let isWaiting = false;

function choose(id) {
	if (isLeaving || (started && started !== id)) {
		// the program can't be started twice
		outer.nextGame = id;
		setScreen('loading', false, false);
		if (!isLeaving) leave();
		return;
	}
	if (chosen) return;
	chosen = outer.lastGame = id;
	audio.hide(document.hidden);
	setScreen('loading', false, false);
	if (shown) showScreen(...shown);
	input.isActive = !!game;
	if (isWaiting) requestFrames();
	tellChoice(id);
}

/** Starts .NET, which is the same for both games, and then the game. */
async function start() {
	try {
		const { dotnet } = await import(files.findCode('dotnet.js'));
		const runtime = await dotnet.withResourceLoader((type, name) => files.findCode(name)).create();
		runtime.setModuleImports('page', { art, audio, saves, prompts: { draw }, screen: { show: showScreen, showMenu, showSong, rumble, leave } });
		await runtime.runMain();
		const other = Object.keys(PROGRAMS).find(id => outer.lastGame && id !== outer.lastGame);
		const id = started = chosen ?? other ?? await choice;
		saves.setGame(id);
		const program = (await runtime.getAssemblyExports(PROGRAMS[id])).BlindGirlPort.Program;
		const pack = await files.readPack(id);
		menu.game = program;
		resize();
		program.Start(pack, parameters.get('level') ?? '', Number(parameters.get('notes')) || 0);
		game = program;
		window.game = game;
		await audio.ready();
		input.isActive = !!chosen;
		requestFrames();
	} catch (error) {
		console.error(error);
		if (chosen) fail('The game could not be loaded. Check your connection and reload the page.');
		else started = 'none'; // the page loads again for the chosen game, which tells if it fails too
	}
}

function requestFrames() {
	isWaiting = false;
	requestAnimationFrame(now => { nextFrame = now; nextPicture(now); });
}

function fail(text) {
	audio.hide(true);
	message.textContent = text;
	bar.hidden = true;
	loading.hidden = false;
}

/** The game shows another kind of screen. */
function showScreen(name, canScream, canSwap) {
	shown = [name, canScream, canSwap];
	if (!chosen || isLeaving) return;
	setScreen(name, canScream, canSwap);
	canvas.style.cursor = '';
}

let isLeaving = false;

/**
 * Back to the choice between the games. The program can't be started twice, so this page loads again, inside the outer one.
 * The choice shows and works before that.
 */
function leave() {
	isLeaving = true;
	input.isActive = false;
	audio.hide(true);
	if (!outer.nextGame) setScreen('choose', false, false);
	requestAnimationFrame(() => setTimeout(() => location.replace(location.pathname)));
}

for (const button of document.querySelectorAll('[data-game]')) button.addEventListener('click', () => {
	button.blur();
	choose(button.dataset.game);
	audio.unlock();
});

// left and right choose too, or up and down where the games are below each other
addEventListener('keydown', e => {
	const step = { ArrowLeft: 0, ArrowUp: 0, ArrowRight: 1, ArrowDown: 1 }[e.code];
	if (body.dataset.screen !== 'choose' || step === undefined) return;
	e.preventDefault();
	document.querySelectorAll('[data-game]')[step].focus();
});

// ---- frames ----

let nextFrame = 0;

/** The most canvas pixels for each of the 1280x720: 4K, or less on a device that is too slow for it, see watchSpeed */
const MOST_DETAIL = 3;
const LEAST_DETAIL = isPhone ? 1 : 1.5;
let detail = MOST_DETAIL;

/** Milliseconds over which watchSpeed counts pictures */
const WATCHED = 1500;
const SLOW = 45;
let isWatching = true;
let slowTimes = 0;
let firstSpeed = 0;
let lastPicture = 0;
let watched = 0;
let pictures = 0;

/** Lowers the resolution in steps while there are fewer than 45 pictures a second, twice in a row. */
function watchSpeed(now) {
	const time = now - lastPicture;
	lastPicture = now;
	if (!isWatching) return;
	// the first pictures of a room are slow on any device, and longer breaks are loading, or another tab
	if (time > 1000 || body.dataset.screen === 'loading') {
		watched = pictures = 0;
		return;
	}
	watched += time;
	pictures++;
	if (watched < WATCHED) return;
	const speed = pictures * 1000 / watched;
	watched = pictures = 0;
	const scale = Math.min(detail, pictureScale());
	slowTimes = speed < SLOW ? slowTimes + 1 : 0;
	if (slowTimes >= 2 && scale > LEAST_DETAIL) {
		slowTimes = 0;
		firstSpeed ||= speed;
		detail = Math.max(LEAST_DETAIL, scale * 0.8);
		resize();
	} else if (firstSpeed && scale <= LEAST_DETAIL) {
		// a browser that saves power shows 30 pictures a second at any resolution
		if (speed < firstSpeed * 1.1) detail = MOST_DETAIL;
		isWatching = false;
		resize();
	}
}

/** 60 a second on any screen, as parts of the games count frames. */
function nextPicture(now) {
	if (isLeaving) return;
	if (!chosen && shown?.[0] === 'intro') {
		isWaiting = true;
		return;
	}
	watchSpeed(now);
	if (now >= nextFrame - 2) {
		nextFrame = Math.max(nextFrame + FRAME, now - FRAME);
		const [first, second] = chosen ? read() : [{ buttons: 0, x: 0, y: 0 }];
		try {
			game.Frame(input.mode, first.buttons, first.x, first.y, !!second, second?.buttons ?? 0, second?.x ?? 0, second?.y ?? 0);
		} catch (error) {
			fail('The game stopped because of an error. Reload the page to start again.');
			console.error(error);
			return;
		}
	}
	requestAnimationFrame(nextPicture);
}

/** Pixels of the screen for each of the 1280x720 */
function pictureScale() {
	return Math.min(canvas.clientWidth / WIDTH, canvas.clientHeight / HEIGHT) * devicePixelRatio;
}

function resize() {
	const { clientWidth, clientHeight } = canvas;
	if (!clientWidth || !clientHeight) return;
	const scale = devicePixelRatio * Math.min(1, detail / pictureScale());
	const width = Math.round(clientWidth * scale);
	const height = Math.round(clientHeight * scale);
	if (canvas.width !== width || canvas.height !== height) {
		canvas.width = width;
		canvas.height = height;
	}
}
addEventListener('resize', resize);

document.addEventListener('visibilitychange', () => {
	audio.hide(document.hidden || !chosen || isLeaving);
	if (document.hidden) pause();
});

// ---- mouse and touch ----

/** The place on the page, which may be turned */
function onPage(e) {
	return isTurned() ? [e.clientY, innerWidth - e.clientX] : [e.clientX, e.clientY];
}

/** The place on the 1280x720 picture, which has bars around it on other shapes of screen */
function onPicture(e) {
	const [x, y] = onPage(e);
	const { clientWidth, clientHeight } = canvas;
	const scale = Math.min(clientWidth / WIDTH, clientHeight / HEIGHT);
	return [Math.round((x - clientWidth / 2) / scale + WIDTH / 2), Math.round((y - clientHeight / 2) / scale + HEIGHT / 2)];
}

addEventListener('pointerdown', e => {
	usePointer();
	if (!input.isActive) return;
	if (e.pointerType === 'mouse') useMouse(); else useTouch();
}, true);
canvas.addEventListener('pointerdown', e => {
	if (!input.isActive || e.button > 0) return;
	const [x, y] = onPage(e);
	if (body.dataset.screen === 'play') {
		if (e.pointerType !== 'mouse' && x < canvas.clientWidth / 2) {
			canvas.setPointerCapture(e.pointerId);
			startStick(e.pointerId, x, y);
		}
		return;
	}
	game.Point(...onPicture(e), true);
});
canvas.addEventListener('pointermove', e => {
	if (!input.isActive) return;
	if (isStick(e.pointerId)) moveStick(e.pointerId, ...onPage(e));
	else if (e.pointerType === 'mouse' && body.dataset.screen !== 'play') canvas.style.cursor = game.Point(...onPicture(e), false) ? 'pointer' : '';
});
for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, e => endStick(e.pointerId));
addEventListener('contextmenu', e => e.preventDefault());
// Safari zooms with two fingers whatever the page says
addEventListener('gesturestart', e => e.preventDefault());

frame(back);

let idle = 0;
addEventListener('pointermove', e => {
	if (e.pointerType === 'mouse' && (e.movementX || e.movementY)) usePointer();
	body.classList.remove('idle');
	clearTimeout(idle);
	idle = setTimeout(() => body.classList.add('idle'), 2500);
});

back.addEventListener('click', () => {
	back.blur(); // or Space would press the button again
	audio.unlock();
	escape();
});

// ---- full screen ----
// On a phone held upright it also turns the game to landscape: with the browser's own lock, or else by
// turning the page. An iPhone has neither that lock nor full screen for pages, so there it only turns the page.

const upright = matchMedia('(orientation: portrait)');
/** Turn the page for as long as the phone is upright. The outer page remembers it. */
outer.turning ??= false;

const isTurned = () => root.classList.contains('turned');
const isFull = () => !!(outer.document.fullscreenElement ?? outer.document.webkitFullscreenElement);

function updateScreen() {
	const turned = outer.turning && upright.matches;
	const full = turned || isFull();
	root.classList.toggle('turned', turned);
	root.classList.toggle('full', full);
	fullscreen.title = fullscreen.ariaLabel = full ? 'Leave full screen' : 'Full screen';
	fullscreen.hidden = !full && !(outer.document.fullscreenEnabled || outer.document.webkitFullscreenEnabled || (isPhone && upright.matches));
	resize();
}

async function enterFullScreen() {
	const turn = isPhone && upright.matches;
	try {
		const whole = outer.document.documentElement;
		await (whole.requestFullscreen ?? whole.webkitRequestFullscreen).call(whole);
		if (turn) await outer.screen.orientation.lock('landscape');
	} catch (error) {
		console.warn('No full screen or no landscape lock:', error);
		outer.turning = turn;
		updateScreen();
	}
}

fullscreen.addEventListener('click', () => {
	fullscreen.blur(); // or Space would press the button again
	audio.unlock();
	if (isFull()) (outer.document.exitFullscreen ?? outer.document.webkitExitFullscreen).call(outer.document); // this ends the lock too
	else if (isTurned()) { outer.turning = false; updateScreen(); } else enterFullScreen();
});
const listening = new AbortController();
for (const type of ['fullscreenchange', 'webkitfullscreenchange']) outer.document.addEventListener(type, () => {
	ignoreEscape();
	if (!isFull()) { outer.turning = false; pause(); }
	updateScreen();
}, { signal: listening.signal });
addEventListener('pagehide', e => { if (!e.persisted) listening.abort(); });

/** Only the outer page knows how far the notch and the corners of a phone reach in. */
function updateEdges() {
	const edges = outer.getComputedStyle(outer.document.documentElement);
	for (const side of ['top', 'left', 'right', 'bottom']) root.style.setProperty(`--safe-${side}`, edges.getPropertyValue(`--safe-${side}`) || '0px');
}
addEventListener('resize', updateEdges);
updateEdges();
window.focus(); // or the outer page gets the keys

upright.addEventListener('change', updateScreen);
updateScreen();

open();
