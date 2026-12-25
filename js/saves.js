// Keeps the saved games in the browser. Names start with the game, as both games use this storage.

let prefix = '';

export function setGame(id) {
	prefix = `blindgirl/${id}/`;
}

export function list() {
	try {
		return Object.keys(localStorage).filter(key => key.startsWith(prefix)).map(key => key.slice(prefix.length));
	} catch {
		return []; // storage is blocked: play without saving
	}
}

export const read = name => localStorage.getItem(prefix + name);

export function write(name, data) {
	try {
		localStorage.setItem(prefix + name, data);
	} catch (error) {
		console.warn('The game could not be saved:', error);
	}
}
