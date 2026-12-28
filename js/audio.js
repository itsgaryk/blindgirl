// Plays the waves that the game hands over (WebAudio.cs). They are Ogg Vorbis files, which every browser
// decodes, Safari from version 18.4.

/** Longer waves are decoded when they are first played, to save memory. */
const LONG = 8;

/**
 * The first music of a page is that of the intro screen. Its recording has six seconds of wind before the song. So
 * many seconds are left out, so that the song begins a second after the screen appears.
 */
const INTRO_START = 5.07;
const INTRO_FADE = .3;

const context = new AudioContext({ latencyHint: 'interactive' });
const master = context.createGain();
master.connect(context.destination);
let send = null;

const waves = [];
const playbacks = new Map();
let nextPlayback = 1;
let isHidden = false;
let isIntroNext = true;

/** Browsers start sound only after a click, a tap or a key. */
export function unlock() {
	if (!isHidden && context.state !== 'running') context.resume();
}

export function hide(hidden) {
	isHidden = hidden;
	if (hidden) context.suspend(); else context.resume();
}

function decode(wave) {
	wave.decoding ??= context.decodeAudioData(wave.file.buffer).then(buffer => {
		wave.buffer = buffer;
		wave.file = null;
	}, error => console.warn('A sound could not be decoded:', error));
	return wave.decoding;
}

export function load(file, seconds) {
	const wave = { file, seconds, buffer: null, decoding: null };
	// the first long one is the music of the intro screen, in both games
	if (seconds <= LONG || !waves.some(other => other.seconds > LONG)) decode(wave);
	return waves.push(wave) - 1;
}

/** Settles when all short waves and the music of the intro screen are ready. */
export const ready = () => Promise.all(waves.map(wave => wave.decoding));

export function play(id, isLooped, hasReverb, volume, speed, pan) {
	const number = nextPlayback++;
	const wave = waves[id];
	// before the first click or the choice of a game, single sounds would pile up and all be heard at once later. Music waits.
	if (context.state !== 'running' && !isLooped && wave.seconds <= LONG) return number;
	const gain = context.createGain();
	const panner = context.createStereoPanner();
	gain.connect(panner).connect(master);
	if (hasReverb && send) panner.connect(send);
	const playback = { wave, gain, panner, source: null, isLooped, speed, isPaused: false, offset: 0, since: 0 };
	playbacks.set(number, playback);
	const isIntro = isIntroNext && wave.seconds > LONG;
	gain.gain.value = volume;
	if (isIntro) {
		isIntroNext = false;
		playback.offset = INTRO_START;
		gain.gain.setValueAtTime(0, context.currentTime);
		gain.gain.linearRampToValueAtTime(volume, context.currentTime + INTRO_FADE);
	}
	panner.pan.value = pan;
	if (wave.buffer) start(number, playback);
	else decode(wave).then(() => { if (playbacks.has(number)) start(number, playback); });
	return number;
}

function start(number, playback) {
	if (playback.isPaused) return;
	if (!playback.wave.buffer) { playbacks.delete(number); return; }
	const source = context.createBufferSource();
	source.buffer = playback.wave.buffer;
	source.loop = playback.isLooped;
	source.playbackRate.value = playback.speed;
	source.connect(playback.gain);
	source.onended = () => { if (playback.source === source) finish(number, playback); };
	source.start(0, playback.offset % source.buffer.duration);
	playback.source = source;
	playback.since = context.currentTime;
}

function finish(number, playback) {
	playbacks.delete(number);
	playback.source?.disconnect();
	playback.panner.disconnect();
}

export function set(number, volume, speed, pan) {
	const playback = playbacks.get(number);
	if (!playback) return;
	const now = context.currentTime;
	// a short slope, as a step can be heard
	playback.gain.gain.setTargetAtTime(volume, now, .01);
	playback.panner.pan.value = pan;
	playback.speed = speed;
	if (playback.source) playback.source.playbackRate.value = speed;
}

export function pause(number, isPaused) {
	const playback = playbacks.get(number);
	if (!playback || playback.isPaused === isPaused) return;
	playback.isPaused = isPaused;
	if (!isPaused) { if (playback.wave.buffer) start(number, playback); return; }
	if (!playback.source) return;
	playback.offset += (context.currentTime - playback.since) * playback.speed;
	const { source } = playback;
	playback.source = null;
	source.stop();
	source.disconnect();
}

export function stop(number) {
	const playback = playbacks.get(number);
	if (!playback) return;
	const { gain, source } = playback;
	playbacks.delete(number);
	gain.gain.setTargetAtTime(0, context.currentTime, .005);
	source?.stop(context.currentTime + .04);
	setTimeout(() => finish(number, playback), 100);
}

export const hasEnded = number => !playbacks.has(number);

/**
 * The echo of a hall, made of noise that fades. "decay" is the time to fall by 60 dB, high tones take
 * "decayHighRatio" of it, and "cutoff" is where they begin.
 */
export function reverb(gain, decay, decayHighRatio, reflectionsGain, reflectionsDelay, lateGain, lateDelay, cutoff) {
	const rate = context.sampleRate;
	const length = Math.ceil((lateDelay + reflectionsDelay + decay) * rate);
	const impulse = context.createBuffer(2, length, rate);
	const smooth = Math.exp(-2 * Math.PI * Math.min(cutoff, rate / 2) / rate);
	const lateStart = Math.floor((reflectionsDelay + lateDelay) * rate);
	// the noise has this much energy per sample, so that the whole tail has the energy of its gain
	const perSample = Math.sqrt(Math.log(1e6) / (decay * rate));
	for (let channel = 0; channel < 2; channel++) {
		const data = impulse.getChannelData(channel);
		for (let i = 0; i < 8; i++) {
			const at = Math.floor((reflectionsDelay + Math.random() * lateDelay) * rate);
			data[at] += (Math.random() < .5 ? -1 : 1) * reflectionsGain / Math.sqrt(8);
		}
		let low = 0;
		for (let i = lateStart; i < length; i++) {
			const time = (i - lateStart) / rate;
			const noise = (Math.random() * 2 - 1) * Math.sqrt(3);
			low = noise + (low - noise) * smooth;
			const fall = 10 ** (-3 * time / decay);
			const highFall = 10 ** (-3 * time / (decay * Math.min(1, decayHighRatio)));
			data[i] += (low * fall + (noise - low) * highFall) * perSample * lateGain;
		}
	}
	const convolver = context.createConvolver();
	convolver.normalize = false;
	convolver.buffer = impulse;
	send = context.createGain();
	send.gain.value = gain;
	send.connect(convolver).connect(master);
}
